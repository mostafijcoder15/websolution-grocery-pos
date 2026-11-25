<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseReceiving;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function receivingAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function receivingDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'has_expiry' => false,
    ]);

    $purchase = Purchase::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'supplier_id' => $supplier->id,
    ]);
    $item = $purchase->items()->create([
        'company_id' => $company->id,
        'product_id' => $product->id,
        'unit_id' => $unit->id,
        'quantity' => '10',
        'received_quantity' => '0',
        'unit_cost' => '100',
        'discount' => 0,
        'tax_rate' => 0,
        'tax_amount' => 0,
        'line_total' => '1000',
    ]);
    $purchase->update(['subtotal' => '1000', 'total' => '1000', 'due_amount' => '1000']);

    return compact('branch', 'warehouse', 'supplier', 'product', 'unit', 'purchase', 'item');
}

function receivingPayload(array $deps, array $overrides = []): array
{
    return array_merge([
        'purchase_id' => $deps['purchase']->id,
        'received_date' => today()->toDateString(),
        'items' => [
            [
                'purchase_item_id' => $deps['item']->id,
                'received_quantity' => '4',
                'unit_cost' => '100',
                'batch_no' => 'B-001',
            ],
        ],
    ], $overrides);
}

test('company administrators can receive goods partially with batch and stock updates', function () {
    $company = Company::factory()->create();
    $admin = receivingAdmin($company);
    $deps = receivingDeps($company);

    $this->actingAs($admin)
        ->post(route('purchase-receivings.store'), receivingPayload($deps))
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $receiving = PurchaseReceiving::first();
    expect($receiving->company_id)->toBe($company->id)
        ->and($receiving->status)->toBe('in_progress')
        ->and($receiving->items()->count())->toBe(1);

    expect($deps['item']->refresh()->received_quantity)->toBe('4.000');
    expect(Batch::where('batch_no', 'B-001')->exists())->toBeTrue();

    $level = StockLevel::where('product_id', $deps['product']->id)->first();
    expect($level)->not()->toBeNull()
        ->and((string) $level->quantity)->toBe('4.000');

    expect(StockMovement::where('reference_type', 'purchase_receiving')->where('reference_id', $receiving->id)->count())->toBe(1);

    $this->actingAs($admin)->get(route('purchase-receivings.show', $receiving))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('purchase-receivings/show'));

    $this->actingAs($admin)->get(route('purchases.show', $deps['purchase']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('purchase.receivings', fn ($receivings) => count($receivings) === 1));

    // The printable receiving document renders with its lines for the same scope.
    $this->actingAs($admin)->get(route('purchase-receivings.print', $receiving))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-receivings/print')
            ->where('receiving.id', $receiving->id)
            ->has('receiving.items', 1));

    // Another company cannot open the printable document.
    $foreignAdmin = receivingAdmin(Company::factory()->create());
    $this->actingAs($foreignAdmin)->get(route('purchase-receivings.print', $receiving))->assertForbidden();
});

test('full receiving auto-completes and manual complete works', function () {
    $company = Company::factory()->create();
    $admin = receivingAdmin($company);
    $deps = receivingDeps($company);

    $this->actingAs($admin)->post(route('purchase-receivings.store'), receivingPayload($deps, [
        'items' => [['purchase_item_id' => $deps['item']->id, 'received_quantity' => '10', 'batch_no' => 'B-FULL']],
    ]))->assertSessionHasNoErrors();

    $receiving = PurchaseReceiving::first();
    expect($receiving->status)->toBe('completed');
    expect($deps['item']->refresh()->received_quantity)->toBe('10.000');

    // Second scenario: partial then manual complete.
    $purchase2 = Purchase::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
    ]);
    $item2 = $purchase2->items()->create([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'unit_id' => $deps['unit']->id,
        'quantity' => '5',
        'received_quantity' => '0',
        'unit_cost' => '50',
        'line_total' => '250',
    ]);

    $this->actingAs($admin)->post(route('purchase-receivings.store'), [
        'purchase_id' => $purchase2->id,
        'received_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item2->id, 'received_quantity' => '2', 'batch_no' => 'B-PART']],
    ])->assertSessionHasNoErrors();

    $partial = PurchaseReceiving::where('purchase_id', $purchase2->id)->first();
    expect($partial->status)->toBe('in_progress');

    // Completing with quantities still outstanding is rejected.
    $this->actingAs($admin)->patch(route('purchase-receivings.complete', $partial))
        ->assertSessionHasErrors(['receiving']);
    expect($partial->refresh()->status)->toBe('in_progress');

    $this->actingAs($admin)->post(route('purchase-receivings.store'), [
        'purchase_id' => $purchase2->id,
        'received_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item2->id, 'received_quantity' => '3', 'batch_no' => 'B-REST']],
    ])->assertSessionHasNoErrors();

    $finished = PurchaseReceiving::where('purchase_id', $purchase2->id)->orderByDesc('id')->first();
    expect($finished->status)->toBe('completed');
    expect($item2->refresh()->received_quantity)->toBe('5.000');
});

test('receiving validation rejects over-receiving, duplicates and wrong purchase items', function () {
    $company = Company::factory()->create();
    $admin = receivingAdmin($company);
    $deps = receivingDeps($company);

    // Over-receiving.
    $this->actingAs($admin)->post(route('purchase-receivings.store'), receivingPayload($deps, [
        'items' => [['purchase_item_id' => $deps['item']->id, 'received_quantity' => '99', 'batch_no' => 'B-X']],
    ]))->assertSessionHasErrors(['items.0.received_quantity']);

    // Duplicate purchase item in one receiving.
    $this->actingAs($admin)->post(route('purchase-receivings.store'), receivingPayload($deps, [
        'items' => [
            ['purchase_item_id' => $deps['item']->id, 'received_quantity' => '1', 'batch_no' => 'B-1'],
            ['purchase_item_id' => $deps['item']->id, 'received_quantity' => '1', 'batch_no' => 'B-2'],
        ],
    ]))->assertSessionHasErrors();

    // Batch number is optional: the service assigns a stable invoice-scoped one.
    $this->actingAs($admin)->post(route('purchase-receivings.store'), receivingPayload($deps, [
        'items' => [['purchase_item_id' => $deps['item']->id, 'received_quantity' => '1']],
    ]))->assertSessionHasNoErrors();

    expect(Batch::query()->where('batch_no', 'like', 'AUTO-%')->exists())->toBeTrue();

    // Expiry required for expirable products.
    $deps['product']->update(['has_expiry' => true]);
    $this->actingAs($admin)->post(route('purchase-receivings.store'), receivingPayload($deps, [
        'items' => [['purchase_item_id' => $deps['item']->id, 'received_quantity' => '1', 'batch_no' => 'B-EXP']],
    ]))->assertSessionHasErrors(['items.0.expiry_date']);
});

test('receiving listing is company scoped with filters', function () {
    $company = Company::factory()->create();
    $admin = receivingAdmin($company);
    $deps = receivingDeps($company);

    $this->actingAs($admin)->post(route('purchase-receivings.store'), receivingPayload($deps))->assertSessionHasNoErrors();

    $foreignCompany = Company::factory()->create();
    $foreignBranch = Branch::factory()->create(['company_id' => $foreignCompany->id]);
    $foreignWarehouse = Warehouse::factory()->create(['company_id' => $foreignCompany->id, 'branch_id' => $foreignBranch->id]);
    $foreignSupplier = Supplier::factory()->create(['company_id' => $foreignCompany->id]);
    $foreignPurchase = Purchase::factory()->create([
        'company_id' => $foreignCompany->id,
        'branch_id' => $foreignBranch->id,
        'warehouse_id' => $foreignWarehouse->id,
        'supplier_id' => $foreignSupplier->id,
    ]);
    $foreignUser = User::factory()->create(['company_id' => $foreignCompany->id]);
    PurchaseReceiving::query()->create([
        'company_id' => $foreignCompany->id,
        'branch_id' => $foreignBranch->id,
        'warehouse_id' => $foreignWarehouse->id,
        'purchase_id' => $foreignPurchase->id,
        'received_date' => today()->toDateString(),
        'received_by' => $foreignUser->id,
        'status' => 'completed',
    ]);

    $this->actingAs($admin)->get(route('purchase-receivings.index', ['status' => 'in_progress']))
        ->assertInertia(fn ($page) => $page->where('receivings.total', 1)->component('purchase-receivings/index'));
});

test('purchase receiving register can be downloaded as a printable pdf', function () {
    $company = Company::factory()->create();
    $admin = receivingAdmin($company);
    $deps = receivingDeps($company);

    $this->actingAs($admin)->post(route('purchase-receivings.store'), receivingPayload($deps))->assertSessionHasNoErrors();
    $completed = PurchaseReceiving::query()->firstOrFail();

    PurchaseReceiving::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'purchase_id' => $deps['purchase']->id,
        'received_date' => today()->toDateString(),
        'received_by' => $admin->id,
        'status' => 'completed',
    ]);

    $foreignCompany = Company::factory()->create();
    $foreignBranch = Branch::factory()->create(['company_id' => $foreignCompany->id]);
    $foreignWarehouse = Warehouse::factory()->create(['company_id' => $foreignCompany->id, 'branch_id' => $foreignBranch->id]);
    $foreignSupplier = Supplier::factory()->create(['company_id' => $foreignCompany->id]);
    $foreignPurchase = Purchase::factory()->create([
        'company_id' => $foreignCompany->id,
        'branch_id' => $foreignBranch->id,
        'warehouse_id' => $foreignWarehouse->id,
        'supplier_id' => $foreignSupplier->id,
    ]);
    $foreignUser = User::factory()->create(['company_id' => $foreignCompany->id]);
    PurchaseReceiving::query()->create([
        'company_id' => $foreignCompany->id,
        'branch_id' => $foreignBranch->id,
        'warehouse_id' => $foreignWarehouse->id,
        'purchase_id' => $foreignPurchase->id,
        'received_date' => today()->toDateString(),
        'received_by' => $foreignUser->id,
        'status' => 'completed',
    ]);

    $this->actingAs($admin)->get(route('purchase-receivings.export'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-receivings/export')
            ->has('receivings', 2)
            ->where('summary.total', 2)
            ->where('summary.completed', 1)
            ->where('summary.inProgress', 1)
            ->where('summary.truncated', false)
            ->where('filters.search', ''));

    // The file is built from the same filters as the list on screen.
    $this->actingAs($admin)->get(route('purchase-receivings.export', ['status' => 'completed']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-receivings/export')
            ->has('receivings', 1)
            ->where('receivings.0.status', 'completed')
            ->where('receivings.0.purchase.purchase_no', $completed->purchase->purchase_no)
            ->where('summary.total', 1)
            ->where('summary.completed', 1)
            ->where('filters.status', 'completed'));
});

test('company users cannot access another company receiving', function () {
    $company = Company::factory()->create();
    $admin = receivingAdmin($company);
    $otherCompany = Company::factory()->create();
    $otherBranch = Branch::factory()->create(['company_id' => $otherCompany->id]);
    $otherWarehouse = Warehouse::factory()->create(['company_id' => $otherCompany->id, 'branch_id' => $otherBranch->id]);
    $otherSupplier = Supplier::factory()->create(['company_id' => $otherCompany->id]);
    $otherPurchase = Purchase::factory()->create([
        'company_id' => $otherCompany->id,
        'branch_id' => $otherBranch->id,
        'warehouse_id' => $otherWarehouse->id,
        'supplier_id' => $otherSupplier->id,
    ]);
    $otherUser = User::factory()->create(['company_id' => $otherCompany->id]);
    $receiving = PurchaseReceiving::query()->create([
        'company_id' => $otherCompany->id,
        'branch_id' => $otherBranch->id,
        'warehouse_id' => $otherWarehouse->id,
        'purchase_id' => $otherPurchase->id,
        'received_date' => today()->toDateString(),
        'received_by' => $otherUser->id,
        'status' => 'in_progress',
    ]);

    $this->actingAs($admin)->get(route('purchase-receivings.show', $receiving))->assertForbidden();
    $this->actingAs($admin)->post(route('purchase-receivings.store'), ['purchase_id' => 999999])->assertSessionHasErrors(['purchase_id']);
});

test('users without receive permission are blocked', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('purchase-receivings.index'))->assertForbidden();
    $this->actingAs($user)->get(route('purchase-receivings.export'))->assertForbidden();
    $this->actingAs($user)->post(route('purchase-receivings.store'), ['purchase_id' => 1])->assertForbidden();
});
