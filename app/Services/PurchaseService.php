<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\PurchaseOrder;
use App\Models\PurchaseReturn;
use App\Models\PurchaseReturnItem;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\SupplierLedger;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PurchaseService
{
    public const PAYMENT_METHODS = ['cash', 'bank', 'mobile', 'card', 'credit'];

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Purchase
    {
        return DB::transaction(function () use ($actor, $attributes): Purchase {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);
            $branch = $this->resolveBranch($companyId, $attributes['branch_id'] ?? null);
            $warehouse = $this->resolveWarehouse($companyId, $branch->id, $attributes['warehouse_id'] ?? null);
            $supplier = $this->resolveSupplier($companyId, $attributes['supplier_id'] ?? null);
            $order = $this->resolvePurchaseOrder($companyId, $attributes['purchase_order_id'] ?? null, $supplier->id, $branch->id);

            $purchase = new Purchase;
            $purchase->company_id = $companyId;
            $purchase->branch_id = $branch->id;
            $purchase->warehouse_id = $warehouse->id;
            $purchase->supplier_id = $supplier->id;
            $purchase->purchase_order_id = $order?->id;
            $purchase->purchase_no = $this->resolvePurchaseNo($companyId, $branch->id, $attributes['purchase_no'] ?? null);
            $purchase->reference_no = $attributes['reference_no'] ?? null;
            $purchase->purchase_date = $attributes['purchase_date'] ?? today()->toDateString();
            $purchase->received_date = $attributes['received_date'] ?? null;
            $purchase->currency_code = $attributes['currency_code'] ?? null;
            $purchase->currency_rate = $attributes['currency_rate'] ?? 1;
            $purchase->discount = $attributes['discount'] ?? 0;
            $purchase->tax = $attributes['tax'] ?? 0;
            $purchase->shipping_cost = $attributes['shipping_cost'] ?? 0;
            $purchase->other_charges = $attributes['other_charges'] ?? 0;
            $purchase->paid_amount = 0;
            $purchase->due_amount = 0;
            $purchase->due_date = $attributes['due_date'] ?? null;
            $purchase->note = $attributes['note'] ?? null;
            $purchase->created_by = $actor->id;
            $purchase->save();

            $this->syncItems($companyId, $purchase, $attributes['items'] ?? []);
            $this->recalculate($purchase->refresh());

            $paid = (string) ($attributes['paid_amount'] ?? 0);

            if (bccomp($paid, '0', 2) === 1) {
                $this->applyPayment($actor, $purchase->refresh(), $paid, $attributes['payment_method'] ?? null, 'Opening payment');
            }

            $this->postPurchaseLedger($actor, $purchase->refresh());

            AuditLogger::record($actor, 'Purchase Created', 'purchase', $purchase->id, $companyId, $actor->branch_id, [], $purchase->fresh()?->toArray() ?? []);

            return $purchase->refresh();
        });
    }

    /**
     * Create the purchase invoice for a confirmed purchase order.
     *
     * The goods-receiving screen calls this so the operator never retypes the
     * order: lines, costs, discount and tax are copied from the order, the
     * supplier ledger is posted and an optional payment is recorded in the
     * same transaction as the stock movement.
     */
    public function createFromOrder(
        User $actor,
        PurchaseOrder $order,
        mixed $warehouseId,
        string $paidAmount = '0',
        ?string $paymentMethod = null,
        ?string $paymentNote = null,
    ): Purchase {
        return DB::transaction(function () use ($actor, $order, $warehouseId, $paidAmount, $paymentMethod, $paymentNote): Purchase {
            $locked = PurchaseOrder::query()
                ->when($actor->company_id !== null, fn ($query) => $query->where('company_id', $actor->company_id))
                ->whereKey($order->id)
                ->lockForUpdate()
                ->first();

            abort_unless($locked !== null, 404);
            abort_unless($locked->status === 'confirmed', 422, 'Only confirmed purchase orders can be received.');

            if (Purchase::query()->where('purchase_order_id', $locked->id)->exists()) {
                throw ValidationException::withMessages(['purchase_order_id' => 'This purchase order already has a purchase invoice.']);
            }

            $warehouse = $this->resolveWarehouse($locked->company_id, $locked->branch_id, $warehouseId);

            $purchase = new Purchase;
            $purchase->company_id = $locked->company_id;
            $purchase->branch_id = $locked->branch_id;
            $purchase->warehouse_id = $warehouse->id;
            $purchase->supplier_id = $locked->supplier_id;
            $purchase->purchase_order_id = $locked->id;
            $purchase->purchase_no = $this->resolvePurchaseNo($locked->company_id, $locked->branch_id, null);
            $purchase->purchase_date = today()->toDateString();
            $purchase->currency_code = Company::query()->whereKey($locked->company_id)->value('currency') ?? 'USD';
            $purchase->currency_rate = 1;
            $purchase->discount = $locked->discount ?? 0;
            $purchase->tax = $locked->tax ?? 0;
            $purchase->shipping_cost = 0;
            $purchase->other_charges = 0;
            $purchase->note = $locked->note;
            $purchase->created_by = $actor->id;
            $purchase->save();

            foreach ($locked->items()->get() as $line) {
                $product = $this->resolveProduct($locked->company_id, $line->product_id);
                $quantity = (string) $line->quantity;
                $unitCost = (string) ($line->unit_cost ?? 0);

                $purchase->items()->create([
                    'company_id' => $locked->company_id,
                    'product_id' => $product->id,
                    'unit_id' => $product->unit_id,
                    'quantity' => $quantity,
                    'received_quantity' => 0,
                    'unit_cost' => $unitCost,
                    'discount' => 0,
                    'tax_rate' => 0,
                    'tax_amount' => 0,
                    'line_total' => bcmul($quantity, $unitCost, 2),
                ]);
            }

            $this->recalculate($purchase->refresh());
            $this->postPurchaseLedger($actor, $purchase->refresh());

            $paid = $paidAmount === '' ? '0' : $paidAmount;

            if (bccomp($paid, '0', 2) === 1) {
                if (bccomp($paid, (string) $purchase->total, 2) === 1) {
                    throw ValidationException::withMessages(['paid_amount' => 'Paid amount cannot exceed the purchase total.']);
                }

                $this->applyPayment($actor, $purchase->refresh(), $paid, $paymentMethod, $paymentNote);
            }

            AuditLogger::record($actor, 'Purchase Created From Order', 'purchase', $purchase->id, $purchase->company_id, $actor->branch_id, [], $purchase->fresh()?->toArray() ?? []);

            return $purchase->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Purchase $purchase, array $attributes): Purchase
    {
        return DB::transaction(function () use ($actor, $purchase, $attributes): Purchase {
            $this->assertMutable($purchase);

            if (bccomp((string) $purchase->paid_amount, '0', 2) === 1) {
                throw ValidationException::withMessages(['purchase' => 'Purchases with recorded payments cannot be edited. Record a return to adjust them.']);
            }

            $old = $purchase->toArray();
            $companyId = $purchase->company_id;
            $oldTotal = (string) $purchase->total;

            if (array_key_exists('branch_id', $attributes) && $attributes['branch_id']) {
                $branch = $this->resolveBranch($companyId, $attributes['branch_id']);
                $purchase->branch_id = $branch->id;
                $purchase->warehouse_id = $this->resolveWarehouse($companyId, $branch->id, $attributes['warehouse_id'] ?? $purchase->warehouse_id)->id;
            } elseif (array_key_exists('warehouse_id', $attributes) && $attributes['warehouse_id']) {
                $purchase->warehouse_id = $this->resolveWarehouse($companyId, $purchase->branch_id, $attributes['warehouse_id'])->id;
            }

            if (array_key_exists('supplier_id', $attributes) && $attributes['supplier_id']) {
                abort_unless((int) $attributes['supplier_id'] === $purchase->supplier_id, 422, 'The supplier of a purchase cannot be changed.');
            }

            $requestedPurchaseNo = is_string($attributes['purchase_no'] ?? null) ? trim($attributes['purchase_no']) : '';

            if ($requestedPurchaseNo !== '' && $requestedPurchaseNo !== $purchase->purchase_no) {
                if (! $this->purchaseNoAvailable($companyId, $purchase->branch_id, $requestedPurchaseNo, $purchase->id)) {
                    throw ValidationException::withMessages(['purchase_no' => 'This purchase number is already in use for the branch.']);
                }

                $purchase->purchase_no = $requestedPurchaseNo;
            }

            foreach (['reference_no', 'purchase_date', 'received_date', 'currency_code', 'currency_rate', 'discount', 'tax', 'shipping_cost', 'other_charges', 'due_date', 'note'] as $field) {
                if (array_key_exists($field, $attributes)) {
                    $purchase->{$field} = $attributes[$field];
                }
            }

            $purchase->updated_by = $actor->id;
            $purchase->save();

            if (array_key_exists('items', $attributes)) {
                $purchase->items()->delete();
                $this->syncItems($companyId, $purchase, $attributes['items']);
            }

            $this->recalculate($purchase->refresh());

            // Keep the original purchase ledger entry and the supplier
            // balance aligned with the revised total.
            $diff = bcsub((string) $purchase->total, $oldTotal, 2);

            if (bccomp($diff, '0', 2) !== 0) {
                $this->adjustPurchaseLedger($actor, $purchase, $diff);
            }

            $changes = array_diff_assoc($purchase->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Purchase Updated', 'purchase', $purchase->id, $companyId, $actor->branch_id, $old, $changes);

            return $purchase->refresh();
        });
    }

    /**
     * Cancel (soft-delete) a purchase. Only unpaid purchases without
     * returns can be cancelled; the ledger stays immutable via a
     * reversing adjustment entry.
     */
    public function delete(User $actor, Purchase $purchase): void
    {
        DB::transaction(function () use ($actor, $purchase): void {
            $this->assertMutable($purchase, 'Only unpaid purchases without returns can be cancelled.');
            abort_unless(bccomp((string) $purchase->paid_amount, '0', 2) !== 1, 422, 'Purchases with recorded payments cannot be cancelled.');

            $this->appendLedger($actor, $purchase, 'adjustment', bcsub('0', (string) $purchase->total, 2), "Cancellation of {$purchase->purchase_no}");

            $old = $purchase->toArray();
            $purchaseId = $purchase->id;
            $companyId = $purchase->company_id;

            $purchase->delete();

            AuditLogger::record($actor, 'Purchase Cancelled', 'purchase', $purchaseId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function recordPayment(User $actor, Purchase $purchase, string $amount, ?string $method = null, ?string $note = null): Purchase
    {
        return DB::transaction(function () use ($actor, $purchase, $amount, $method, $note): Purchase {
            // Re-read the row under lock: the caller's copy can be stale when
            // payments or returns land concurrently, and the due must be
            // checked against the current total and paid amount.
            $locked = Purchase::withTrashed()->whereKey($purchase->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->trashed() === false, 422, 'Cancelled purchases cannot receive payments.');

            if (bccomp($amount, '0', 2) !== 1) {
                throw ValidationException::withMessages(['amount' => 'Payment amount must be greater than zero.']);
            }

            $currentDue = bcsub((string) $locked->total, (string) $locked->paid_amount, 2);

            if (bccomp($amount, $currentDue, 2) === 1) {
                throw ValidationException::withMessages(['amount' => 'Payment cannot exceed the due amount.']);
            }

            $this->applyPayment($actor, $locked, $amount, $method, $note);

            AuditLogger::record($actor, 'Purchase Payment Recorded', 'purchase', $locked->id, $locked->company_id, $actor->branch_id, [], $locked->fresh()->only(['paid_amount', 'due_amount']));

            return $locked->refresh();
        });
    }

    /**
     * Reverse a recorded supplier payment without editing the ledger history.
     *
     * Restores the purchase paid/due amounts and appends a reversing ledger
     * entry that references the original payment entry.
     */
    public function reversePayment(User $actor, Purchase $purchase, SupplierLedger $payment): Purchase
    {
        return DB::transaction(function () use ($actor, $purchase, $payment): Purchase {
            $locked = Purchase::query()->whereKey($purchase->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->trashed() === false, 422, 'Cancelled purchases cannot have payments reversed.');
            abort_unless(
                (int) $payment->company_id === (int) $locked->company_id
                    && $payment->type === 'payment'
                    && $payment->reference_type === 'purchase'
                    && (int) $payment->reference_id === (int) $locked->id,
                404,
            );
            abort_if(
                SupplierLedger::query()
                    ->where('reference_type', 'supplier_ledger')
                    ->where('reference_id', $payment->id)
                    ->exists(),
                422,
                'This payment has already been reversed.',
            );

            $amount = bcsub('0', (string) $payment->amount, 2);
            $oldValues = ['paid_amount' => (string) $locked->paid_amount, 'due_amount' => (string) $locked->due_amount];

            $locked->paid_amount = bcsub((string) $locked->paid_amount, $amount, 2);
            $locked->due_amount = bcsub((string) $locked->total, (string) $locked->paid_amount, 2);
            $locked->save();

            $this->appendLedger($actor, $locked, 'adjustment', $amount, "Reversal of payment #{$payment->id}", 'supplier_ledger', $payment->id);

            AuditLogger::record($actor, 'Purchase Payment Reversed', 'purchase', $locked->id, $locked->company_id, $actor->branch_id, $oldValues, [
                'paid_amount' => (string) $locked->paid_amount,
                'due_amount' => (string) $locked->due_amount,
            ]);

            return $locked->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function createReturn(User $actor, Purchase $purchase, array $attributes): PurchaseReturn
    {
        return DB::transaction(function () use ($actor, $purchase, $attributes): PurchaseReturn {
            $locked = Purchase::query()->whereKey($purchase->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->trashed() === false, 422, 'Cancelled purchases cannot be returned.');

            $return = new PurchaseReturn;
            $return->company_id = $locked->company_id;
            $return->branch_id = $locked->branch_id;
            $return->warehouse_id = $locked->warehouse_id;
            $return->supplier_id = $locked->supplier_id;
            $return->purchase_id = $locked->id;
            $return->return_no = $this->resolveReturnNo($locked, $attributes['return_no'] ?? null);
            $return->return_date = $attributes['return_date'] ?? today()->toDateString();
            $return->reason = $attributes['reason'] ?? null;
            $return->tax = $attributes['tax'] ?? 0;
            $return->refund_amount = $attributes['refund_amount'] ?? 0;
            $isCancelled = ($attributes['status'] ?? 'completed') === 'cancelled';
            $return->status = $isCancelled ? 'cancelled' : 'completed';
            $return->created_by = $actor->id;
            $return->save();

            $this->syncReturnItems($actor, $locked, $return, $attributes['items'] ?? []);

            $subtotal = (string) $return->items()->sum('line_total');
            $return->subtotal = $subtotal;
            $return->total = bcadd($subtotal, (string) ($return->tax ?? 0), 2);

            if (bccomp((string) $return->refund_amount, (string) $return->total, 2) === 1) {
                throw ValidationException::withMessages(['refund_amount' => 'Refund cannot exceed the return total.']);
            }

            if ($isCancelled && bccomp((string) $return->refund_amount, '0', 2) === 1) {
                throw ValidationException::withMessages(['refund_amount' => 'A cancelled return cannot refund cash.']);
            }

            if (bccomp((string) $return->refund_amount, (string) $locked->paid_amount, 2) === 1) {
                throw ValidationException::withMessages(['refund_amount' => 'Refund cannot exceed the paid amount.']);
            }

            $return->save();

            // A cancelled return is only a record: it moves no stock and
            // leaves the purchase total, paid amount and supplier balance alone.
            if (! $isCancelled) {
                // Returns shrink what we owe: purchase total and supplier
                // balance fall by R; cash refunded back falls out of paid.
                // The ledger credit is net of the refund so the running
                // balance always equals total minus paid.
                $netReturn = bcsub((string) $return->total, (string) $return->refund_amount, 2);
                $locked->total = bcsub((string) $locked->total, (string) $return->total, 2);
                $locked->paid_amount = bcsub((string) $locked->paid_amount, (string) $return->refund_amount, 2);
                $locked->due_amount = bcsub((string) $locked->total, (string) $locked->paid_amount, 2);
                $locked->save();

                $this->appendLedger($actor, $locked, 'credit', bcsub('0', $netReturn, 2), "Return {$return->return_no}".($return->refund_amount > 0 ? " (refund {$return->refund_amount})" : ''));
            }

            AuditLogger::record($actor, 'Purchase Return Created', 'purchase_return', $return->id, $locked->company_id, $actor->branch_id, [], $return->fresh()?->toArray() ?? []);

            return $return->refresh();
        });
    }

    public function cancelReturn(User $actor, PurchaseReturn $return): PurchaseReturn
    {
        return DB::transaction(function () use ($actor, $return): PurchaseReturn {
            $locked = PurchaseReturn::query()->whereKey($return->id)->lockForUpdate()->firstOrFail();

            abort_unless($locked->status === 'completed', 422, 'Only completed returns can be cancelled.');

            $purchase = Purchase::query()->whereKey($locked->purchase_id)->lockForUpdate()->first();

            abort_unless($purchase !== null && $purchase->trashed() === false, 422, 'Returns of cancelled purchases cannot be reversed.');

            $locked->status = 'cancelled';
            $locked->save();

            foreach ($locked->items()->with(['product', 'batch'])->orderBy('id')->get() as $item) {
                $this->restoreReturnStock($actor, $purchase, $locked, $item);
            }

            $netReturn = bcsub((string) $locked->total, (string) $locked->refund_amount, 2);
            $purchase->total = bcadd((string) $purchase->total, (string) $locked->total, 2);
            $purchase->paid_amount = bcadd((string) $purchase->paid_amount, (string) $locked->refund_amount, 2);
            $purchase->due_amount = bcsub((string) $purchase->total, (string) $purchase->paid_amount, 2);
            $purchase->save();

            $this->appendLedger($actor, $purchase, 'debit', $netReturn, "Reversal of return {$locked->return_no}");

            AuditLogger::record($actor, 'Purchase Return Cancelled', 'purchase_return', $locked->id, $purchase->company_id, $actor->branch_id, [], $locked->only('status'));

            return $locked->refresh();
        });
    }

    /**
     * Append a supplier ledger entry and roll the supplier balance.
     * The ledger is append-only; corrections use reversing entries.
     * The supplier row is locked so concurrent postings cannot interleave
     * the running balance chain.
     */
    private function appendLedger(User $actor, Purchase $purchase, string $type, string $amount, ?string $note, string $referenceType = 'purchase', ?int $referenceId = null): SupplierLedger
    {
        $supplier = Supplier::query()->whereKey($purchase->supplier_id)->lockForUpdate()->firstOrFail();
        $before = (string) ($supplier->current_balance ?? 0);
        $after = bcadd($before, $amount, 2);

        $entry = SupplierLedger::query()->create([
            'company_id' => $purchase->company_id,
            'supplier_id' => $purchase->supplier_id,
            'type' => $type,
            'reference_type' => $referenceType,
            'reference_id' => $referenceId ?? $purchase->id,
            'amount' => $amount,
            'balance_before' => $before,
            'balance_after' => $after,
            'note' => $note,
            'created_by' => $actor->id,
        ]);

        $supplier->current_balance = $after;
        $supplier->save();

        return $entry;
    }

    private function postPurchaseLedger(User $actor, Purchase $purchase): void
    {
        $this->appendLedger($actor, $purchase, 'purchase', (string) $purchase->total, "Purchase {$purchase->purchase_no}");
    }

    private function adjustPurchaseLedger(User $actor, Purchase $purchase, string $diff): void
    {
        // Strictly append-only: the original purchase entry is never edited
        // in place, so the balance chain stays auditable. Only reachable for
        // unpaid purchases without returns (see update guards).
        $this->appendLedger($actor, $purchase, 'adjustment', $diff, "Total revision of {$purchase->purchase_no}");
    }

    private function applyPayment(User $actor, Purchase $purchase, string $amount, ?string $method, ?string $note): void
    {
        $purchase->paid_amount = bcadd((string) $purchase->paid_amount, $amount, 2);
        $purchase->due_amount = bcsub((string) $purchase->total, (string) $purchase->paid_amount, 2);
        $purchase->save();

        $label = $method !== null && $method !== '' ? "Payment via {$method}" : 'Payment';
        $this->appendLedger($actor, $purchase, 'payment', bcsub('0', $amount, 2), trim($label.($note !== null && $note !== '' ? " — {$note}" : '')));
    }

    /** @param array<int, array<string, mixed>> $items */
    private function syncItems(int $companyId, Purchase $purchase, array $items): void
    {
        if ($items === []) {
            throw ValidationException::withMessages(['items' => 'A purchase needs at least one item.']);
        }

        $seen = [];

        foreach ($items as $index => $item) {
            $productId = (int) ($item['product_id'] ?? 0);

            if (isset($seen[$productId])) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'Each product may appear only once per purchase.']);
            }

            $seen[$productId] = true;
        }

        foreach ($items as $item) {
            $product = $this->resolveProduct($companyId, $item['product_id'] ?? null);
            $quantity = (string) ($item['quantity'] ?? '0');
            $unitCost = (string) ($item['unit_cost'] ?? 0);
            $unit = $this->resolveUnit($companyId, $item['unit_id'] ?? $product->unit_id);
            $discount = (string) ($item['discount'] ?? 0);
            $taxRate = (string) ($item['tax_rate'] ?? 0);

            $gross = bcmul($quantity, $unitCost, 2);

            if (bccomp($discount, $gross, 2) === 1) {
                throw ValidationException::withMessages(['items' => "Discount exceeds the line gross for {$product->name}."]);
            }

            $taxable = bcsub($gross, $discount, 2);
            $taxAmount = bcdiv(bcmul($taxable, $taxRate, 6), '100', 2);

            $purchase->items()->create([
                'company_id' => $companyId,
                'product_id' => $product->id,
                'unit_id' => $unit->id,
                'quantity' => $quantity,
                'received_quantity' => 0,
                'unit_cost' => $unitCost,
                'discount' => $discount,
                'tax_rate' => $taxRate,
                'tax_amount' => $taxAmount,
                'line_total' => bcadd($taxable, $taxAmount, 2),
                'expiry_date' => $item['expiry_date'] ?? null,
                'manufacturing_date' => $item['manufacturing_date'] ?? null,
            ]);
        }
    }

    /** @param array<int, array<string, mixed>> $items */
    private function syncReturnItems(User $actor, Purchase $purchase, PurchaseReturn $return, array $items): void
    {
        if ($items === []) {
            throw ValidationException::withMessages(['items' => 'A return needs at least one item.']);
        }

        $lines = [];
        $seen = [];

        // Pass one validates every line and resolves the batches. The
        // warehouse of the return is settled here (the goods may have been
        // received into a different warehouse than the purchase) so pass two
        // can deduct against the right stock levels.
        foreach ($items as $index => $item) {
            $purchaseItem = $purchase->items()->whereKey((int) ($item['purchase_item_id'] ?? 0))->lockForUpdate()->first();

            if ($purchaseItem === null) {
                throw ValidationException::withMessages(["items.{$index}.purchase_item_id" => 'The selected purchase item is invalid.']);
            }

            if (isset($seen[$purchaseItem->id])) {
                throw ValidationException::withMessages(["items.{$index}.purchase_item_id" => 'Each purchase item may appear only once per return.']);
            }

            $seen[$purchaseItem->id] = true;

            // A cancelled return put the goods back, so it must not count as
            // already returned.
            $alreadyReturned = (string) $purchaseItem->activeReturnItems()->sum('quantity');
            $received = (string) ($purchaseItem->received_quantity ?? 0);

            // Only received goods can leave the warehouse again.
            $returnable = bcsub($received, $alreadyReturned, 3);

            if (bccomp($returnable, '0', 3) !== 1) {
                throw ValidationException::withMessages(["items.{$index}.quantity" => "Nothing returnable remains for {$purchaseItem->product?->name}: received {$received}, already returned {$alreadyReturned}."]);
            }

            $quantity = (string) ($item['quantity'] ?? '0');

            if (bccomp($quantity, '0', 3) !== 1 || bccomp($quantity, $returnable, 3) === 1) {
                throw ValidationException::withMessages(["items.{$index}.quantity" => "Return quantity exceeds the returnable {$returnable} for {$purchaseItem->product?->name}."]);
            }

            $lines[] = [
                'index' => $index,
                'item' => $item,
                'purchaseItem' => $purchaseItem,
                'batch' => $this->resolveReturnBatch($purchase, $return, $purchaseItem->product_id, $item['batch_id'] ?? null, $index),
                'quantity' => $quantity,
            ];
        }

        foreach ($lines as $line) {
            $this->postReturnLine($actor, $purchase, $return, $line);
        }
    }

    /**
     * @param  array{index: int, item: array<string, mixed>, purchaseItem: PurchaseItem, batch: ?Batch, quantity: string}  $line
     */
    private function postReturnLine(User $actor, Purchase $purchase, PurchaseReturn $return, array $line): void
    {
        $purchaseItem = $line['purchaseItem'];
        $quantity = $line['quantity'];
        $index = $line['index'];
        $product = Product::query()->where('company_id', $purchase->company_id)->whereKey($purchaseItem->product_id)->firstOrFail();

        if ($line['batch'] !== null) {
            if ($return->status === 'completed') {
                $this->assertReturnAvailable($purchase, $return, $purchaseItem->product_id, $line['batch'], $quantity, $index);
            }

            $allocations = [['batch' => $line['batch'], 'quantity' => $quantity]];
        } elseif ((bool) ($product->track_batch ?? false)) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "A batch must be selected to return {$product->name}."]);
        } elseif ($return->status === 'cancelled') {
            $allocations = [['batch' => null, 'quantity' => $quantity]];
        } else {
            // Products without batch tracking still sit on batch-keyed stock
            // levels, so the return is spread over the batches that actually
            // hold the goods instead of forcing the operator to pick one.
            $allocations = $this->allocateReturnStock($purchase, $return, $product, $quantity, $index);
        }

        $unitCost = (string) ($line['item']['unit_cost'] ?? $purchaseItem->unit_cost ?? 0);
        $taxRate = (string) ($line['item']['tax_rate'] ?? $purchaseItem->tax_rate ?? 0);
        $grossAmount = bcmul($quantity, $unitCost, 2);
        $discount = isset($line['item']['discount'])
            ? (string) $line['item']['discount']
            : $this->returnLineDiscount($purchaseItem, $quantity, $grossAmount);

        if (bccomp($discount, $grossAmount, 2) === 1) {
            throw ValidationException::withMessages(['items' => "Discount exceeds the return line amount for {$purchaseItem->product->name}."]);
        }

        $taxableAmount = bcsub($grossAmount, $discount, 2);
        $taxAmount = bcdiv(bcmul($taxableAmount, $taxRate, 6), '100', 2);
        $lineTotal = bcadd($taxableAmount, $taxAmount, 2);

        $allocatedTotal = '0';
        $lastPosition = count($allocations) - 1;

        foreach ($allocations as $position => $allocation) {
            // The residual lands on the last row so the split always adds up
            // to the single-line total the operator was shown.
            $share = $position === $lastPosition
                ? bcsub($lineTotal, $allocatedTotal, 2)
                : bcdiv(bcmul($lineTotal, $allocation['quantity'], 6), $quantity, 2);

            $allocatedTotal = bcadd($allocatedTotal, $share, 2);

            $returnItem = $return->items()->create([
                'company_id' => $purchase->company_id,
                'purchase_item_id' => $purchaseItem->id,
                'product_id' => $purchaseItem->product_id,
                'batch_id' => $allocation['batch']?->id,
                'quantity' => $allocation['quantity'],
                'unit_cost' => $unitCost,
                'tax_rate' => $taxRate,
                'line_total' => $share,
                'reason' => $line['item']['reason'] ?? null,
            ]);

            if ($return->status === 'completed') {
                $this->deductReturnStock($actor, $purchase, $return, $returnItem, $allocation['batch'], $allocation['quantity'], $unitCost);
            }
        }
    }

    /**
     * The part of the purchase line's discount that belongs to the returned quantity.
     */
    private function returnLineDiscount(PurchaseItem $purchaseItem, string $quantity, string $grossAmount): string
    {
        $purchasedQuantity = (string) $purchaseItem->quantity;

        if (bccomp($purchasedQuantity, '0', 3) !== 1) {
            return '0';
        }

        $discount = bcdiv(bcmul((string) ($purchaseItem->discount ?? 0), $quantity, 6), $purchasedQuantity, 2);

        return bccomp($discount, $grossAmount, 2) === 1 ? $grossAmount : $discount;
    }

    private function resolveReturnBatch(Purchase $purchase, PurchaseReturn $return, int $productId, mixed $batchId, int $index): ?Batch
    {
        if ($batchId === null || $batchId === '') {
            return null;
        }

        $product = Product::query()->where('company_id', $purchase->company_id)->whereKey($productId)->firstOrFail();

        $batch = Batch::query()
            ->where('company_id', $purchase->company_id)
            ->whereKey((int) $batchId)
            ->lockForUpdate()
            ->first();

        if ($batch === null) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => 'One of the selected batches is invalid.']);
        }

        if ((int) $batch->product_id !== $productId) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} does not belong to {$product->name}."]);
        }

        $inBranch = Warehouse::query()
            ->where('company_id', $purchase->company_id)
            ->where('branch_id', $purchase->branch_id)
            ->whereKey((int) $batch->warehouse_id)
            ->exists();

        if (! $inBranch) {
            throw ValidationException::withMessages(["items.{$index}.batch_id" => "Batch {$batch->batch_no} is stored in a different branch."]);
        }

        if ((int) $return->warehouse_id !== (int) $batch->warehouse_id) {
            // Goods are often received into a different warehouse than the
            // one the purchase was booked against. Follow the goods, but keep
            // one return to a single warehouse so stock and movements stay
            // coherent.
            if ($return->items()->exists()) {
                throw ValidationException::withMessages(["items.{$index}.batch_id" => 'All returned items must leave the same warehouse.']);
            }

            $return->warehouse_id = $batch->warehouse_id;
            $return->save();
        }

        return $batch;
    }

    /**
     * Spread a return of an untracked product over the stock levels that hold
     * it (first expiry first out), because stock is always batch-keyed even
     * when the product is not.
     *
     * @return array<int, array{batch: ?Batch, quantity: string}>
     */
    private function allocateReturnStock(Purchase $purchase, PurchaseReturn $return, Product $product, string $quantity, int $index): array
    {
        $levels = StockLevel::query()
            ->where('company_id', $purchase->company_id)
            ->where('warehouse_id', $return->warehouse_id)
            ->where('product_id', $product->id)
            ->with('batch')
            ->lockForUpdate()
            ->get()
            ->sortBy(fn (StockLevel $level): array => [
                $level->batch_id === null ? 1 : 0,
                $level->batch?->expiry_date?->timestamp ?? PHP_INT_MAX,
                (int) ($level->batch_id ?? 0),
            ]);

        $remaining = $quantity;
        $allocations = [];

        foreach ($levels as $level) {
            if (bccomp($remaining, '0', 3) !== 1) {
                break;
            }

            $available = bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3);

            if ($level->batch !== null) {
                $batchAvailable = (string) ($level->batch->remaining_qty ?? 0);

                if (bccomp($available, $batchAvailable, 3) === 1) {
                    $available = $batchAvailable;
                }
            }

            if (bccomp($available, '0', 3) !== 1) {
                continue;
            }

            $take = bccomp($available, $remaining, 3) === -1 ? $available : $remaining;

            $allocations[] = ['batch' => $level->batch, 'quantity' => $take];
            $remaining = bcsub($remaining, $take, 3);
        }

        if (bccomp($remaining, '0', 3) === 1) {
            $available = bcsub($quantity, $remaining, 3);
            $label = $return->warehouse?->name ? "in {$return->warehouse->name}" : 'in the warehouse';

            throw ValidationException::withMessages(["items.{$index}.quantity" => "Only {$available} is available {$label}; cannot return {$quantity}."]);
        }

        return $allocations;
    }

    private function assertReturnAvailable(Purchase $purchase, PurchaseReturn $return, int $productId, ?Batch $batch, string $quantity, int $index): void
    {
        $level = StockLevel::query()->where([
            'company_id' => $purchase->company_id,
            'warehouse_id' => $return->warehouse_id,
            'product_id' => $productId,
            'batch_id' => $batch?->id,
        ])->lockForUpdate()->first();

        $available = $level === null ? '0' : bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3);
        $label = $batch !== null ? "batch {$batch->batch_no}" : 'stock';

        if (bccomp($available, $quantity, 3) === -1) {
            throw ValidationException::withMessages(["items.{$index}.quantity" => "Only {$available} is available in {$label}; cannot return {$quantity}."]);
        }

        if ($batch !== null && bccomp((string) ($batch->remaining_qty ?? 0), $quantity, 3) === -1) {
            throw ValidationException::withMessages(["items.{$index}.quantity" => "Batch {$batch->batch_no} has only {$batch->remaining_qty} left; cannot return {$quantity}."]);
        }
    }

    private function deductReturnStock(User $actor, Purchase $purchase, PurchaseReturn $return, PurchaseReturnItem $returnItem, ?Batch $batch, string $quantity, string $unitCost): void
    {
        $level = StockLevel::query()->where([
            'company_id' => $purchase->company_id,
            'warehouse_id' => $return->warehouse_id,
            'product_id' => $returnItem->product_id,
            'batch_id' => $batch?->id,
        ])->lockForUpdate()->firstOrFail();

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
            'company_id' => $purchase->company_id,
            'branch_id' => $purchase->branch_id,
            'warehouse_id' => $return->warehouse_id,
            'product_id' => $returnItem->product_id,
            'batch_id' => $batch?->id,
            'reference_type' => 'purchase_return',
            'reference_id' => $return->id,
            'reference_no' => $return->return_no,
            'movement_type' => 'OUT',
            'quantity' => $quantity,
            'unit_cost' => $unitCost,
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => "Purchase return {$return->return_no}",
            'created_by' => $actor->id,
        ]);
    }

    private function restoreReturnStock(User $actor, Purchase $purchase, PurchaseReturn $return, PurchaseReturnItem $item): void
    {
        $quantity = (string) ($item->quantity ?? 0);

        $batch = $item->batch_id !== null
            ? Batch::query()->whereKey($item->batch_id)->lockForUpdate()->first()
            : null;

        if ($item->batch_id !== null) {
            abort_unless($batch !== null, 422, 'One of the returned batches no longer exists; stock cannot be restored.');

            $batch->remaining_qty = bcadd((string) ($batch->remaining_qty ?? 0), $quantity, 3);

            if (($batch->status ?? null) === 'exhausted') {
                $batch->status = 'active';
            }

            $batch->save();
        }

        $level = StockLevel::query()->where([
            'company_id' => $purchase->company_id,
            'warehouse_id' => $return->warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
        ])->lockForUpdate()->first();

        if ($level === null) {
            $level = StockLevel::query()->create([
                'company_id' => $purchase->company_id,
                'branch_id' => $purchase->branch_id,
                'warehouse_id' => $return->warehouse_id,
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
            'company_id' => $purchase->company_id,
            'branch_id' => $purchase->branch_id,
            'warehouse_id' => $return->warehouse_id,
            'product_id' => $item->product_id,
            'batch_id' => $item->batch_id,
            'reference_type' => 'purchase_return',
            'reference_id' => $return->id,
            'reference_no' => $return->return_no.'-REV',
            'movement_type' => 'IN',
            'quantity' => $quantity,
            'unit_cost' => (string) ($item->unit_cost ?? 0),
            'balance_after' => (string) ($level->quantity ?? 0),
            'reason' => "Reversal of purchase return {$return->return_no}",
            'created_by' => $actor->id,
        ]);
    }

    private function recalculate(Purchase $purchase): void
    {
        $subtotal = (string) $purchase->items()->sum('line_total');

        if (bccomp((string) ($purchase->discount ?? 0), $subtotal, 2) === 1) {
            throw ValidationException::withMessages(['discount' => 'Discount cannot exceed the purchase subtotal.']);
        }

        $total = bcadd(bcsub(bcadd($subtotal, (string) ($purchase->tax ?? 0), 2), (string) ($purchase->discount ?? 0), 2), bcadd((string) ($purchase->shipping_cost ?? 0), (string) ($purchase->other_charges ?? 0), 2), 2);

        if (bccomp((string) ($purchase->paid_amount ?? 0), $total, 2) === 1) {
            throw ValidationException::withMessages(['paid_amount' => 'Paid amount cannot exceed the purchase total.']);
        }

        $purchase->subtotal = $subtotal;
        $purchase->total = $total;
        $purchase->due_amount = bcsub($total, (string) ($purchase->paid_amount ?? 0), 2);
        $purchase->save();
    }

    private function assertMutable(Purchase $purchase, ?string $message = null): void
    {
        abort_unless($purchase->trashed() === false, 422, 'Cancelled purchases cannot be changed.');

        // A cancelled return no longer holds stock or money, so it must not
        // keep the purchase locked.
        if ($purchase->returns()->where('status', '!=', 'cancelled')->exists()) {
            throw ValidationException::withMessages(['purchase' => $message ?? 'Purchases with returns cannot be edited.']);
        }

        if ($purchase->items()->where('received_quantity', '>', 0)->exists()) {
            throw ValidationException::withMessages(['purchase' => $message ?? 'Purchases with received goods cannot be edited. Record a return to adjust them.']);
        }
    }

    private function resolvePurchaseNo(int $companyId, int $branchId, mixed $requested): string
    {
        $purchaseNo = is_string($requested) ? trim($requested) : '';

        if ($purchaseNo !== '') {
            abort_unless($this->purchaseNoAvailable($companyId, $branchId, $purchaseNo), 422, 'This purchase number is already in use for the branch.');

            return $purchaseNo;
        }

        return $this->nextPurchaseNo($companyId, $branchId);
    }

    public function nextPurchaseNo(int $companyId, int $branchId): string
    {
        $seq = Purchase::withTrashed()->where('company_id', $companyId)->where('branch_id', $branchId)->count() + 1;
        $year = today()->format('Y');

        for ($attempt = 0; $attempt < 10; $attempt++) {
            $candidate = sprintf('PIN-%s-%04d', $year, $seq + $attempt);

            if ($this->purchaseNoAvailable($companyId, $branchId, $candidate)) {
                return $candidate;
            }
        }

        throw ValidationException::withMessages(['purchase_no' => 'Could not generate a unique purchase number. Please enter one manually.']);
    }

    private function purchaseNoAvailable(int $companyId, int $branchId, string $purchaseNo, ?int $ignorePurchaseId = null): bool
    {
        return ! Purchase::withTrashed()
            ->where('company_id', $companyId)
            ->where('branch_id', $branchId)
            ->where('purchase_no', $purchaseNo)
            ->when($ignorePurchaseId !== null, fn ($query) => $query->whereKeyNot($ignorePurchaseId))
            ->exists();
    }

    public function nextReturnNo(Purchase $purchase): string
    {
        $seq = PurchaseReturn::withTrashed()->where('company_id', $purchase->company_id)->where('branch_id', $purchase->branch_id)->count() + 1;

        for ($attempt = 0; $attempt < 10; $attempt++) {
            $candidate = sprintf('PRT-%s-%04d', today()->format('Y'), $seq + $attempt);
            $exists = PurchaseReturn::withTrashed()
                ->where('company_id', $purchase->company_id)
                ->where('branch_id', $purchase->branch_id)
                ->where('return_no', $candidate)
                ->exists();

            if (! $exists) {
                return $candidate;
            }
        }

        throw ValidationException::withMessages(['return_no' => 'Could not generate a unique return number.']);
    }

    private function resolveReturnNo(Purchase $purchase, mixed $requested): string
    {
        $returnNo = is_string($requested) ? trim($requested) : '';

        if ($returnNo !== '') {
            $exists = PurchaseReturn::withTrashed()
                ->where('company_id', $purchase->company_id)
                ->where('branch_id', $purchase->branch_id)
                ->where('return_no', $returnNo)
                ->exists();

            abort_unless(! $exists, 422, 'This return number is already in use for the branch.');

            return $returnNo;
        }

        return $this->nextReturnNo($purchase);
    }

    private function resolveCompanyId(User $actor, mixed $requested): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        $companyId = (int) ($requested ?? 0);
        abort_unless($companyId > 0, 422, 'A company must be selected.');

        return $companyId;
    }

    private function resolveBranch(int $companyId, mixed $branchId): Branch
    {
        $branch = Branch::query()->where('company_id', $companyId)->whereKey((int) ($branchId ?? 0))->first();

        abort_unless($branch !== null, 422, 'The selected branch is not available for this company.');

        if (! $branch->is_active) {
            throw ValidationException::withMessages(['branch_id' => 'The selected branch is inactive.']);
        }

        return $branch;
    }

    private function resolveWarehouse(int $companyId, int $branchId, mixed $warehouseId): Warehouse
    {
        $warehouse = Warehouse::query()->where('company_id', $companyId)->whereKey((int) ($warehouseId ?? 0))->first();

        abort_unless($warehouse !== null, 422, 'The selected warehouse is not available for this company.');
        abort_unless($warehouse->branch_id === $branchId, 422, 'The warehouse must belong to the selected branch.');

        if (! $warehouse->is_active) {
            throw ValidationException::withMessages(['warehouse_id' => 'The selected warehouse is inactive.']);
        }

        return $warehouse;
    }

    private function resolveSupplier(int $companyId, mixed $supplierId): Supplier
    {
        $supplier = Supplier::query()->where('company_id', $companyId)->whereKey((int) ($supplierId ?? 0))->first();

        abort_unless($supplier !== null, 422, 'The selected supplier is not available for this company.');

        if (! $supplier->is_active) {
            throw ValidationException::withMessages(['supplier_id' => 'The selected supplier is inactive.']);
        }

        return $supplier;
    }

    private function resolvePurchaseOrder(int $companyId, mixed $orderId, int $supplierId, int $branchId): ?PurchaseOrder
    {
        if ($orderId === null || (int) $orderId === 0) {
            return null;
        }

        $order = PurchaseOrder::query()->where('company_id', $companyId)->whereKey((int) $orderId)->first();

        abort_unless($order !== null, 422, 'The selected purchase order is not available for this company.');
        abort_unless($order->status !== 'cancelled', 422, 'Cancelled purchase orders cannot be invoiced.');
        abort_unless($order->supplier_id === $supplierId, 422, 'The purchase order belongs to a different supplier.');
        abort_unless($order->branch_id === $branchId, 422, 'The purchase order belongs to a different branch.');

        return $order;
    }

    private function resolveProduct(int $companyId, mixed $productId): Product
    {
        $product = Product::query()->where('company_id', $companyId)->whereKey((int) ($productId ?? 0))->first();

        abort_unless($product !== null, 422, 'One of the selected products is not available for this company.');

        if (! $product->is_active) {
            throw ValidationException::withMessages(['items' => "Product {$product->name} is inactive and cannot be purchased."]);
        }

        return $product;
    }

    private function resolveUnit(int $companyId, mixed $unitId): Unit
    {
        $unit = Unit::query()->where('company_id', $companyId)->whereKey((int) ($unitId ?? 0))->first();

        abort_unless($unit !== null, 422, 'One of the selected units is not available for this company.');

        return $unit;
    }
}
