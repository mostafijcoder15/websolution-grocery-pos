<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\Product;
use App\Models\Quotation;
use App\Models\QuotationItem;
use App\Models\Sale;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

/**
 * Quotations: draft → sent → accepted → converted, with rejected / expired /
 * cancelled side paths. All edges are controlled — arbitrary transitions
 * are rejected.
 *
 * A quotation never touches inventory, payments, dues or ledger. Conversion
 * maps quotation lines to a POS checkout payload so PosService re-resolves
 * prices, taxes, discounts, stock and payments under the current business
 * rules, then links via converted_sale_id (duplicate conversion rejected).
 *
 * Historical accuracy: quoted prices, names, SKUs and units are snapshotted
 * onto quotation items, so later master-data changes never rewrite history.
 */
class QuotationService
{
    private const TRANSITIONS = [
        'draft' => ['sent', 'cancelled'],
        'sent' => ['accepted', 'rejected', 'expired', 'cancelled'],
        'accepted' => ['converted', 'expired', 'cancelled'],
        'rejected' => [],
        'expired' => [],
        'converted' => [],
        'cancelled' => [],
    ];

    public function __construct(private readonly PosService $posService) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Quotation
    {
        return DB::transaction(function () use ($actor, $attributes): Quotation {
            $scope = $this->resolveScope($actor, $attributes);
            $customer = $this->resolveCustomer($scope['company_id'], $attributes['customer_id'] ?? null);

            $quotation = new Quotation;
            $quotation->company_id = $scope['company_id'];
            $quotation->branch_id = $scope['branch_id'];
            $quotation->warehouse_id = $this->resolveWarehouse($scope['company_id'], $scope['branch_id'], $attributes['warehouse_id'] ?? null)?->id;
            $quotation->customer_id = $customer?->id;
            $quotation->quote_no = 'QT-TMP-'.uniqid();
            $quotation->quote_date = $attributes['quote_date'] ?? today()->toDateString();
            $quotation->valid_until = $attributes['valid_until'] ?? null;
            $quotation->currency_code = $attributes['currency_code'] ?? 'USD';
            $quotation->currency_rate = $attributes['currency_rate'] ?? 1;
            $quotation->status = 'draft';
            $quotation->subtotal = '0.00';
            $quotation->discount = '0.00';
            $quotation->tax = '0.00';
            $quotation->other_charges = $attributes['other_charges'] ?? '0.00';
            $quotation->total = '0.00';
            $quotation->reference = isset($attributes['reference']) && is_string($attributes['reference']) ? mb_substr(trim($attributes['reference']), 0, 255) : null;
            $quotation->note = isset($attributes['note']) && is_string($attributes['note']) ? mb_substr(trim($attributes['note']), 0, 2000) : null;
            $quotation->terms = isset($attributes['terms']) && is_string($attributes['terms']) ? mb_substr(trim($attributes['terms']), 0, 5000) : null;
            $quotation->created_by = $actor->id;
            $quotation->save();

            $quotation->quote_no = 'QT-'.date('Y').'-'.str_pad((string) $quotation->id, 6, '0', STR_PAD_LEFT);
            $quotation->save();

            $this->syncItems($actor, $quotation, $attributes['items'] ?? []);
            $this->recalculate($quotation->refresh());

            AuditLogger::record($actor, 'Quotation Created', 'quotation', $quotation->id, $scope['company_id'], $scope['branch_id'], [], ['quote_no' => $quotation->quote_no, 'total' => (string) $quotation->total]);

            return $quotation->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Quotation $quotation, array $attributes): Quotation
    {
        return DB::transaction(function () use ($actor, $quotation, $attributes): Quotation {
            $locked = Quotation::query()->whereKey($quotation->id)->lockForUpdate()->firstOrFail();

            abort_unless(in_array($locked->status, ['draft', 'sent'], true), 422, 'Only draft or sent quotations can be edited.');

            $old = $locked->toArray();

            if (array_key_exists('customer_id', $attributes)) {
                $locked->customer_id = $this->resolveCustomer($locked->company_id, $attributes['customer_id'])?->id;
            }

            if (array_key_exists('warehouse_id', $attributes)) {
                $locked->warehouse_id = $this->resolveWarehouse($locked->company_id, $locked->branch_id, $attributes['warehouse_id'])?->id;
            }

            foreach (['quote_date', 'valid_until', 'reference', 'note', 'terms', 'other_charges'] as $field) {
                if (array_key_exists($field, $attributes)) {
                    $locked->{$field} = $attributes[$field];
                }
            }

            $locked->save();

            if (array_key_exists('items', $attributes)) {
                $locked->items()->delete();
                $this->syncItems($actor, $locked->refresh(), $attributes['items'] ?? []);
            }

            $this->recalculate($locked->refresh());

            AuditLogger::record($actor, 'Quotation Updated', 'quotation', $locked->id, $locked->company_id, $locked->branch_id, $old, $locked->fresh()?->only('customer_id', 'quote_date', 'valid_until', 'total') ?? []);

            return $locked->refresh();
        });
    }

    /**
     * Duplicate into a fresh draft: new number, fresh dates, same customer /
     * items / notes / terms. Conversion and payment history are never
     * copied; price snapshots refresh product names but keep quoted prices.
     */
    public function duplicate(User $actor, Quotation $quotation): Quotation
    {
        return DB::transaction(function () use ($actor, $quotation): Quotation {
            $source = Quotation::query()->with('items')->whereKey($quotation->id)->firstOrFail();

            abort_unless($source->trashed() === false, 422, 'Deleted quotations cannot be duplicated.');

            $duration = $source->quote_date !== null && $source->valid_until !== null
                ? $source->quote_date->diffInDays($source->valid_until)
                : null;

            $copy = $this->create($actor, [
                'branch_id' => $source->branch_id,
                'warehouse_id' => $source->warehouse_id,
                'customer_id' => $source->customer_id,
                'quote_date' => today()->toDateString(),
                'valid_until' => $duration !== null ? today()->addDays($duration)->toDateString() : null,
                'reference' => $source->reference,
                'note' => $source->note,
                'terms' => $source->terms,
                'other_charges' => (string) ($source->other_charges ?? 0),
                'items' => $source->items->map(fn (QuotationItem $item): array => [
                    'product_id' => $item->product_id,
                    'variant_id' => $item->variant_id,
                    'unit_id' => $item->unit_id,
                    'quantity' => (string) $item->quantity,
                    'unit_price' => (string) $item->unit_price,
                    'discount' => (string) ($item->discount ?? 0),
                    'discount_type' => $item->discount_type,
                    'tax_rate' => (string) ($item->tax_rate ?? 0),
                ])->all(),
            ]);

            AuditLogger::record($actor, 'Quotation Duplicated', 'quotation', $copy->id, $copy->company_id, $copy->branch_id, ['source_id' => $source->id, 'source_no' => $source->quote_no], ['quote_no' => $copy->quote_no]);

            return $copy;
        });
    }

    /**
     * Renew an expired quotation: extend validity and return it to 'sent'
     * so it can be accepted and converted again. History is preserved —
     * the same quotation number continues.
     */
    public function renew(User $actor, Quotation $quotation, string $validUntil): Quotation
    {
        return DB::transaction(function () use ($actor, $quotation, $validUntil): Quotation {
            $locked = Quotation::query()->whereKey($quotation->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'expired', 422, 'Only expired quotations can be renewed.');
            abort_unless($locked->converted_sale_id === null, 422, 'Converted quotations cannot be renewed.');

            $old = $locked->only('status', 'valid_until');
            $locked->valid_until = $validUntil;
            $locked->status = 'sent';
            $locked->save();

            AuditLogger::record($actor, 'Quotation Renewed', 'quotation', $locked->id, $locked->company_id, $locked->branch_id, $old, ['status' => 'sent', 'valid_until' => $validUntil]);

            return $locked->refresh();
        });
    }

    public function transition(User $actor, Quotation $quotation, string $to): Quotation
    {
        return DB::transaction(function () use ($actor, $quotation, $to): Quotation {
            $locked = Quotation::query()->whereKey($quotation->id)->lockForUpdate()->firstOrFail();
            $allowed = self::TRANSITIONS[$locked->status] ?? [];

            abort_unless(in_array($to, $allowed, true), 422, "Quotation cannot move from {$locked->status} to {$to}.");

            $from = $locked->status;
            $locked->status = $to;
            $locked->save();

            AuditLogger::record($actor, 'Quotation Status Changed', 'quotation', $locked->id, $locked->company_id, $locked->branch_id, ['status' => $from], ['status' => $to]);

            return $locked->refresh();
        });
    }

    /**
     * Mark past-due sent/accepted quotations as expired. Called on listing
     * and detail views plus the scheduled command, so no manual DB update
     * is ever needed to identify expired quotations.
     */
    public function syncExpired(?int $companyId = null, int $limit = 500): int
    {
        return Quotation::query()
            ->whereIn('status', ['sent', 'accepted'])
            ->whereNotNull('valid_until')
            ->whereDate('valid_until', '<', today()->toDateString())
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->orderBy('id')
            ->limit($limit)
            ->update(['status' => 'expired']);
    }

    /**
     * Convert an accepted (or still-valid draft/sent) quotation into a real
     * POS sale. Pricing, tax, discount limits, credit limits, stock and
     * payments are all re-validated by PosService::checkout — the quotation
     * only supplies product/quantity suggestions.
     *
     * @param  array<string, mixed>  $attributes  branch_id?, warehouse_id?, payments, tendered?, note?, idempotency_key?
     */
    public function convert(User $actor, Quotation $quotation, array $attributes): Sale
    {
        // Expiry is evaluated outside the conversion transaction: marking a
        // quote expired must persist even though conversion itself aborts.
        $fresh = Quotation::query()->whereKey($quotation->id)->firstOrFail();

        if (in_array($fresh->status, ['draft', 'sent', 'accepted'], true)
            && $fresh->valid_until !== null
            && $fresh->valid_until->isPast()
        ) {
            $fresh->status = 'expired';
            $fresh->save();

            AuditLogger::record($actor, 'Quotation Expired', 'quotation', $fresh->id, $fresh->company_id, $fresh->branch_id, ['status' => $quotation->status], ['status' => 'expired']);

            throw ValidationException::withMessages(['quotation' => 'This quotation has expired.']);
        }

        return DB::transaction(function () use ($actor, $quotation, $attributes): Sale {
            $locked = Quotation::query()->with('items')->whereKey($quotation->id)->lockForUpdate()->firstOrFail();

            abort_unless(in_array($locked->status, ['draft', 'sent', 'accepted'], true), 422, 'Only draft, sent or accepted quotations can be converted.');
            abort_unless($locked->converted_sale_id === null, 422, 'This quotation has already been converted.');

            abort_unless($locked->items->isNotEmpty(), 422, 'Quotations without items cannot be converted.');

            $sale = $this->posService->checkout($actor, [
                'branch_id' => $attributes['branch_id'] ?? $locked->branch_id,
                'warehouse_id' => $attributes['warehouse_id'] ?? $locked->warehouse_id,
                'customer_id' => $locked->customer_id,
                'items' => $locked->items->map(fn (QuotationItem $item): array => [
                    'product_id' => $item->product_id,
                    'variant_id' => $item->variant_id,
                    'unit_id' => $item->unit_id,
                    'quantity' => (string) $item->quantity,
                    'unit_price' => (string) $item->unit_price,
                ])->all(),
                'payments' => $attributes['payments'] ?? [],
                'tendered' => $attributes['tendered'] ?? null,
                'note' => $attributes['note'] ?? "Converted from {$locked->quote_no}",
                'idempotency_key' => $attributes['idempotency_key'] ?? "quote-{$locked->id}",
            ]);

            $locked->converted_sale_id = $sale->id;
            $locked->status = 'converted';
            $locked->save();

            AuditLogger::record($actor, 'Quotation Converted', 'quotation', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'accepted'], ['status' => 'converted', 'sale_id' => $sale->id, 'sale_no' => $sale->sale_no]);

            return $sale;
        });
    }

    /**
     * Payload for preloading the POS cart ("Convert to Sale" → open POS).
     * Returns display + availability snapshots; the POS still reprices and
     * re-validates everything at checkout.
     *
     * @return array{lines: array<int, array<string, mixed>>, customer: array<string, mixed>|null, warehouse_id: int|null}
     */
    public function posLines(User $actor, Quotation $quotation, ?int $warehouseId = null): array
    {
        $locked = Quotation::query()->with(['items.product:id,name,code,sku,unit_id,track_batch,max_discount_percent,price', 'items.variant:id,product_id,name,sku_suffix,selling_price', 'items.unit:id,name,short_code', 'customer:id,name,phone,current_balance,credit_limit'])->whereKey($quotation->id)->firstOrFail();

        abort_unless($actor->company_id === null || (int) $actor->company_id === (int) $locked->company_id, 404);
        abort_unless(in_array($locked->status, ['draft', 'sent', 'accepted'], true), 422, 'Only draft, sent or accepted quotations can be loaded into POS.');
        abort_unless($locked->converted_sale_id === null, 422, 'This quotation has already been converted.');

        if ($locked->valid_until !== null && $locked->valid_until->isPast()) {
            throw ValidationException::withMessages(['quotation' => 'This quotation has expired. Renew it first.']);
        }

        $warehouse = $warehouseId !== null
            ? Warehouse::query()->where('company_id', $locked->company_id)->whereKey($warehouseId)->first()
            : ($locked->warehouse_id !== null ? Warehouse::query()->whereKey($locked->warehouse_id)->first() : null);

        $lines = $locked->items->map(function (QuotationItem $item) use ($locked, $warehouse): array {
            $available = $warehouse !== null ? (string) (StockLevel::query()
                ->where('company_id', $locked->company_id)
                ->where('warehouse_id', $warehouse->id)
                ->where('product_id', $item->product_id)
                ->sum('quantity') ?? 0) : null;

            return [
                'product_id' => $item->product_id,
                'product_name' => $item->product_name ?? $item->product?->name,
                'sku' => $item->sku ?? $item->product?->sku,
                'variant_id' => $item->variant_id,
                'variant_name' => $item->variant?->name,
                'unit_id' => $item->unit_id,
                'unit_label' => $item->unit_name ?? $item->unit?->short_code ?? 'pc',
                'quantity' => (string) $item->quantity,
                'unit_price' => (string) $item->unit_price,
                'discount_value' => (string) ($item->discount ?? 0),
                'available' => $available,
                'track_batch' => (bool) ($item->product?->track_batch ?? false),
                'max_discount_percent' => (string) ($item->product?->max_discount_percent ?? 0),
            ];
        })->all();

        return [
            'lines' => $lines,
            'customer' => $locked->customer !== null ? [
                'id' => $locked->customer->id,
                'name' => $locked->customer->name,
                'phone' => $locked->customer->phone,
                'current_balance' => (string) ($locked->customer->current_balance ?? 0),
                'credit_limit' => $locked->customer->credit_limit !== null ? (string) $locked->customer->credit_limit : null,
            ] : null,
            'warehouse_id' => $warehouse?->id,
        ];
    }

    public function markExpired(User $actor, Quotation $quotation): Quotation
    {
        return $this->transition($actor, $quotation, 'expired');
    }

    /** @return array{company_id: int, branch_id: int} */
    private function resolveScope(User $actor, array $attributes): array
    {
        $companyId = $actor->company_id;

        abort_unless($companyId !== null, 422, 'Platform users must specify a company for quotations.');

        $branchId = isset($attributes['branch_id']) ? (int) $attributes['branch_id'] : ($actor->branch_id ?? Branch::query()->where('company_id', $companyId)->orderBy('id')->value('id'));

        $branch = Branch::query()->where('company_id', $companyId)->whereKey((int) $branchId)->first();

        abort_unless($branch !== null, 422, 'The selected branch is not available for this company.');

        return ['company_id' => (int) $companyId, 'branch_id' => (int) $branch->id];
    }

    private function resolveWarehouse(int $companyId, int $branchId, mixed $warehouseId): ?Warehouse
    {
        if ($warehouseId === null || $warehouseId === '') {
            return null;
        }

        $warehouse = Warehouse::query()->where('company_id', $companyId)->whereKey((int) $warehouseId)->first();

        abort_unless($warehouse !== null, 422, 'The selected warehouse is not available for this company.');

        return $warehouse;
    }

    private function resolveCustomer(int $companyId, mixed $customerId): ?Customer
    {
        if ($customerId === null || $customerId === '') {
            return null;
        }

        $customer = Customer::query()->where('company_id', $companyId)->whereKey((int) $customerId)->first();

        abort_unless($customer !== null, 422, 'The selected customer is not available for this company.');

        return $customer;
    }

    /** @param array<int, array<string, mixed>> $items */
    private function syncItems(User $actor, Quotation $quotation, array $items): void
    {
        if ($items === []) {
            throw ValidationException::withMessages(['items' => 'A quotation needs at least one item.']);
        }

        if (count($items) > 200) {
            throw ValidationException::withMessages(['items' => 'A maximum of 200 lines is allowed per quotation.']);
        }

        foreach (array_values($items) as $index => $item) {
            $product = Product::query()
                ->where('company_id', $quotation->company_id)
                ->whereKey((int) ($item['product_id'] ?? 0))
                ->first();

            if ($product === null || ! $product->is_active) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'One of the selected products is not available.']);
            }

            $quantity = (string) ($item['quantity'] ?? '0');

            if (! is_numeric($quantity) || bccomp($quantity, '0', 3) !== 1) {
                throw ValidationException::withMessages(["items.{$index}.quantity" => 'Quantity must be greater than zero.']);
            }

            $unitPrice = (string) ($item['unit_price'] ?? $product->price ?? 0);

            if (! is_numeric($unitPrice) || bccomp($unitPrice, '0', 2) !== 1) {
                throw ValidationException::withMessages(["items.{$index}.unit_price" => 'Unit price must be greater than zero.']);
            }

            $variantId = isset($item['variant_id']) && $item['variant_id'] !== null && $item['variant_id'] !== '' ? (int) $item['variant_id'] : null;

            if ($variantId !== null && ! $product->variants()->whereKey($variantId)->exists()) {
                throw ValidationException::withMessages(["items.{$index}.variant_id" => 'One of the selected variants is invalid.']);
            }

            $unitId = isset($item['unit_id']) && $item['unit_id'] !== null && $item['unit_id'] !== ''
                ? (int) $item['unit_id']
                : (int) $product->unit_id;

            $unit = Unit::query()->where('company_id', $quotation->company_id)->whereKey($unitId)->first();

            abort_unless($unit !== null, 422, 'One of the selected units is invalid.');

            $discountType = isset($item['discount_type']) && in_array($item['discount_type'], ['percent', 'fixed'], true) ? $item['discount_type'] : 'fixed';
            $discountValue = (string) ($item['discount'] ?? 0);
            $gross = bcmul($quantity, $unitPrice, 2);

            if ($discountType === 'percent') {
                abort_unless(is_numeric($discountValue) && bccomp($discountValue, '0', 2) >= 0 && bccomp($discountValue, '100', 2) !== 1, 422, 'Discount percent must be between 0 and 100.');
                $discount = bcmul($gross, bcdiv($discountValue, '100', 6), 2);
            } else {
                $discount = bcadd($discountValue, '0', 2);
            }

            abort_unless(bccomp($discount, $gross, 2) !== 1, 422, 'Discount cannot exceed the line total.');

            if (bccomp($discount, '0', 2) === 1 && ! $actor->can('discount', Sale::class)) {
                throw ValidationException::withMessages(["items.{$index}.discount" => 'You do not have permission to apply discounts.']);
            }

            $taxRate = (string) ($item['tax_rate'] ?? 0);
            $net = bcsub($gross, $discount, 2);
            $taxAmount = bccomp($taxRate, '0', 4) === 1 ? bcmul($net, bcdiv($taxRate, '100', 6), 2) : '0.00';

            QuotationItem::query()->create([
                'company_id' => $quotation->company_id,
                'quotation_id' => $quotation->id,
                'product_id' => $product->id,
                'product_name' => $product->name,
                'sku' => $product->sku ?? $product->code,
                'variant_id' => $variantId,
                'unit_id' => $unitId,
                'unit_name' => $unit->short_code ?? $unit->name,
                'quantity' => bcadd($quantity, '0', 3),
                'unit_price' => bcadd($unitPrice, '0', 2),
                'discount' => $discount,
                'discount_type' => $discountType,
                'tax_rate' => bcadd($taxRate, '0', 4),
                'tax_amount' => $taxAmount,
                'line_total' => bcadd($net, $taxAmount, 2),
            ]);
        }
    }

    private function recalculate(Quotation $quotation): void
    {
        $items = $quotation->items()->get();
        $subtotal = '0';
        $discount = '0';
        $tax = '0';

        foreach ($items as $item) {
            $subtotal = bcadd($subtotal, bcmul((string) $item->quantity, (string) $item->unit_price, 2), 2);
            $discount = bcadd($discount, (string) ($item->discount ?? 0), 2);
            $tax = bcadd($tax, (string) ($item->tax_amount ?? 0), 2);
        }

        $quotation->subtotal = bcadd($subtotal, '0', 2);
        $quotation->discount = bcadd($discount, '0', 2);
        $quotation->tax = bcadd($tax, '0', 2);
        $quotation->total = bcadd(bcadd(bcsub($subtotal, $discount, 2), $tax, 2), (string) ($quotation->other_charges ?? 0), 2);
        $quotation->save();
    }
}
