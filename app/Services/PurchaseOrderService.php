<?php

namespace App\Services;

use App\Mail\PurchaseOrderSentMail;
use App\Models\Branch;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseOrder;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Mail;
use Illuminate\Validation\ValidationException;
use Throwable;

class PurchaseOrderService
{
    public const STATUSES = ['draft', 'sent', 'confirmed', 'partially_received', 'received', 'cancelled'];

    public const EDITABLE = ['draft'];

    public const CANCELLABLE = ['draft', 'sent', 'confirmed'];

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): PurchaseOrder
    {
        return DB::transaction(function () use ($actor, $attributes): PurchaseOrder {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);
            $branch = $this->resolveBranch($companyId, $attributes['branch_id'] ?? null);
            $supplier = $this->resolveSupplier($companyId, $attributes['supplier_id'] ?? null);

            $order = new PurchaseOrder;
            $order->company_id = $companyId;
            $order->branch_id = $branch->id;
            $order->supplier_id = $supplier->id;
            $order->po_no = $this->resolvePoNo($companyId, $branch, $attributes['po_no'] ?? null);
            $order->order_date = $attributes['order_date'] ?? today()->toDateString();
            $order->expected_date = $attributes['expected_date'] ?? null;
            $order->status = 'draft';
            $order->discount = $attributes['discount'] ?? 0;
            $order->tax = $attributes['tax'] ?? 0;
            $order->note = $attributes['note'] ?? null;
            $order->created_by = $actor->id;
            $order->save();

            $this->syncItems($companyId, $order, $supplier->id, $attributes['items'] ?? []);
            $this->recalculate($order->refresh());

            AuditLogger::record($actor, 'Purchase Order Created', 'purchase_order', $order->id, $companyId, $actor->branch_id, [], $order->fresh()?->toArray() ?? []);

            return $order->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, PurchaseOrder $order, array $attributes): PurchaseOrder
    {
        return DB::transaction(function () use ($actor, $order, $attributes): PurchaseOrder {
            $this->assertEditable($order);

            $old = $order->toArray();
            $companyId = $order->company_id;

            if (array_key_exists('branch_id', $attributes) && $attributes['branch_id']) {
                $newBranch = $this->resolveBranch($companyId, $attributes['branch_id']);

                if ($newBranch->id !== $order->branch_id && ! $this->poNoAvailable($companyId, $newBranch->id, $order->po_no, $order->id)) {
                    throw ValidationException::withMessages(['branch_id' => 'The PO number is already used in the selected branch.']);
                }

                $order->branch_id = $newBranch->id;
            }

            if (array_key_exists('supplier_id', $attributes) && $attributes['supplier_id']) {
                $order->supplier_id = $this->resolveSupplier($companyId, $attributes['supplier_id'])->id;
            }

            foreach (['order_date', 'expected_date', 'discount', 'tax', 'note'] as $field) {
                if (array_key_exists($field, $attributes)) {
                    $order->{$field} = $attributes[$field];
                }
            }

            $order->save();

            if (array_key_exists('items', $attributes)) {
                $this->syncItems($companyId, $order, $order->supplier_id, $attributes['items']);
            }

            $this->recalculate($order->refresh());

            $changes = array_diff_assoc($order->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Purchase Order Updated', 'purchase_order', $order->id, $companyId, $actor->branch_id, $old, $changes);

            return $order->refresh();
        });
    }

    public function delete(User $actor, PurchaseOrder $order): void
    {
        DB::transaction(function () use ($actor, $order): void {
            $this->assertEditable($order, 'Only draft purchase orders can be deleted.');

            $old = $order->toArray();
            $orderId = $order->id;
            $companyId = $order->company_id;

            $order->delete();

            AuditLogger::record($actor, 'Purchase Order Deleted', 'purchase_order', $orderId, $companyId, $actor->branch_id, $old, []);
        });
    }

    /**
     * Mark a draft order as sent and email the supplier when possible.
     *
     * The status change always commits; a missing address or a mail
     * transport failure only changes the notification outcome.
     *
     * @return array{order: PurchaseOrder, email: 'sent'|'missing'|'failed'}
     */
    public function send(User $actor, PurchaseOrder $order): array
    {
        $order = $this->transition($actor, $order, 'sent', 'draft', 'Purchase Order Sent');

        return ['order' => $order, 'email' => $this->emailSupplier($order)];
    }

    /** @return 'sent'|'missing'|'failed' */
    private function emailSupplier(PurchaseOrder $order): string
    {
        $order->loadMissing([
            'company:id,name,currency',
            'branch:id,name',
            'supplier:id,name,contact_name,email',
            'items.product:id,name,code',
        ]);

        $email = trim((string) $order->supplier()->value('email'));

        if ($email === '' || filter_var($email, FILTER_VALIDATE_EMAIL) === false) {
            return 'missing';
        }

        try {
            Mail::to($email)->send(new PurchaseOrderSentMail($order));
        } catch (Throwable $exception) {
            report($exception);

            return 'failed';
        }

        return 'sent';
    }

    public function confirm(User $actor, PurchaseOrder $order): PurchaseOrder
    {
        return DB::transaction(function () use ($actor, $order): PurchaseOrder {
            abort_unless($order->status === 'sent', 422, 'Only sent purchase orders can be confirmed.');

            $old = $order->only('status');
            $order->status = 'confirmed';
            $order->approved_by = $actor->id;
            $order->save();

            AuditLogger::record($actor, 'Purchase Order Confirmed', 'purchase_order', $order->id, $order->company_id, $actor->branch_id, $old, $order->only('status'));

            return $order->refresh();
        });
    }

    public function cancel(User $actor, PurchaseOrder $order, ?string $note = null): PurchaseOrder
    {
        return DB::transaction(function () use ($actor, $order, $note): PurchaseOrder {
            abort_unless(in_array($order->status, self::CANCELLABLE, true), 422, 'This purchase order can no longer be cancelled.');

            if (Purchase::query()->where('purchase_order_id', $order->id)->exists()) {
                throw ValidationException::withMessages(['order' => 'Receiving has already started for this order. Cancel the purchase instead.']);
            }

            $old = $order->only('status');
            $order->status = 'cancelled';

            if ($note !== null && $note !== '') {
                $order->note = trim($order->note !== null && $order->note !== '' ? $order->note."\n".$note : $note);
            }

            $order->save();

            AuditLogger::record($actor, 'Purchase Order Cancelled', 'purchase_order', $order->id, $order->company_id, $actor->branch_id, $old, $order->only('status'));

            return $order->refresh();
        });
    }

    private function transition(User $actor, PurchaseOrder $order, string $to, string $from, string $event): PurchaseOrder
    {
        return DB::transaction(function () use ($actor, $order, $to, $from, $event): PurchaseOrder {
            abort_unless($order->status === $from, 422, "Only {$from} purchase orders can be moved to {$to}.");

            $old = $order->only('status');
            $order->status = $to;
            $order->save();

            AuditLogger::record($actor, $event, 'purchase_order', $order->id, $order->company_id, $actor->branch_id, $old, $order->only('status'));

            return $order->refresh();
        });
    }

    /** @param array<int, array<string, mixed>> $items */
    private function syncItems(int $companyId, PurchaseOrder $order, int $supplierId, array $items): void
    {
        if ($items === []) {
            throw ValidationException::withMessages(['items' => 'A purchase order needs at least one item.']);
        }

        $seen = [];

        foreach ($items as $index => $item) {
            $productId = (int) ($item['product_id'] ?? 0);

            if (isset($seen[$productId])) {
                throw ValidationException::withMessages(["items.{$index}.product_id" => 'Each product may appear only once per order.']);
            }

            $seen[$productId] = true;
        }

        $order->items()->delete();

        foreach ($items as $item) {
            $product = $this->resolveProduct($companyId, $item['product_id'] ?? null);
            $quantity = (string) ($item['quantity'] ?? '0');
            $unitCost = array_key_exists('unit_cost', $item) && $item['unit_cost'] !== null && $item['unit_cost'] !== ''
                ? (string) $item['unit_cost']
                : $this->defaultUnitCost($companyId, $supplierId, $product);

            $order->items()->create([
                'company_id' => $companyId,
                'product_id' => $product->id,
                'quantity' => $quantity,
                'received_quantity' => 0,
                'unit_cost' => $unitCost,
                'line_total' => bcmul($quantity, $unitCost, 2),
                'note' => $item['note'] ?? null,
            ]);
        }
    }

    private function recalculate(PurchaseOrder $order): void
    {
        $subtotal = (string) $order->items()->sum(DB::raw('quantity * unit_cost'));

        if (bccomp((string) ($order->discount ?? 0), $subtotal, 2) === 1) {
            throw ValidationException::withMessages(['discount' => 'Discount cannot exceed the order subtotal.']);
        }

        $total = bcsub(bcadd($subtotal, (string) ($order->tax ?? 0), 2), (string) ($order->discount ?? 0), 2);

        $order->subtotal = $subtotal;
        $order->total = $total;
        $order->save();
    }

    private function defaultUnitCost(int $companyId, int $supplierId, Product $product): string
    {
        $linked = SupplierProduct::query()
            ->where('company_id', $companyId)
            ->where('supplier_id', $supplierId)
            ->where('product_id', $product->id)
            ->value('unit_cost');

        if ($linked !== null) {
            return (string) $linked;
        }

        return (string) ($product->cost_price ?? 0);
    }

    /**
     * Preview the next auto-generated PO number for a branch.
     * Display-only: the number is finally assigned at save time, where the
     * unique retry loop still guards against races.
     */
    public function nextPoNo(int $companyId, Branch $branch): string
    {
        return $this->generatePoNo($companyId, $branch);
    }

    private function resolvePoNo(int $companyId, Branch $branch, mixed $requested): string
    {
        $poNo = is_string($requested) ? trim($requested) : '';

        if ($poNo !== '') {
            abort_unless($this->poNoAvailable($companyId, $branch->id, $poNo), 422, 'This PO number is already in use for the branch.');

            return $poNo;
        }

        return $this->generatePoNo($companyId, $branch);
    }

    private function generatePoNo(int $companyId, Branch $branch): string
    {
        $code = trim((string) ($branch->code ?? '')) !== '' ? trim((string) $branch->code) : 'BR'.$branch->id;
        $year = today()->format('Y');
        $seq = PurchaseOrder::withTrashed()->where('company_id', $companyId)->where('branch_id', $branch->id)->count() + 1;

        for ($attempt = 0; $attempt < 10; $attempt++) {
            $candidate = sprintf('PO-%s-%s-%04d', $code, $year, $seq + $attempt);

            if ($this->poNoAvailable($companyId, $branch->id, $candidate)) {
                return $candidate;
            }
        }

        throw ValidationException::withMessages(['po_no' => 'Could not generate a unique PO number. Please enter one manually.']);
    }

    private function poNoAvailable(int $companyId, int $branchId, string $poNo, ?int $ignoreId = null): bool
    {
        return ! PurchaseOrder::withTrashed()
            ->where('company_id', $companyId)
            ->where('branch_id', $branchId)
            ->where('po_no', $poNo)
            ->when($ignoreId !== null, fn ($query) => $query->where('id', '<>', $ignoreId))
            ->exists();
    }

    private function assertEditable(PurchaseOrder $order, ?string $message = null): void
    {
        abort_unless(
            in_array($order->status, self::EDITABLE, true),
            422,
            $message ?? 'Only draft purchase orders can be edited.'
        );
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

    private function resolveSupplier(int $companyId, mixed $supplierId): Supplier
    {
        $supplier = Supplier::query()->where('company_id', $companyId)->whereKey((int) ($supplierId ?? 0))->first();

        abort_unless($supplier !== null, 422, 'The selected supplier is not available for this company.');

        if (! $supplier->is_active) {
            throw ValidationException::withMessages(['supplier_id' => 'The selected supplier is inactive.']);
        }

        return $supplier;
    }

    private function resolveProduct(int $companyId, mixed $productId): Product
    {
        $product = Product::query()->where('company_id', $companyId)->whereKey((int) ($productId ?? 0))->first();

        abort_unless($product !== null, 422, 'One of the selected products is not available for this company.');

        if (! $product->is_active) {
            throw ValidationException::withMessages(['items' => "Product {$product->name} is inactive and cannot be ordered."]);
        }

        return $product;
    }
}
