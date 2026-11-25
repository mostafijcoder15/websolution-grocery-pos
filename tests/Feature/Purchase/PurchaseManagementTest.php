<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseReturn;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\SupplierLedger;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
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
function recordedPurchaseReturn(TestCase $test, Company $company, User $admin, string $batchNo = 'PRN-B1'): PurchaseReturn
{
    $deps = purchaseDeps($company);

    $test->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps, ['paid_amount' => '1000']))->assertSessionHasNoErrors();
    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $item = $purchase->items()->first();

    $test->actingAs($admin)->post(route('purchase-receivings.store'), [
        'purchase_id' => $purchase->id,
        'received_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'received_quantity' => '10', 'batch_no' => $batchNo]],
    ])->assertSessionHasNoErrors();

    $batch = Batch::query()->where('batch_no', $batchNo)->firstOrFail();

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
        ->assertInertia(fn ($page) => $page->component('purchases/show')->where('purchase.purchase_no', $purchase->purchase_no));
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

test('unpaid purchases can be edited and cancelled, paid ones cannot', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::first();

    $this->actingAs($admin)->patch(route('purchases.update', $purchase), [
        'note' => 'Revised',
        'items' => [['product_id' => $deps['product']->id, 'unit_id' => $deps['unit']->id, 'quantity' => '20', 'unit_cost' => '300']],
    ])->assertSessionHasNoErrors();

    $purchase->refresh();
    expect($purchase->note)->toBe('Revised');
    // Ledger + supplier balance follow the revised total.
    expect($deps['supplier']->refresh()->current_balance)->toBe((string) $purchase->total);

    $this->actingAs($admin)->post(route('purchases.payments.store', $purchase), ['amount' => '100'])->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('purchases.update', $purchase), ['note' => 'Blocked'])->assertSessionHasErrors(['purchase']);
    $this->actingAs($admin)->delete(route('purchases.destroy', $purchase))->assertStatus(422);

    // A fresh unpaid purchase cancels with a reversing ledger entry.
    $this->actingAs($admin)->post(route('purchases.store'), purchasePayload($deps))->assertSessionHasNoErrors();
    $second = Purchase::where('id', '<>', $purchase->id)->first();
    $balanceBefore = (string) $deps['supplier']->refresh()->current_balance;
    $this->actingAs($admin)->delete(route('purchases.destroy', $second))->assertSessionHasNoErrors();
    expect($second->fresh()->trashed())->toBeTrue();
    expect($deps['supplier']->refresh()->current_balance)->toBe(bcsub($balanceBefore, (string) $second->total, 2));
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

    // Returns require received goods: nothing returnable before receiving.
    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'quantity' => '1']],
    ])->assertSessionHasErrors();

    $this->actingAs($admin)->post(route('purchase-receivings.store'), [
        'purchase_id' => $purchase->id,
        'received_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'received_quantity' => '10', 'batch_no' => 'RET-B1']],
    ])->assertSessionHasNoErrors();

    $batch = Batch::where('batch_no', 'RET-B1')->first();

    // The return form opens with the received lines ready to tick.
    $this->actingAs($admin)->get(route('purchases.returns.create', $purchase))
        ->assertInertia(fn ($page) => $page
            ->component('purchase-returns/create')
            ->where('purchase.id', $purchase->id)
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
            ->where('return.items.0.batch.batch_no', 'PRN-B1')
        );

    // Another company cannot open the printable return note.
    $foreignAdmin = purchaseAdmin(Company::factory()->create());
    $this->actingAs($foreignAdmin)->get(route('purchase-returns.print', $return))->assertForbidden();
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
