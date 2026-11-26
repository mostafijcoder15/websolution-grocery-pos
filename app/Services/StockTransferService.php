<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Product;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\StockTransfer;
use App\Models\StockTransferItem;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class StockTransferService
{
    public function __construct(private readonly StockTransferNumberService $numberService) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): StockTransfer
    {
        return DB::transaction(function () use ($actor, $attributes): StockTransfer {
            $companyId = $actor->company_id;
            [$from, $to] = $this->resolveWarehouses($companyId, $attributes);

            $transfer = new StockTransfer;
            $transfer->company_id = $from->company_id;
            $transfer->transfer_no = $this->numberService->next($from->company_id);
            $transfer->from_branch_id = $from->branch_id;
            $transfer->from_warehouse_id = $from->id;
            $transfer->to_branch_id = $to->branch_id;
            $transfer->to_warehouse_id = $to->id;
            $transfer->transfer_date = $attributes['transfer_date'] ?? today()->toDateString();
            $transfer->expected_receive_date = $attributes['expected_receive_date'] ?? null;
            $transfer->status = 'draft';
            $transfer->note = $attributes['note'] ?? null;
            $transfer->created_by = $actor->id;
            $transfer->save();

            $this->syncItems($transfer, $attributes['items'] ?? []);

            AuditLogger::record($actor, 'Stock Transfer Created', 'stock_transfer', $transfer->id, $from->company_id, $from->branch_id, [], $transfer->fresh()?->toArray() ?? []);

            return $transfer->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, StockTransfer $transfer, array $attributes): StockTransfer
    {
        return DB::transaction(function () use ($actor, $transfer, $attributes): StockTransfer {
            abort_unless($transfer->status === 'draft', 422, 'Only draft transfers can be edited.');

            $old = $transfer->toArray();

            // Lines carry batch ids that are bound to the source warehouse.
            // Changing the source without re-selecting the lines would leave
            // batches that can never be dispatched again.
            $newFromId = (int) ($attributes['from_warehouse_id'] ?? $transfer->from_warehouse_id);

            if ($newFromId !== (int) $transfer->from_warehouse_id && ! array_key_exists('items', $attributes)) {
                throw ValidationException::withMessages(['items' => 'Re-select the transfer items when changing the source warehouse.']);
            }

            if (array_key_exists('from_warehouse_id', $attributes) || array_key_exists('to_warehouse_id', $attributes)) {
                [$from, $to] = $this->resolveWarehouses($transfer->company_id, [
                    'from_warehouse_id' => $attributes['from_warehouse_id'] ?? $transfer->from_warehouse_id,
                    'to_warehouse_id' => $attributes['to_warehouse_id'] ?? $transfer->to_warehouse_id,
                ]);
                $transfer->from_branch_id = $from->branch_id;
                $transfer->from_warehouse_id = $from->id;
                $transfer->to_branch_id = $to->branch_id;
                $transfer->to_warehouse_id = $to->id;
            }

            foreach (['transfer_date', 'expected_receive_date', 'note'] as $field) {
                if (array_key_exists($field, $attributes)) {
                    $transfer->{$field} = $attributes[$field];
                }
            }

            // A partial PATCH of only one date must still honour the pair:
            // the request can only validate the fields it received.
            if ($transfer->transfer_date !== null
                && $transfer->expected_receive_date !== null
                && $transfer->expected_receive_date->lt($transfer->transfer_date)) {
                throw ValidationException::withMessages(['expected_receive_date' => 'Expected receive date must be on or after the transfer date.']);
            }

            $transfer->save();

            if (array_key_exists('items', $attributes)) {
                $transfer->items()->delete();
                $this->syncItems($transfer->refresh(), $attributes['items']);
            }

            AuditLogger::record($actor, 'Stock Transfer Updated', 'stock_transfer', $transfer->id, $transfer->company_id, $transfer->from_branch_id, $old, $transfer->fresh()?->toArray() ?? []);

            return $transfer->refresh();
        });
    }

    /**
     * Dispatch a draft: deduct every line from the source warehouse and
     * move the transfer to in_transit.
     */
    public function dispatch(User $actor, StockTransfer $transfer): StockTransfer
    {
        return DB::transaction(function () use ($actor, $transfer): StockTransfer {
            $locked = StockTransfer::query()->whereKey($transfer->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'draft', 422, 'Only draft transfers can be dispatched.');
            abort_unless($locked->items()->exists(), 422, 'Transfers without items cannot be dispatched.');

            $from = Warehouse::query()->whereKey($locked->from_warehouse_id)->firstOrFail();
            abort_unless($from->is_active, 422, 'The source warehouse is inactive.');

            // Stock that leaves the source must have a live destination; a
            // deactivated destination would strand the transfer in transit.
            $to = Warehouse::query()->whereKey($locked->to_warehouse_id)->first();
            abort_unless($to !== null, 422, 'The destination warehouse is no longer available.');
            abort_unless($to->is_active, 422, 'The destination warehouse is inactive. Reactivate it or cancel this transfer.');

            $locked->loadMissing(['items.product', 'items.batch']);

            foreach ($locked->items as $index => $item) {
                $this->assertSourceAvailable($locked, $item, $index);
            }

            foreach ($locked->items as $item) {
                $this->deductSource($actor, $locked, $item);
            }

            $locked->status = 'in_transit';
            $locked->dispatched_by = $actor->id;
            $locked->dispatched_at = now();
            $locked->save();

            AuditLogger::record($actor, 'Stock Transfer Dispatched', 'stock_transfer', $locked->id, $locked->company_id, $locked->from_branch_id, ['status' => 'draft'], ['status' => 'in_transit']);

            return $locked->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function receive(User $actor, StockTransfer $transfer, array $attributes): StockTransfer
    {
        return DB::transaction(function () use ($actor, $transfer, $attributes): StockTransfer {
            $locked = StockTransfer::query()->whereKey($transfer->id)->lockForUpdate()->firstOrFail();

            abort_unless(in_array($locked->status, ['in_transit', 'partial'], true), 422, 'Only in-transit transfers can be received.');

            $dest = Warehouse::query()->whereKey($locked->to_warehouse_id)->first();
            abort_unless($dest !== null && $dest->is_active, 422, 'The destination warehouse is no longer available.');

            $items = $attributes['items'] ?? [];

            if (! is_array($items) || $items === []) {
                throw ValidationException::withMessages(['items' => 'At least one item must be received.']);
            }

            $lines = $locked->items()->with(['product', 'batch'])->lockForUpdate()->get()->keyBy('id');
            $seen = [];

            foreach ($items as $index => $entry) {
                $lineId = (int) ($entry['transfer_item_id'] ?? 0);

                if (isset($seen[$lineId])) {
                    throw ValidationException::withMessages(["items.{$index}.transfer_item_id" => 'Each transfer line may appear only once per receiving.']);
                }

                $seen[$lineId] = true;

                $line = $lines->get($lineId);

                if ($line === null) {
                    throw ValidationException::withMessages(["items.{$index}.transfer_item_id" => 'The selected transfer line does not belong to this transfer.']);
                }

                $quantity = (string) ($entry['received_quantity'] ?? '0');
                $damaged = (string) ($entry['damaged_quantity'] ?? '0');
                $remaining = bcsub(bcsub((string) $line->quantity, (string) ($line->received_quantity ?? 0), 3), (string) ($line->damaged_quantity ?? 0), 3);

                if (bccomp($quantity, '0', 3) !== 1) {
                    throw ValidationException::withMessages(["items.{$index}.received_quantity" => 'Received quantity must be greater than zero.']);
                }

                if (bccomp($damaged, '0', 3) === -1) {
                    throw ValidationException::withMessages(["items.{$index}.damaged_quantity" => 'Damaged quantity cannot be negative.']);
                }

                if (bccomp(bcadd($quantity, $damaged, 3), $remaining, 3) === 1) {
                    throw ValidationException::withMessages(["items.{$index}.received_quantity" => "Only {$remaining} remains to be received for {$line->product?->name} (received + damaged cannot exceed it)."]);
                }

                $this->addDestination($actor, $locked, $line, $quantity, $damaged);

                $line->received_quantity = bcadd((string) ($line->received_quantity ?? 0), $quantity, 3);
                $line->damaged_quantity = bcadd((string) ($line->damaged_quantity ?? 0), $damaged, 3);
                $line->save();
            }

            $locked->received_date = today()->toDateString();
            $locked->received_by = $actor->id;
            $locked->status = $locked->items()->whereRaw('received_quantity + damaged_quantity < quantity')->exists() ? 'partial' : 'received';
            $locked->save();

            AuditLogger::record($actor, 'Stock Transfer Received', 'stock_transfer', $locked->id, $locked->company_id, $locked->to_branch_id, [], $locked->fresh()?->only(['status', 'received_date']));

            return $locked->refresh();
        });
    }

    /**
     * Cancel a transfer. Drafts vanish untouched; in-transit transfers
     * return every dispatched (not yet received) quantity to source.
     */
    public function cancel(User $actor, StockTransfer $transfer, ?string $reason = null): StockTransfer
    {
        return DB::transaction(function () use ($actor, $transfer, $reason): StockTransfer {
            $locked = StockTransfer::query()->whereKey($transfer->id)->lockForUpdate()->firstOrFail();

            abort_unless(in_array($locked->status, ['draft', 'in_transit', 'partial'], true), 422, 'Received transfers cannot be cancelled. Use a stock adjustment to correct them.');

            $from = $locked->status;

            if ($locked->status !== 'draft') {
                $locked->loadMissing(['items.product', 'items.batch']);

                foreach ($locked->items as $item) {
                    $unreceived = bcsub(bcsub((string) $item->quantity, (string) ($item->received_quantity ?? 0), 3), (string) ($item->damaged_quantity ?? 0), 3);

                    if (bccomp($unreceived, '0', 3) === 1) {
                        $this->returnToSource($actor, $locked, $item, $unreceived);
                    }
                }
            }

            $locked->status = 'cancelled';
            $locked->cancelled_by = $actor->id;
            $locked->cancelled_at = now();
            $locked->cancel_reason = $reason;
            $locked->save();

            AuditLogger::record($actor, 'Stock Transfer Cancelled', 'stock_transfer', $locked->id, $locked->company_id, $locked->from_branch_id, ['status' => $from], ['status' => 'cancelled']);

            return $locked->refresh();
        });
    }

    public function delete(User $actor, StockTransfer $transfer): void
    {
        DB::transaction(function () use ($actor, $transfer): void {
            abort_unless($transfer->status === 'draft', 422, 'Only draft transfers can be deleted.');

            $transferId = $transfer->id;
            $companyId = $transfer->company_id;
            $branchId = $transfer->from_branch_id;

            $transfer->delete();

            AuditLogger::record($actor, 'Stock Transfer Deleted', 'stock_transfer', $transferId, $companyId, $branchId, ['status' => 'draft'], []);
        });
    }

    /** @return array{0: Warehouse, 1: Warehouse} */
    private function resolveWarehouses(?int $companyId, array $attributes): array
    {
        $from = Warehouse::query()
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->whereKey((int) ($attributes['from_warehouse_id'] ?? 0))
            ->first();

        $to = Warehouse::query()
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->whereKey((int) ($attributes['to_warehouse_id'] ?? 0))
            ->first();

        abort_unless($from !== null, 422, 'The selected source warehouse is not available for this company.');
        abort_unless($to !== null, 422, 'The selected destination warehouse is not available for this company.');
        abort_unless($from->id !== $to->id, 422, 'Source and destination warehouses must be different.');

        if (! $from->is_active || ! $to->is_active) {
            throw ValidationException::withMessages(['from_warehouse_id' => 'Both warehouses must be active.']);
        }

        return [$from, $to];
    }

    /** @param array<int, array<string, mixed>> $items */
    private function syncItems(StockTransfer $transfer, array $items): void
    {
        if ($items === []) {
            throw ValidationException::withMessages(['items' => 'A transfer needs at least one item.']);
        }

        $seen = [];

        foreach ($items as $index => $item) {
            $product = Product::query()
                ->where('company_id', $transfer->company_id)
                ->whereKey((int) ($item['product_id'] ?? 0))
                ->first();

            if ($product === null) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'One of the selected products is not available for this company.']);
            }

            if (! $product->is_active) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => "Product {$product->name} is inactive."]);
            }

            $batch = $this->resolveSourceBatch($transfer, $product, $item['batch_id'] ?? null, $index);
            $key = $product->id.':'.($batch?->id ?? 0);

            if (isset($seen[$key])) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'Each product/batch may appear only once per transfer.']);
            }

            $seen[$key] = true;

            $quantity = (string) ($item['quantity'] ?? '0');

            if (bccomp($quantity, '0', 3) !== 1) {
                throw ValidationException::withMessages(["items.{$index}.quantity" => 'Quantity must be greater than zero.']);
            }

            $transfer->items()->create([
                'company_id' => $transfer->company_id,
                'product_id' => $product->id,
                'batch_id' => $batch?->id,
                'quantity' => $quantity,
                'received_quantity' => 0,
                'damaged_quantity' => 0,
                'unit_cost' => $this->sourceUnitCost($transfer, $product, $batch),
                'note' => $item['note'] ?? null,
            ]);
        }
    }

    private function resolveSourceBatch(StockTransfer $transfer, Product $product, mixed $batchId, int $index): ?Batch
    {
        if ($batchId === null || (int) $batchId === 0) {
            return null;
        }

        $batch = Batch::query()->where('company_id', $transfer->company_id)->whereKey((int) $batchId)->first();

        if ($batch === null) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => 'One of the selected batches is invalid.']);
        }

        if ($batch->product_id !== $product->id) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} does not belong to {$product->name}."]);
        }

        if ($batch->warehouse_id !== $transfer->from_warehouse_id) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} is not stored in the source warehouse."]);
        }

        return $batch;
    }

    private function sourceUnitCost(StockTransfer $transfer, Product $product, ?Batch $batch): string
    {
        $level = StockLevel::query()->where([
            'company_id' => $transfer->company_id,
            'warehouse_id' => $transfer->from_warehouse_id,
            'product_id' => $product->id,
            'batch_id' => $batch?->id,
        ])->first();

        // Raw originals avoid the two-decimal money casts rounding the
        // four-decimal stored cost before it reaches the destination level.
        if ($level !== null && bccomp((string) ($level->getRawOriginal('avg_cost') ?? 0), '0', 4) === 1) {
            return bcadd((string) $level->getRawOriginal('avg_cost'), '0', 4);
        }

        return bcadd((string) ($product->getRawOriginal('cost_price') ?? 0), '0', 4);
    }

    private function assertSourceAvailable(StockTransfer $transfer, StockTransferItem $item, int $index): void
    {
        $level = StockLevel::query()->where([
            'company_id' => $transfer->company_id,
            'warehouse_id' => $transfer->from_warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
        ])->lockForUpdate()->first();

        $available = $level === null ? '0' : bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3);
        $label = $item->batch !== null ? "{$item->product?->name} ({$item->batch->batch_no})" : ($item->product?->name ?? 'product');

        if (bccomp($available, (string) $item->quantity, 3) === -1) {
            throw ValidationException::withMessages(["items.{$index}.quantity" => "Only {$available} is available for {$label} at the source warehouse."]);
        }
    }

    private function deductSource(User $actor, StockTransfer $transfer, StockTransferItem $item): void
    {
        $level = StockLevel::query()->where([
            'company_id' => $transfer->company_id,
            'warehouse_id' => $transfer->from_warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
        ])->lockForUpdate()->firstOrFail();

        abort_unless(bccomp(bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3), (string) $item->quantity, 3) !== -1, 422, 'Insufficient source stock for dispatch.');

        $level->quantity = bcsub((string) $level->quantity, (string) $item->quantity, 3);
        $level->save();

        if ($item->batch_id !== null) {
            $batch = Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first();

            if ($batch !== null) {
                $batch->remaining_qty = bcsub((string) ($batch->remaining_qty ?? 0), (string) $item->quantity, 3);
                $batch->status = bccomp((string) $batch->remaining_qty, '0', 3) === 0 ? 'exhausted' : 'active';
                $batch->save();
            }
        }

        StockMovement::query()->create([
            'company_id' => $transfer->company_id,
            'branch_id' => $transfer->from_branch_id,
            'warehouse_id' => $transfer->from_warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
            'reference_type' => 'stock_transfer',
            'reference_id' => $transfer->id,
            'reference_no' => $transfer->transfer_no,
            'movement_type' => 'OUT',
            'quantity' => (string) $item->quantity,
            'unit_cost' => (string) ($item->unit_cost ?? 0),
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => "Dispatched to {$transfer->toWarehouse?->name}",
            'created_by' => $actor->id,
        ]);
    }

    private function addDestination(User $actor, StockTransfer $transfer, StockTransferItem $line, string $quantity, string $damaged): void
    {
        $unitCost = (string) ($line->unit_cost ?? 0);
        $destBatchId = null;

        if ($line->batch_id !== null) {
            $sourceBatch = Batch::query()->whereKey($line->batch_id)->first();
            $destBatchId = $this->ensureDestinationBatch($transfer, $line, $sourceBatch, $quantity, $unitCost)->id;
        }

        $identity = [
            'company_id' => $transfer->company_id,
            'warehouse_id' => $transfer->to_warehouse_id,
            'product_id' => $line->product_id,
            'batch_id' => $destBatchId,
        ];

        // Locking the destination row is what makes concurrent (or
        // double-submitted) receiving safe: a non-locking read let two
        // requests compute the same new quantity and silently lose one.
        $level = StockLevel::query()->where($identity)->lockForUpdate()->first();
        $created = false;

        if ($level === null) {
            $level = StockLevel::query()->createOrFirst($identity, [
                'branch_id' => $transfer->to_branch_id,
                'quantity' => $quantity,
                'reserved_quantity' => 0,
                'avg_cost' => $unitCost,
                'last_received_at' => now(),
            ]);

            $created = $level->wasRecentlyCreated;

            if (! $created) {
                $level = StockLevel::query()->whereKey($level->id)->lockForUpdate()->firstOrFail();
            }
        }

        if (! $created) {
            $previousQty = (string) ($level->quantity ?? 0);
            $previousCost = (string) ($level->getRawOriginal('avg_cost') ?? 0);
            $newQty = bcadd($previousQty, $quantity, 3);
            $level->quantity = $newQty;
            $level->avg_cost = bccomp($newQty, '0', 3) === 1 && bccomp($unitCost, '0', 4) === 1
                ? bcdiv(bcadd(bcmul($previousQty, $previousCost, 6), bcmul($quantity, $unitCost, 6), 6), $newQty, 4)
                : $level->avg_cost;
            $level->last_received_at = now();
            $level->save();
        }

        StockMovement::query()->create([
            'company_id' => $transfer->company_id,
            'branch_id' => $transfer->to_branch_id,
            'warehouse_id' => $transfer->to_warehouse_id,
            'product_id' => $line->product_id,
            'batch_id' => $destBatchId,
            'reference_type' => 'stock_transfer',
            'reference_id' => $transfer->id,
            'reference_no' => $transfer->transfer_no,
            'movement_type' => 'IN',
            'quantity' => $quantity,
            'unit_cost' => $unitCost,
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => bccomp($damaged, '0', 3) === 1
                ? "Received from {$transfer->fromWarehouse?->name} ({$damaged} damaged in transit, excluded from stock)"
                : "Received from {$transfer->fromWarehouse?->name}",
            'created_by' => $actor->id,
        ]);
    }

    private function ensureDestinationBatch(StockTransfer $transfer, StockTransferItem $line, ?Batch $sourceBatch, string $quantity, string $unitCost): Batch
    {
        $batchNo = $sourceBatch?->batch_no ?? ('TRF-'.$transfer->transfer_no.'-'.$line->product_id);

        $identity = [
            'company_id' => $transfer->company_id,
            'product_id' => $line->product_id,
            'warehouse_id' => $transfer->to_warehouse_id,
            'batch_no' => $batchNo,
        ];

        $batch = Batch::query()->where($identity)->lockForUpdate()->first();

        if ($batch === null) {
            $batch = Batch::query()->createOrFirst($identity, [
                'company_id' => $transfer->company_id,
                'product_id' => $line->product_id,
                'warehouse_id' => $transfer->to_warehouse_id,
                'supplier_id' => $sourceBatch?->supplier_id,
                'batch_no' => $batchNo,
                'manufacturing_date' => $sourceBatch?->manufacturing_date,
                'expiry_date' => $sourceBatch?->expiry_date,
                'best_before_date' => $sourceBatch?->best_before_date,
                'received_qty' => $quantity,
                'remaining_qty' => $quantity,
                'unit_cost' => $unitCost,
                'storage_location' => $sourceBatch?->storage_location,
                'qc_status' => 'pending',
                'status' => 'active',
            ]);

            if (! $batch->wasRecentlyCreated) {
                $batch = Batch::query()->whereKey($batch->id)->lockForUpdate()->firstOrFail();
            }
        }

        $batch->received_qty = bcadd((string) ($batch->received_qty ?? 0), $quantity, 3);
        $batch->remaining_qty = bcadd((string) ($batch->remaining_qty ?? 0), $quantity, 3);
        $batch->status = 'active';
        $batch->save();

        return $batch;
    }

    private function returnToSource(User $actor, StockTransfer $transfer, StockTransferItem $item, string $quantity): void
    {
        $level = StockLevel::query()->where([
            'company_id' => $transfer->company_id,
            'warehouse_id' => $transfer->from_warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
        ])->lockForUpdate()->first();

        if ($level === null) {
            $identity = [
                'company_id' => $transfer->company_id,
                'warehouse_id' => $transfer->from_warehouse_id,
                'product_id' => $item->product_id,
                'batch_id' => $item->batch_id,
            ];

            $level = StockLevel::query()->createOrFirst($identity, [
                'branch_id' => $transfer->from_branch_id,
                'quantity' => $quantity,
                'reserved_quantity' => 0,
                'avg_cost' => (string) ($item->unit_cost ?? 0),
            ]);

            if (! $level->wasRecentlyCreated) {
                $level = StockLevel::query()->whereKey($level->id)->lockForUpdate()->firstOrFail();
                $level->quantity = bcadd((string) ($level->quantity ?? 0), $quantity, 3);
                $level->save();
            }
        } else {
            $level->quantity = bcadd((string) ($level->quantity ?? 0), $quantity, 3);
            $level->save();
        }

        if ($item->batch_id !== null) {
            $batch = Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first();

            if ($batch !== null) {
                $batch->remaining_qty = bcadd((string) ($batch->remaining_qty ?? 0), $quantity, 3);
                $batch->status = 'active';
                $batch->save();
            }
        }

        StockMovement::query()->create([
            'company_id' => $transfer->company_id,
            'branch_id' => $transfer->from_branch_id,
            'warehouse_id' => $transfer->from_warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
            'reference_type' => 'stock_transfer',
            'reference_id' => $transfer->id,
            'reference_no' => $transfer->transfer_no.'-REV',
            'movement_type' => 'IN',
            'quantity' => $quantity,
            'unit_cost' => (string) ($item->unit_cost ?? 0),
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => "Transfer {$transfer->transfer_no} cancelled — returned to source",
            'created_by' => $actor->id,
        ]);
    }
}
