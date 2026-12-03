<?php

namespace App\Http\Controllers;

use App\Http\Requests\Pos\HoldPosSaleRequest;
use App\Http\Requests\Pos\QuotePosSaleRequest;
use App\Http\Requests\Pos\StorePosSaleRequest;
use App\Models\Batch;
use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\PaymentAllocation;
use App\Models\Product;
use App\Models\Sale;
use App\Models\StockLevel;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\CustomerService;
use App\Services\PosService;
use App\Support\AuditLogger;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class PosController extends Controller
{
    public function __construct(private readonly PosService $pos, private readonly CustomerService $customers) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $requestedCompanyId = $request->integer('company_id') ?: null;
        $ready = $this->pos->readiness($user, $request->integer('branch_id') ?: null, $request->integer('warehouse_id') ?: null, $requestedCompanyId);

        if ($ready['status'] === 'forbidden') {
            abort(403, 'You do not have access to this branch.');
        }

        if ($ready['status'] !== 'ready') {
            return $this->setupResponse($ready);
        }

        $context = $ready;
        $companyId = $context['company_id'];

        return Inertia::render('pos/index', [
            'context' => [
                'company' => ['id' => $companyId, 'name' => Company::query()->whereKey($companyId)->value('name')],
                'branch' => Branch::query()->whereKey($context['branch_id'])->first(['id', 'name']),
                'warehouse' => Warehouse::query()->whereKey($context['warehouse_id'])->first(['id', 'name']),
                'register' => $this->registerName($context),
                'cashier' => ['id' => $user->id, 'name' => $user->name],
                'branch_id' => $context['branch_id'],
                'warehouse_id' => $context['warehouse_id'],
            ],
            'setup' => null,
            'branchOptions' => $this->branchOptions($user, $companyId),
            'warehouseOptions' => $this->warehouseOptions($user, $companyId, $context['branch_id']),
            'registerOptions' => $this->registerOptions($user, $companyId, $context['branch_id']),
            'categoryOptions' => $this->categoryOptions($user, $companyId),
            'paymentMethods' => PosService::PAYMENT_METHODS,
            'permissions' => [
                'canDiscount' => $user->can('discount', Sale::class),
                'canChangePrice' => $user->can('changePrice', Sale::class),
                'canCreateDue' => $user->can('createDue', Sale::class),
                'canHold' => $user->can('hold', Sale::class),
                'canCancel' => $user->hasPermission('pos.cancel_sale') || $user->isPlatform(),
            ],
        ]);
    }

    /**
     * The till opens straight away for almost every account — the only
     * remaining blocker is a platform-level actor whose account is not
     * linked to any company (or picked an inactive one). Company users
     * always carry their company id, so they never see this screen.
     *
     * @param  array{status:string, company_id:?int, branch_id:?int}  $ready
     */
    private function setupResponse(array $ready): Response
    {
        $companyName = $ready['company_id'] !== null
            ? Company::query()->whereKey($ready['company_id'])->value('name')
            : null;

        return Inertia::render('pos/index', [
            'context' => null,
            'setup' => [
                'status' => $ready['status'],
                'company_id' => $ready['company_id'],
                'branch_id' => $ready['branch_id'] ?? null,
                'company_name' => $companyName,
            ],
            'branchOptions' => [],
            'warehouseOptions' => [],
            'registerOptions' => [],
            'categoryOptions' => [],
            'paymentMethods' => PosService::PAYMENT_METHODS,
            'permissions' => [
                'canDiscount' => false,
                'canChangePrice' => false,
                'canCreateDue' => false,
                'canHold' => false,
                'canCancel' => false,
            ],
        ]);
    }

    /**
     * Product lookup for the POS workspace.
     *
     * Serves two UI surfaces with one endpoint (logic unchanged, only the
     * presentation differs):
     * - the left invoice search dropdown (q >= 1 char, debounced), and
     * - the right product grid (empty q = latest active products, optional
     *   category_id + q filter as the cashier types in "Filter items").
     */
    public function search(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $q = trim((string) $request->query('q', ''));
        $categoryId = $request->integer('category_id') ?: null;

        $context = $this->pos->resolveContext($user, $request->integer('branch_id') ?: null, $request->integer('warehouse_id') ?: null, $request->integer('company_id') ?: null);

        $products = Product::query()
            ->with(['unit:id,name,short_code,decimal_places', 'brand:id,name', 'manufacturer:id,name', 'category:id,name', 'barcodes:product_id,code,is_primary', 'variants:id,product_id,name,sku_suffix,selling_price,is_active', 'taxes:id,rate,type'])
            ->where('products.company_id', $context['company_id'])
            ->where('products.is_active', true)
            ->when($categoryId !== null, fn ($query) => $query->where('products.category_id', $categoryId))
            ->when($q !== '', function ($query) use ($q): void {
                $query->where(function ($qq) use ($q): void {
                    $qq->where('products.name', 'like', "%{$q}%")
                        ->orWhere('products.code', 'like', "%{$q}%")
                        ->orWhere('products.sku', 'like', "%{$q}%")
                        ->orWhereHas('barcodes', fn ($b) => $b->where('code', $q)->orWhere('code', 'like', "%{$q}%"))
                        ->orWhereHas('brand', fn ($b) => $b->where('name', 'like', "%{$q}%"))
                        ->orWhereHas('manufacturer', fn ($b) => $b->where('name', 'like', "%{$q}%"))
                        ->orWhereHas('category', fn ($c) => $c->where('name', 'like', "%{$q}%"))
                        ->orWhereHas('variants', fn ($v) => $v->where('name', 'like', "%{$q}%")->orWhere('sku_suffix', 'like', "%{$q}%"));
                });
            })
            ->orderBy('products.name')
            ->limit(48)
            ->get()
            ->map(fn (Product $product) => $this->presentProduct($product, $context))
            ->all();

        return response()->json(['data' => $products]);
    }

    /** Category options for the right-side product grid filter. */
    public function categories(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $companyId = $this->pos->companyContextId($user, $request->integer('company_id') ?: null);

        return response()->json(['data' => $companyId !== null ? $this->categoryOptions($user, $companyId) : []]);
    }

    /** Exact barcode lookup — scanner-friendly, keeps focus on input. */
    public function barcode(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $code = trim((string) $request->query('code', ''));
        abort_unless($code !== '', 422, 'A barcode is required.');

        $context = $this->pos->resolveContext($user, $request->integer('branch_id') ?: null, $request->integer('warehouse_id') ?: null, $request->integer('company_id') ?: null);

        $product = Product::query()
            ->with(['unit:id,name,short_code,decimal_places', 'brand:id,name', 'category:id,name', 'barcodes:product_id,code,is_primary', 'variants:id,product_id,name,sku_suffix,selling_price,is_active', 'taxes:id,rate,type'])
            ->where('products.company_id', $context['company_id'])
            ->where('products.is_active', true)
            ->where(function ($query) use ($code): void {
                $query->where('products.code', $code)
                    ->orWhere('products.sku', $code)
                    ->orWhereHas('barcodes', fn ($b) => $b->where('code', $code)->where('is_active', true));
            })
            ->first();

        if ($product === null) {
            return response()->json(['message' => 'No product found for this barcode.'], 404);
        }

        $presented = $this->presentProduct($product, $context);

        if ((float) $presented['available'] <= 0) {
            return response()->json(['message' => "Product {$product->name} is out of stock.", 'data' => $presented], 422);
        }

        return response()->json(['data' => $presented]);
    }

    /** FEFO batch options for batch-tracked products. */
    public function batches(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $context = $this->pos->resolveContext($user, $request->integer('branch_id') ?: null, $request->integer('warehouse_id') ?: null, $request->integer('company_id') ?: null);

        $product = Product::query()
            ->where('company_id', $context['company_id'])
            ->whereKey((int) $request->query('product_id', 0))
            ->firstOrFail();

        $batches = Batch::query()
            ->where('company_id', $context['company_id'])
            ->where('warehouse_id', $context['warehouse_id'])
            ->where('product_id', $product->id)
            ->where('remaining_qty', '>', 0)
            ->whereNotIn('status', ['expired', 'written_off', 'exhausted'])
            ->where('qc_status', '!=', 'failed')
            ->orderByRaw('expiry_date IS NULL, expiry_date ASC')
            ->limit(20)
            ->get(['id', 'batch_no', 'expiry_date', 'remaining_qty', 'unit_cost'])
            ->map(fn (Batch $b) => [
                'id' => $b->id,
                'batch_no' => $b->batch_no,
                'expiry_date' => $b->expiry_date?->toDateString(),
                'remaining_qty' => $b->remaining_qty,
                'unit_cost' => $b->unit_cost,
            ])
            ->all();

        return response()->json(['data' => $batches]);
    }

    public function customers(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $q = trim((string) $request->query('q', ''));
        $companyId = $this->pos->companyContextId($user, $request->integer('company_id') ?: null);
        abort_unless($companyId !== null, 422, 'A company context is required.');

        $customers = Customer::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->when($q !== '', fn ($query) => $query->where(fn ($qq) => $qq->where('name', 'like', "%{$q}%")->orWhere('phone', 'like', "%{$q}%")))
            ->orderBy('name')
            ->limit(15)
            ->get(['id', 'name', 'phone', 'current_balance', 'credit_limit', 'group_id'])
            ->map(fn (Customer $c) => [
                'id' => $c->id,
                'name' => $c->name,
                'phone' => $c->phone,
                'current_balance' => $c->current_balance,
                'credit_limit' => $c->credit_limit,
            ])
            ->all();

        return response()->json(['data' => $customers]);
    }

    /**
     * Quick-add a customer without leaving the POS screen.
     *
     * Scoped to the cashier's company; authorized by pos.create so
     * front-line operators can register walk-in customers at the till.
     */
    public function storeCustomer(Request $request): JsonResponse
    {
        Gate::authorize('create', Sale::class);

        $user = $request->user();
        $companyId = $this->pos->companyContextId($user, $request->integer('company_id') ?: null);
        abort_unless($companyId !== null, 422, 'A company context is required.');

        $validated = $request->validate([
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'phone' => ['nullable', 'string', 'min:6', 'max:50'],
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($q) => $q->where('company_id', $companyId))],
            'credit_limit' => ['nullable', 'numeric', 'gte:0'],
        ]);

        $context = $this->pos->resolveContext($user, $validated['branch_id'] ?? null, $request->integer('warehouse_id') ?: null, $request->integer('company_id') ?: null);

        $customer = $this->customers->create($user, [
            'branch_id' => $context['branch_id'],
            'name' => trim($validated['name']),
            'phone' => isset($validated['phone']) ? trim($validated['phone']) : null,
            'credit_limit' => $validated['credit_limit'] ?? null,
        ]);

        return response()->json(['data' => [
            'id' => $customer->id,
            'name' => $customer->name,
            'phone' => $customer->phone,
            'current_balance' => $customer->current_balance,
            'credit_limit' => $customer->credit_limit,
        ]], 201);
    }

    public function checkout(StorePosSaleRequest $request): JsonResponse
    {
        $sale = $this->pos->checkout($request->user(), $request->validated());

        return response()->json(['data' => $this->presentSale($sale)], 201);
    }

    /**
     * Tax-inclusive price preview for the till (no persistence, no stock
     * movement). The payment screen MUST use these totals — never the
     * till's local arithmetic — so VAT-exclusive products collect correctly.
     */
    public function quote(QuotePosSaleRequest $request): JsonResponse
    {
        return response()->json(['data' => $this->pos->quote($request->user(), $request->validated())]);
    }

    public function hold(HoldPosSaleRequest $request): JsonResponse
    {
        $sale = $this->pos->hold($request->user(), $request->validated());

        return response()->json(['data' => ['id' => $sale->id, 'sale_no' => $sale->sale_no, 'total' => $sale->total]], 201);
    }

    public function held(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $context = $this->pos->resolveContext($user, $request->integer('branch_id') ?: null, $request->integer('warehouse_id') ?: null, $request->integer('company_id') ?: null);

        $sales = Sale::query()
            ->with(['customer:id,name,phone', 'heldBy:id,name'])
            ->where('company_id', $context['company_id'])
            ->where('branch_id', $context['branch_id'])
            ->where('status', 'hold')
            ->orderByDesc('id')
            ->limit(50)
            ->get()
            ->map(fn (Sale $s) => [
                'id' => $s->id,
                'sale_no' => $s->sale_no,
                'customer' => $s->customer?->only(['id', 'name', 'phone']),
                'total' => $s->total,
                'items_count' => $s->total_items_count,
                'held_at' => $s->held_at,
                'held_by' => $s->heldBy?->name,
                'hold_reason' => $s->hold_reason,
            ])
            ->all();

        return response()->json(['data' => $sales]);
    }

    public function resume(Request $request, Sale $sale): JsonResponse
    {
        Gate::authorize('view', $sale);
        $this->ensureScoped($request, $sale);
        abort_unless($sale->status === 'hold', 422, 'Only held sales can be resumed.');

        $sale->load(['items.product:id,name,code,sku,price,discount_price,unit_id,track_batch,tax_inclusive,max_discount_percent', 'items.unit:id,name,short_code', 'items.batch:id,batch_no,expiry_date,remaining_qty', 'items.variant:id,name,sku_suffix,selling_price', 'customer:id,name,phone,current_balance,credit_limit']);

        return response()->json(['data' => $sale]);
    }

    public function voidHold(Request $request, Sale $sale): JsonResponse
    {
        Gate::authorize('cancel', $sale);
        $this->ensureScoped($request, $sale);
        abort_unless($sale->status === 'hold', 422, 'Only held sales can be voided.');

        $sale->status = 'cancelled';
        $sale->save();
        $sale->items()->delete();

        AuditLogger::record($request->user(), 'POS Held Sale Voided', 'sale', $sale->id, $sale->company_id, $sale->branch_id, ['status' => 'hold'], ['status' => 'cancelled']);

        return response()->json(['message' => 'Held sale cancelled.']);
    }

    public function recent(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $context = $this->pos->resolveContext($user, $request->integer('branch_id') ?: null, $request->integer('warehouse_id') ?: null, $request->integer('company_id') ?: null);

        $sales = Sale::query()
            ->with(['customer:id,name'])
            ->where('company_id', $context['company_id'])
            ->where('branch_id', $context['branch_id'])
            ->where('status', 'completed')
            ->orderByDesc('id')
            ->limit(20)
            ->get(['id', 'sale_no', 'total', 'paid_amount', 'due_amount', 'change_amount', 'payment_status', 'customer_id', 'cashier_id', 'created_at'])
            ->map(fn (Sale $s) => [
                'id' => $s->id,
                'sale_no' => $s->sale_no,
                'customer' => $s->customer?->name ?? 'Walk-in',
                'total' => $s->total,
                'paid' => $s->paid_amount,
                'due' => $s->due_amount,
                'change' => $s->change_amount,
                'payment_status' => $s->payment_status,
                'created_at' => $s->created_at,
            ])
            ->all();

        return response()->json(['data' => $sales]);
    }

    public function receipt(Request $request, Sale $sale): JsonResponse
    {
        Gate::authorize('view', $sale);
        $this->ensureScoped($request, $sale);

        return response()->json(['data' => $this->presentSale($sale->load(['items.product:id,name,code,sku', 'items.unit:id,name,short_code', 'items.batch:id,batch_no,expiry_date', 'customer:id,name,phone,current_balance', 'branch:id,name,address,phone', 'warehouse:id,name', 'cashier:id,name', 'company:id,name']))]);
    }

    /** @param  array{company_id:int, branch_id:int, warehouse_id:int, register_session_id:?int}  $context @return array<string, mixed> */
    private function presentProduct(Product $product, array $context): array
    {
        $available = StockLevel::query()
            ->where('company_id', $context['company_id'])
            ->where('warehouse_id', $context['warehouse_id'])
            ->where('product_id', $product->id)
            ->get(['quantity', 'reserved_quantity'])
            ->reduce(fn (string $carry, StockLevel $l) => bcadd($carry, bcsub((string) ($l->quantity ?? 0), (string) ($l->reserved_quantity ?? 0), 3), 3), '0');

        $price = $this->pos->resolveUnitPrice($product, (int) $context['branch_id']);
        $wholesale = $this->pos->resolveUnitPrice($product, (int) $context['branch_id'], null, 'wholesale');

        return [
            'id' => $product->id,
            'name' => $product->name,
            'code' => $product->code,
            'sku' => $product->sku,
            'image' => $product->image,
            'unit' => $product->unit?->only(['id', 'name', 'short_code', 'decimal_places']),
            'unit_id' => $product->unit_id,
            'brand' => $product->brand?->name,
            'manufacturer' => $product->manufacturer?->name,
            'category' => $product->category?->name,
            'category_id' => $product->category_id,
            'barcodes' => $product->barcodes->pluck('code')->all(),
            'variants' => $product->variants->where('is_active', true)->values()->map(fn ($v) => ['id' => $v->id, 'name' => $v->name, 'sku_suffix' => $v->sku_suffix, 'selling_price' => $v->selling_price])->all(),
            'track_batch' => (bool) $product->track_batch,
            'has_expiry' => (bool) $product->has_expiry,
            'tax_inclusive' => (bool) $product->tax_inclusive,
            'default_tax_rate' => $this->pos->productTaxRate($product),
            'max_discount_percent' => $product->max_discount_percent,
            'price' => $price,
            'wholesale_price' => $wholesale,
            'regular_price' => $product->price,
            'regular_wholesale_price' => $product->wholesale_price,
            'available' => $available,
        ];
    }

    /** @return array<string, mixed> */
    private function presentSale(Sale $sale): array
    {
        $sale->loadMissing(['items.product:id,name,code,sku', 'items.unit:id,name,short_code', 'items.batch:id,batch_no,expiry_date', 'items.variant:id,name', 'customer:id,name,phone,current_balance,credit_limit', 'branch:id,name,address,phone,tax_registration_number', 'warehouse:id,name', 'cashier:id,name', 'company:id,name,legal_name,vat_number,phone,phone_2,address,logo']);

        $payments = PaymentAllocation::query()
            ->with(['payment:id,payment_method,amount,wallet_provider'])
            ->where('allocatable_type', Sale::class)
            ->where('allocatable_id', $sale->id)
            ->orderBy('id')
            ->get()
            ->map(fn (PaymentAllocation $a) => [
                'method' => $a->payment?->payment_method ?? 'cash',
                'label' => $this->paymentLabel($a->payment?->payment_method ?? 'cash', $a->payment?->wallet_provider),
                'amount' => $a->amount,
            ])
            ->all();

        return [
            'id' => $sale->id,
            'sale_no' => $sale->sale_no,
            'sale_date' => $sale->sale_date,
            'status' => $sale->status,
            'payment_status' => $sale->payment_status,
            'subtotal' => $sale->subtotal,
            'total_discount' => $sale->total_discount,
            'total_tax' => $sale->total_tax,
            'total' => $sale->total,
            'paid' => $sale->paid_amount,
            'due' => $sale->due_amount,
            'change' => $sale->change_amount,
            'customer' => $sale->customer,
            'branch' => $sale->branch,
            'warehouse' => $sale->warehouse,
            'cashier' => $sale->cashier?->only(['id', 'name']),
            'company' => $sale->company,
            'payments' => $payments,
            'created_at' => $sale->created_at,
            'items' => $sale->items->map(fn ($i) => [
                'id' => $i->id,
                'product' => $i->product?->only(['id', 'name', 'code', 'sku']),
                'variant' => $i->variant?->only(['id', 'name']),
                'unit' => $i->unit?->only(['id', 'name', 'short_code']),
                'batch' => $i->batch?->only(['id', 'batch_no', 'expiry_date']),
                'quantity' => $i->quantity,
                'unit_price' => $i->unit_price,
                'discount' => $i->discount,
                'tax_rate' => $i->tax_rate,
                'tax_amount' => $i->tax_amount,
                'line_total' => $i->line_total,
            ])->all(),
        ];
    }

    /** Display label for a payment method on receipts. */
    private function paymentLabel(string $method, ?string $walletProvider): string
    {
        return match ($method) {
            'cash' => 'Cash',
            'card' => 'Card',
            'mobile' => $walletProvider ? "MFS ({$walletProvider})" : 'MFS',
            'bank' => 'Bank',
            'gift_card' => 'Gift Card',
            'store_credit' => 'Store Credit',
            default => ucfirst(str_replace('_', ' ', $method)),
        };
    }

    /** @return array<int, array{id:int, name:string}> */
    private function branchOptions(User $user, ?int $companyId): array
    {
        return Branch::query()
            ->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId))
            ->when($user->branch_id !== null && ! $user->hasPermission('company.access_all_branches'), fn ($q) => $q->whereKey($user->branch_id))
            ->where('is_active', true)
            ->orderByDesc('is_main')
            ->orderBy('name')
            ->limit(100)
            ->get(['id', 'name'])
            ->map(fn (Branch $b) => ['id' => $b->id, 'name' => $b->name])
            ->all();
    }

    /** @return array<int, array{id:int, name:string}> */
    /** Company-level warehouses (branch_id NULL) are sellable everywhere in the company. */
    private function warehouseOptions(User $user, ?int $companyId, int $branchId): array
    {
        return Warehouse::query()
            ->when($companyId !== null, fn ($q) => $q->where('warehouses.company_id', $companyId))
            ->where(fn ($q) => $q->where('warehouses.branch_id', $branchId)->orWhereNull('warehouses.branch_id'))
            ->where('warehouses.is_active', true)
            ->orderByDesc('warehouses.is_default')
            ->orderBy('warehouses.name')
            ->limit(100)
            ->get(['warehouses.id', 'warehouses.name'])
            ->map(fn (Warehouse $w) => ['id' => $w->id, 'name' => $w->name])
            ->all();
    }

    /** Active register serving this POS session (open session's register, else branch default). */
    private function registerName(array $context): ?string
    {
        $sessionRegister = CashRegisterSession::query()
            ->where('company_id', $context['company_id'])
            ->where('branch_id', $context['branch_id'])
            ->where('status', 'open')
            ->orderByDesc('id')
            ->value('register_id');

        $register = CashRegister::query()
            ->when(is_numeric($sessionRegister), fn ($q) => $q->whereKey((int) $sessionRegister), fn ($q) => $q->where('branch_id', $context['branch_id'])->orderBy('id'))
            ->when($context['company_id'] !== null, fn ($q) => $q->where('company_id', $context['company_id']))
            ->where('is_active', true)
            ->first(['id', 'name']);

        return $register?->name;
    }

    /** @return array<int, array{id:int, name:string}> */
    private function categoryOptions(User $user, ?int $companyId): array
    {
        return Category::query()
            ->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Category $c) => ['id' => $c->id, 'name' => $c->name])
            ->all();
    }

    /** @return array<int, array{id:int, name:string}> */
    private function registerOptions(User $user, ?int $companyId, int $branchId): array
    {
        return CashRegister::query()
            ->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId))
            ->where('branch_id', $branchId)
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(50)
            ->get(['id', 'name'])
            ->map(fn (CashRegister $r) => ['id' => $r->id, 'name' => $r->name])
            ->all();
    }

    private function ensureScoped(Request $request, Sale $sale): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $sale->company_id, 404);
    }
}
