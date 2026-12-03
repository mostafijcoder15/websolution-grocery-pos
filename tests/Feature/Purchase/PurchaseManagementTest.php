<?php

use App\Models\AuditLog;
use App\Models\Batch;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\Manufacturer;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseReceiving;
use App\Models\PurchaseReturn;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\SupplierLedger;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PurchaseService;
use Illuminate\Validation\ValidationException;
use Tests\TestCase;

function purchaseAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function purchaseDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id, 'cost_price' => 300]);

    return [
        'branch' => $branch,
        'warehouse' => Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]),
        'supplier' => Supplier::factory()->create(['company_id' => $company->id]),
        'product' => $product,
        'unit' => $unit,
    ];
}

function purchasePayload(array $deps, array $overrides = []): array
{
    return array_merge([
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
        'purchase_date' => today()->toDateString(),
        'items' => [
            ['product_id' => $deps['product']->id, 'unit_id' => $deps['unit']->id, 'quantity' => '10', 'unit_cost' => '350.25', 'tax_rate' => '5'],
        ],
    ], $overrides);
}

/**
 * Creates a purchase, receives it and records one completed return against it.
 */
function recordedPurchaseReturn(TestCase $test, Company $company, User $admin): PurchaseReturn
{
    $deps = purchaseDeps($company);

    $test->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, ['paid_amount' => '1000']))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $item = $purchase->items()->first();
    $batch = Batch::query()->where('product_id', $deps['product']->id)->firstOrFail();

    $test->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'reason' => 'Damaged on arrival',
        'refund_amount' => '300',
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '2']],
    ])->assertSessionHasNoErrors();

    return PurchaseReturn::query()->latest('id')->firstOrFail();
}

test('company administrators can create a purchase with computed totals and ledger', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, [
        'discount' => '100',
        'shipping_cost' => '50',
        'paid_amount' => '1000',
        'payment_method' => 'bank',
    ]))->assertRedirect()->assertSessionHasNoErrors();

    $purchase = Purchase::first();
    // Line: 10*350.25=3502.50 gross, tax 5% = 175.12 (truncated), line = 3677.62
    expect($purchase->company_id)->toBe($company->id)
        ->and($purchase->purchase_no)->toStartWith('PIN-')
        ->and($purchase->subtotal)->toBe('3677.62')
        ->and($purchase->total)->toBe('3627.62') // 3677.62 - 100 + 50
        ->and($purchase->paid_amount)->toBe('1000.00')
        ->and($purchase->due_amount)->toBe('2627.62');
    expect($purchase->items()->count())->toBe(1);

    expect($deps['supplier']->refresh()->current_balance)->toBe('2627.62');
    expect(SupplierLedger::where('supplier_id', $deps['supplier']->id)->count())->toBe(2); // purchase + payment

    $this->actingAs($admin)->get(route('purchases.show', $purchase))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('purchases/show')
            ->where('purchase.purchase_no', $purchase->purchase_no)
            ->has('payments', 1)
            ->where('payments.0.amount', '1000.00'));
});

test('purchase validation rejects bad input and foreign relations', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    // Warehouse must belong to the selected branch.
    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, [
        'branch_id' => $otherBranch->id,
        'supplier_id' => Supplier::factory()->create()->id,
        'items' => [],
    ]))->assertSessionHasErrors(['warehouse_id', 'supplier_id', 'items']);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, [
        'discount' => '999999',
    ]))->assertSessionHasErrors(['discount']);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, [
        'items' => [
            ['product_id' => $deps['product']->id, 'unit_id' => $deps['unit']->id, 'quantity' => '0'],
        ],
    ]))->assertSessionHasErrors(['items.0.quantity']);
});

test('supplier payments respect the due amount and update the ledger', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::first();
    $due = $purchase->due_amount;

    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), ['amount' => '99999999'])->assertSessionHasErrors(['amount']);

    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), [
        'amount' => '1000',
        'payment_method' => 'cash',
    ])->assertSessionHasNoErrors();

    $purchase->refresh();
    expect($purchase->paid_amount)->toBe('1000.00')
        ->and($purchase->due_amount)->toBe(bcsub((string) $due, '1000', 2));
    expect($deps['supplier']->refresh()->current_balance)->toBe((string) $purchase->due_amount);
});

test('a payment is checked against the current due even when the caller holds a stale purchase', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::first();
    $total = (string) $purchase->total;
    $stale = Purchase::query()->findOrFail($purchase->id);

    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), ['amount' => $total])->assertSessionHasNoErrors();

    expect(fn () => app(PurchaseService::class)->recordPayment($admin, $stale, '1'))
        ->toThrow(ValidationException::class);

    $purchase->refresh();
    expect($purchase->paid_amount)->toBe($total)
        ->and($purchase->due_amount)->toBe('0.00');
});

test('purchase edit page lists recorded payments and allows paying the due', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), [
        'amount' => '1000',
        'payment_method' => 'cash',
        'note' => 'Part payment',
    ])->assertSessionHasNoErrors();

    $this->actingAs($admin)
        ->get(route('purchases.edit', $purchase))
        ->assertInertia(fn ($page) => $page
            ->component('purchases/edit')
            ->where('canPay', true)
            ->has('payments', 1)
            ->where('payments.0.method', 'cash')
            ->where('payments.0.note', 'Part payment')
            ->where('payments.0.amount', '1000.00'));
});

test('purchase payments endpoint returns supplier, purchase and payment history', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), [
        'amount' => '1000',
        'payment_method' => 'cash',
        'note' => 'Part payment',
    ])->assertSessionHasNoErrors();

    $this->actingAs($admin)
        ->getJson(route('purchases.payments.index', $purchase))
        ->assertOk()
        ->assertJsonPath('purchase.purchase_no', $purchase->purchase_no)
        ->assertJsonPath('purchase.paid_amount', '1000.00')
        ->assertJsonPath('supplier.name', $deps['supplier']->name)
        ->assertJsonCount(1, 'payments')
        ->assertJsonPath('payments.0.method', 'cash')
        ->assertJsonPath('payments.0.note', 'Part payment')
        ->assertJsonPath('payments.0.amount', '1000.00')
        ->assertJsonPath('payments.0.created_by', $admin->name);
});

test('purchase payment receipt renders the payment history shown in the payments dialog', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), [
        'amount' => '1000',
        'payment_method' => 'cash',
        'note' => 'Part payment',
    ])->assertSessionHasNoErrors();

    $this->actingAs($admin)
        ->get(route('purchases.payments.receipt', $purchase))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchases/payment-receipt')
            ->where('purchase.purchase_no', $purchase->purchase_no)
            ->where('purchase.company.name', $company->name)
            ->where('purchase.supplier.name', $deps['supplier']->name)
            ->has('payments', 1)
            ->where('payments.0.method', 'cash')
            ->where('payments.0.note', 'Part payment')
            ->where('payments.0.amount', '1000.00')
            ->where('payments.0.created_by', $admin->name));
});

test('purchase payments endpoint is company scoped', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $purchase = Purchase::factory()->create();

    $this->actingAs($admin)->getJson(route('purchases.payments.index', $purchase))->assertForbidden();
});

test('purchase payment receipt is company scoped', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $purchase = Purchase::factory()->create();

    $this->actingAs($admin)->get(route('purchases.payments.receipt', $purchase))->assertForbidden();
});

test('supplier product payments list earlier payments only for the same supplier and selected products', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);
    $otherProduct = Product::factory()->create(['company_id' => $company->id, 'category_id' => $deps['product']->category_id, 'unit_id' => $deps['unit']->id, 'cost_price' => 100]);
    $otherSupplier = Supplier::factory()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), ['amount' => '1000', 'payment_method' => 'cash', 'note' => 'Part payment'])->assertSessionHasNoErrors();

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, [
        'items' => [['product_id' => $otherProduct->id, 'unit_id' => $deps['unit']->id, 'quantity' => '5', 'unit_cost' => '100']],
    ]))->assertSessionHasNoErrors();
    $otherPurchase = Purchase::query()->latest('id')->firstOrFail();
    $this->actingAs($admin)->post(route('purchases.payments.store', $otherPurchase), ['amount' => '200', 'payment_method' => 'bank', 'note' => 'Other product'])->assertSessionHasNoErrors();

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, ['supplier_id' => $otherSupplier->id]))->assertSessionHasNoErrors();
    $supplierOtherPurchase = Purchase::query()->latest('id')->firstOrFail();
    $this->actingAs($admin)->post(route('purchases.payments.store', $supplierOtherPurchase), ['amount' => '500'])->assertSessionHasNoErrors();

    $this->actingAs($admin)
        ->getJson(route('purchases.supplier-product-payments', ['supplier_id' => $deps['supplier']->id, 'product_ids' => [$deps['product']->id]]))
        ->assertOk()
        ->assertJsonPath('has_previous_purchase', true)
        ->assertJsonCount(1, 'payments')
        ->assertJsonPath('payments.0.purchase_no', $purchase->purchase_no)
        ->assertJsonPath('payments.0.note', 'Part payment')
        ->assertJsonPath('payments.0.amount', '1000.00');

    $this->actingAs($admin)
        ->getJson(route('purchases.supplier-product-payments', ['supplier_id' => $deps['supplier']->id, 'product_ids' => [$otherProduct->id]]))
        ->assertOk()
        ->assertJsonCount(1, 'payments')
        ->assertJsonPath('payments.0.note', 'Other product');

    $this->actingAs($admin)
        ->getJson(route('purchases.supplier-product-payments', ['supplier_id' => $otherSupplier->id, 'product_ids' => [$otherProduct->id]]))
        ->assertOk()
        ->assertJsonPath('has_previous_purchase', false)
        ->assertJsonCount(0, 'payments');
});

test('recorded supplier payments can be deleted by reversing them in the ledger', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $dueBefore = (string) $purchase->due_amount;
    $balanceBefore = (string) $deps['supplier']->refresh()->current_balance;

    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), [
        'amount' => '1000',
        'payment_method' => 'cash',
    ])->assertSessionHasNoErrors();
    $payment = SupplierLedger::query()->where('type', 'payment')->firstOrFail();

    $this->actingAs($admin)
        ->patch(route('purchases.payments.reverse', [$purchase, $payment]))
        ->assertSessionHasNoErrors();

    $purchase->refresh();
    expect($purchase->paid_amount)->toBe('0.00')
        ->and($purchase->due_amount)->toBe($dueBefore)
        ->and($deps['supplier']->refresh()->current_balance)->toBe($balanceBefore)
        ->and(SupplierLedger::query()->where('type', 'payment')->count())->toBe(1)
        ->and(SupplierLedger::query()
            ->where('type', 'adjustment')
            ->where('reference_type', 'supplier_ledger')
            ->where('reference_id', $payment->id)
            ->value('amount'))->toBe('1000.00');

    $this->actingAs($admin)
        ->getJson(route('purchases.payments.index', $purchase))
        ->assertJsonCount(0, 'payments');

    $this->actingAs($admin)
        ->patch(route('purchases.payments.reverse', [$purchase, $payment]))
        ->assertStatus(422);
});

test('a supplier payment cannot be reversed through another purchase', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), [
        'amount' => '1000',
        'payment_method' => 'cash',
    ])->assertSessionHasNoErrors();
    $payment = SupplierLedger::query()->where('type', 'payment')->firstOrFail();

    $otherPurchase = Purchase::factory()->create(['company_id' => $company->id]);

    $this->actingAs($admin)
        ->patch(route('purchases.payments.reverse', [$otherPurchase, $payment]))
        ->assertNotFound();
});

test('purchases are locked once their stock is received at creation', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::first();

    $this->actingAs($admin)->patch(route('purchases.update', $purchase), ['note' => 'Blocked'])->assertSessionHasErrors(['purchase']);
    $this->actingAs($admin)->delete(route('purchases.destroy', $purchase))->assertSessionHasErrors();
    expect($purchase->fresh()->trashed())->toBeFalse();
});

test('purchase returns adjust totals, dues, balances and reverse on cancel', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, [
        'paid_amount' => '1000',
    ]))->assertSessionHasNoErrors();
    $purchase = Purchase::first();
    $item = $purchase->items()->first();

    $batch = Batch::query()->where('product_id', $deps['product']->id)->firstOrFail();

    // The return form opens with the received lines ready to tick.
    $this->actingAs($admin)->get(route('purchases.returns.create', $purchase))
        ->assertInertia(fn ($page) => $page
            ->component('purchase-returns/create')
            ->where('purchase.id', $purchase->id)
            ->where('nextReturnNo', 'PRT-'.today()->format('Y').'-0001')
            ->has('purchase.items', 1));
    expect((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('10.000');

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'refund_amount' => '500',
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '2']],
    ])->assertSessionHasNoErrors();

    $return = PurchaseReturn::first();
    // Line: 2*350.25=700.50 + 5% tax (35.02 truncated) = 735.52
    expect($return->total)->toBe('735.52');

    // Stock leaves the warehouse with an auditable OUT movement.
    expect((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('8.000');
    expect((string) $batch->refresh()->remaining_qty)->toBe('8.000');
    expect(StockMovement::where('reference_type', 'purchase_return')->where('reference_id', $return->id)->where('movement_type', 'OUT')->count())->toBe(1);

    $purchase->refresh();
    expect($purchase->paid_amount)->toBe('500.00'); // 1000 - 500 refund
    expect($deps['supplier']->refresh()->current_balance)->toBe((string) $purchase->due_amount);

    // Over-return and over-refund are rejected.
    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'refund_amount' => '999999',
        'items' => [['purchase_item_id' => $item->id, 'quantity' => '999']],
    ])->assertSessionHasErrors();

    // Cancelling the return reverses everything including stock.
    $totalBefore = (string) $purchase->total;
    $this->actingAs($admin)->patch(route('purchase-returns.cancel', $return))->assertRedirect()->assertSessionHasNoErrors();
    $purchase->refresh();
    expect($purchase->total)->toBe(bcadd($totalBefore, '735.52', 2))
        ->and($purchase->paid_amount)->toBe('1000.00');
    expect($return->refresh()->status)->toBe('cancelled');
    expect((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('10.000');
    expect(StockMovement::where('reference_type', 'purchase_return')->where('reference_id', $return->id)->where('movement_type', 'IN')->count())->toBe(1);
});

test('a cancelled purchase return is only recorded and moves no stock or balances', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, [
        'paid_amount' => '1000',
    ]))->assertSessionHasNoErrors();
    $purchase = Purchase::first();
    $item = $purchase->items()->first();
    $batch = Batch::query()->where('product_id', $deps['product']->id)->firstOrFail();

    $totalBefore = (string) $purchase->total;
    $balanceBefore = (string) $deps['supplier']->refresh()->current_balance;

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'status' => 'cancelled',
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '2']],
    ])->assertSessionHasNoErrors();

    $return = PurchaseReturn::first();
    expect($return->status)->toBe('cancelled')
        ->and($return->items()->count())->toBe(1);
    expect((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('10.000');
    expect((string) $batch->refresh()->remaining_qty)->toBe('10.000');
    expect(StockMovement::where('reference_type', 'purchase_return')->where('reference_id', $return->id)->count())->toBe(0);
    expect((string) $purchase->refresh()->total)->toBe($totalBefore);
    expect((string) $deps['supplier']->refresh()->current_balance)->toBe($balanceBefore);

    // A cancelled return cannot pay cash back.
    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'status' => 'cancelled',
        'return_date' => today()->toDateString(),
        'refund_amount' => '100',
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '1']],
    ])->assertSessionHasErrors('refund_amount');
});

test('purchase listing is company scoped and supports filters', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, ['paid_amount' => '10']))->assertSessionHasNoErrors();
    Purchase::factory()->create(); // foreign company

    $this->actingAs($admin)->get(route('purchases.index', ['payment' => 'partial']))
        ->assertInertia(fn ($page) => $page->where('purchases.total', 1)->where('summary.total', 2));
    $this->actingAs($admin)->get(route('purchases.index', ['supplier' => $deps['supplier']->id]))
        ->assertInertia(fn ($page) => $page->where('purchases.total', 2));
    $this->actingAs($admin)->get(route('purchase-returns.index'))
        ->assertInertia(fn ($page) => $page->component('purchase-returns/index'));
});

test('purchase register can be downloaded as a printable pdf', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, ['paid_amount' => '10']))->assertSessionHasNoErrors();

    $partial = Purchase::query()->latest('id')->firstOrFail();
    Purchase::factory()->create(); // foreign company

    $this->actingAs($admin)->get(route('purchases.export'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchases/print')
            ->has('purchases', 2)
            ->where('summary.total', 2)
            ->where('summary.truncated', false)
            ->where('filters.search', '')
        );

    // The file is built from the same filters as the list on screen.
    $this->actingAs($admin)->get(route('purchases.export', ['payment' => 'partial']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchases/print')
            ->has('purchases', 1)
            ->where('summary.total', 1)
            ->where('purchases.0.purchase_no', $partial->purchase_no)
        );
});

test('purchase register export requires the export permission', function () {
    $company = Company::factory()->create();
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'purchase-viewer']);
    $role->permissions()->attach(
        Permission::query()->firstOrCreate(
            ['slug' => 'purchases.view'],
            ['name' => 'View Purchases', 'group' => 'purchases'],
        ),
    );
    $viewer = User::factory()->create(['company_id' => $company->id]);
    $viewer->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($viewer)->get(route('purchases.index'))->assertOk();
    $this->actingAs($viewer)->get(route('purchases.export'))->assertForbidden();
});

test('purchase returns register can be downloaded as a printable pdf', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $return = recordedPurchaseReturn($this, $company, $admin);

    PurchaseReturn::factory()->create(); // foreign company

    $this->actingAs($admin)->get(route('purchase-returns.index'))
        ->assertInertia(fn ($page) => $page->where('canExport', true));

    $this->actingAs($admin)->get(route('purchase-returns.export'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-returns/print')
            ->has('returns', 1)
            ->where('returns.0.return_no', $return->return_no)
            ->where('summary.total', 1)
            ->where('summary.totalValue', (string) $return->total)
            ->where('summary.totalRefund', (string) $return->refund_amount)
            ->where('summary.truncated', false)
            ->where('filters.search', '')
            ->where('filters.status', null)
        );

    // The file is built from the same filters as the list on screen.
    $this->actingAs($admin)->get(route('purchase-returns.export', ['status' => 'cancelled']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-returns/print')
            ->has('returns', 0)
            ->where('summary.total', 0)
            ->where('filters.status', 'cancelled')
        );
});

test('purchase return details can be downloaded as a printable pdf', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $return = recordedPurchaseReturn($this, $company, $admin);

    $this->actingAs($admin)->get(route('purchase-returns.print', $return))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-returns/print-detail')
            ->where('return.return_no', $return->return_no)
            ->where('return.status', 'completed')
            ->where('return.reason', 'Damaged on arrival')
            ->where('return.company.name', $company->name)
            ->where('return.purchase.purchase_no', $return->purchase->purchase_no)
            ->has('return.items', 1)
            ->has('return.items.0.batch.batch_no')
        );

    // Another company cannot open the printable return note.
    $foreignAdmin = purchaseAdmin(Company::factory()->create());
    $this->actingAs($foreignAdmin)->get(route('purchase-returns.print', $return))->assertForbidden();
});

test('purchase return details page receives the same document data as the pdf', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $return = recordedPurchaseReturn($this, $company, $admin);

    $this->actingAs($admin)->get(route('purchase-returns.show', $return))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-returns/show')
            ->where('return.return_no', $return->return_no)
            ->where('return.company.name', $company->name)
            ->has('return.company.currency')
            ->where('return.supplier.name', $return->supplier->name)
            ->has('return.supplier.address')
            ->where('return.purchase.purchase_no', $return->purchase->purchase_no)
            ->has('return.purchase.purchase_date')
            ->has('return.items', 1)
            ->has('return.items.0.batch.batch_no')
        );
});

test('purchase invoice can be downloaded as a printable pdf', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, ['paid_amount' => '1000']))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();

    $this->actingAs($admin)->get(route('purchases.print', $purchase))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchases/print-detail')
            ->where('purchase.purchase_no', $purchase->purchase_no)
            ->where('purchase.company.name', $company->name)
            ->where('purchase.supplier.name', $deps['supplier']->name)
            ->where('purchase.branch.name', $deps['branch']->name)
            ->has('purchase.items', 1)
            ->has('payments', 1)
        );

    // Another company cannot open the printable purchase invoice.
    $foreignAdmin = purchaseAdmin(Company::factory()->create());
    $this->actingAs($foreignAdmin)->get(route('purchases.print', $purchase))->assertForbidden();
});

test('purchase returns export requires the export permission', function () {
    $company = Company::factory()->create();
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'purchase-return-viewer']);
    $role->permissions()->attach(
        Permission::query()->firstOrCreate(
            ['slug' => 'purchases.view'],
            ['name' => 'View Purchases', 'group' => 'purchases'],
        ),
    );
    $viewer = User::factory()->create(['company_id' => $company->id]);
    $viewer->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($viewer)->get(route('purchase-returns.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('canExport', false));
    $this->actingAs($viewer)->get(route('purchase-returns.export'))->assertForbidden();
});

test('purchase listing exposes the purchase return action to permitted users only', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);

    $this->actingAs($admin)->get(route('purchases.index'))
        ->assertInertia(fn ($page) => $page->where('canReturn', true));

    $viewer = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'viewer']);
    $role->permissions()->attach(
        Permission::query()->firstOrCreate(
            ['slug' => 'purchases.view'],
            ['name' => 'View Purchases', 'group' => 'purchases'],
        ),
    );
    $viewer->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($viewer)->get(route('purchases.index'))
        ->assertInertia(fn ($page) => $page->where('canReturn', false));
});

test('purchase create page suggests the next purchase number for the selected branch', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)
        ->get(route('purchases.create', ['branch_id' => $deps['branch']->id]))
        ->assertInertia(fn ($page) => $page
            ->component('purchases/create')
            ->where('nextPurchaseNo', 'PIN-'.today()->format('Y').'-0001'));

    $this->actingAs($admin)
        ->get(route('purchases.create'))
        ->assertInertia(fn ($page) => $page->where('nextPurchaseNo', 'PIN-'.today()->format('Y').'-0001'));
});

test('purchase create page preselects the branch company for platform users', function () {
    $company = Company::factory()->create();
    $deps = purchaseDeps($company);

    $platformAdmin = User::factory()->create(['company_id' => null]);

    $this->actingAs($platformAdmin)
        ->get(route('purchases.create', ['branch_id' => $deps['branch']->id, 'company_id' => '']))
        ->assertInertia(fn ($page) => $page
            ->where('defaultCompanyId', $company->id)
            ->where('nextPurchaseNo', 'PIN-'.today()->format('Y').'-0001'));
});

test('purchase create page supplies brand, manufacturer and warehouse options for the add product modal', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);
    $brand = Brand::factory()->create(['company_id' => $company->id]);
    $manufacturer = Manufacturer::factory()->create(['company_id' => $company->id]);
    Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id, 'is_active' => true]);
    Brand::factory()->create();
    Warehouse::factory()->create(['company_id' => Company::factory()->create()->id, 'is_active' => true]);

    $this->actingAs($admin)
        ->get(route('purchases.create'))
        ->assertInertia(fn ($page) => $page
            ->has('productBrandOptions', 1, fn ($option) => $option->where('id', $brand->id)->etc())
            ->has('productManufacturerOptions', 1, fn ($option) => $option->where('id', $manufacturer->id)->etc())
            ->has('productWarehouseOptions', 2));
});

test('purchase edit page supplies the add product modal options', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);
    $brand = Brand::factory()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();

    $this->actingAs($admin)
        ->get(route('purchases.edit', $purchase))
        ->assertInertia(fn ($page) => $page
            ->where('canCreateProduct', true)
            ->has('productCategoryOptions')
            ->has('productTaxOptions')
            ->has('productBrandOptions', 1, fn ($option) => $option->where('id', $brand->id)->etc())
            ->has('productManufacturerOptions')
            ->has('productWarehouseOptions'));
});

test('company users cannot access another company purchase', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $purchase = Purchase::factory()->create();

    $this->actingAs($admin)->get(route('purchases.show', $purchase))->assertForbidden();
    $this->actingAs($admin)->patch(route('purchases.update', $purchase), ['note' => 'Hijack'])->assertForbidden();
    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), ['amount' => '10'])->assertForbidden();
    $this->actingAs($admin)->delete(route('purchases.destroy', $purchase))->assertForbidden();
});

test('users without purchase permission are blocked', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('purchases.index'))->assertForbidden();
    $this->actingAs($user)->post(route('purchases.store'), ['branch_id' => 1])->assertForbidden();
});

test('creating a purchase adds its items to stock in the same step', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();

    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $item = $purchase->items()->firstOrFail();

    expect((string) $item->refresh()->received_quantity)->toBe('10.000')
        ->and((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('10.000')
        ->and(StockMovement::query()->where('reference_type', 'purchase_receiving')->where('movement_type', 'IN')->count())->toBe(1)
        ->and(PurchaseReceiving::query()->where('purchase_id', $purchase->id)->value('status'))->toBe('completed');
});

test('editing a purchase records who modified it and writes an audit entry', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);
    $purchase = Purchase::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
        'created_by' => null,
    ]);

    $this->actingAs($admin)->patch(route('purchases.update', $purchase), purchasePayload($deps, [
        'purchase_no' => $purchase->purchase_no,
        'note' => 'Corrected quantity',
    ]))->assertRedirect()->assertSessionHasNoErrors();

    expect($purchase->refresh()->updated_by)->toBe($admin->id)
        ->and(AuditLog::query()->where('action', 'Purchase Updated')->where('entity_id', $purchase->id)->where('user_id', $admin->id)->exists())->toBeTrue();

    $this->actingAs($admin)->get(route('purchases.show', $purchase))
        ->assertInertia(fn ($page) => $page
            ->where('purchase.updater.name', $admin->name));
});

test('editing a purchase can change its purchase number within the branch', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);
    $purchase = Purchase::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
        'purchase_no' => 'PIN-OLD-0001',
    ]);
    Purchase::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
        'purchase_no' => 'PIN-TAKEN-0002',
    ]);

    $this->actingAs($admin)->patch(route('purchases.update', $purchase), purchasePayload($deps, ['purchase_no' => 'PIN-NEW-0003']))
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($purchase->refresh()->purchase_no)->toBe('PIN-NEW-0003');

    $this->actingAs($admin)->patch(route('purchases.update', $purchase), purchasePayload($deps, ['purchase_no' => 'PIN-TAKEN-0002']))
        ->assertSessionHasErrors('purchase_no');
    expect($purchase->refresh()->purchase_no)->toBe('PIN-NEW-0003');
});
