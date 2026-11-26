<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Product;
use App\Models\StockAdjustment;
use App\Models\StockAdjustmentItem;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\AuditLogger;
use App\Support\MovementQuantity;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockAdjustmentService
{
    public const TYPES = ['manual', 'physical_count', 'damaged', 'expired', 'lost', 'found', 'data_correction', 'opening_balance', 'other'];

    public const LEGACY_TYPES = ['manual', 'damaged', 'expired'];

    public function __construct(private readonly StockAdjustmentNumberService $numberService) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): StockAdjustment
    {
        return DB::transaction(function () use ($actor, $attributes): StockAdjustment {
            $companyId = $actor->company_id;
            $reasonType = $attributes['reference_type'] ?? 'manual';

            abort_unless(in_array($reasonType, [...self::TYPES, ...self::LEGACY_TYPES], true), 422, 'Invalid adjustment type.');

            $warehouse = Warehouse::query()
                ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
                ->whereKey((int) ($attributes['warehouse_id'] ?? 0))
                ->first();

            abort_unless($warehouse !== null, 422, 'The selected warehouse is not available for this company.');

            if (! $warehouse->is_active) {
                throw ValidationException::withMessages(['warehouse_id' => 'The selected warehouse is inactive.']);
            }

            $items = $attributes['items'] ?? [];

            if (! is_array($items) || $items === []) {
                throw ValidationException::withMessages(['items' => 'At least one item is required.']);
            }

            $adjustment = new StockAdjustment;
            $adjustment->company_id = $warehouse->company_id;
            $adjustment->branch_id = $warehouse->branch_id;
            $adjustment->warehouse_id = $warehouse->id;
            $adjustment->adjustment_no = $this->numberService->next($warehouse->company_id);
            $adjustment->reference_type = $reasonType;
            $adjustment->adjustment_date = $attributes['adjustment_date'] ?? today()->toDateString();
            $adjustment->reference_number = $attributes['reference_number'] ?? null;
            $adjustment->reason = $attributes['reason'] ?? null;
            $adjustment->notes = $attributes['notes'] ?? null;
            $adjustment->status = 'draft';
            $adjustment->created_by = $actor->id;
            $adjustment->save();

            $this->syncItems($adjustment->refresh(), $items);
            $this->recalculate($adjustment->refresh());

            AuditLogger::record($actor, 'Stock Adjustment Created', 'stock_adjustment', $adjustment->id, $warehouse->company_id, $warehouse->branch_id, [], $adjustment->fresh()?->toArray() ?? []);

            return $adjustment->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, StockAdjustment $adjustment, array $attributes): StockAdjustment
    {
        return DB::transaction(function () use ($actor, $adjustment, $attributes): StockAdjustment {
            abort_unless($adjustment->status === 'draft', 422, 'Only draft adjustments can be edited.');

            $old = $adjustment->toArray();

            if (array_key_exists('warehouse_id', $attributes) && (int) $attributes['warehouse_id'] !== (int) $adjustment->warehouse_id) {
                $warehouse = Warehouse::query()
                    ->when($actor->company_id !== null, fn ($query) => $query->where('company_id', $actor->company_id))
                    ->whereKey((int) $attributes['warehouse_id'])
                    ->first();

                abort_unless($warehouse !== null, 422, 'The selected warehouse is not available for this company.');

                if (! $warehouse->is_active) {
                    throw ValidationException::withMessages(['warehouse_id' => 'The selected warehouse is inactive.']);
                }

                $adjustment->warehouse_id = $warehouse->id;
                $adjustment->branch_id = $warehouse->branch_id;
            }

            if (array_key_exists('reference_type', $attributes)) {
                abort_unless(in_array($attributes['reference_type'], [...self::TYPES, ...self::LEGACY_TYPES], true), 422, 'Invalid adjustment type.');
                $adjustment->reference_type = $attributes['reference_type'];
            }

            $adjustment->fill([
                'adjustment_date' => $attributes['adjustment_date'] ?? $adjustment->adjustment_date,
                'reference_number' => array_key_exists('reference_number', $attributes) ? $attributes['reference_number'] : $adjustment->reference_number,
                'reason' => $attributes['reason'] ?? $adjustment->reason,
                'notes' => array_key_exists('notes', $attributes) ? $attributes['notes'] : $adjustment->notes,
            ]);
            $adjustment->save();

            if (array_key_exists('items', $attributes)) {
                $adjustment->items()->delete();
                $this->syncItems($adjustment->refresh(), $attributes['items']);
            }

            $this->recalculate($adjustment->refresh());

            AuditLogger::record($actor, 'Stock Adjustment Updated', 'stock_adjustment', $adjustment->id, $adjustment->company_id, $adjustment->branch_id, $old, $adjustment->fresh()?->toArray() ?? []);

            return $adjustment->refresh();
        });
    }

    /**
     * Confirm a draft: re-checks live stock under row locks (stale snapshots
     * are rejected instead of silently overwriting newer movements) and then
     * applies every line to inventory with ledger entries.
     */
    public function confirm(User $actor, StockAdjustment $adjustment): StockAdjustment
    {
        return $this->applyConfirmation($actor, $adjustment, 'confirmed');
    }

    /**
     * Legacy entry point kept for stock-take era callers and existing tests.
     * Shares the confirm pipeline (including stale-stock protection) but
     * preserves the historical approved status.
     */
    public function approve(User $actor, StockAdjustment $adjustment): StockAdjustment
    {
        return $this->applyConfirmation($actor, $adjustment, 'approved');
    }

    private function applyConfirmation(User $actor, StockAdjustment $adjustment, string $status): StockAdjustment
    {
        return DB::transaction(function () use ($actor, $adjustment, $status): StockAdjustment {
            $locked = StockAdjustment::query()->whereKey($adjustment->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'draft', 422, 'Only draft adjustments can be confirmed.');

            $locked->loadMissing(['items.product', 'items.batch']);

            abort_unless($locked->items->count() > 0, 422, 'At least one item is required.');

            $warehouse = Warehouse::query()->whereKey($locked->warehouse_id)->firstOrFail();
            abort_unless($warehouse->is_active, 422, 'The warehouse is inactive.');

            foreach ($locked->items as $index => $item) {
                $quantity = (string) $item->quantity;

                $this->assertFresh($locked, $item, $index);

                if (bccomp($quantity, '0', 3) === -1) {
                    $this->assertDecreasable(
                        $warehouse,
                        $item->product,
                        $item->batch,
                        $quantity,
                        $index,
                        'Stock changed since this draft was created. '
                    );
                }

                $this->applyItem($actor, $locked, $item);
            }

            $this->recalculate($locked->refresh());

            $locked->status = $status;
            $locked->approved_by = $actor->id;

            if ($status === 'confirmed') {
                $locked->confirmed_by = $actor->id;
                $locked->confirmed_at = now();
            }

            $locked->save();

            AuditLogger::record($actor, $status === 'confirmed' ? 'Stock Adjustment Confirmed' : 'Stock Adjustment Approved', 'stock_adjustment', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'draft'], ['status' => $status]);

            return $locked->refresh();
        });
    }

    public function cancel(User $actor, StockAdjustment $adjustment, ?string $reason = null): StockAdjustment
    {
        return DB::transaction(function () use ($actor, $adjustment, $reason): StockAdjustment {
            $locked = StockAdjustment::query()->whereKey($adjustment->id)->lockForUpdate()->firstOrFail();

            abort_unless(in_array($locked->status, ['draft', 'approved', 'confirmed'], true), 422, 'Only draft, approved or confirmed adjustments can be cancelled.');

            if ($locked->status === 'draft') {
                $locked->status = 'cancelled';
                $locked->cancelled_by = $actor->id;
                $locked->cancelled_at = now();
                $locked->cancel_reason = $reason;
                $locked->save();

                AuditLogger::record($actor, 'Stock Adjustment Cancelled', 'stock_adjustment', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'draft'], ['status' => 'cancelled']);

                return $locked->refresh();
            }

            $locked->loadMissing(['items.product', 'items.batch']);

            foreach ($locked->items as $index => $item) {
                $this->reverseItem($actor, $locked, $item, $index);
            }

            $locked->status = 'cancelled';
            $locked->cancelled_by = $actor->id;
            $locked->cancelled_at = now();
            $locked->cancel_reason = $reason;
            $locked->save();

            AuditLogger::record($actor, 'Stock Adjustment Cancelled', 'stock_adjustment', $locked->id, $locked->company_id, $locked->branch_id, ['status' => $adjustment->status], ['status' => 'cancelled']);

            return $locked->refresh();
        });
    }

    public function delete(User $actor, StockAdjustment $adjustment): void
    {
        DB::transaction(function () use ($actor, $adjustment): void {
            abort_unless($adjustment->status === 'draft', 422, 'Only draft adjustments can be deleted. Confirmed adjustments already changed stock.');

            $adjustmentId = $adjustment->id;
            $companyId = $adjustment->company_id;
            $branchId = $adjustment->branch_id;

            $adjustment->delete();

            AuditLogger::record($actor, 'Stock Adjustment Deleted', 'stock_adjustment', $adjustmentId, $companyId, $branchId, ['status' => 'draft'], []);
        });
    }

    /** @param array<int, array<string, mixed>> $items */
    private function syncItems(StockAdjustment $adjustment, array $items): void
    {
        $seen = [];

        foreach ($items as $index => $item) {
            $product = Product::query()
                ->where('company_id', $adjustment->company_id)
                ->whereKey((int) ($item['product_id'] ?? 0))
                ->first();

            if ($product === null) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'One of the selected products is not available for this company.']);
            }

            if (! $product->is_active) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => "Product {$product->name} is inactive."]);
            }

            $batch = $this->resolveBatch($adjustment->warehouse, $product, $item['batch_id'] ?? null, $index);

            if ((bool) ($product->track_batch ?? false) && $batch === null) {
                throw ValidationException::withMessages(["items.{$index}.batch_id" => "A batch must be selected for {$product->name}."]);
            }

            $key = $product->id.':'.($batch?->id ?? 0);

            if (isset($seen[$key])) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'Each product/batch may appear only once per adjustment.']);
            }

            $seen[$key] = true;

            $unitId = $this->resolveUnit($adjustment->company_id, $product, $item['unit_id'] ?? null, $index);

            if (array_key_exists('physical_quantity', $item) && $item['physical_quantity'] !== null && $item['physical_quantity'] !== '') {
                $this->syncPhysicalItem($adjustment, $index, $item, $product, $batch, $unitId);
            } else {
                $this->syncSignedItem($adjustment, $index, $item, $product, $batch, $unitId);
            }
        }
    }

    /**
     * Reconciliation input: the user counts physical stock, the server owns
     * everything else (system snapshot, difference, type, valuation).
     *
     * @param  array<string, mixed>  $item
     */
    private function syncPhysicalItem(StockAdjustment $adjustment, int $index, array $item, Product $product, ?Batch $batch, ?int $unitId): void
    {
        $physical = (string) ($item['physical_quantity'] ?? '');

        if (! is_numeric($physical) || bccomp($physical, '0', 3) === -1) {
            throw ValidationException::withMessages(["items.{$index}.physical_quantity" => 'Physical quantity must be zero or greater.']);
        }

        $physical = bcadd($physical, '0', 3);
        $system = $this->systemQuantity($adjustment->company_id, $adjustment->warehouse_id, $product->id, $batch?->id);
        $difference = bcsub($physical, $system, 3);

        if (bccomp($difference, '0', 3) === 0) {
            throw ValidationException::withMessages(["items.{$index}.physical_quantity" => "No adjustment required for {$product->name}: physical quantity already matches system stock ({$system})."]);
        }

        // Decreases are validated against live availability now so a draft
        // can never promise stock that does not exist.
        if (bccomp($difference, '0', 3) === -1) {
            $this->assertDecreasable($adjustment->warehouse, $product, $batch, $difference, $index);
        }

        $unitCost = $this->resolveUnitCost($adjustment->company_id, $adjustment->warehouse_id, $product, $batch);

        $adjustment->items()->create([
            'company_id' => $adjustment->company_id,
            'product_id' => $product->id,
            'batch_id' => $batch?->id,
            'unit_id' => $unitId,
            'quantity' => $difference,
            'system_quantity' => $system,
            'physical_quantity' => $physical,
            'adjustment_type' => bccomp($difference, '0', 3) === 1 ? 'increase' : 'decrease',
            'unit_cost' => $unitCost,
            'line_value' => bcmul(str_replace('-', '', $difference), $unitCost, 2),
            'reason' => isset($item['reason']) && $item['reason'] !== '' ? trim((string) $item['reason']) : null,
        ]);
    }

    /**
     * Legacy signed-quantity input kept for API/StockTake-era callers.
     *
     * @param  array<string, mixed>  $item
     */
    private function syncSignedItem(StockAdjustment $adjustment, int $index, array $item, Product $product, ?Batch $batch, ?int $unitId): void
    {
        $quantity = (string) ($item['quantity'] ?? '0');

        if (bccomp($quantity, '0', 3) === 0) {
            throw ValidationException::withMessages(["items.{$index}.quantity" => 'Adjustment quantity cannot be zero.']);
        }

        // Decreases are validated against live availability now so a
        // draft can never promise stock that does not exist.
        if (bccomp($quantity, '0', 3) === -1) {
            $this->assertDecreasable($adjustment->warehouse, $product, $batch, $quantity, $index);
        }

        $unitCost = bcadd((string) ($item['unit_cost'] ?? 0), '0', 4);

        $adjustment->items()->create([
            'company_id' => $adjustment->company_id,
            'product_id' => $product->id,
            'batch_id' => $batch?->id,
            'unit_id' => $unitId,
            'quantity' => $quantity,
            'system_quantity' => $this->systemQuantity($adjustment->company_id, $adjustment->warehouse_id, $product->id, $batch?->id),
            'physical_quantity' => null,
            'adjustment_type' => bccomp($quantity, '0', 3) === 1 ? 'increase' : 'decrease',
            'unit_cost' => $unitCost,
            'line_value' => bcmul(str_replace('-', '', $quantity), $unitCost, 2),
            'reason' => isset($item['reason']) && $item['reason'] !== '' ? trim((string) $item['reason']) : null,
        ]);
    }

    private function recalculate(StockAdjustment $adjustment): void
    {
        $items = 0;
        $increase = '0';
        $decrease = '0';
        $value = '0';

        foreach ($adjustment->items()->orderBy('id')->get() as $item) {
            $items++;
            $qty = (string) ($item->quantity ?? 0);

            if (bccomp($qty, '0', 3) === 1) {
                $increase = bcadd($increase, $qty, 3);
            } else {
                $decrease = bcadd($decrease, str_replace('-', '', $qty), 3);
            }

            $value = bcadd($value, (string) ($item->line_value ?? 0), 2);
        }

        $adjustment->total_items = $items;
        $adjustment->total_increase_quantity = $increase;
        $adjustment->total_decrease_quantity = $decrease;
        $adjustment->total_adjustment_value = $value;
        $adjustment->save();
    }

    private function resolveBatch(Warehouse $warehouse, Product $product, mixed $batchId, int $index): ?Batch
    {
        if ($batchId === null || (int) $batchId === 0) {
            return null;
        }

        $batch = Batch::query()
            ->where('company_id', $warehouse->company_id)
            ->whereKey((int) $batchId)
            ->first();

        if ($batch === null) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => 'One of the selected batches is invalid.']);
        }

        if ($batch->product_id !== $product->id) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} does not belong to {$product->name}."]);
        }

        if ($batch->warehouse_id !== $warehouse->id) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} is stored in a different warehouse."]);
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

    private function systemQuantity(int $companyId, int $warehouseId, int $productId, ?int $batchId, bool $lock = false): string
    {
        $level = StockLevel::query()
            ->where('company_id', $companyId)
            ->where('warehouse_id', $warehouseId)
            ->where('product_id', $productId)
            ->when($batchId === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $batchId))
            ->when($lock, fn ($query) => $query->lockForUpdate())
            ->first(['quantity']);

        return $level === null ? '0.000' : bcadd((string) ($level->quantity ?? 0), '0', 3);
    }

    private function resolveUnitCost(int $companyId, int $warehouseId, Product $product, ?Batch $batch): string
    {
        $level = StockLevel::query()
            ->where('company_id', $companyId)
            ->where('warehouse_id', $warehouseId)
            ->where('product_id', $product->id)
            ->when($batch === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $batch->id))
            ->first(['avg_cost']);

        // Raw originals keep the stored four-decimal precision; the model
        // money casts would round 10.1234 down to 10.12 before it is blended
        // into the moving average.
        if ($level !== null && bccomp((string) ($level->getRawOriginal('avg_cost') ?? 0), '0', 4) === 1) {
            return bcadd((string) $level->getRawOriginal('avg_cost'), '0', 4);
        }

        if ($batch !== null && bccomp((string) ($batch->getRawOriginal('unit_cost') ?? 0), '0', 4) === 1) {
            return bcadd((string) $batch->getRawOriginal('unit_cost'), '0', 4);
        }

        return bcadd((string) ($product->getRawOriginal('cost_price') ?? 0), '0', 4);
    }

    /**
     * Stale-stock guard: reconciliation snapshots must still describe live
     * inventory at confirm time, otherwise newer movements would be silently
     * overwritten by an outdated count.
     */
    private function assertFresh(StockAdjustment $adjustment, StockAdjustmentItem $item, int $index): void
    {
        if ($item->system_quantity === null) {
            return;
        }

        // Locking read: a non-locking read would validate the snapshot against
        // a stale value and let a concurrent sale slip underneath the count.
        $live = $this->systemQuantity($adjustment->company_id, $adjustment->warehouse_id, $item->product_id, $item->batch_id, true);
        $snapshot = bcadd((string) $item->system_quantity, '0', 3);

        if (bccomp($live, $snapshot, 3) !== 0) {
            $label = $item->batch !== null ? "{$item->product->name} ({$item->batch->batch_no})" : $item->product->name;

            throw ValidationException::withMessages([
                "items.{$index}.physical_quantity" => "The stock quantity for {$label} has changed since this adjustment was created (was {$snapshot}, now {$live}). Please refresh the stock quantity and review the adjustment before confirming.",
            ]);
        }
    }

    private function assertDecreasable(Warehouse $warehouse, Product $product, ?Batch $batch, string $quantity, int $index, string $prefix = ''): void
    {
        $level = StockLevel::query()->where([
            'company_id' => $warehouse->company_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $product->id,
            'batch_id' => $batch?->id,
        ])->first();

        $available = $level === null ? '0' : bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3);

        if (bccomp($available, bcsub('0', $quantity, 3), 3) === -1) {
            $label = $batch !== null ? "{$product->name} ({$batch->batch_no})" : $product->name;

            throw ValidationException::withMessages(["items.{$index}.quantity" => "{$prefix}Only {$available} is available for {$label}."]);
        }
    }

    private function applyItem(User $actor, StockAdjustment $adjustment, StockAdjustmentItem $item): void
    {
        $quantity = (string) $item->quantity;

        // Server-side valuation refresh for reconciliation lines: the locked
        // level/batch is the source of truth, never the submitted cost.
        if ($item->physical_quantity !== null) {
            $unitCost = $this->resolveUnitCost($adjustment->company_id, $adjustment->warehouse_id, $item->product, $item->batch);
            $item->unit_cost = $unitCost;
            $item->line_value = bcmul(str_replace('-', '', $quantity), $unitCost, 2);
            $item->save();
        }

        $unitCost = (string) ($item->unit_cost ?? 0);

        $identity = [
            'company_id' => $adjustment->company_id,
            'warehouse_id' => $adjustment->warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
        ];

        $level = StockLevel::query()->where($identity)->lockForUpdate()->first();
        $created = false;

        if ($level === null) {
            // The stock identity is unique (a generated column coalesces the
            // NULL batch). When a concurrent posting wins the INSERT,
            // createOrFirst returns that row and it is re-locked, so two
            // confirmations can never apply a delta to a stale snapshot.
            $level = StockLevel::query()->createOrFirst($identity, [
                'branch_id' => $adjustment->branch_id,
                'quantity' => bccomp($quantity, '0', 3) === 1 ? $quantity : '0',
                'reserved_quantity' => 0,
                'avg_cost' => $unitCost,
                'last_received_at' => bccomp($quantity, '0', 3) === 1 ? now() : null,
            ]);

            $created = $level->wasRecentlyCreated;

            if (! $created) {
                $level = StockLevel::query()->whereKey($level->id)->lockForUpdate()->firstOrFail();
            }
        }

        if (! $created) {
            $previousQty = (string) ($level->quantity ?? 0);
            $newQty = bcadd($previousQty, $quantity, 3);

            abort_unless(bccomp($newQty, '0', 3) !== -1, 422, 'Adjustment would drive stock below zero.');
            abort_unless(bccomp($newQty, (string) ($level->reserved_quantity ?? 0), 3) !== -1, 422, 'Adjustment would eat into reserved stock.');

            if (bccomp($quantity, '0', 3) === 1 && bccomp($unitCost, '0', 4) === 1) {
                $previousCost = (string) ($level->getRawOriginal('avg_cost') ?? 0);
                $level->avg_cost = bccomp($newQty, '0', 3) === 1
                    ? bcdiv(bcadd(bcmul($previousQty, $previousCost, 6), bcmul($quantity, $unitCost, 6), 6), $newQty, 4)
                    : $unitCost;
                $level->last_received_at = now();
            }

            $level->quantity = $newQty;
            $level->save();
        }

        if ($item->batch_id !== null) {
            $batch = Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first();

            if ($batch !== null) {
                $remaining = bcadd((string) ($batch->remaining_qty ?? 0), $quantity, 3);
                abort_unless(bccomp($remaining, '0', 3) !== -1, 422, "Adjustment would drive batch {$batch->batch_no} below zero.");
                $batch->remaining_qty = $remaining;
                $batch->received_qty = bccomp($quantity, '0', 3) === 1
                    ? bcadd((string) ($batch->received_qty ?? 0), $quantity, 3)
                    : ($batch->received_qty ?? 0);
                $batch->status = bccomp($remaining, '0', 3) === 0 ? 'exhausted' : 'active';
                $batch->save();
            }
        }

        StockMovement::query()->create([
            'company_id' => $adjustment->company_id,
            'branch_id' => $adjustment->branch_id,
            'warehouse_id' => $adjustment->warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
            'reference_type' => 'stock_adjustment',
            'reference_id' => $adjustment->id,
            'reference_no' => $adjustment->adjustment_no ?? "ADJ-{$adjustment->id}",
            'movement_type' => MovementQuantity::direction($quantity),
            'quantity' => MovementQuantity::absolute($quantity),
            'unit_cost' => $unitCost,
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => $item->reason ?? $adjustment->reason,
            'created_by' => $actor->id,
        ]);
    }

    private function reverseItem(User $actor, StockAdjustment $adjustment, StockAdjustmentItem $item, int $index): void
    {
        $quantity = (string) $item->quantity;
        $mirror = bcadd($quantity[0] === '-' ? substr($quantity, 1) : '-'.$quantity, '0', 3);

        $identity = [
            'company_id' => $adjustment->company_id,
            'warehouse_id' => $adjustment->warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
        ];

        $level = StockLevel::query()->where($identity)->lockForUpdate()->first();
        $created = false;

        if ($level === null) {
            $level = StockLevel::query()->createOrFirst($identity, [
                'branch_id' => $adjustment->branch_id,
                'quantity' => bccomp($mirror, '0', 3) === 1 ? $mirror : '0',
                'reserved_quantity' => 0,
                'avg_cost' => (string) ($item->unit_cost ?? 0),
            ]);

            $created = $level->wasRecentlyCreated;

            if (! $created) {
                $level = StockLevel::query()->whereKey($level->id)->lockForUpdate()->firstOrFail();
            }
        }

        if (! $created) {
            $newQty = bcadd((string) ($level->quantity ?? 0), $mirror, 3);
            abort_unless(bccomp($newQty, '0', 3) !== -1, 422, 'Cancellation would drive stock below zero.');
            // Reversing an increase lowers the on-hand quantity; it must never
            // fall under what open orders already reserved (also a database
            // CHECK, which would surface as an opaque 500).
            abort_unless(
                bccomp($newQty, (string) ($level->reserved_quantity ?? 0), 3) !== -1,
                422,
                'Cancellation would eat into stock reserved by open orders. Release those reservations first.'
            );
            $level->quantity = $newQty;
            $level->save();
        }

        if ($item->batch_id !== null) {
            $batch = Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first();

            if ($batch !== null) {
                $remaining = bcadd((string) ($batch->remaining_qty ?? 0), $mirror, 3);
                abort_unless(bccomp($remaining, '0', 3) !== -1, 422, "Cancellation would drive batch {$batch->batch_no} below zero.");
                $batch->remaining_qty = $remaining;

                if (($batch->status ?? null) === 'exhausted' && bccomp($remaining, '0', 3) === 1) {
                    $batch->status = 'active';
                }

                $batch->save();
            }
        }

        $referenceNo = ($adjustment->adjustment_no ?? "ADJ-{$adjustment->id}").'-REV';

        StockMovement::query()->create([
            'company_id' => $adjustment->company_id,
            'branch_id' => $adjustment->branch_id,
            'warehouse_id' => $adjustment->warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
            'reference_type' => 'stock_adjustment',
            'reference_id' => $adjustment->id,
            'reference_no' => $referenceNo,
            'movement_type' => MovementQuantity::direction($mirror),
            'quantity' => MovementQuantity::absolute($mirror),
            'unit_cost' => (string) ($item->unit_cost ?? 0),
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => 'Reversal of '.($adjustment->adjustment_no ?? "ADJ-{$adjustment->id}"),
            'created_by' => $actor->id,
        ]);
    }
}
