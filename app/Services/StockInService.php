<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Product;
use App\Models\StockIn;
use App\Models\StockInItem;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockInService
{
    public const SOURCES = ['opening', 'gift', 'production', 'found', 'other'];

    public function __construct(private readonly StockInNumberService $numberService) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): StockIn
    {
        return DB::transaction(function () use ($actor, $attributes): StockIn {
            $warehouse = $this->resolveWarehouse($actor, (int) ($attributes['warehouse_id'] ?? 0));
            $supplierId = $this->resolveSupplier($warehouse->company_id, $attributes['supplier_id'] ?? null);

            $items = $attributes['items'] ?? [];

            if (! is_array($items) || $items === []) {
                throw ValidationException::withMessages(['items' => 'At least one item is required.']);
            }

            $stockIn = new StockIn;
            $stockIn->company_id = $warehouse->company_id;
            $stockIn->branch_id = $warehouse->branch_id;
            $stockIn->warehouse_id = $warehouse->id;
            $stockIn->supplier_id = $supplierId;
            $stockIn->stock_in_no = $this->numberService->next($warehouse->company_id);
            $stockIn->source_type = $attributes['source_type'];
            $stockIn->entry_date = $attributes['entry_date'] ?? today()->toDateString();
            $stockIn->reference_number = $attributes['reference_number'] ?? null;
            $stockIn->note = $attributes['note'] ?? null;
            $stockIn->status = 'draft';
            $stockIn->created_by = $actor->id;
            $stockIn->save();

            $this->syncItems($stockIn, $items);
            $this->recalculate($stockIn->refresh());

            AuditLogger::record($actor, 'Stock In Created', 'stock_in', $stockIn->id, $warehouse->company_id, $warehouse->branch_id, [], $stockIn->fresh()?->toArray() ?? []);

            return $stockIn->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, StockIn $stockIn, array $attributes): StockIn
    {
        return DB::transaction(function () use ($actor, $stockIn, $attributes): StockIn {
            abort_unless($stockIn->status === 'draft', 422, 'Only draft entries can be edited.');

            $old = $stockIn->toArray();

            if (array_key_exists('warehouse_id', $attributes) && (int) $attributes['warehouse_id'] !== (int) $stockIn->warehouse_id) {
                $warehouse = $this->resolveWarehouse($actor, (int) $attributes['warehouse_id']);
                $stockIn->warehouse_id = $warehouse->id;
                $stockIn->branch_id = $warehouse->branch_id;
            }

            if (array_key_exists('supplier_id', $attributes)) {
                $stockIn->supplier_id = $this->resolveSupplier($stockIn->company_id, $attributes['supplier_id']);
            }

            $stockIn->fill([
                'source_type' => $attributes['source_type'] ?? $stockIn->source_type,
                'entry_date' => $attributes['entry_date'] ?? $stockIn->entry_date,
                'reference_number' => array_key_exists('reference_number', $attributes) ? $attributes['reference_number'] : $stockIn->reference_number,
                'note' => array_key_exists('note', $attributes) ? $attributes['note'] : $stockIn->note,
            ]);
            $stockIn->save();

            if (array_key_exists('items', $attributes)) {
                $stockIn->items()->delete();
                $this->syncItems($stockIn->refresh(), $attributes['items']);
            }

            $this->recalculate($stockIn->refresh());

            AuditLogger::record($actor, 'Stock In Updated', 'stock_in', $stockIn->id, $stockIn->company_id, $stockIn->branch_id, $old, $stockIn->fresh()?->toArray() ?? []);

            return $stockIn->refresh();
        });
    }

    public function post(User $actor, StockIn $stockIn): StockIn
    {
        return DB::transaction(function () use ($actor, $stockIn): StockIn {
            abort_unless($stockIn->status === 'draft', 422, 'Only draft entries can be posted.');

            if ($stockIn->items()->count() === 0) {
                throw ValidationException::withMessages(['items' => 'At least one item is required.']);
            }

            $warehouse = Warehouse::query()->whereKey($stockIn->warehouse_id)->firstOrFail();

            abort_unless($warehouse->is_active, 422, 'The warehouse is inactive.');

            $this->lockProducts($stockIn);

            foreach ($stockIn->items()->with('product')->orderBy('id')->get() as $item) {
                $batch = $this->resolveBatch($stockIn, $warehouse, $item->product, $item);

                $item->batch_id = $batch->id;
                $item->save();

                $this->applyStock(
                    $actor,
                    $stockIn,
                    $warehouse,
                    $item->product_id,
                    $batch->id,
                    $this->stockQuantity($item),
                    (string) ($item->quantity ?? 0),
                    (string) ($item->unit_cost ?? 0),
                );
            }

            $stockIn->status = 'posted';
            $stockIn->posted_by = $actor->id;
            $stockIn->posted_at = now();
            $stockIn->save();

            AuditLogger::record($actor, 'Stock In Posted', 'stock_in', $stockIn->id, $stockIn->company_id, $stockIn->branch_id, ['status' => 'draft'], ['status' => 'posted']);

            return $stockIn->refresh();
        });
    }

    public function cancel(User $actor, StockIn $stockIn, ?string $reason = null): StockIn
    {
        return DB::transaction(function () use ($actor, $stockIn, $reason): StockIn {
            abort_unless($stockIn->status === 'posted', 422, 'Only posted entries can be cancelled.');

            $warehouse = Warehouse::query()->whereKey($stockIn->warehouse_id)->firstOrFail();

            foreach ($stockIn->items()->with(['product', 'batch'])->orderBy('id')->get() as $item) {
                $this->reverseStock($actor, $stockIn, $warehouse, $item);
            }

            $stockIn->status = 'cancelled';
            $stockIn->cancelled_by = $actor->id;
            $stockIn->cancelled_at = now();
            $stockIn->cancel_reason = $reason;
            $stockIn->save();

            AuditLogger::record($actor, 'Stock In Cancelled', 'stock_in', $stockIn->id, $stockIn->company_id, $stockIn->branch_id, ['status' => 'posted'], ['status' => 'cancelled']);

            return $stockIn->refresh();
        });
    }

    public function delete(User $actor, StockIn $stockIn): void
    {
        DB::transaction(function () use ($actor, $stockIn): void {
            abort_unless($stockIn->status === 'draft', 422, 'Only draft entries can be deleted.');

            $companyId = $stockIn->company_id;
            $branchId = $stockIn->branch_id;
            $stockInId = $stockIn->id;
            $stockIn->delete();

            AuditLogger::record($actor, 'Stock In Deleted', 'stock_in', $stockInId, $companyId, $branchId, ['status' => 'draft'], []);
        });
    }

    /**
     * Serialise postings that touch the same products.
     *
     * The product row is a stable parent of every batch and stock-level
     * identity, so locking each affected product up front in id order makes
     * concurrent postings queue instead of inserting the same batch twice or
     * overwriting each other's quantity. One consistent lock order keeps two
     * multi-product postings from deadlocking.
     */
    private function lockProducts(StockIn $stockIn): void
    {
        $productIds = $stockIn->items()
            ->orderBy('product_id')
            ->pluck('product_id')
            ->unique()
            ->values();

        Product::query()
            ->whereIn('id', $productIds)
            ->orderBy('id')
            ->lockForUpdate()
            ->get();
    }

    private function resolveWarehouse(User $actor, int $warehouseId): Warehouse
    {
        $companyId = $actor->company_id;

        $warehouse = Warehouse::query()
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->whereKey($warehouseId)
            ->first();

        abort_unless($warehouse !== null, 422, 'The selected warehouse is not available for this company.');

        if (! $warehouse->is_active) {
            throw ValidationException::withMessages(['warehouse_id' => 'The selected warehouse is inactive.']);
        }

        return $warehouse;
    }

    private function resolveSupplier(int $companyId, mixed $supplierId): ?int
    {
        if ($supplierId === null || $supplierId === '') {
            return null;
        }

        $supplier = Supplier::query()
            ->where('company_id', $companyId)
            ->whereKey((int) $supplierId)
            ->first();

        abort_unless($supplier !== null, 422, 'The selected supplier is not available for this company.');

        return $supplier->id;
    }

    /** @param array<int, array<string, mixed>> $items */
    private function syncItems(StockIn $stockIn, array $items): void
    {
        $seen = [];

        foreach ($items as $index => $item) {
            $product = Product::query()
                ->where('company_id', $stockIn->company_id)
                ->whereKey((int) ($item['product_id'] ?? 0))
                ->first();

            if ($product === null) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'One of the selected products is not available for this company.']);
            }

            if (! $product->is_active) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => "Product {$product->name} is inactive."]);
            }

            $batchNo = trim((string) ($item['batch_no'] ?? ''));

            if ($batchNo === '') {
                throw ValidationException::withMessages(["items.{$index}.batch_no" => 'A batch number is required.']);
            }

            $key = $product->id.':'.$batchNo;

            if (isset($seen[$key])) {
                throw ValidationException::withMessages(["items.{$index}.batch_no" => 'Each product batch may appear only once per entry.']);
            }

            $seen[$key] = true;

            if ($product->has_expiry && empty($item['expiry_date'])) {
                throw ValidationException::withMessages(["items.{$index}.expiry_date" => "Expiry date is required for {$product->name}."]);
            }

            if (! empty($item['manufacturing_date']) && ! empty($item['expiry_date']) && $item['expiry_date'] <= $item['manufacturing_date']) {
                throw ValidationException::withMessages(["items.{$index}.expiry_date" => 'Expiry date must be after the manufacturing date.']);
            }

            $totals = $this->lineTotals($item, $index);

            $stockIn->items()->create([
                'company_id' => $stockIn->company_id,
                'product_id' => $product->id,
                'batch_no' => $batchNo,
                'manufacturing_date' => $item['manufacturing_date'] ?? null,
                'expiry_date' => $item['expiry_date'] ?? null,
                'best_before_date' => $item['best_before_date'] ?? null,
                'quantity' => $item['quantity'],
                'free_quantity' => $item['free_quantity'] ?? 0,
                'unit_cost' => $item['unit_cost'] ?? 0,
                'discount_amount' => $totals['discount'],
                'tax_rate' => $item['tax_rate'] ?? null,
                'tax_amount' => $totals['tax'],
                'line_total' => $totals['total'],
            ]);
        }
    }

    /**
     * Server-side line math. Free quantity adds stock but never value:
     * gross = quantity x unit_cost, then - discount + tax.
     *
     * @param  array<string, mixed>  $item
     * @return array{discount: string, tax: string, total: string}
     */
    private function lineTotals(array $item, int $index): array
    {
        $quantity = (string) ($item['quantity'] ?? 0);
        $unitCost = (string) ($item['unit_cost'] ?? 0);
        $discount = (string) ($item['discount_amount'] ?? 0);
        $taxRate = $item['tax_rate'] ?? null;

        $gross = bcmul($quantity, $unitCost, 4);

        if (bccomp($discount, '0', 2) === 1 && bccomp($discount, $gross, 2) === 1) {
            throw ValidationException::withMessages(["items.{$index}.discount_amount" => 'Discount cannot exceed the gross amount.']);
        }

        $net = bcsub($gross, $discount, 4);
        $tax = $taxRate !== null && $taxRate !== ''
            ? bcdiv(bcmul($net, (string) $taxRate, 6), '100', 2)
            : '0.00';

        return [
            'discount' => bcadd($discount, '0', 2),
            'tax' => $tax,
            'total' => bcadd($net, $tax, 2),
        ];
    }

    private function recalculate(StockIn $stockIn): void
    {
        $subtotal = '0';
        $discount = '0';
        $tax = '0';

        foreach ($stockIn->items()->orderBy('id')->get() as $item) {
            $subtotal = bcadd($subtotal, bcmul((string) ($item->quantity ?? 0), (string) ($item->unit_cost ?? 0), 4), 2);
            $discount = bcadd($discount, (string) ($item->discount_amount ?? 0), 2);
            $tax = bcadd($tax, (string) ($item->tax_amount ?? 0), 2);
        }

        $stockIn->subtotal = $subtotal;
        $stockIn->discount_amount = $discount;
        $stockIn->tax_amount = $tax;
        $stockIn->grand_total = bcadd(bcsub($subtotal, $discount, 2), $tax, 2);
        $stockIn->save();
    }

    private function stockQuantity(StockInItem $item): string
    {
        return bcadd((string) ($item->quantity ?? 0), (string) ($item->free_quantity ?? 0), 3);
    }

    private function resolveBatch(StockIn $stockIn, Warehouse $warehouse, Product $product, StockInItem $item): Batch
    {
        $stockQty = $this->stockQuantity($item);

        $identity = [
            'company_id' => $stockIn->company_id,
            'product_id' => $product->id,
            'warehouse_id' => $warehouse->id,
            'batch_no' => $item->batch_no,
        ];

        $batch = Batch::query()->where($identity)->lockForUpdate()->first();

        if ($batch === null) {
            // The batch identity is unique. If a concurrent posting created it
            // between the SELECT and this INSERT, createOrFirst rolls back to a
            // savepoint and hands back the winning row instead of failing.
            $batch = Batch::query()->createOrFirst($identity, [
                'manufacturing_date' => $item->manufacturing_date?->toDateString(),
                'expiry_date' => $item->expiry_date?->toDateString(),
                'best_before_date' => $item->best_before_date?->toDateString(),
                'received_qty' => $stockQty,
                'remaining_qty' => $stockQty,
                'unit_cost' => $item->unit_cost ?? 0,
                'qc_status' => 'pending',
                'status' => 'active',
            ]);

            if ($batch->wasRecentlyCreated) {
                return $batch;
            }

            $batch = Batch::query()->whereKey($batch->id)->lockForUpdate()->firstOrFail();
        }

        $batch->received_qty = bcadd((string) ($batch->received_qty ?? 0), $stockQty, 3);
        $batch->remaining_qty = bcadd((string) ($batch->remaining_qty ?? 0), $stockQty, 3);
        $batch->unit_cost = $item->unit_cost ?? $batch->unit_cost;
        $batch->manufacturing_date ??= $item->manufacturing_date;
        $batch->expiry_date ??= $item->expiry_date;
        $batch->best_before_date ??= $item->best_before_date;
        $batch->status = 'active';
        $batch->save();

        return $batch;
    }

    /**
     * Post a line to the stock ledger.
     *
     * $stockQuantity is what lands on the shelf (paid + free units) while
     * $valueQuantity is the paid quantity that carries cost. Free units add
     * stock but never value, so they must not inflate the weighted average.
     */
    private function applyStock(
        User $actor,
        StockIn $stockIn,
        Warehouse $warehouse,
        int $productId,
        int $batchId,
        string $stockQuantity,
        string $valueQuantity,
        string $unitCost,
    ): void {
        $identity = [
            'company_id' => $stockIn->company_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $productId,
            'batch_id' => $batchId,
        ];

        $level = StockLevel::query()->where($identity)->lockForUpdate()->first();
        $created = false;

        if ($level === null) {
            // The identity is unique (batch_key coalesces NULLs). A concurrent
            // posting that wins the INSERT is picked up by createOrFirst.
            $level = StockLevel::query()->createOrFirst($identity, [
                'branch_id' => $stockIn->branch_id,
                'quantity' => $stockQuantity,
                'reserved_quantity' => 0,
                'avg_cost' => $this->weightedCost('0', '0', $stockQuantity, $valueQuantity, $unitCost),
                'last_received_at' => now(),
            ]);
            $created = $level->wasRecentlyCreated;

            if (! $created) {
                $level = StockLevel::query()->whereKey($level->id)->lockForUpdate()->firstOrFail();
            }
        }

        if (! $created) {
            $previousQty = (string) ($level->quantity ?? 0);
            // Read the raw 4-decimal column; the rounded cast would otherwise
            // bleed rounding error into every later receipt.
            $previousCost = (string) ($level->getRawOriginal('avg_cost') ?? 0);
            $level->quantity = bcadd($previousQty, $stockQuantity, 3);
            $level->avg_cost = $this->weightedCost($previousQty, $previousCost, $stockQuantity, $valueQuantity, $unitCost);
            $level->last_received_at = now();
            $level->save();
        }

        StockMovement::query()->create([
            'company_id' => $stockIn->company_id,
            'branch_id' => $stockIn->branch_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $productId,
            'batch_id' => $batchId,
            'reference_type' => 'stock_in',
            'reference_id' => $stockIn->id,
            'reference_no' => $stockIn->stock_in_no ?? 'SIN-'.$stockIn->id,
            'movement_type' => 'IN',
            'quantity' => $stockQuantity,
            'unit_cost' => $unitCost,
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => "Direct stock in ({$stockIn->source_type})",
            'created_by' => $actor->id,
        ]);
    }

    /**
     * Weighted average cost after a receipt, valuing free units at zero.
     */
    private function weightedCost(
        string $previousQuantity,
        string $previousCost,
        string $stockQuantity,
        string $valueQuantity,
        string $unitCost,
    ): string {
        $newQuantity = bcadd($previousQuantity, $stockQuantity, 3);

        if (bccomp($newQuantity, '0', 3) !== 1) {
            return $unitCost;
        }

        $value = bcadd(
            bcmul($previousQuantity, $previousCost, 6),
            bcmul($valueQuantity, $unitCost, 6),
            6,
        );

        return bcdiv($value, $newQuantity, 4);
    }

    private function reverseStock(User $actor, StockIn $stockIn, Warehouse $warehouse, StockInItem $item): void
    {
        $stockQty = $this->stockQuantity($item);

        $batch = Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first();

        abort_unless($batch !== null, 422, "Batch {$item->batch_no} no longer exists.");

        if (bccomp((string) ($batch->remaining_qty ?? 0), $stockQty, 3) === -1) {
            throw ValidationException::withMessages(['cancel' => "Batch {$batch->batch_no} has only {$batch->remaining_qty} left; cannot reverse {$stockQty}. Adjust it out first."]);
        }

        $level = StockLevel::query()->where([
            'company_id' => $stockIn->company_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $item->product_id,
            'batch_id' => $batch->id,
        ])->lockForUpdate()->first();

        abort_unless($level !== null, 422, "Stock level for batch {$batch->batch_no} no longer exists.");

        if (bccomp((string) ($level->quantity ?? 0), $stockQty, 3) === -1) {
            throw ValidationException::withMessages(['cancel' => "Only {$level->quantity} remains for batch {$batch->batch_no}; cannot reverse {$stockQty}."]);
        }

        $batch->remaining_qty = bcsub((string) ($batch->remaining_qty ?? 0), $stockQty, 3);

        if (bccomp((string) $batch->remaining_qty, '0', 3) === 0) {
            $batch->status = 'exhausted';
        }

        $batch->save();

        $level->quantity = bcsub((string) ($level->quantity ?? 0), $stockQty, 3);
        $level->save();

        StockMovement::query()->create([
            'company_id' => $stockIn->company_id,
            'branch_id' => $stockIn->branch_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $item->product_id,
            'batch_id' => $batch->id,
            'reference_type' => 'stock_in',
            'reference_id' => $stockIn->id,
            'reference_no' => ($stockIn->stock_in_no ?? 'SIN-'.$stockIn->id).'-REV',
            'movement_type' => 'OUT',
            'quantity' => $stockQty,
            'unit_cost' => (string) ($item->unit_cost ?? 0),
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => 'Reversal of '.($stockIn->stock_in_no ?? 'SIN-'.$stockIn->id),
            'created_by' => $actor->id,
        ]);
    }
}
