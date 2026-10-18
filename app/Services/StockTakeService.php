<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Product;
use App\Models\StockAdjustment;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\StockTake;
use App\Models\StockTakeItem;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\AuditLogger;
use App\Support\MovementQuantity;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockTakeService
{
    public function __construct(private readonly StockTakeNumberService $numberService) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): StockTake
    {
        return DB::transaction(function () use ($actor, $attributes): StockTake {
            $companyId = $actor->company_id;

            $warehouse = Warehouse::query()
                ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
                ->whereKey((int) ($attributes['warehouse_id'] ?? 0))
                ->first();

            abort_unless($warehouse !== null, 422, 'The selected warehouse is not available for this company.');

            if (! $warehouse->is_active) {
                throw ValidationException::withMessages(['warehouse_id' => 'The selected warehouse is inactive.']);
            }

            $open = StockTake::query()
                ->where('company_id', $warehouse->company_id)
                ->where('warehouse_id', $warehouse->id)
                ->whereIn('status', ['in_progress', 'pending_approval'])
                ->exists();

            abort_unless(! $open, 422, 'This warehouse already has an open stock take. Finish it first.');

            $take = new StockTake;
            $take->company_id = $warehouse->company_id;
            $take->branch_id = $warehouse->branch_id;
            $take->warehouse_id = $warehouse->id;
            $take->stock_take_no = $this->numberService->next($warehouse->company_id);
            $take->take_date = $attributes['take_date'] ?? today()->toDateString();
            $take->notes = $attributes['notes'] ?? null;
            $take->status = 'in_progress';
            $take->started_by = $actor->id;
            $take->started_at = now();
            $take->save();

            $levels = StockLevel::query()
                ->where('stock_levels.company_id', $warehouse->company_id)
                ->where('stock_levels.warehouse_id', $warehouse->id)
                ->where('stock_levels.quantity', '<>', 0)
                ->join('products', 'products.id', '=', 'stock_levels.product_id')
                ->when(! empty($attributes['product_ids']), fn ($query) => $query->whereIn('stock_levels.product_id', $attributes['product_ids']))
                ->when(! empty($attributes['category_id']), fn ($query) => $query->where('products.category_id', (int) $attributes['category_id']))
                ->when(! empty($attributes['brand_id']), fn ($query) => $query->where('products.brand_id', (int) $attributes['brand_id']))
                ->get(['stock_levels.product_id', 'stock_levels.batch_id', 'stock_levels.quantity']);

            if ($levels->isEmpty()) {
                throw ValidationException::withMessages(['warehouse_id' => 'There is no non-zero stock to count for the selected scope.']);
            }

            foreach ($levels as $level) {
                $take->items()->create([
                    'company_id' => $warehouse->company_id,
                    'branch_id' => $warehouse->branch_id,
                    'warehouse_id' => $warehouse->id,
                    'product_id' => $level->product_id,
                    'batch_id' => $level->batch_id,
                    'system_quantity' => $level->quantity,
                    'physical_quantity' => null,
                    'difference' => null,
                ]);
            }

            AuditLogger::record($actor, 'Stock Take Started', 'stock_take', $take->id, $warehouse->company_id, $warehouse->branch_id, [], ['warehouse_id' => $warehouse->id, 'lines' => $levels->count()]);

            return $take->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function count(User $actor, StockTake $take, array $attributes): StockTake
    {
        return DB::transaction(function () use ($actor, $take, $attributes): StockTake {
            $locked = StockTake::query()->whereKey($take->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'in_progress', 422, 'Only in-progress takes accept counts.');

            $items = $attributes['items'] ?? [];

            if (! is_array($items) || $items === []) {
                throw ValidationException::withMessages(['items' => 'At least one count is required.']);
            }

            $lines = $locked->items()->get()->keyBy('id');

            foreach ($items as $index => $entry) {
                $physical = (string) ($entry['physical_quantity'] ?? '');

                if (! is_numeric($physical) || bccomp($physical, '0', 3) === -1) {
                    throw ValidationException::withMessages(["items.{$index}.physical_quantity" => 'Counted quantity must be zero or greater.']);
                }

                $lineId = (int) ($entry['take_item_id'] ?? 0);

                if ($lineId > 0) {
                    $line = $lines->get($lineId);

                    if ($line === null) {
                        throw ValidationException::withMessages(["items.{$index}.take_item_id" => 'The selected count line does not belong to this take.']);
                    }

                    $this->recordCount($locked, $line, $physical);

                    continue;
                }

                // Extra found stock: a line outside the snapshot.
                $product = Product::query()
                    ->where('company_id', $locked->company_id)
                    ->whereKey((int) ($entry['product_id'] ?? 0))
                    ->first();

                if ($product === null) {
                    throw ValidationException::withMessages(["items.{$index}.product_id" => 'One of the selected products is not available for this company.']);
                }

                $batch = $this->resolveBatch($locked, $product, $entry['batch_id'] ?? null, $index);

                $exists = $locked->items()
                    ->where('product_id', $product->id)
                    ->where('batch_id', $batch?->id)
                    ->exists();

                if ($exists) {
                    throw ValidationException::withMessages(["items.{$index}.product_id" => 'This product/batch already has a count line. Update it instead.']);
                }

                $system = (string) (StockLevel::query()->where([
                    'company_id' => $locked->company_id,
                    'warehouse_id' => $locked->warehouse_id,
                    'product_id' => $product->id,
                    'batch_id' => $batch?->id,
                ])->value('quantity') ?? 0);

                $line = $locked->items()->create([
                    'company_id' => $locked->company_id,
                    'branch_id' => $locked->branch_id,
                    'warehouse_id' => $locked->warehouse_id,
                    'product_id' => $product->id,
                    'batch_id' => $batch?->id,
                    'system_quantity' => $system,
                    'physical_quantity' => $physical,
                    'difference' => bcsub($physical, $system, 3),
                ]);

                $this->recordCount($locked, $line->refresh(), $physical);
            }

            AuditLogger::record($actor, 'Stock Take Counted', 'stock_take', $locked->id, $locked->company_id, $locked->branch_id, [], ['counted' => count($items)]);

            return $locked->refresh();
        });
    }

    public function submit(User $actor, StockTake $take): StockTake
    {
        return DB::transaction(function () use ($actor, $take): StockTake {
            abort_unless($take->status === 'in_progress', 422, 'Only in-progress takes can be submitted.');

            $uncounted = $take->items()->whereNull('physical_quantity')->count();

            abort_unless($uncounted === 0, 422, "{$uncounted} line(s) are still uncounted. Count every line before submitting.");

            $take->status = 'pending_approval';
            $take->save();

            AuditLogger::record($actor, 'Stock Take Submitted', 'stock_take', $take->id, $take->company_id, $take->branch_id, ['status' => 'in_progress'], ['status' => 'pending_approval']);

            return $take->refresh();
        });
    }

    public function approve(User $actor, StockTake $take): StockTake
    {
        return DB::transaction(function () use ($actor, $take): StockTake {
            $locked = StockTake::query()->whereKey($take->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'pending_approval', 422, 'Only submitted takes can be approved.');

            $locked->loadMissing(['items.product', 'items.batch']);

            foreach ($locked->items as $index => $item) {
                $this->assertSnapshotFresh($locked, $item, $index);
            }

            $adjustment = new StockAdjustment;
            $adjustment->company_id = $locked->company_id;
            $adjustment->branch_id = $locked->branch_id;
            $adjustment->warehouse_id = $locked->warehouse_id;
            $adjustment->adjustment_no = app(StockAdjustmentNumberService::class)->next($locked->company_id);
            $adjustment->reference_type = 'stock_take';
            $adjustment->reference_id = $locked->id;
            $adjustment->adjustment_date = $locked->take_date ?? today()->toDateString();
            $adjustment->reason = 'Variance application for stock take '.($locked->stock_take_no ?? "#{$locked->id}")." at {$locked->warehouse?->name}";
            $adjustment->status = 'approved';
            $adjustment->approved_by = $actor->id;
            $adjustment->created_by = $locked->started_by;
            $adjustment->save();

            foreach ($locked->items as $index => $item) {
                $diff = (string) ($item->difference ?? 0);

                if (bccomp($diff, '0', 3) === 0) {
                    continue;
                }

                $this->applyDifference($actor, $locked, $item, $diff, $index);

                $adjustment->items()->create([
                    'company_id' => $locked->company_id,
                    'product_id' => $item->product_id,
                    'batch_id' => $item->batch_id,
                    'quantity' => $diff,
                    'system_quantity' => (string) ($item->system_quantity ?? 0),
                    'physical_quantity' => (string) ($item->physical_quantity ?? 0),
                    'adjustment_type' => bccomp($diff, '0', 3) === 1 ? 'increase' : 'decrease',
                    'unit_cost' => (string) ($item->unit_cost ?? 0),
                    'line_value' => (string) ($item->difference_value ?? 0),
                    'reason' => "Counted {$item->physical_quantity} vs system {$item->system_quantity}",
                ]);
            }

            $this->recalculateAdjustmentTotals($adjustment->refresh());

            $locked->status = 'approved';
            $locked->approved_by = $actor->id;
            $locked->approved_at = now();
            $locked->save();

            AuditLogger::record($actor, 'Stock Take Approved', 'stock_take', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'pending_approval'], ['status' => 'approved']);

            return $locked->refresh();
        });
    }

    public function cancel(User $actor, StockTake $take, ?string $reason = null): StockTake
    {
        return DB::transaction(function () use ($actor, $take, $reason): StockTake {
            $locked = StockTake::query()->whereKey($take->id)->lockForUpdate()->firstOrFail();

            abort_unless(in_array($locked->status, ['in_progress', 'pending_approval'], true), 422, 'Only open stock takes can be cancelled.');

            $from = $locked->status;
            $locked->status = 'cancelled';
            $locked->cancelled_by = $actor->id;
            $locked->cancelled_at = now();
            $locked->cancel_reason = $reason;
            $locked->save();

            AuditLogger::record($actor, 'Stock Take Cancelled', 'stock_take', $locked->id, $locked->company_id, $locked->branch_id, ['status' => $from], ['status' => 'cancelled']);

            return $locked->refresh();
        });
    }

    public function delete(User $actor, StockTake $take): void
    {
        DB::transaction(function () use ($actor, $take): void {
            abort_unless(in_array($take->status, ['in_progress', 'pending_approval'], true), 422, 'Approved takes cannot be deleted. They already changed stock.');

            $takeId = $take->id;
            $companyId = $take->company_id;
            $branchId = $take->branch_id;

            $take->delete();

            AuditLogger::record($actor, 'Stock Take Deleted', 'stock_take', $takeId, $companyId, $branchId, ['status' => $take->status], []);
        });
    }

    /**
     * Persist one counted line: difference plus valuation snapshot from the
     * existing inventory cost architecture (level average, then batch cost,
     * then product cost). Empty stays untouched upstream — only explicit
     * counts reach here.
     */
    private function recordCount(StockTake $take, StockTakeItem $line, string $physical): void
    {
        $line->physical_quantity = $physical;
        $line->difference = bcsub($physical, (string) ($line->system_quantity ?? 0), 3);

        $unitCost = $this->resolveUnitCost($take, $line);
        $line->unit_cost = $unitCost;
        $line->difference_value = bcmul(str_replace('-', '', (string) $line->difference), $unitCost, 2);
        $line->save();
    }

    private function resolveUnitCost(StockTake $take, StockTakeItem $line): string
    {
        $level = StockLevel::query()->where([
            'company_id' => $take->company_id,
            'warehouse_id' => $take->warehouse_id,
            'product_id' => $line->product_id,
            'batch_id' => $line->batch_id,
        ])->first(['avg_cost']);

        if ($level !== null && bccomp((string) ($level->avg_cost ?? 0), '0', 4) === 1) {
            return bcadd((string) $level->avg_cost, '0', 4);
        }

        if ($line->relationLoaded('batch') && $line->batch !== null && bccomp((string) ($line->batch->unit_cost ?? 0), '0', 4) === 1) {
            return bcadd((string) $line->batch->unit_cost, '0', 4);
        }

        $product = $line->relationLoaded('product') && $line->product !== null
            ? $line->product
            : Product::query()->whereKey($line->product_id)->first();

        return bcadd((string) ($product->cost_price ?? 0), '0', 4);
    }

    /**
     * Stale-count guard: the snapshot taken when counting started must still
     * describe live inventory. Otherwise another movement slipped in between
     * and the old difference would silently overwrite it.
     */
    private function assertSnapshotFresh(StockTake $take, StockTakeItem $item, int $index): void
    {
        $live = StockLevel::query()->where([
            'company_id' => $take->company_id,
            'warehouse_id' => $take->warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
        ])->lockForUpdate()->first();

        $liveQty = $live === null ? '0.000' : bcadd((string) ($live->quantity ?? 0), '0', 3);
        $snapshot = bcadd((string) ($item->system_quantity ?? 0), '0', 3);

        if (bccomp($liveQty, $snapshot, 3) !== 0) {
            $label = $item->batch !== null ? "{$item->product->name} ({$item->batch->batch_no})" : $item->product->name;

            throw ValidationException::withMessages([
                'apply' => "Stock changed since the count for {$label} (was {$snapshot}, now {$liveQty}). Recount the line before applying.",
            ]);
        }
    }

    private function recalculateAdjustmentTotals(StockAdjustment $adjustment): void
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

    private function resolveBatch(StockTake $take, Product $product, mixed $batchId, int $index): ?Batch
    {
        if ($batchId === null || (int) $batchId === 0) {
            return null;
        }

        $batch = Batch::query()->where('company_id', $take->company_id)->whereKey((int) $batchId)->first();

        if ($batch === null) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => 'One of the selected batches is invalid.']);
        }

        if ($batch->product_id !== $product->id) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} does not belong to {$product->name}."]);
        }

        if ($batch->warehouse_id !== $take->warehouse_id) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} is stored in a different warehouse."]);
        }

        return $batch;
    }

    private function applyDifference(User $actor, StockTake $take, StockTakeItem $item, string $diff, int $index): void
    {
        $level = StockLevel::query()->where([
            'company_id' => $take->company_id,
            'warehouse_id' => $take->warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
        ])->lockForUpdate()->first();

        if ($level === null) {
            abort_unless(bccomp($diff, '0', 3) === 1, 422, 'Stock changed since the count. A decrease can no longer be applied.');

            $level = StockLevel::query()->create([
                'company_id' => $take->company_id,
                'branch_id' => $take->branch_id,
                'warehouse_id' => $take->warehouse_id,
                'product_id' => $item->product_id,
                'batch_id' => $item->batch_id,
                'quantity' => $diff,
                'reserved_quantity' => 0,
                'avg_cost' => 0,
                'last_received_at' => now(),
                'last_counted_at' => now(),
            ]);
        } else {
            $newQty = bcadd((string) ($level->quantity ?? 0), $diff, 3);

            abort_unless(bccomp($newQty, '0', 3) !== -1, 422, 'Stock changed since the count. This variance would drive stock below zero.');
            abort_unless(bccomp($newQty, (string) ($level->reserved_quantity ?? 0), 3) !== -1, 422, 'Stock changed since the count. This variance would eat into reserved stock.');

            $level->quantity = $newQty;
            $level->last_counted_at = now();
            $level->save();
        }

        if ($item->batch_id !== null) {
            $batch = Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first();

            if ($batch !== null) {
                $remaining = bcadd((string) ($batch->remaining_qty ?? 0), $diff, 3);
                abort_unless(bccomp($remaining, '0', 3) !== -1, 422, "Stock changed since the count. Batch {$batch->batch_no} would go below zero.");
                $batch->remaining_qty = $remaining;

                if (bccomp($diff, '0', 3) === 1) {
                    $batch->received_qty = bcadd((string) ($batch->received_qty ?? 0), $diff, 3);
                }

                $batch->status = bccomp($remaining, '0', 3) === 0 ? 'exhausted' : 'active';
                $batch->save();
            }
        }

        StockMovement::query()->create([
            'company_id' => $take->company_id,
            'branch_id' => $take->branch_id,
            'warehouse_id' => $take->warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
            'reference_type' => 'stock_take',
            'reference_id' => $take->id,
            'reference_no' => $take->stock_take_no ?? "STK-{$take->id}",
            'movement_type' => MovementQuantity::direction($diff),
            'quantity' => MovementQuantity::absolute($diff),
            'unit_cost' => (string) ($level->avg_cost ?? 0),
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => "Counted {$item->physical_quantity} vs system {$item->system_quantity}",
            'created_by' => $actor->id,
        ]);
    }
}
