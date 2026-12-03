<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Discount;
use App\Models\Payment;
use App\Models\PaymentAllocation;
use App\Models\Product;
use App\Models\ProductPrice;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Tax;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\AuditLogger;
use App\Support\Money;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

/**
 * POS checkout domain service.
 *
 * Single server-side authority for pricing, discount, tax, stock,
 * payment and due handling. The React POS never computes money —
 * it only sends quantities, optional per-line discounts and payments;
 * every taka is re-resolved and re-validated here inside a transaction
 * with row-level locks.
 */
class PosService
{
    public const PAYMENT_METHODS = ['cash', 'card', 'mobile', 'bank', 'gift_card', 'store_credit', 'other'];

    public function __construct(
        private readonly CustomerDueService $dueService,
        private readonly DiscountEngine $discountEngine,
        private readonly CouponService $couponService,
        private readonly LoyaltyService $loyaltyService,
    ) {}

    /**
     * Resolve which company the actor operates against.
     *
     * Company users always use their own company. Platform users (company_id
     * null) pick one — it must be an existing active company. Returns the
     * effective company id, or null when there is nothing usable.
     */
    public function companyContextId(User $actor, ?int $requested): ?int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        if ($requested !== null && $requested > 0
            && Company::query()->whereKey($requested)->where('is_active', true)->exists()) {
            return $requested;
        }

        return null;
    }

    /**
     * Non-throwing preparation check for the POS page.
     *
     * @return array{status:string, company_id:?int, branch_id:?int, warehouse_id:?int, register_session_id:?int}
     */
    public function readiness(User $actor, ?int $branchId, ?int $warehouseId, ?int $companyId = null): array
    {
        $cid = $this->companyContextId($actor, $companyId);

        if ($cid === null) {
            return ['status' => 'company', 'company_id' => null, 'branch_id' => null, 'warehouse_id' => null, 'register_session_id' => null];
        }

        $resolved = $this->resolveFor($actor, $cid, $branchId, $warehouseId);

        if ($resolved['status'] !== 'ready') {
            return ['status' => $resolved['status'], 'company_id' => $cid, 'branch_id' => $resolved['branch_id'] ?? null, 'warehouse_id' => null, 'register_session_id' => null];
        }

        return $resolved;
    }

    /**
     * Resolve the POS selling context for the actor.
     *
     * @return array{company_id:int, branch_id:int, warehouse_id:int, register_session_id:?int}
     */
    public function resolveContext(User $actor, ?int $branchId, ?int $warehouseId, ?int $companyId = null): array
    {
        $cid = $this->companyContextId($actor, $companyId);
        abort_unless($cid !== null, 422, 'A company context is required to use the POS.');

        $resolved = $this->resolveFor($actor, $cid, $branchId, $warehouseId);

        if ($resolved['status'] === 'forbidden') {
            abort(403, 'You do not have access to this branch.');
        }

        abort_unless($resolved['status'] === 'ready', 422, $resolved['message'] ?? 'The POS is not available yet.');

        return [
            'company_id' => $resolved['company_id'],
            'branch_id' => $resolved['branch_id'],
            'warehouse_id' => $resolved['warehouse_id'],
            'register_session_id' => $resolved['register_session_id'],
        ];
    }

    /**
     * Shared branch/warehouse resolution used by readiness() and
     * resolveContext(). Returns a `status` discriminator instead of
     * throwing so the page can render a fallback notice.
     *
     * A company that has no branch or no warehouse yet gets a default
     * "Main Branch" / "Main Warehouse" provisioned on first open (mirroring
     * ensureSession(), which auto-creates the POS counter). The cashier
     * never has to create plumbing before selling; the records stay visible
     * in the admin screens if they want to rename them.
     *
     * @return array{status:string, company_id:?int, branch_id:?int, warehouse_id:?int, register_session_id:?int, message?:string}
     */
    private function resolveFor(User $actor, int $cid, ?int $branchId, ?int $warehouseId): array
    {
        $requestedBranchId = $branchId !== null && $branchId > 0 ? $branchId : null;
        $requestedWarehouseId = $warehouseId !== null && $warehouseId > 0 ? $warehouseId : null;

        $branch = null;

        if ($requestedBranchId !== null) {
            $branch = Branch::query()
                ->where('company_id', $cid)
                ->whereKey($requestedBranchId)
                ->where('is_active', true)
                ->first();
        } else {
            if ($actor->branch_id !== null) {
                // A stale pin (branch deleted or deactivated) must not lock the
                // cashier out — silently fall back to the company's main branch.
                $branch = Branch::query()
                    ->where('company_id', $cid)
                    ->whereKey($actor->branch_id)
                    ->where('is_active', true)
                    ->first();
            }

            $branch ??= Branch::query()
                ->where('company_id', $cid)
                ->where('is_active', true)
                ->orderByDesc('is_main')
                ->orderBy('id')
                ->first();
        }

        if ($branch === null) {
            if ($requestedBranchId !== null) {
                return ['status' => 'branch', 'company_id' => $cid, 'branch_id' => null, 'warehouse_id' => null, 'register_session_id' => null, 'message' => 'The selected branch is not available.'];
            }

            $branch = $this->ensureMainBranch($cid);
        }

        // Forbid only when the actor's own (active) branch pin differs from
        // the resolved branch — i.e. they asked for a branch they may not
        // sell in without company.access_all_branches.
        $pinIsActive = $actor->branch_id !== null
            && Branch::query()->whereKey($actor->branch_id)->where('is_active', true)->exists();

        if ($pinIsActive && (int) $actor->branch_id !== (int) $branch->id && ! $actor->hasPermission('company.access_all_branches')) {
            return ['status' => 'forbidden', 'company_id' => $cid, 'branch_id' => $branch->id, 'warehouse_id' => null, 'register_session_id' => null, 'message' => 'You do not have access to this branch.'];
        }

        $warehouse = Warehouse::query()
            ->where('company_id', $cid)
            ->where(fn ($query) => $query->where('branch_id', $branch->id)->orWhereNull('branch_id'))
            ->when($requestedWarehouseId !== null, fn ($q) => $q->whereKey($requestedWarehouseId))
            ->where('is_active', true)
            // Prefer the till's own store over a company-level warehouse so
            // goods received anywhere in the company are still sellable here.
            ->orderByRaw('CASE WHEN branch_id = ? THEN 0 ELSE 1 END', [$branch->id])
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->first();

        if ($warehouse === null) {
            if ($requestedWarehouseId !== null) {
                return ['status' => 'warehouse', 'company_id' => $cid, 'branch_id' => $branch->id, 'warehouse_id' => null, 'register_session_id' => null, 'message' => 'The selected warehouse is not available.'];
            }

            $warehouse = $this->ensureSellingWarehouse($cid, $branch);
        }

        $session = CashRegisterSession::query()
            ->where('company_id', $cid)
            ->where('branch_id', $branch->id)
            ->where('opened_by', $actor->id)
            ->where('status', 'open')
            ->orderByDesc('id')
            ->first();

        return [
            'status' => 'ready',
            'company_id' => $cid,
            'branch_id' => $branch->id,
            'warehouse_id' => $warehouse->id,
            'register_session_id' => $session?->id,
        ];
    }

    /**
     * First open for a company that has no branch yet: create the invisible
     * "Main Branch" the till sells from. Keeps sales/payments/stock
     * (all branch_id NOT NULL) fully consistent instead of threading NULLs
     * through the inventory schema.
     */
    private function ensureMainBranch(int $companyId): Branch
    {
        return Branch::query()->create([
            'company_id' => $companyId,
            'name' => 'Main Branch',
            'code' => $this->nextCode('branches', $companyId),
            'is_main' => true,
            'is_active' => true,
        ]);
    }

    /**
     * Guarantee a sellable warehouse: reuse any active company warehouse
     * (branch-scoped or company-level) or create a default "Main Warehouse".
     */
    private function ensureSellingWarehouse(int $companyId, Branch $branch): Warehouse
    {
        $any = Warehouse::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('id')
            ->first();

        if ($any !== null) {
            return $any;
        }

        return Warehouse::query()->create([
            'company_id' => $companyId,
            'branch_id' => $branch->id,
            'name' => 'Main Warehouse',
            'code' => $this->nextCode('warehouses', $companyId),
            'type' => 'store',
            'is_default' => true,
            'is_active' => true,
        ]);
    }

    /**
     * Unique `code` for a provisioned record, scoped per company.
     */
    private function nextCode(string $table, int $companyId): string
    {
        $code = 'MAIN';
        $suffix = 2;

        while (DB::table($table)->where('company_id', $companyId)->where('code', $code)->exists()) {
            $code = 'MAIN-'.$suffix;
            $suffix++;
        }

        return $code;
    }

    /**
     * Server-side unit price resolution.
     *
     * Retail priority: approved branch price (effective today) > approved
     * retail price (effective today) > promotional discount_price > catalog.
     * Wholesale priority: approved branch price > approved wholesale price >
     * catalog wholesale_price > retail chain fallback.
     */
    public function resolveUnitPrice(Product $product, int $branchId, ?int $variantId = null, string $priceList = 'retail'): string
    {
        if ($variantId !== null) {
            $variant = $product->variants()->whereKey($variantId)->first();
            if ($variant !== null && bccomp((string) ($variant->selling_price ?? 0), '0', 2) === 1) {
                return bcadd((string) $variant->selling_price, '0', 2);
            }
        }

        $today = today()->toDateString();

        $branchPrice = ProductPrice::query()
            ->where('product_id', $product->id)
            ->where('price_type', 'branch')
            ->where('branch_id', $branchId)
            ->where('status', 'approved')
            ->where('effective_from', '<=', $today)
            ->where(fn ($q) => $q->whereNull('effective_to')->orWhere('effective_to', '>=', $today))
            ->orderByDesc('effective_from')
            ->orderByDesc('id')
            ->value('price');

        if ($branchPrice !== null && bccomp((string) $branchPrice, '0', 2) === 1) {
            return bcadd((string) $branchPrice, '0', 2);
        }

        if ($priceList === 'wholesale') {
            $wholesaleApproved = ProductPrice::query()
                ->where('product_id', $product->id)
                ->where('price_type', 'wholesale')
                ->whereNull('branch_id')
                ->where('status', 'approved')
                ->where('effective_from', '<=', $today)
                ->where(fn ($q) => $q->whereNull('effective_to')->orWhere('effective_to', '>=', $today))
                ->orderByDesc('effective_from')
                ->orderByDesc('id')
                ->value('price');

            if ($wholesaleApproved !== null && bccomp((string) $wholesaleApproved, '0', 2) === 1) {
                return bcadd((string) $wholesaleApproved, '0', 2);
            }

            if (bccomp((string) ($product->wholesale_price ?? 0), '0', 2) === 1) {
                return bcadd((string) $product->wholesale_price, '0', 2);
            }
        }

        $retailPrice = ProductPrice::query()
            ->where('product_id', $product->id)
            ->where('price_type', 'retail')
            ->whereNull('branch_id')
            ->where('status', 'approved')
            ->where('effective_from', '<=', $today)
            ->where(fn ($q) => $q->whereNull('effective_to')->orWhere('effective_to', '>=', $today))
            ->orderByDesc('effective_from')
            ->orderByDesc('id')
            ->value('price');

        if ($retailPrice !== null && bccomp((string) $retailPrice, '0', 2) === 1) {
            return bcadd((string) $retailPrice, '0', 2);
        }

        $promo = (string) ($product->discount_price ?? 0);
        $base = (string) ($product->price ?? 0);

        if (bccomp($promo, '0', 2) === 1 && bccomp($promo, $base, 2) === -1) {
            return bcadd($promo, '0', 2);
        }

        return bcadd($base, '0', 2);
    }

    /**
     * Line-level tax for a product on its final net amount (after ALL
     * discounts, including the allocated order-discount share).
     *
     * Combines the primary tax_id with the product_taxes pivot (active
     * only). Percentage taxes apply in id order; compound taxes apply on
     * (net + previously accumulated tax). Fixed taxes are per-unit amounts
     * multiplied by quantity. For tax-inclusive prices the embedded tax is
     * extracted with the combined percentage rate.
     *
     * @return array{rate:string, amount:string, inclusive:bool}
     */
    public function resolveTax(Product $product, string $lineNet, string $quantity, ?string $rateOverride = null): array
    {
        $inclusive = (bool) ($product->tax_inclusive ?? false);

        $taxIds = $product->taxes()->where('taxes.is_active', true)->pluck('taxes.id')->all();

        if ($product->tax_id !== null && ! in_array($product->tax_id, $taxIds, true)) {
            $taxIds[] = $product->tax_id;
        }

        if ($rateOverride === null && $taxIds === []) {
            return ['rate' => '0', 'amount' => '0.00', 'inclusive' => $inclusive];
        }

        $taxes = $rateOverride === null
            ? Tax::query()->whereKey($taxIds)->where('is_active', true)->orderBy('id')->get()
            : collect();
        $rate = '0';
        $accumulated = '0';

        if ($rateOverride !== null) {
            // A manual rate replaces the product's configured taxes for this line.
            $rate = bcadd($rateOverride, '0', 4);
            $accumulated = Money::round(bcmul($lineNet, bcdiv($rate, '100', 6), 8));
        }

        foreach ($taxes as $tax) {
            if (($tax->type ?? 'percentage') === 'fixed') {
                $accumulated = bcadd($accumulated, Money::round(bcmul((string) ($tax->rate ?? 0), $quantity, 6)), 2);

                continue;
            }

            $rate = bcadd($rate, (string) ($tax->rate ?? 0), 4);
            $base = $tax->is_compound ? bcadd($lineNet, $accumulated, 4) : $lineNet;
            $accumulated = bcadd($accumulated, Money::round(bcmul($base, bcdiv((string) ($tax->rate ?? 0), '100', 6), 8)), 2);
        }

        if ($inclusive && bccomp($rate, '0', 4) === 1) {
            // Embedded tax extraction: tax = net - net / (1 + rate/100).
            // Per-unit fixed taxes cannot be separated from an inclusive
            // shelf price, so only the percentage portion is reported.
            $divisor = bcadd('1', bcdiv($rate, '100', 6), 8);
            $amount = Money::round(bcsub($lineNet, bcdiv($lineNet, $divisor, 10), 10));
        } else {
            $amount = bcadd($accumulated, '0', 2);
        }

        return ['rate' => $rate, 'amount' => $amount, 'inclusive' => $inclusive];
    }

    /**
     * The percentage rate the product carries by default. The till pre-fills
     * this value; a different manual rate becomes a per-line override.
     */
    public function productTaxRate(Product $product): string
    {
        return $this->resolveTax($product, '0', '1')['rate'];
    }

    /**
     * Price preview without persistence: identical math to checkout
     * (server-resolved prices, all discounts, full tax) so the till can
     * display tax-inclusive totals BEFORE payment is collected.
     *
     * @param  array<string, mixed>  $payload
     * @return array{lines: array<int, array<string, mixed>>, totals: array<string, string>, group_discount_percent: string}
     */
    public function quote(User $actor, array $payload): array
    {
        $context = $this->resolveContext($actor, isset($payload['branch_id']) ? (int) $payload['branch_id'] : null, isset($payload['warehouse_id']) ? (int) $payload['warehouse_id'] : null, isset($payload['company_id']) && $payload['company_id'] !== null ? (int) $payload['company_id'] : null);
        $priceList = isset($payload['price_list']) && $payload['price_list'] === 'wholesale' ? 'wholesale' : 'retail';
        $customer = $this->resolveCustomer($actor, $payload['customer_id'] ?? null, (int) $context['company_id']);

        $couponCode = $this->couponCode($payload);
        $coupon = $couponCode !== null ? $this->couponService->redeemable($actor, $couponCode) : null;

        $priced = $this->priceLines($actor, $payload['items'] ?? [], $context, $priceList, $customer, $coupon);
        $redeemPoints = $this->redeemPoints($payload, $customer);
        $pointsValue = $this->pointsRedemptionValue($redeemPoints, $customer);
        $final = $this->finalizeLines($priced['lines'], (string) ($payload['order_discount'] ?? '0'), isset($payload['order_discount_type']) && $payload['order_discount_type'] === 'percent' ? 'percent' : 'fixed', $pointsValue);

        return [
            'lines' => array_map(fn (array $l) => [
                'product_id' => $l['product_id'],
                'variant_id' => $l['variant_id'],
                'quantity' => $l['quantity'],
                'unit_price' => $l['unit_price'],
                'line_discount' => $l['line_discount'],
                'line_tax' => $l['line_tax'],
                'line_total' => $l['line_total'],
                'discount_id' => $l['discount_id'],
            ], $final['lines']),
            'totals' => $final['totals'],
            'group_discount_percent' => $final['group_percent'],
            'applied_discounts' => $this->appliedDiscounts($final['lines'], $priced['discounts']),
            'coupon_code' => $couponCode,
            'points_redeemed' => $redeemPoints,
            'points_value' => $pointsValue,
            'points_available' => (int) ($customer?->loyalty_points ?? 0),
        ];
    }

    /**
     * Complete a POS sale atomically.
     *
     * @param  array<string, mixed>  $payload  validated checkout payload
     */
    public function checkout(User $actor, array $payload): Sale
    {
        $idempotencyKey = isset($payload['idempotency_key']) && is_string($payload['idempotency_key']) && trim($payload['idempotency_key']) !== ''
            ? trim($payload['idempotency_key'])
            : null;

        $context = $this->resolveContext($actor, isset($payload['branch_id']) ? (int) $payload['branch_id'] : null, isset($payload['warehouse_id']) ? (int) $payload['warehouse_id'] : null, isset($payload['company_id']) && $payload['company_id'] !== null ? (int) $payload['company_id'] : null);

        if ($idempotencyKey !== null) {
            $cacheKey = $this->idempotencyCacheKey($context['company_id'], $actor->id, $idempotencyKey);
            $existingId = Cache::get($cacheKey);
            if (is_numeric($existingId)) {
                $existing = Sale::query()->whereKey((int) $existingId)->first();
                if ($existing !== null && (int) $existing->company_id === (int) $context['company_id']) {
                    return $existing;
                }
            }
        }

        $lock = $idempotencyKey !== null
            ? Cache::lock('pos:checkout:'.$context['company_id'].':'.$actor->id.':'.md5($idempotencyKey), 30)
            : null;

        if ($lock !== null) {
            $lock->block(15);
        }

        try {
            if ($idempotencyKey !== null) {
                $cacheKey = $this->idempotencyCacheKey($context['company_id'], $actor->id, $idempotencyKey);
                $existingId = Cache::get($cacheKey);
                if (is_numeric($existingId)) {
                    $existing = Sale::query()->whereKey((int) $existingId)->first();
                    if ($existing !== null) {
                        return $existing;
                    }
                }
            }

            $sale = DB::transaction(function () use ($actor, $payload, $context): Sale {
                return $this->createSale($actor, $payload, $context);
            });

            if ($idempotencyKey !== null) {
                Cache::put($this->idempotencyCacheKey($context['company_id'], $actor->id, $idempotencyKey), $sale->id, now()->addDay());
            }

            return $sale;
        } finally {
            $lock?->release();
        }
    }

    /**
     * Hold the current cart as a `hold` sale (no stock movement, no payment).
     *
     * @param  array<string, mixed>  $payload
     */
    public function hold(User $actor, array $payload): Sale
    {
        $context = $this->resolveContext($actor, isset($payload['branch_id']) ? (int) $payload['branch_id'] : null, isset($payload['warehouse_id']) ? (int) $payload['warehouse_id'] : null, isset($payload['company_id']) && $payload['company_id'] !== null ? (int) $payload['company_id'] : null);

        return DB::transaction(function () use ($actor, $payload, $context): Sale {
            $priceList = isset($payload['price_list']) && $payload['price_list'] === 'wholesale' ? 'wholesale' : 'retail';
            $customer = $this->resolveCustomer($actor, $payload['customer_id'] ?? null, (int) $context['company_id']);
            $priced = $this->priceLines($actor, $payload['items'] ?? [], $context, $priceList, $customer);
            $lines = $priced['lines'];

            $warehouse = Warehouse::query()->whereKey($context['warehouse_id'])->firstOrFail();

            $orderDiscount = (string) ($payload['order_discount'] ?? '0');
            $orderDiscountType = isset($payload['order_discount_type']) && $payload['order_discount_type'] === 'percent' ? 'percent' : 'fixed';

            if (bccomp($orderDiscount, '0', 2) === 1 && ! $actor->can('discount', Sale::class)) {
                throw ValidationException::withMessages(['order_discount' => 'You do not have permission to apply discounts.']);
            }

            $final = $this->finalizeLines($lines, $orderDiscount, $orderDiscountType);
            $lines = $final['lines'];
            $totals = $final['totals'];

            if (bccomp($totals['grand_total'], '0', 2) !== 1) {
                throw ValidationException::withMessages(['items' => 'The held total must be greater than zero.']);
            }

            $sale = new Sale;
            $sale->company_id = $context['company_id'];
            $sale->branch_id = $context['branch_id'];
            $sale->warehouse_id = $context['warehouse_id'];
            $sale->register_session_id = $context['register_session_id'] ?? $this->ensureSession($actor, $context);
            $sale->cashier_id = $actor->id;
            $sale->customer_id = $customer?->id;
            $sale->sale_no = 'HOLD-TMP-'.Str::upper(Str::random(8));
            $sale->sale_date = today()->toDateString();
            $sale->status = 'hold';
            $sale->payment_status = 'unpaid';
            $sale->subtotal = $totals['subtotal'];
            $sale->total_discount = $totals['total_discount'];
            $sale->total_tax = $totals['total_tax'];
            $sale->total = $totals['grand_total'];
            $sale->paid_amount = '0.00';
            $sale->due_amount = $totals['grand_total'];
            $sale->change_amount = '0.00';
            $sale->total_items_count = count($lines);
            $sale->held_at = now();
            $sale->held_by = $actor->id;
            $sale->hold_reason = isset($payload['hold_reason']) && is_string($payload['hold_reason']) ? mb_substr(trim($payload['hold_reason']), 0, 500) : null;
            $sale->channel = 'pos';
            $sale->note = isset($payload['note']) && is_string($payload['note']) ? mb_substr(trim($payload['note']), 0, 2000) : null;
            $sale->created_by = $actor->id;
            $sale->save();

            $sale->sale_no = 'HLD-'.date('Y').'-'.str_pad((string) $sale->id, 6, '0', STR_PAD_LEFT);
            $sale->save();

            foreach ($lines as $line) {
                SaleItem::query()->create([
                    'company_id' => $context['company_id'],
                    'sale_id' => $sale->id,
                    'product_id' => $line['product_id'],
                    'variant_id' => $line['variant_id'],
                    'unit_id' => $line['unit_id'],
                    'batch_id' => $line['batch_id'],
                    'quantity' => $line['quantity'],
                    'unit_price' => $line['unit_price'],
                    'original_unit_price' => $line['original_unit_price'],
                    'cost_price' => $line['cost_price'],
                    'discount' => $line['line_discount'],
                    'discount_type' => $line['discount_type'],
                    'discount_id' => $line['applied_discount_id'] ?? null,
                    'tax_rate' => $line['tax_rate'],
                    'tax_amount' => $line['line_tax'],
                    'line_total' => $line['line_total'],
                ]);
            }

            AuditLogger::record($actor, 'POS Sale Held', 'sale', $sale->id, $context['company_id'], $context['branch_id'], [], ['sale_no' => $sale->sale_no, 'total' => $totals['grand_total'], 'warehouse' => $warehouse->name]);

            return $sale->refresh();
        });
    }

    /**
     * Allocate the order discount across lines and finalize tax.
     *
     * The order discount is distributed proportionally to each line's net
     * (after item + group discounts) so VAT applies to the actually-paid
     * value. Tax is therefore always computed on the final net, and the
     * header sums always equal the line sums:
     *   total = subtotal − total_discount + total_tax.
     *
     * @param  array<int, array<string, mixed>>  $lines
     * @return array{lines: array<int, array<string, mixed>>, totals: array<string, string>, group_percent: string}
     */
    private function finalizeLines(array $lines, string $orderDiscount, string $orderDiscountType, string $extraFixedDiscount = '0.00'): array
    {
        $base = '0';

        foreach ($lines as $line) {
            $base = bcadd($base, (string) $line['net'], 2);
        }

        $amount = $orderDiscountType === 'percent'
            ? Money::round(bcmul($base, bcdiv($orderDiscount, '100', 6), 6))
            : Money::round($orderDiscount);

        // Points redemption is a fixed reduction on top of the till discount.
        $amount = bcadd($amount, Money::round($extraFixedDiscount), 2);

        if (bccomp($amount, $base, 2) === 1) {
            $amount = $base;
        }

        if (bccomp($amount, '0', 2) === -1) {
            $amount = '0.00';
        }

        // Order discount is split by each line's net weight in whole cents,
        // so the shares add up to the order discount exactly.
        $eligibleWeights = [];

        foreach ($lines as $k => $line) {
            if (bccomp((string) $line['net'], '0', 2) === 1) {
                $eligibleWeights[$k] = (string) $line['net'];
            }
        }

        $shares = array_fill_keys(array_keys($lines), '0.00');

        if (bccomp($amount, '0', 2) === 1) {
            $shares = array_replace($shares, Money::allocate($amount, $eligibleWeights));
        }

        $subtotal = '0';
        $totalDiscount = '0';
        $totalTax = '0';
        $exclusiveTax = '0';

        foreach ($lines as $k => $line) {
            /** @var Product $product */
            $product = $line['product'];
            $finalNet = bcsub((string) $line['net'], $shares[$k], 2);
            $tax = $this->resolveTax($product, $finalNet, (string) $line['quantity'], $line['tax_rate_override'] ?? null);

            $autoDiscount = (string) ($line['auto_discount'] ?? '0.00');
            $lineDiscountTotal = bcadd(
                bcadd(
                    bcadd((string) $line['item_discount'], (string) $line['group_discount'], 2),
                    $autoDiscount,
                    2,
                ),
                $shares[$k],
                2,
            );

            // A campaign discount is only labelled as such when the cashier
            // did not hand-apply a discount to the same line, so the recorded
            // discount_id always matches the label.
            $discountType = bccomp($autoDiscount, '0', 2) === 1
                && bccomp((string) $line['item_discount'], '0', 2) !== 1
                ? ($line['coupon_discount'] ?? false ? 'coupon' : 'discount')
                : (bccomp((string) $line['group_discount'], '0', 2) === 1
                    && bccomp((string) $line['item_discount'], '0', 2) !== 1
                    && bccomp($shares[$k], '0', 2) !== 1
                    ? 'group'
                    : 'manual');

            $lineTotal = $tax['inclusive']
                ? bcadd($finalNet, '0', 2)
                : bcadd(bcadd($finalNet, $tax['amount'], 2), '0', 2);

            $lines[$k]['order_share'] = $shares[$k];
            $lines[$k]['final_net'] = $finalNet;
            $lines[$k]['line_discount'] = $lineDiscountTotal;
            $lines[$k]['discount_type'] = $discountType;
            $lines[$k]['applied_discount_id'] = in_array($discountType, ['discount', 'coupon'], true)
                ? ($line['discount_id'] ?? null)
                : null;
            $lines[$k]['tax_rate'] = bcadd($tax['rate'], '0', 4);
            $lines[$k]['line_tax'] = $tax['amount'];
            $lines[$k]['line_total'] = $lineTotal;
            unset($lines[$k]['product']);

            $subtotal = bcadd($subtotal, (string) $line['gross'], 2);
            $totalDiscount = bcadd($totalDiscount, $lineDiscountTotal, 2);
            $totalTax = bcadd($totalTax, $tax['amount'], 2);

            if (! $tax['inclusive']) {
                $exclusiveTax = bcadd($exclusiveTax, $tax['amount'], 2);
            }
        }

        // Inclusive VAT lives inside the shelf price: it is reported in
        // total_tax but never added on top. Only exclusive tax increases
        // the payable total. Mixed carts work line by line.
        $grand = bcadd(bcsub($subtotal, $totalDiscount, 2), $exclusiveTax, 2);

        return [
            'lines' => array_values($lines),
            'totals' => [
                'subtotal' => bcadd($subtotal, '0', 2),
                'total_discount' => bcadd($totalDiscount, '0', 2),
                'total_tax' => bcadd($totalTax, '0', 2),
                'grand_total' => bccomp($grand, '0', 2) === -1 ? '0.00' : bcadd($grand, '0', 2),
            ],
            'group_percent' => $lines === [] ? '0' : (string) ($lines[0]['group_percent'] ?? '0'),
        ];
    }

    /** @param  array<int, array<string, mixed>>  $items @return array<int, array<string, mixed>> */
    private function priceLines(User $actor, array $items, array $context, string $priceList = 'retail', ?Customer $customer = null, ?Discount $coupon = null): array
    {
        if ($items === []) {
            throw ValidationException::withMessages(['items' => 'At least one item is required.']);
        }

        if (count($items) > 200) {
            throw ValidationException::withMessages(['items' => 'A maximum of 200 lines is allowed per sale.']);
        }

        if ($priceList === 'wholesale' && ! $actor->can('changePrice', Sale::class)) {
            throw ValidationException::withMessages(['price_list' => 'You do not have permission to use wholesale pricing.']);
        }

        $groupPercent = $this->resolveGroupPercent($customer, (int) $context['company_id']);

        $lines = [];

        foreach (array_values($items) as $index => $item) {
            $lines[] = $this->priceLine($actor, $item, $index, $context, $priceList, $groupPercent);
        }

        // Campaign discounts from the discounts module are applied to the
        // priced cart (no permission needed: they are company policy). A
        // redeemed coupon replaces the automatic campaign selection.
        $discounted = $coupon !== null
            ? $this->discountEngine->applyCoupon($lines, $coupon, $customer)
            : $this->discountEngine->apply($lines, (int) $context['company_id'], $customer);

        return ['lines' => $discounted['lines'], 'discounts' => $discounted['applied']];
    }

    /**
     * Automatic customer-group discount (existing customer_groups feature).
     * System-applied company policy: needs no cashier discount permission
     * and is recorded with discount_type 'group' for audit.
     */
    private function resolveGroupPercent(?Customer $customer, int $companyId): string
    {
        if ($customer === null || $customer->group_id === null) {
            return '0';
        }

        $group = $customer->group;

        if ($group === null || (int) $group->company_id !== $companyId || ! $group->is_active) {
            return '0';
        }

        $percent = (string) ($group->discount_percent ?? 0);

        return bccomp($percent, '0', 2) === 1 ? $percent : '0';
    }

    /** @param  array<string, mixed>  $item @return array<string, mixed> */
    private function priceLine(User $actor, array $item, int $index, array $context, string $priceList = 'retail', string $groupPercent = '0'): array
    {
        $product = Product::query()
            ->where('company_id', $context['company_id'])
            ->whereKey((int) ($item['product_id'] ?? 0))
            ->first();

        if ($product === null) {
            throw ValidationException::withMessages(["items.{$index}.product_id" => 'One of the selected products is not available for this company.']);
        }

        if (! $product->is_active) {
            throw ValidationException::withMessages(["items.{$index}.product_id" => "Product {$product->name} is inactive."]);
        }

        $quantity = (string) ($item['quantity'] ?? '0');

        if (! is_numeric($quantity) || bccomp($quantity, '0', 3) !== 1) {
            throw ValidationException::withMessages(["items.{$index}.quantity" => 'Quantity must be greater than zero.']);
        }

        $minQty = (string) ($product->min_selling_quantity ?? 0);
        if (bccomp($minQty, '0', 3) === 1 && bccomp($quantity, $minQty, 3) === -1) {
            throw ValidationException::withMessages(["items.{$index}.quantity" => "Minimum selling quantity for {$product->name} is {$minQty}."]);
        }

        $variantId = isset($item['variant_id']) && $item['variant_id'] !== null && $item['variant_id'] !== '' ? (int) $item['variant_id'] : null;

        if ($variantId !== null) {
            $variantExists = $product->variants()->whereKey($variantId)->where('is_active', true)->exists();
            if (! $variantExists) {
                throw ValidationException::withMessages(["items.{$index}.variant_id" => 'One of the selected variants is invalid.']);
            }
        }

        $serverPrice = $this->resolveUnitPrice($product, (int) $context['branch_id'], $variantId, $priceList);
        $requestedPrice = isset($item['unit_price']) && $item['unit_price'] !== null && $item['unit_price'] !== '' ? bcadd((string) $item['unit_price'], '0', 2) : $serverPrice;

        if (bccomp($requestedPrice, $serverPrice, 2) !== 0) {
            if (! $actor->can('changePrice', Sale::class)) {
                throw ValidationException::withMessages(["items.{$index}.unit_price" => 'You do not have permission to change prices.']);
            }
            if (bccomp($requestedPrice, '0', 2) !== 1) {
                throw ValidationException::withMessages(["items.{$index}.unit_price" => 'Unit price must be greater than zero.']);
            }
        }

        $unitPrice = $requestedPrice;

        // Manual tax: a rate equal to the product's own rate keeps the configured taxes.
        $taxRateOverride = null;

        if (isset($item['tax_rate']) && $item['tax_rate'] !== null && $item['tax_rate'] !== '') {
            $requestedTaxRate = bcadd((string) $item['tax_rate'], '0', 4);

            if (bccomp($requestedTaxRate, $this->productTaxRate($product), 4) !== 0) {
                if (! $actor->can('changePrice', Sale::class)) {
                    throw ValidationException::withMessages(["items.{$index}.tax_rate" => 'You do not have permission to change tax.']);
                }

                $taxRateOverride = $requestedTaxRate;
            }
        }

        // Item discount: percent or fixed per line. Fixed amounts are also
        // capped by max_discount_percent via their effective percentage so
        // cashiers cannot bypass the limit with a large ৳ figure.
        $discountType = isset($item['discount_type']) && in_array($item['discount_type'], ['percent', 'fixed'], true) ? $item['discount_type'] : null;
        $discountValue = (string) ($item['discount_value'] ?? '0');
        $gross = Money::round(bcmul($quantity, $unitPrice, 6));
        $itemDiscount = '0.00';

        if ($discountType !== null && bccomp($discountValue, '0', 2) === 1) {
            if (! $actor->can('discount', Sale::class)) {
                throw ValidationException::withMessages(["items.{$index}.discount_value" => 'You do not have permission to apply discounts.']);
            }

            $itemDiscount = $discountType === 'percent'
                ? Money::round(bcmul($gross, bcdiv($discountValue, '100', 6), 6))
                : Money::round($discountValue);

            if (bccomp($itemDiscount, $gross, 2) === 1) {
                throw ValidationException::withMessages(["items.{$index}.discount_value" => 'Discount cannot exceed the line total.']);
            }

            $maxPercent = (string) ($product->max_discount_percent ?? 0);

            if (bccomp($maxPercent, '0', 2) === 1) {
                $effectivePercent = bccomp($gross, '0', 2) === 1
                    ? bcmul(bcdiv($itemDiscount, $gross, 6), '100', 2)
                    : '0.00';

                if (bccomp($effectivePercent, $maxPercent, 2) === 1) {
                    $canOverride = $actor->isPlatform() || $actor->hasPermission('pos.discount_unlimited');
                    if (! $canOverride) {
                        throw ValidationException::withMessages(["items.{$index}.discount_value" => "Maximum discount for {$product->name} is {$maxPercent}%."]);
                    }
                }
            }
        }

        // Automatic customer-group discount on the remainder (stacked
        // multiplicatively after the manual discount). Company policy, so it
        // never needs cashier discount permission and ignores the product cap.
        $afterManual = bcsub($gross, $itemDiscount, 2);
        $groupDiscount = bccomp($groupPercent, '0', 2) === 1 && bccomp($afterManual, '0', 2) === 1
            ? Money::round(bcmul($afterManual, bcdiv($groupPercent, '100', 6), 6))
            : '0.00';

        $unitId = $this->resolveUnit($context['company_id'], $product, $item['unit_id'] ?? null, $index);
        $batchId = $this->resolveBatchChoice($context, $product, $item['batch_id'] ?? null, $index);

        return [
            'product' => $product,
            'product_id' => $product->id,
            'category_id' => $product->category_id,
            'variant_id' => $variantId,
            'unit_id' => $unitId,
            'batch_id' => $batchId,
            'quantity' => bcadd($quantity, '0', 3),
            'unit_price' => bcadd($unitPrice, '0', 2),
            'original_unit_price' => bcadd($serverPrice, '0', 2),
            'cost_price' => bcadd((string) ($product->cost_price ?? 0), '0', 2),
            'gross' => bcadd($gross, '0', 2),
            'item_discount' => bcadd($itemDiscount, '0', 2),
            'group_discount' => bcadd($groupDiscount, '0', 2),
            'group_percent' => bcadd($groupPercent, '0', 2),
            'net' => bcsub($afterManual, $groupDiscount, 2),
            // Finalized by finalizeLines(): order share, tax, totals.
            'order_share' => '0.00',
            'final_net' => '0.00',
            'line_discount' => '0.00',
            'discount_type' => null,
            'tax_rate_override' => $taxRateOverride,
            'tax_rate' => '0',
            'line_tax' => '0.00',
            'line_total' => '0.00',
        ];
    }

    /**
     * Campaign discounts applied to the quote, with the amount each one
     * actually took off, so the till can show what was discounted.
     *
     * @param  array<int, array<string, mixed>>  $lines
     * @param  array<int, Discount>  $discounts
     * @return array<int, array<string, mixed>>
     */
    private function appliedDiscounts(array $lines, array $discounts): array
    {
        $totals = [];

        foreach ($lines as $line) {
            $id = $line['applied_discount_id'] ?? null;

            if ($id === null) {
                continue;
            }

            $totals[$id] = bcadd((string) ($totals[$id] ?? '0.00'), (string) ($line['auto_discount'] ?? '0.00'), 2);
        }

        return array_values(array_map(
            fn (Discount $discount): array => [
                'id' => $discount->id,
                'name' => $discount->name,
                'discount_type' => $discount->discount_type,
                'applicable_on' => $discount->applicable_on,
                'amount' => (string) ($totals[$discount->id] ?? '0.00'),
            ],
            array_values(array_filter($discounts, fn (Discount $discount): bool => isset($totals[$discount->id]))),
        ));
    }

    /**
     * Points the cashier asked to spend. Requires a member on the sale and
     * the `pos.discount` permission, because it reduces the amount charged.
     *
     * @param  array<string, mixed>  $payload
     */
    private function redeemPoints(array $payload, ?Customer $customer): int
    {
        $points = (int) ($payload['redeem_points'] ?? 0);

        if ($points <= 0) {
            return 0;
        }

        if ($customer === null) {
            throw ValidationException::withMessages(['redeem_points' => 'Select a member before redeeming points.']);
        }

        if (! $customer->company_id || (int) $customer->company_id !== (int) $customer->company_id) {
            throw ValidationException::withMessages(['redeem_points' => 'This member belongs to another company.']);
        }

        $available = (int) $customer->loyalty_points;

        if ($points > $available) {
            throw ValidationException::withMessages([
                'redeem_points' => "This member has only {$available} points available.",
            ]);
        }

        return $points;
    }

    /** Currency value of the requested redemption, or zero when not applicable. */
    private function pointsRedemptionValue(int $points, ?Customer $customer): string
    {
        if ($points <= 0 || $customer === null) {
            return '0.00';
        }

        $program = $this->loyaltyService->activeProgram((int) $customer->company_id);

        if ($program === null) {
            throw ValidationException::withMessages(['redeem_points' => 'No loyalty program is active for this company.']);
        }

        $value = $this->loyaltyService->redemptionValue($program, $points);

        if (bccomp($value, '1', 2) === -1) {
            throw ValidationException::withMessages(['redeem_points' => 'These points are worth less than ৳1, so they cannot be redeemed yet.']);
        }

        return $value;
    }

    /** @param array<string, mixed> $payload */
    private function couponCode(array $payload): ?string
    {
        $code = $payload['coupon_code'] ?? null;

        if (! is_string($code) || trim($code) === '') {
            return null;
        }

        return strtoupper(trim($code));
    }

    /** @param  array<string, mixed>  $payload @param  array{company_id:int, branch_id:int, warehouse_id:int, register_session_id:?int}  $context */
    private function createSale(User $actor, array $payload, array $context): Sale
    {
        $priceList = isset($payload['price_list']) && $payload['price_list'] === 'wholesale' ? 'wholesale' : 'retail';
        $customer = $this->resolveCustomer($actor, $payload['customer_id'] ?? null, (int) $context['company_id']);
        $couponCode = $this->couponCode($payload);
        $coupon = $couponCode !== null ? $this->couponService->redeemable($actor, $couponCode) : null;

        $priced = $this->priceLines($actor, $payload['items'] ?? [], $context, $priceList, $customer, $coupon);
        $lines = $priced['lines'];

        $redeemPoints = $this->redeemPoints($payload, $customer);
        $pointsValue = $this->pointsRedemptionValue($redeemPoints, $customer);

        $orderDiscount = (string) ($payload['order_discount'] ?? '0');
        $orderDiscountType = isset($payload['order_discount_type']) && $payload['order_discount_type'] === 'percent' ? 'percent' : 'fixed';

        if (bccomp($orderDiscount, '0', 2) === 1 && ! $actor->can('discount', Sale::class)) {
            throw ValidationException::withMessages(['order_discount' => 'You do not have permission to apply discounts.']);
        }

        $final = $this->finalizeLines($lines, $orderDiscount, $orderDiscountType, $pointsValue);
        $lines = $final['lines'];
        $totals = $final['totals'];
        $grandTotal = $totals['grand_total'];

        if (bccomp($grandTotal, '0', 2) !== 1) {
            throw ValidationException::withMessages(['items' => 'The sale total must be greater than zero.']);
        }

        if ($pointsValue !== '0.00' && bccomp($pointsValue, (string) $totals['subtotal'], 2) !== -1) {
            // Guard: points may never exceed what is actually being charged.
            $pointsValue = bcsub((string) $totals['subtotal'], '0.00', 2);
            $final = $this->finalizeLines($lines, $orderDiscount, $orderDiscountType, $pointsValue);
            $lines = $final['lines'];
            $totals = $final['totals'];
            $grandTotal = $totals['grand_total'];
        }

        // Atomic resume: fail fast on a stale hold, and consume it in the
        // SAME transaction so a crash can never lose the sale.
        $resumedHoldNo = $this->consumeHold($actor, $payload['hold_id'] ?? null, (int) $context['company_id']);

        // Payments.
        $payments = $payload['payments'] ?? [];
        if (! is_array($payments) || $payments === []) {
            throw ValidationException::withMessages(['payments' => 'At least one payment is required.']);
        }

        $paidTotal = '0';
        foreach ($payments as $pIndex => $payment) {
            $amount = (string) ($payment['amount'] ?? '0');
            if (! is_numeric($amount) || bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages(["payments.{$pIndex}.amount" => 'Payment amount must be greater than zero.']);
            }
            $method = (string) ($payment['method'] ?? 'cash');
            if (! in_array($method, self::PAYMENT_METHODS, true)) {
                throw ValidationException::withMessages(["payments.{$pIndex}.method" => 'Invalid payment method.']);
            }
            $paidTotal = bcadd($paidTotal, $amount, 2);
        }

        $tendered = isset($payload['tendered']) && is_numeric($payload['tendered']) ? bcadd((string) $payload['tendered'], '0', 2) : $paidTotal;
        if (bccomp($tendered, $paidTotal, 2) === -1) {
            $tendered = $paidTotal;
        }

        $due = bcsub($grandTotal, $paidTotal, 2);
        if (bccomp($due, '0', 2) === -1) {
            $due = '0.00';
        }
        $change = bcsub($tendered, $grandTotal, 2);
        if (bccomp($change, '0', 2) === -1) {
            $change = '0.00';
        }

        if (bccomp($due, '0', 2) === 1) {
            if ($customer === null) {
                throw ValidationException::withMessages(['payments' => 'Due sales require a registered customer.']);
            }
            if (! $actor->can('createDue', Sale::class)) {
                throw ValidationException::withMessages(['payments' => 'You do not have permission to create a due sale.']);
            }
            $locked = Customer::query()->whereKey($customer->id)->lockForUpdate()->firstOrFail();
            $limit = (string) ($locked->credit_limit ?? 0);
            if (bccomp($limit, '0', 2) === 1) {
                $projected = bcadd((string) ($locked->current_balance ?? 0), $due, 2);
                if (bccomp($projected, $limit, 2) === 1) {
                    throw ValidationException::withMessages(['payments' => "Customer credit limit exceeded. Limit: {$limit}, projected due: {$projected}."]);
                }
            }
        } elseif (bccomp($paidTotal, $grandTotal, 2) === -1) {
            throw ValidationException::withMessages(['payments' => 'Total payment is less than the grand total.']);
        }

        $warehouse = Warehouse::query()->whereKey($context['warehouse_id'])->firstOrFail();

        $sale = new Sale;
        $sale->company_id = $context['company_id'];
        $sale->branch_id = $context['branch_id'];
        $sale->warehouse_id = $context['warehouse_id'];
        $sale->register_session_id = $context['register_session_id'] ?? $this->ensureSession($actor, $context);
        $sale->cashier_id = $actor->id;
        $sale->customer_id = $customer?->id;
        $sale->sale_no = 'TMP-'.Str::upper(Str::random(10));
        $sale->sale_date = today()->toDateString();
        $sale->status = 'completed';
        $sale->payment_status = bccomp($due, '0', 2) === 1 ? (bccomp($paidTotal, '0', 2) === 1 ? 'partial' : 'unpaid') : 'paid';
        $sale->subtotal = $totals['subtotal'];
        $sale->total_discount = $totals['total_discount'];
        $sale->total_tax = $totals['total_tax'];
        $sale->total = $grandTotal;
        $sale->paid_amount = bcadd($paidTotal, '0', 2);
        $sale->due_amount = bcadd($due, '0', 2);
        $sale->change_amount = bcadd($change, '0', 2);
        $sale->total_items_count = count($lines);
        $sale->channel = 'pos';
        $sale->note = isset($payload['note']) && is_string($payload['note']) ? mb_substr(trim($payload['note']), 0, 2000) : null;
        $sale->device_id = $payload['idempotency_key'] ?? null;
        $sale->ip_address = request()->ip();
        $sale->created_by = $actor->id;
        $sale->save();

        // Concurrency-safe invoice number derived from the auto-increment id.
        $sale->sale_no = 'INV-'.date('Y').'-'.str_pad((string) $sale->id, 6, '0', STR_PAD_LEFT);
        $sale->save();

        // Expand batch-tracked lines across FEFO batches and deduct stock.
        foreach ($lines as $line) {
            $this->applyInventory($actor, $sale, $warehouse, $line);
        }

        // Record payments (split supported via shared split_group_id).
        $splitGroup = count($payments) > 1 ? (string) Str::uuid() : null;
        foreach (array_values($payments) as $payment) {
            $method = (string) ($payment['method'] ?? 'cash');
            $record = Payment::query()->create([
                'company_id' => $context['company_id'],
                'branch_id' => $context['branch_id'],
                'register_session_id' => $sale->register_session_id,
                'party_type' => 'customer',
                'party_id' => $customer?->id,
                'payment_method' => $method,
                'amount' => bcadd((string) ($payment['amount'] ?? '0'), '0', 2),
                'direction' => 'in',
                'status' => 'completed',
                'paid_by' => $actor->id,
                'paid_at' => now(),
                'wallet_provider' => $payment['wallet_provider'] ?? null,
                'reference_no' => $payment['reference_no'] ?? $sale->sale_no,
                'split_group_id' => $splitGroup,
                'note' => 'POS sale '.$sale->sale_no,
            ]);

            PaymentAllocation::query()->create([
                'company_id' => $context['company_id'],
                'branch_id' => $context['branch_id'],
                'payment_id' => $record->id,
                'allocatable_type' => Sale::class,
                'allocatable_id' => $sale->id,
                'amount' => bcadd((string) ($payment['amount'] ?? '0'), '0', 2),
            ]);
        }

        // Customer due ledger (atomic with the sale).
        $this->dueService->postSale($sale->refresh(), $actor);

        if ($customer !== null) {
            $customer->refresh();
            $customer->total_spent = bcadd((string) ($customer->total_spent ?? 0), $grandTotal, 2);
            $customer->total_visits = ((int) ($customer->total_visits ?? 0)) + 1;
            $customer->last_visit_at = now();
            $customer->save();
        }

        $this->discountEngine->recordUsage($priced['discounts']);

        if ($couponCode !== null) {
            $this->couponService->claim($actor, $couponCode, $customer, $sale->refresh());
        }

        $redeemed = null;

        if ($redeemPoints > 0 && $customer !== null && $pointsValue !== '0.00') {
            $redeemed = $this->loyaltyService->redeemForSale($actor, $sale->refresh(), $customer, $redeemPoints);
        }

        $earned = $customer !== null
            ? $this->loyaltyService->earnFromSale($actor, $sale->refresh(), $customer)
            : null;

        $redeemedPoints = $redeemed !== null ? -((int) $redeemed['transaction']->points) : 0;
        $earnedPoints = (int) ($earned?->points ?? 0);

        $priceOverrides = collect($lines)->filter(fn ($l) => bccomp((string) $l['unit_price'], (string) $l['original_unit_price'], 2) !== 0)->count();
        $discountedLines = collect($lines)->filter(fn ($l) => bccomp((string) $l['line_discount'], '0', 2) === 1)->count();
        $groupLines = collect($lines)->filter(fn ($l) => bccomp((string) ($l['group_discount'] ?? '0'), '0', 2) === 1)->count();

        AuditLogger::record($actor, 'POS Sale Completed', 'sale', $sale->id, $context['company_id'], $context['branch_id'], [], ['sale_no' => $sale->sale_no, 'total' => $grandTotal, 'paid' => $paidTotal, 'due' => $due, 'items' => count($lines), 'price_list' => $priceList, 'price_overrides' => $priceOverrides, 'discounted_lines' => $discountedLines, 'group_discount_lines' => $groupLines, 'group_percent' => $final['group_percent'], 'order_discount' => $totals['total_discount'], 'resumed_hold' => $resumedHoldNo, 'campaign_discounts' => array_map(fn (Discount $d) => ['id' => $d->id, 'name' => $d->name], $priced['discounts']), 'loyalty_redeemed_points' => $redeemedPoints, 'loyalty_earned_points' => $earnedPoints]);

        return $sale->refresh()->load(['items.product:id,name,code,sku', 'items.unit:id,name,short_code', 'items.batch:id,batch_no,expiry_date', 'customer:id,name,phone,current_balance,credit_limit', 'branch:id,name', 'warehouse:id,name']);
    }

    /**
     * Consume a held sale resumed at the till. Returns the hold number, or
     * null when no hold was resumed. Must run inside the checkout transaction.
     */
    private function consumeHold(User $actor, mixed $holdId, int $companyId): ?string
    {
        if ($holdId === null || $holdId === '' || ! is_numeric($holdId)) {
            return null;
        }

        $hold = Sale::query()->whereKey((int) $holdId)->lockForUpdate()->first();

        abort_unless($hold !== null && (int) $hold->company_id === $companyId, 422, 'The resumed sale is not available.');
        abort_unless($hold->status === 'hold', 422, 'Only held sales can be resumed for checkout.');

        $holdNo = $hold->sale_no;
        $hold->items()->delete();
        $hold->status = 'cancelled';
        $hold->save();

        AuditLogger::record($actor, 'POS Held Sale Resumed', 'sale', $hold->id, $companyId, $hold->branch_id, ['status' => 'hold', 'sale_no' => $holdNo], ['status' => 'cancelled']);

        return $holdNo;
    }

    private function applyInventory(User $actor, Sale $sale, Warehouse $warehouse, array $line): void
    {
        /** @var Product $product */
        $product = Product::query()->whereKey($line['product_id'])->firstOrFail();

        // Stock is checked and held before any row is written, so a sale
        // that runs short on one line never leaves partial movements behind.
        $allocations = $this->allocateBatches($sale, $warehouse, $product, $line['batch_id'], (string) $line['quantity']);

        // Discount, tax and total are split across batch rows by quantity in
        // whole cents, so the rows add up to the line exactly.
        $allocationWeights = array_map(fn (array $allocation) => (string) $allocation['quantity'], $allocations);
        $lineDiscounts = Money::allocate((string) $line['line_discount'], $allocationWeights);
        $lineTaxes = Money::allocate((string) $line['line_tax'], $allocationWeights);
        $lineTotals = Money::allocate((string) $line['line_total'], $allocationWeights);

        foreach ($allocations as $position => $allocation) {
            $qty = $allocation['quantity'];
            $batch = $allocation['batch'];

            $rows = $this->lockStockLevels($sale, $warehouse, $product, $batch);

            abort_unless($rows->isNotEmpty(), 422, "No stock level exists for {$product->name} in this warehouse.");

            $available = $this->availableQuantity($rows);

            if (bccomp($available, $qty, 3) === -1) {
                throw ValidationException::withMessages(['items' => "Insufficient stock. Available: {$available}, requested: {$qty} for {$product->name}."]);
            }

            // Take the line from the first row and spill into the product's
            // other rows (e.g. batch stock sold as plain units) only when the
            // first row does not carry it.
            $level = $rows->first();
            $remainingQty = $qty;

            foreach ($rows as $row) {
                if (bccomp($remainingQty, '0', 3) !== 1) {
                    break;
                }

                $take = bccomp((string) ($row->quantity ?? 0), $remainingQty, 3) === -1 ? (string) ($row->quantity ?? 0) : $remainingQty;

                if (bccomp($take, '0', 3) !== 1) {
                    continue;
                }

                $row->quantity = bcsub((string) ($row->quantity ?? 0), $take, 3);
                $row->last_sold_at = now();
                $row->save();

                $remainingQty = bcsub($remainingQty, $take, 3);
            }

            if ($batch !== null) {
                $lockedBatch = Batch::query()->whereKey($batch->id)->lockForUpdate()->firstOrFail();
                if (bccomp((string) ($lockedBatch->remaining_qty ?? 0), $qty, 3) === -1) {
                    throw ValidationException::withMessages(['items' => "Insufficient batch stock for {$lockedBatch->batch_no}."]);
                }
                $lockedBatch->remaining_qty = bcsub((string) ($lockedBatch->remaining_qty ?? 0), $qty, 3);
                if (bccomp((string) $lockedBatch->remaining_qty, '0', 3) === 0) {
                    $lockedBatch->status = 'exhausted';
                }
                $lockedBatch->save();
            }

            $lineDiscount = $lineDiscounts[$position];
            $lineTax = $lineTaxes[$position];
            $lineTotal = $lineTotals[$position];

            SaleItem::query()->create([
                'company_id' => $sale->company_id,
                'sale_id' => $sale->id,
                'product_id' => $product->id,
                'variant_id' => $line['variant_id'],
                'unit_id' => $line['unit_id'],
                'batch_id' => $batch?->id,
                'quantity' => $qty,
                'unit_price' => $line['unit_price'],
                'original_unit_price' => $line['original_unit_price'],
                'cost_price' => $line['cost_price'],
                'discount' => $lineDiscount,
                'discount_type' => $line['discount_type'],
                'discount_id' => $line['applied_discount_id'] ?? null,
                'tax_rate' => $line['tax_rate'],
                'tax_amount' => $lineTax,
                'line_total' => $lineTotal,
            ]);

            StockMovement::query()->create([
                'company_id' => $sale->company_id,
                'branch_id' => $sale->branch_id,
                'warehouse_id' => $warehouse->id,
                'product_id' => $product->id,
                'variant_id' => $line['variant_id'],
                'batch_id' => $batch?->id,
                'reference_type' => 'sale',
                'reference_id' => $sale->id,
                'reference_no' => $sale->sale_no,
                'movement_type' => 'OUT',
                'quantity' => $qty,
                'unit_cost' => $line['cost_price'],
                'balance_after' => (string) ($level->quantity ?? 0),
                'reason' => 'POS sale '.$sale->sale_no,
                'created_by' => $actor->id,
            ]);
        }
    }

    /**
     * FEFO batch allocation for batch-tracked products.
     *
     * @return array<int, array{batch:?Batch, quantity:string}>
     */
    private function allocateBatches(Sale $sale, Warehouse $warehouse, Product $product, mixed $requestedBatchId, string $quantity): array
    {
        if (! (bool) ($product->track_batch ?? false)) {
            return [['batch' => null, 'quantity' => $quantity]];
        }

        if ($requestedBatchId !== null && $requestedBatchId !== '') {
            $batch = Batch::query()
                ->where('company_id', $sale->company_id)
                ->where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->whereKey((int) $requestedBatchId)
                ->first();

            if ($batch === null) {
                throw ValidationException::withMessages(['items' => "Batch for {$product->name} is invalid."]);
            }

            $batch = $this->lockUsableBatch($batch, $product);

            $this->assertBatchLevelCovers($sale, $warehouse, $batch, $quantity, $product);

            return [['batch' => $batch, 'quantity' => $quantity]];
        }

        $batches = Batch::query()
            ->where('company_id', $sale->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $product->id)
            ->where('remaining_qty', '>', 0)
            ->whereNotIn('status', ['expired', 'written_off', 'exhausted'])
            ->where('qc_status', '!=', 'failed')
            ->orderByRaw('expiry_date IS NULL, expiry_date ASC')
            ->orderBy('id')
            ->limit(20)
            ->get();

        $allocations = [];
        $remaining = $quantity;

        foreach ($batches as $batch) {
            if (bccomp($remaining, '0', 3) !== 1) {
                break;
            }

            if ($batch->expiry_date !== null && $batch->expiry_date->isPast()) {
                continue;
            }

            // Lock before reading so a concurrent sale cannot take the same units.
            $batch = $this->lockUsableBatch($batch, $product);

            $take = bccomp((string) $batch->remaining_qty, $remaining, 3) === -1 ? (string) $batch->remaining_qty : $remaining;

            if (bccomp($take, '0', 3) !== 1) {
                continue;
            }

            $allocations[] = ['batch' => $batch, 'quantity' => $take];
            $remaining = bcsub($remaining, $take, 3);
        }

        if (bccomp($remaining, '0', 3) === 1) {
            throw ValidationException::withMessages(['items' => "Insufficient stock of {$product->name}. Available: {$this->availableQuantity($this->untrackedStockLevels($sale, $warehouse, $product))}, requested: {$quantity}."]);
        }

        return $allocations;
    }

    private function assertBatchIssuable(Batch $batch, Product $product): void
    {
        if (($batch->qc_status ?? null) === 'failed') {
            throw ValidationException::withMessages(['items' => "Batch {$batch->batch_no} failed quality inspection."]);
        }

        if (in_array($batch->status ?? null, ['expired', 'written_off'], true)) {
            throw ValidationException::withMessages(['items' => "Batch {$batch->batch_no} is not issuable ({$batch->status})."]);
        }

        if ($batch->expiry_date !== null && $batch->expiry_date->isPast()) {
            throw ValidationException::withMessages(['items' => "Batch {$batch->batch_no} is expired."]);
        }

        if ((int) $batch->product_id !== (int) $product->id) {
            throw ValidationException::withMessages(['items' => "Batch {$batch->batch_no} does not belong to {$product->name}."]);
        }
    }

    /**
     * Re-read the batch under a row lock so concurrent tills queue up
     * instead of both spending the same remaining quantity.
     */
    private function lockUsableBatch(Batch $batch, Product $product): Batch
    {
        $locked = Batch::query()->whereKey($batch->id)->lockForUpdate()->firstOrFail();

        $this->assertBatchIssuable($locked, $product);

        return $locked;
    }

    /**
     * Fail the sale before any row is written when the chosen batch's
     * stock level cannot carry the line, with the usual message.
     */
    private function assertBatchLevelCovers(Sale $sale, Warehouse $warehouse, Batch $batch, string $quantity, Product $product): void
    {
        $available = $this->availableQuantity($this->lockStockLevels($sale, $warehouse, $product, $batch));

        if (bccomp($available, $quantity, 3) === -1) {
            throw ValidationException::withMessages(['items' => "Insufficient stock. Available: {$available}, requested: {$quantity} for {$product->name}."]);
        }
    }

    /**
     * True when the till sells this line by its own warehouse stock and
     * batches, not by a batch of that product.
     */
    private function tracksBatchStock(Sale $sale, Warehouse $warehouse, Product $product): bool
    {
        return (bool) ($product->track_batch ?? false)
            && Batch::query()
                ->where('company_id', $sale->company_id)
                ->where('warehouse_id', $warehouse->id)
                ->where('product_id', $product->id)
                ->exists();
    }

    /**
     * Level key of a warehouse-stock stock level for a product. A line
     * that does not sell by batch may still be stored under a batch
     * (received as batch stock, sold as plain units); the untracked key
     * or the product's earliest open batch covers those rows.
     */
    private function stockLevelKey(Sale $sale, Warehouse $warehouse, Product $product): ?int
    {
        if ($this->tracksBatchStock($sale, $warehouse, $product)) {
            return null;
        }

        $hasUntracked = StockLevel::query()
            ->where('company_id', $sale->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $product->id)
            ->whereNull('batch_id')
            ->exists();

        if ($hasUntracked) {
            return null;
        }

        return Batch::query()
            ->where('company_id', $sale->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $product->id)
            ->whereNotIn('status', ['expired', 'written_off'])
            ->where('qc_status', '!=', 'failed')
            ->orderByRaw('expiry_date IS NULL, expiry_date ASC')
            ->orderBy('id')
            ->value('id');
    }

    /**
     * Stock-level rows that back a checkout line in the till's warehouse,
     * locked for the transaction. A batch allocation reads the level of
     * that batch; any other line reads the product's warehouse-stock
     * levels (the untracked row plus, when none exists, the earliest
     * open batch row so batch-received goods remain sellable).
     *
     * @return Collection<int, StockLevel>
     */
    private function lockStockLevels(Sale $sale, Warehouse $warehouse, Product $product, ?Batch $batch): Collection
    {
        return StockLevel::query()
            ->where('company_id', $sale->company_id)
            ->where('warehouse_id', $warehouse->id)
            ->where('product_id', $product->id)
            ->when(
                $batch !== null,
                fn ($q) => $q->where('batch_id', $batch->id),
                function ($q) use ($sale, $warehouse, $product): void {
                    $fallback = $this->stockLevelKey($sale, $warehouse, $product);

                    $q->where(function ($inner) use ($fallback): void {
                        $inner->whereNull('batch_id');

                        if ($fallback !== null) {
                            $inner->orWhere('batch_id', $fallback);
                        }
                    });
                }
            )
            ->orderBy('batch_id')
            ->orderBy('id')
            ->lockForUpdate()
            ->get();
    }

    /**
     * Read-only twin of lockStockLevels(), used for failure messages.
     *
     * @return Collection<int, StockLevel>
     */
    private function untrackedStockLevels(Sale $sale, Warehouse $warehouse, Product $product): Collection
    {
        return $this->lockStockLevels($sale, $warehouse, $product, null);
    }

    /** @param Collection<int, StockLevel> $levels */
    private function availableQuantity(Collection $levels): string
    {
        return $levels->reduce(
            fn (string $carry, StockLevel $level) => bcadd($carry, bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3), 3),
            '0'
        );
    }

    private function resolveUnit(int $companyId, Product $product, mixed $unitId, int $index): int
    {
        if ($unitId === null || $unitId === '') {
            return (int) $product->unit_id;
        }

        $unit = Unit::query()->where('company_id', $companyId)->whereKey((int) $unitId)->where('is_active', true)->first();

        if ($unit === null) {
            throw ValidationException::withMessages(["items.{$index}.unit_id" => 'One of the selected units is not available for this company.']);
        }

        return $unit->id;
    }

    private function resolveBatchChoice(array $context, Product $product, mixed $batchId, int $index): ?int
    {
        if ($batchId === null || $batchId === '') {
            return null;
        }

        $batch = Batch::query()
            ->where('company_id', $context['company_id'])
            ->where('warehouse_id', $context['warehouse_id'])
            ->whereKey((int) $batchId)
            ->first();

        if ($batch === null || (int) $batch->product_id !== (int) $product->id) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch does not belong to {$product->name}."]);
        }

        $this->assertBatchIssuable($batch, $product);

        return $batch->id;
    }

    private function resolveCustomer(User $actor, mixed $customerId, int $companyId): ?Customer
    {
        if ($customerId === null || $customerId === '') {
            return null;
        }

        $customer = Customer::query()
            ->where('company_id', $companyId)
            ->whereKey((int) $customerId)
            ->first();

        abort_unless($customer !== null, 422, 'The selected customer is not available for this company.');

        if (! $customer->is_active) {
            throw ValidationException::withMessages(['customer_id' => 'The selected customer is inactive.']);
        }

        return $customer;
    }

    /** @param  array{company_id:int, branch_id:int, warehouse_id:int, register_session_id:?int}  $context */
    private function ensureSession(User $actor, array $context): int
    {
        $existing = CashRegisterSession::query()
            ->where('company_id', $context['company_id'])
            ->where('branch_id', $context['branch_id'])
            ->where('opened_by', $actor->id)
            ->where('status', 'open')
            ->orderByDesc('id')
            ->value('id');

        if (is_numeric($existing)) {
            return (int) $existing;
        }

        $registerId = CashRegister::query()
            ->where('company_id', $context['company_id'])
            ->where('branch_id', $context['branch_id'])
            ->where('is_active', true)
            ->orderBy('id')
            ->value('id');

        if (! is_numeric($registerId)) {
            $branch = Branch::query()->whereKey($context['branch_id'])->first();
            $registerId = CashRegister::query()->create([
                'company_id' => $context['company_id'],
                'branch_id' => $context['branch_id'],
                'name' => 'POS Counter'.($branch !== null ? " — {$branch->name}" : ''),
                'code' => 'POS-'.$context['branch_id'].'-'.Str::upper(Str::random(4)),
                'is_active' => true,
            ])->id;
        }

        $session = CashRegisterSession::query()->create([
            'company_id' => $context['company_id'],
            'branch_id' => $context['branch_id'],
            'register_id' => $registerId,
            'opened_by' => $actor->id,
            'opened_at' => now(),
            'opening_cash' => '0.00',
            'status' => 'open',
        ]);

        return $session->id;
    }

    private function idempotencyCacheKey(int $companyId, int $userId, string $key): string
    {
        return "pos:idempotency:{$companyId}:{$userId}:".md5($key);
    }
}
