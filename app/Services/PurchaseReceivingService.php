<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\PurchaseOrder;
use App\Models\PurchaseReceiving;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseReceivingService
{
    public function __construct(private readonly PurchaseService $purchases) {}

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): PurchaseReceiving
    {
        return DB::transaction(function () use ($actor, $attributes): PurchaseReceiving {
            $companyId = $actor->company_id;

            $purchase = Purchase::query()
                ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
                ->whereKey((int) ($attributes['purchase_id'] ?? 0))
                ->lockForUpdate()
                ->first();

            abort_unless($purchase !== null, 404);
            abort_unless($purchase->trashed() === false, 422, 'Cancelled purchases cannot be received.');

            return $this->storeReceiving($actor, $purchase, $attributes);
        });
    }

    /**
     * Receive the goods of a confirmed purchase order in a single step:
     * create the purchase invoice, record the payment, post the stock and
     * move the order to partially/fully received.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function createFromOrder(User $actor, array $attributes): PurchaseReceiving
    {
        return DB::transaction(function () use ($actor, $attributes): PurchaseReceiving {
            $order = PurchaseOrder::query()
                ->when($actor->company_id !== null, fn ($query) => $query->where('company_id', $actor->company_id))
                ->whereKey((int) ($attributes['purchase_order_id'] ?? 0))
                ->lockForUpdate()
                ->first();

            abort_unless($order !== null, 404);

            if (Purchase::query()->where('purchase_order_id', $order->id)->exists()) {
                throw ValidationException::withMessages(['purchase_order_id' => 'This purchase order already has a purchase invoice. Receive the remaining items from that purchase.']);
            }

            abort_unless($order->status === 'confirmed', 422, 'Only confirmed purchase orders can be received.');

            if ($order->items()->count() === 0) {
                throw ValidationException::withMessages(['items' => 'This purchase order has no items to receive.']);
            }

            $purchase = $this->purchases->createFromOrder(
                $actor,
                $order,
                $attributes['warehouse_id'] ?? null,
                (string) ($attributes['paid_amount'] ?? '0'),
                $attributes['payment_method'] ?? null,
                $attributes['payment_note'] ?? null,
            );

            $receiving = $this->storeReceiving($actor, $purchase, $this->mapOrderItems($order, $purchase, $attributes));

            $this->syncOrderProgress($order);

            return $receiving;
        });
    }

    /**
     * Translate the order-line ids posted by the UI into the purchase-line ids
     * that were just created for the order.
     *
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function mapOrderItems(PurchaseOrder $order, Purchase $purchase, array $attributes): array
    {
        $orderItems = $order->items()->get()->keyBy('id');
        $purchaseItems = $purchase->items()->get()->keyBy('product_id');
        $items = [];

        foreach (($attributes['items'] ?? []) as $index => $item) {
            $orderItemId = (int) ($item['purchase_order_item_id'] ?? 0);
            $orderItem = $orderItems->get($orderItemId);

            if ($orderItem === null) {
                throw ValidationException::withMessages([
                    "items.{$index}.purchase_order_item_id" => 'The selected order line does not belong to this purchase order.',
                ]);
            }

            $purchaseItem = $purchaseItems->get($orderItem->product_id);

            if ($purchaseItem === null) {
                throw ValidationException::withMessages([
                    "items.{$index}.purchase_order_item_id" => 'This order line has no matching purchase line.',
                ]);
            }

            $items[] = [...$item, 'purchase_item_id' => $purchaseItem->id];
        }

        return [...$attributes, 'items' => $items];
    }

    /** @param array<string, mixed> $attributes */
    private function storeReceiving(User $actor, Purchase $purchase, array $attributes): PurchaseReceiving
    {
        if ($purchase->items()->count() === 0) {
            throw ValidationException::withMessages(['items' => 'The selected purchase has no items to receive.']);
        }

        $warehouse = $this->resolveWarehouse($purchase, $attributes['warehouse_id'] ?? null);

        $items = $attributes['items'] ?? [];

        if (! is_array($items) || $items === []) {
            throw ValidationException::withMessages(['items' => 'At least one item must be received.']);
        }

        $receiving = new PurchaseReceiving;
        $receiving->company_id = $purchase->company_id;
        $receiving->branch_id = $purchase->branch_id;
        $receiving->warehouse_id = $warehouse->id;
        $receiving->purchase_id = $purchase->id;
        $receiving->received_date = $attributes['received_date'] ?? today()->toDateString();
        $receiving->received_by = $actor->id;
        $receiving->status = 'in_progress';
        $receiving->note = $attributes['note'] ?? null;
        $receiving->save();

        $purchaseItems = $purchase->items()->with('product')->lockForUpdate()->get()->keyBy('id');
        $seen = [];

        foreach ($items as $index => $item) {
            $purchaseItemId = (int) ($item['purchase_item_id'] ?? 0);

            if (isset($seen[$purchaseItemId])) {
                throw ValidationException::withMessages(["items.{$index}.purchase_item_id" => 'Each purchase item may appear only once per receiving.']);
            }

            $seen[$purchaseItemId] = true;

            $purchaseItem = $purchaseItems->get($purchaseItemId);

            if ($purchaseItem === null) {
                throw ValidationException::withMessages(["items.{$index}.purchase_item_id" => 'The selected purchase item does not belong to this purchase.']);
            }

            $quantity = (string) ($item['received_quantity'] ?? '0');

            if (bccomp($quantity, '0', 3) !== 1) {
                throw ValidationException::withMessages(["items.{$index}.received_quantity" => 'Received quantity must be greater than zero.']);
            }

            $remaining = bcsub((string) $purchaseItem->quantity, (string) ($purchaseItem->received_quantity ?? 0), 3);

            if (bccomp($quantity, $remaining, 3) === 1) {
                throw ValidationException::withMessages(["items.{$index}.received_quantity" => "Only {$remaining} remains to be received for {$purchaseItem->product?->name}."]);
            }

            $unitCost = (string) ($item['unit_cost'] ?? $purchaseItem->unit_cost ?? 0);
            $batchNo = trim((string) ($item['batch_no'] ?? ''));

            if ($batchNo === '') {
                $batchNo = $this->autoBatchNo($purchase, $purchaseItem);
            }

            $product = $purchaseItem->product;

            $batch = Batch::query()->where([
                'company_id' => $purchase->company_id,
                'product_id' => $purchaseItem->product_id,
                'warehouse_id' => $warehouse->id,
                'batch_no' => $batchNo,
            ])->lockForUpdate()->first();

            if ($batch === null) {
                $batch = Batch::query()->create([
                    'company_id' => $purchase->company_id,
                    'product_id' => $purchaseItem->product_id,
                    'warehouse_id' => $warehouse->id,
                    'supplier_id' => $purchase->supplier_id,
                    'purchase_item_id' => $purchaseItem->id,
                    'batch_no' => $batchNo,
                    'manufacturing_date' => $item['manufacturing_date'] ?? $purchaseItem->manufacturing_date,
                    'expiry_date' => $item['expiry_date'] ?? $purchaseItem->expiry_date,
                    'best_before_date' => $item['best_before_date'] ?? null,
                    'received_qty' => $quantity,
                    'remaining_qty' => $quantity,
                    'unit_cost' => $unitCost,
                    'storage_location' => $item['storage_location'] ?? null,
                    'qc_status' => 'pending',
                    'status' => 'active',
                ]);
            } else {
                $batch->received_qty = bcadd((string) ($batch->received_qty ?? 0), $quantity, 3);
                $batch->remaining_qty = bcadd((string) ($batch->remaining_qty ?? 0), $quantity, 3);
                $batch->unit_cost = $unitCost;
                $batch->supplier_id ??= $purchase->supplier_id;
                $batch->manufacturing_date ??= $item['manufacturing_date'] ?? null;
                $batch->expiry_date ??= $item['expiry_date'] ?? null;
                $batch->best_before_date ??= $item['best_before_date'] ?? null;
                $batch->storage_location ??= $item['storage_location'] ?? null;
                $batch->status = 'active';
                $batch->save();
            }

            $receiving->items()->create([
                'company_id' => $purchase->company_id,
                'branch_id' => $purchase->branch_id,
                'warehouse_id' => $warehouse->id,
                'purchase_item_id' => $purchaseItem->id,
                'product_id' => $purchaseItem->product_id,
                'batch_id' => $batch->id,
                'received_quantity' => $quantity,
                'unit_cost' => $unitCost,
            ]);

            $purchaseItem->received_quantity = bcadd((string) ($purchaseItem->received_quantity ?? 0), $quantity, 3);
            $purchaseItem->save();

            $this->applyStock($actor, $purchase, $warehouse, $purchaseItem->product_id, $batch->id, $quantity, $unitCost, $receiving->id);
        }

        if ($this->isFullyReceived($purchase->refresh())) {
            $receiving->status = 'completed';
            $receiving->save();
        }

        AuditLogger::record($actor, 'Purchase Received', 'purchase_receiving', $receiving->id, $purchase->company_id, $purchase->branch_id, [], $receiving->fresh()?->toArray() ?? []);

        return $receiving->refresh();
    }

    /**
     * Post every remaining item of a freshly saved purchase to stock in one
     * receiving, so a direct purchase adds stock without a separate step.
     */
    public function receiveAllItems(User $actor, Purchase $purchase): PurchaseReceiving
    {
        $items = $purchase->items()->get()->map(fn (PurchaseItem $item): array => [
            'purchase_item_id' => $item->id,
            'received_quantity' => bcsub((string) $item->quantity, (string) ($item->received_quantity ?? 0), 3),
            'unit_cost' => (string) $item->unit_cost,
            'expiry_date' => $item->expiry_date?->toDateString(),
            'manufacturing_date' => $item->manufacturing_date?->toDateString(),
        ])->all();

        return $this->storeReceiving($actor, $purchase, ['items' => $items]);
    }

    /**
     * Batch numbers stay optional for the operator: the receiving screen leaves
     * the field empty for products without a supplier batch, so a stable
     * invoice-scoped number keeps the batch row, FEFO and stock identity intact.
     */
    private function autoBatchNo(Purchase $purchase, PurchaseItem $purchaseItem): string
    {
        return sprintf('AUTO-%s-%d', $purchase->purchase_no, $purchaseItem->id);
    }

    /**
     * Push the received quantities back to the order so its progress and status
     * stop reporting zero after the goods are on the shelf.
     */
    private function syncOrderProgress(PurchaseOrder $order): void
    {
        $purchase = Purchase::query()->where('purchase_order_id', $order->id)->first();

        if ($purchase === null) {
            return;
        }

        $purchaseItems = $purchase->items()->get()->keyBy('product_id');
        $fullyReceived = true;

        foreach ($order->items()->get() as $orderItem) {
            $purchaseItem = $purchaseItems->get($orderItem->product_id);
            $received = (string) ($purchaseItem?->received_quantity ?? 0);
            $ordered = (string) $orderItem->quantity;

            if (bccomp($received, $ordered, 3) === 1) {
                $received = $ordered;
            }

            $orderItem->received_quantity = $received;
            $orderItem->save();

            if (bccomp($received, $ordered, 3) === -1) {
                $fullyReceived = false;
            }
        }

        $order->status = $fullyReceived ? 'received' : 'partially_received';
        $order->save();

        if ($fullyReceived && $purchase->received_date === null) {
            $purchase->received_date = today()->toDateString();
            $purchase->save();
        }
    }

    public function complete(User $actor, PurchaseReceiving $receiving): PurchaseReceiving
    {
        return DB::transaction(function () use ($actor, $receiving): PurchaseReceiving {
            $locked = PurchaseReceiving::query()->whereKey($receiving->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'in_progress', 422, 'Only in-progress receivings can be completed.');

            $purchase = Purchase::query()->whereKey($locked->purchase_id)->first();

            if ($purchase !== null && $purchase->items()->whereRaw('received_quantity < quantity')->exists()) {
                throw ValidationException::withMessages(['receiving' => 'The purchase still has unreceived quantities. Receive the remaining items before completing.']);
            }

            $locked->status = 'completed';
            $locked->save();

            AuditLogger::record($actor, 'Purchase Receiving Completed', 'purchase_receiving', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'in_progress'], ['status' => 'completed']);

            return $locked->refresh();
        });
    }

    private function resolveWarehouse(Purchase $purchase, mixed $warehouseId): Warehouse
    {
        if ($warehouseId === null || (int) $warehouseId === 0) {
            $warehouse = Warehouse::query()->whereKey($purchase->warehouse_id)->lockForUpdate()->first();

            abort_unless($warehouse !== null, 422, 'The purchase warehouse is no longer available.');

            return $warehouse;
        }

        $warehouse = Warehouse::query()
            ->where('company_id', $purchase->company_id)
            ->whereKey((int) $warehouseId)
            ->lockForUpdate()
            ->first();

        abort_unless($warehouse !== null, 422, 'The selected warehouse is not available for this company.');
        abort_unless($warehouse->branch_id === $purchase->branch_id, 422, 'The warehouse must belong to the purchase branch.');

        if (! $warehouse->is_active) {
            throw ValidationException::withMessages(['warehouse_id' => 'The selected warehouse is inactive.']);
        }

        return $warehouse;
    }

    private function isFullyReceived(Purchase $purchase): bool
    {
        return $purchase->items()->whereRaw('received_quantity < quantity')->doesntExist();
    }

    private function applyStock(User $actor, Purchase $purchase, Warehouse $warehouse, int $productId, int $batchId, string $quantity, string $unitCost, int $receivingId): void
    {
        $level = StockLevel::query()->where([
            'company_id' => $purchase->company_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $productId,
            'batch_id' => $batchId,
        ])->lockForUpdate()->first();

        if ($level === null) {
            $level = StockLevel::query()->create([
                'company_id' => $purchase->company_id,
                'branch_id' => $purchase->branch_id,
                'warehouse_id' => $warehouse->id,
                'product_id' => $productId,
                'batch_id' => $batchId,
                'quantity' => $quantity,
                'reserved_quantity' => 0,
                'avg_cost' => $unitCost,
                'last_received_at' => now(),
            ]);
        } else {
            $previousQty = (string) ($level->quantity ?? 0);
            $previousCost = (string) ($level->avg_cost ?? 0);
            $newQty = bcadd($previousQty, $quantity, 3);
            $level->quantity = $newQty;
            $level->avg_cost = bccomp($newQty, '0', 3) === 1
                ? bcdiv(bcadd(bcmul($previousQty, $previousCost, 6), bcmul($quantity, $unitCost, 6), 6), $newQty, 4)
                : $unitCost;
            $level->last_received_at = now();
            $level->save();
        }

        StockMovement::query()->create([
            'company_id' => $purchase->company_id,
            'branch_id' => $purchase->branch_id,
            'warehouse_id' => $warehouse->id,
            'product_id' => $productId,
            'batch_id' => $batchId,
            'reference_type' => 'purchase_receiving',
            'reference_id' => $receivingId,
            'reference_no' => $purchase->purchase_no,
            'movement_type' => 'IN',
            'quantity' => $quantity,
            'unit_cost' => $unitCost,
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => "Purchase received for {$purchase->purchase_no}",
            'created_by' => $actor->id,
        ]);
    }
}
