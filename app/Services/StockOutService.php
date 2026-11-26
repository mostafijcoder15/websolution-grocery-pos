<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Product;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\StockOut;
use App\Models\StockOutItem;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockOutService
{
    public const REASONS = ['damage', 'expired', 'internal_use', 'sample', 'lost', 'adjustment', 'transfer_out', 'other'];

    public function __construct(
        private readonly StockOutNumberService $numberService,
        private readonly UnitConversionService $unitConversions,
    ) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): StockOut
    {
        return DB::transaction(function () use ($actor, $attributes): StockOut {
            $warehouse = $this->resolveWarehouse($actor, (int) ($attributes['warehouse_id'] ?? 0));

            $reason = (string) ($attributes['reason_type'] ?? '');
            abort_unless(in_array($reason, self::REASONS, true), 422, 'Invalid stock out reason.');

            $items = $attributes['items'] ?? [];

            if (! is_array($items) || $items === []) {
                throw ValidationException::withMessages(['items' => 'At least one item is required.']);
            }

            $stockOut = new StockOut;
            $stockOut->company_id = $warehouse->company_id;
            $stockOut->branch_id = $warehouse->branch_id;
            $stockOut->warehouse_id = $warehouse->id;
            $stockOut->stock_out_no = $this->numberService->next($warehouse->company_id);
            $stockOut->reason_type = $reason;
            $stockOut->stock_out_date = $attributes['stock_out_date'] ?? today()->toDateString();
            $stockOut->reference_number = $attributes['reference_number'] ?? null;
            $stockOut->notes = $attributes['notes'] ?? null;
            $stockOut->status = 'draft';
            $stockOut->created_by = $actor->id;
            $stockOut->save();

            $this->syncItems($stockOut->refresh(), $items, $reason);
            $this->recalculate($stockOut->refresh());

            AuditLogger::record($actor, 'Stock Out Created', 'stock_out', $stockOut->id, $warehouse->company_id, $warehouse->branch_id, [], $stockOut->fresh()?->toArray() ?? []);

            return $stockOut->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, StockOut $stockOut, array $attributes): StockOut
    {
        return DB::transaction(function () use ($actor, $stockOut, $attributes): StockOut {
            abort_unless($stockOut->status === 'draft', 422, 'Only draft stock outs can be edited.');

            $old = $stockOut->toArray();

            if (array_key_exists('warehouse_id', $attributes) && (int) $attributes['warehouse_id'] !== (int) $stockOut->warehouse_id) {
                $warehouse = $this->resolveWarehouse($actor, (int) $attributes['warehouse_id']);
                $stockOut->warehouse_id = $warehouse->id;
                $stockOut->branch_id = $warehouse->branch_id;
            }

            if (array_key_exists('reason_type', $attributes)) {
                abort_unless(in_array($attributes['reason_type'], self::REASONS, true), 422, 'Invalid stock out reason.');
                $stockOut->reason_type = $attributes['reason_type'];
            }

            $stockOut->fill([
                'stock_out_date' => $attributes['stock_out_date'] ?? $stockOut->stock_out_date,
                'reference_number' => array_key_exists('reference_number', $attributes) ? $attributes['reference_number'] : $stockOut->reference_number,
                'notes' => array_key_exists('notes', $attributes) ? $attributes['notes'] : $stockOut->notes,
            ]);
            $stockOut->save();

            if (array_key_exists('items', $attributes)) {
                $stockOut->items()->delete();
                $this->syncItems($stockOut->refresh(), $attributes['items'], $stockOut->reason_type);
            }

            $this->recalculate($stockOut->refresh());

            AuditLogger::record($actor, 'Stock Out Updated', 'stock_out', $stockOut->id, $stockOut->company_id, $stockOut->branch_id, $old, $stockOut->fresh()?->toArray() ?? []);

            return $stockOut->refresh();
        });
    }

    public function confirm(User $actor, StockOut $stockOut): StockOut
    {
        return DB::transaction(function () use ($actor, $stockOut): StockOut {
            $locked = StockOut::query()->whereKey($stockOut->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'draft', 422, 'Only draft stock outs can be confirmed.');
            abort_unless($locked->items()->count() > 0, 422, 'At least one item is required.');

            $warehouse = Warehouse::query()->whereKey($locked->warehouse_id)->firstOrFail();
            abort_unless($warehouse->is_active, 422, 'The warehouse is inactive.');

            foreach ($locked->items()->with(['product', 'batch'])->orderBy('id')->get() as $item) {
                $this->applyStock($actor, $locked, $warehouse, $item);
            }

            $this->recalculate($locked->refresh());

            $locked->status = 'confirmed';
            $locked->confirmed_by = $actor->id;
            $locked->confirmed_at = now();
            $locked->save();

            AuditLogger::record($actor, 'Stock Out Confirmed', 'stock_out', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'draft'], ['status' => 'confirmed']);

            return $locked->refresh();
        });
    }

    public function cancel(User $actor, StockOut $stockOut, ?string $reason = null): StockOut
    {
        return DB::transaction(function () use ($actor, $stockOut, $reason): StockOut {
            $locked = StockOut::query()->whereKey($stockOut->id)->lockForUpdate()->firstOrFail();

            abort_unless(in_array($locked->status, ['draft', 'confirmed'], true), 422, 'Only draft or confirmed stock outs can be cancelled.');

            if ($locked->status === 'draft') {
                $locked->status = 'cancelled';
                $locked->cancelled_by = $actor->id;
                $locked->cancelled_at = now();
                $locked->cancel_reason = $reason;
                $locked->save();

                AuditLogger::record($actor, 'Stock Out Cancelled', 'stock_out', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'draft'], ['status' => 'cancelled']);

                return $locked->refresh();
            }

            $warehouse = Warehouse::query()->whereKey($locked->warehouse_id)->firstOrFail();

            foreach ($locked->items()->with(['product', 'batch'])->orderBy('id')->get() as $item) {
                $this->reverseStock($actor, $locked, $warehouse, $item);
            }

            $locked->status = 'cancelled';
            $locked->cancelled_by = $actor->id;
            $locked->cancelled_at = now();
            $locked->cancel_reason = $reason;
            $locked->save();

            AuditLogger::record($actor, 'Stock Out Cancelled', 'stock_out', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'confirmed'], ['status' => 'cancelled']);

            return $locked->refresh();
        });
    }

    public function delete(User $actor, StockOut $stockOut): void
    {
        DB::transaction(function () use ($actor, $stockOut): void {
            abort_unless($stockOut->status === 'draft', 422, 'Only draft stock outs can be deleted.');

            $companyId = $stockOut->company_id;
            $branchId = $stockOut->branch_id;
            $stockOutId = $stockOut->id;
            $stockOut->delete();

            AuditLogger::record($actor, 'Stock Out Deleted', 'stock_out', $stockOutId, $companyId, $branchId, ['status' => 'draft'], []);
        });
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

    /** @param array<int, array<string, mixed>> $items */
    private function syncItems(StockOut $stockOut, array $items, string $reason): void
    {
        $seen = [];

        foreach ($items as $index => $item) {
            $product = Product::query()
                ->where('company_id', $stockOut->company_id)
                ->whereKey((int) ($item['product_id'] ?? 0))
                ->first();

            if ($product === null) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'One of the selected products is not available for this company.']);
            }

            if (! $product->is_active) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => "Product {$product->name} is inactive."]);
            }

            $quantity = (string) ($item['quantity'] ?? '0');

            if (bccomp($quantity, '0', 3) !== 1) {
                throw ValidationException::withMessages(["items.{$index}.quantity" => 'Quantity must be greater than zero.']);
            }

            $batch = $this->resolveBatch($stockOut->warehouse_id, $stockOut->company_id, $product, $item['batch_id'] ?? null, $index, $reason);

            if ((bool) ($product->track_batch ?? false) && $batch === null) {
                throw ValidationException::withMessages(["items.{$index}.batch_id" => "A batch must be selected for {$product->name}."]);
            }

            $key = $product->id.':'.($batch?->id ?? 0);

            if (isset($seen[$key])) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'Each product/batch may appear only once per stock out.']);
            }

            $seen[$key] = true;

            $unitId = $this->resolveUnit($stockOut->company_id, $product, $item['unit_id'] ?? null, $index);
            $baseQuantity = $this->baseQuantity($stockOut->company_id, $product, $unitId, $quantity, $index);

            // Draft-time availability check for fast UX feedback. The final
            // authoritative check happens inside confirm() under row locks.
            $this->assertAvailable($stockOut->warehouse_id, $stockOut->company_id, $product, $batch, $baseQuantity, $index);

            $unitCost = $this->resolveUnitCost($stockOut->company_id, $stockOut->warehouse_id, $product, $batch);

            $stockOut->items()->create([
                'company_id' => $stockOut->company_id,
                'product_id' => $product->id,
                'batch_id' => $batch?->id,
                // Quantity is always stored in the product's base unit so the
                // batch, stock level and ledger agree; unit_id names that unit.
                'unit_id' => $product->unit_id ?? $unitId,
                'batch_number' => $batch?->batch_no,
                'expiry_date' => $batch?->expiry_date?->toDateString(),
                'quantity' => $baseQuantity,
                'unit_cost' => $unitCost,
                'line_total' => bcmul($baseQuantity, $unitCost, 2),
                'notes' => isset($item['notes']) && $item['notes'] !== '' ? trim((string) $item['notes']) : null,
            ]);
        }
    }

    private function resolveBatch(int $warehouseId, int $companyId, Product $product, mixed $batchId, int $index, string $reason): ?Batch
    {
        if ($batchId === null || $batchId === '') {
            return null;
        }

        $batch = Batch::query()
            ->where('company_id', $companyId)
            ->whereKey((int) $batchId)
            ->first();

        if ($batch === null) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => 'One of the selected batches is invalid.']);
        }

        if ($batch->product_id !== $product->id) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} does not belong to {$product->name}."]);
        }

        if ((int) $batch->warehouse_id !== $warehouseId) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} is stored in a different warehouse."]);
        }

        if (($batch->qc_status ?? null) === 'failed') {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} failed quality inspection."]);
        }

        if (in_array($batch->status ?? null, ['expired', 'written_off'], true)) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} is not issuable ({$batch->status})."]);
        }

        // Expired stock may only leave through the dedicated expired reason.
        if ($batch->expiry_date !== null && $batch->expiry_date->isPast() && $reason !== 'expired') {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} is expired. Use the Expired reason to issue it."]);
        }

        return $batch;
    }

    private function resolveUnit(int $companyId, Product $product, mixed $unitId, int $index): ?int
    {
        if ($unitId === null || $unitId === '') {
            return $product->unit_id;
        }

        $unit = Unit::query()
            ->where('company_id', $companyId)
            ->whereKey((int) $unitId)
            ->first();

        if ($unit === null || ! $unit->is_active) {
            throw ValidationException::withMessages(["items.{$index}.unit_id" => 'One of the selected units is not available for this company.']);
        }

        return $unit->id;
    }

    /**
     * Express the entered quantity in the product's base unit.
     *
     * Stock levels, batch balances and the movement ledger are kept in base
     * units, so a line entered in a larger unit (box, carton) has to be
     * converted before it reaches any of them.
     */
    private function baseQuantity(int $companyId, Product $product, ?int $unitId, string $quantity, int $index): string
    {
        $baseUnitId = $product->unit_id !== null ? (int) $product->unit_id : null;

        if ($baseUnitId === null || $unitId === null || $unitId === $baseUnitId) {
            return $quantity;
        }

        $conversion = $this->unitConversions->resolve($companyId, $product->id, $unitId, $baseUnitId);

        if ($conversion === null) {
            $from = Unit::query()->whereKey($unitId)->value('short_code') ?? "#{$unitId}";

            throw ValidationException::withMessages([
                "items.{$index}.unit_id" => "No unit conversion is defined from {$from} to the product's base unit.",
            ]);
        }

        return $this->unitConversions->convert($companyId, $product->id, $unitId, $baseUnitId, $quantity);
    }

    private function assertAvailable(int $warehouseId, int $companyId, Product $product, ?Batch $batch, string $quantity, int $index, string $prefix = ''): void
    {
        $level = $this->findLevel($companyId, $warehouseId, $product->id, $batch?->id);

        $available = $level === null ? '0' : bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3);

        if (bccomp($available, $quantity, 3) === -1) {
            $label = $batch !== null ? "{$product->name} ({$batch->batch_no})" : $product->name;

            throw ValidationException::withMessages(["items.{$index}.quantity" => "{$prefix}Insufficient stock. Available: {$available}, Requested: {$quantity} for {$label}."]);
        }

        if ($batch !== null && bccomp((string) ($batch->remaining_qty ?? 0), $quantity, 3) === -1) {
            throw ValidationException::withMessages(["items.{$index}.quantity" => "{$prefix}Insufficient batch stock. Available: {$batch->remaining_qty}, Requested: {$quantity} for {$batch->batch_no}."]);
        }
    }

    private function findLevel(int $companyId, int $warehouseId, int $productId, ?int $batchId): ?StockLevel
    {
        return StockLevel::query()
            ->where('company_id', $companyId)
            ->where('warehouse_id', $warehouseId)
            ->where('product_id', $productId)
            ->when($batchId === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $batchId))
            ->first();
    }

    private function findLevelForUpdate(int $companyId, int $warehouseId, int $productId, ?int $batchId): ?StockLevel
    {
        return StockLevel::query()
            ->where('company_id', $companyId)
            ->where('warehouse_id', $warehouseId)
            ->where('product_id', $productId)
            ->when($batchId === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $batchId))
            ->lockForUpdate()
            ->first();
    }

    private function resolveUnitCost(int $companyId, int $warehouseId, Product $product, ?Batch $batch): string
    {
        $level = $this->findLevel($companyId, $warehouseId, $product->id, $batch?->id);

        if ($level !== null && bccomp((string) ($level->avg_cost ?? 0), '0', 4) === 1) {
            return bcadd((string) $level->avg_cost, '0', 4);
        }

        if ($batch !== null && bccomp((string) ($batch->unit_cost ?? 0), '0', 4) === 1) {
            return bcadd((string) $batch->unit_cost, '0', 4);
        }

        return bcadd((string) ($product->cost_price ?? 0), '0', 4);
    }

    private function recalculate(StockOut $stockOut): void
    {
        $totalQty = '0';
        $totalValue = '0';

        foreach ($stockOut->items()->orderBy('id')->get() as $item) {
            $totalQty = bcadd($totalQty, (string) ($item->quantity ?? 0), 3);
            $totalValue = bcadd($totalValue, (string) ($item->line_total ?? 0), 2);
        }

        $stockOut->total_quantity = $totalQty;
        $stockOut->total_value = $totalValue;
        $stockOut->save();
    }

    private function applyStock(User $actor, StockOut $stockOut, Warehouse $warehouse, StockOutItem $item): void
    {
        $quantity = (string) ($item->quantity ?? 0);
        $product = $item->product ?? Product::query()->whereKey($item->product_id)->firstOrFail();

        $batch = $item->batch_id !== null
            ? Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first()
            : null;

        if ($item->batch_id !== null) {
            abort_unless($batch !== null, 422, 'One of the selected batches no longer exists.');
            abort_unless((int) $batch->warehouse_id === (int) $warehouse->id, 422, "Batch {$batch->batch_no} is stored in a different warehouse.");
            abort_unless(! in_array($batch->status ?? null, ['expired', 'written_off'], true), 422, "Batch {$batch->batch_no} is not issuable.");

            if (bccomp((string) ($batch->remaining_qty ?? 0), $quantity, 3) === -1) {
                throw ValidationException::withMessages(['items' => "Insufficient batch stock. Available: {$batch->remaining_qty}, Requested: {$quantity} for {$batch->batch_no}."]);
            }
        }

        $level = $this->findLevelForUpdate($stockOut->company_id, $warehouse->id, $item->product_id, $item->batch_id);

        $available = $level === null ? '0' : bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3);

        if (bccomp($available, $quantity, 3) === -1) {
            $label = $batch !== null ? "{$product->name} ({$batch->batch_no})" : $product->name;

            throw ValidationException::withMessages(['items' => "Insufficient stock. Available: {$available}, Requested: {$quantity} for {$label}."]);
        }

        abort_unless($level !== null, 422, "No stock level exists for {$product->name} in this warehouse.");

        // Server-side valuation: the locked level/batch is the source of truth.
        $unitCost = $this->resolveUnitCost($stockOut->company_id, $warehouse->id, $product, $batch);
        $item->unit_cost = $unitCost;
        $item->line_total = bcmul($quantity, $unitCost, 2);
        $item->save();

        $level->quantity = bcsub((string) ($level->quantity ?? 0), $quantity, 3);
        $level->save();

        if ($batch !== null) {
            $batch->remaining_qty = bcsub((string) ($batch->remaining_qty ?? 0), $quantity, 3);

            if (bccomp((string) $batch->remaining_qty, '0', 3) === 0) {
                $batch->status = 'exhausted';
            }

            $batch->save();
        }

        StockMovement::query()->create([
            'company_id' => $stockOut->company_id,
            'branch_id' => $stockOut->branch_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
            'reference_type' => 'stock_out',
            'reference_id' => $stockOut->id,
            'reference_no' => $stockOut->stock_out_no ?? 'STO-'.$stockOut->id,
            'movement_type' => 'OUT',
            'quantity' => $quantity,
            'unit_cost' => $unitCost,
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => "Stock out ({$stockOut->reason_type})",
            'created_by' => $actor->id,
        ]);
    }

    private function reverseStock(User $actor, StockOut $stockOut, Warehouse $warehouse, StockOutItem $item): void
    {
        $quantity = (string) ($item->quantity ?? 0);

        $batch = $item->batch_id !== null
            ? Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first()
            : null;

        if ($item->batch_id !== null) {
            abort_unless($batch !== null, 422, 'One of the issued batches no longer exists; stock cannot be restored.');
            $batch->remaining_qty = bcadd((string) ($batch->remaining_qty ?? 0), $quantity, 3);

            if (($batch->status ?? null) === 'exhausted') {
                $batch->status = 'active';
            }

            $batch->save();
        }

        $level = $this->findLevelForUpdate($stockOut->company_id, $warehouse->id, $item->product_id, $item->batch_id);

        if ($level === null) {
            $level = StockLevel::query()->create([
                'company_id' => $stockOut->company_id,
                'branch_id' => $stockOut->branch_id,
                'warehouse_id' => $warehouse->id,
                'product_id' => $item->product_id,
                'batch_id' => $item->batch_id,
                'quantity' => $quantity,
                'reserved_quantity' => 0,
                'avg_cost' => (string) ($item->unit_cost ?? 0),
            ]);
        } else {
            $level->quantity = bcadd((string) ($level->quantity ?? 0), $quantity, 3);
            $level->save();
        }

        StockMovement::query()->create([
            'company_id' => $stockOut->company_id,
            'branch_id' => $stockOut->branch_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
            'reference_type' => 'stock_out',
            'reference_id' => $stockOut->id,
            'reference_no' => ($stockOut->stock_out_no ?? 'STO-'.$stockOut->id).'-REV',
            'movement_type' => 'IN',
            'quantity' => $quantity,
            'unit_cost' => (string) ($item->unit_cost ?? 0),
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => 'Reversal of '.($stockOut->stock_out_no ?? 'STO-'.$stockOut->id),
            'created_by' => $actor->id,
        ]);
    }
}
