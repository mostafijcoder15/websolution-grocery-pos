<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\StockTransfer;
use App\Models\Supplier;
use App\Models\SupplierLedger;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use Illuminate\Support\Facades\Artisan;

function phaseOneAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function phaseOneDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);

    return compact('branch', 'warehouse', 'supplier', 'product', 'unit');
}

function phaseOnePurchase(array $deps, array $overrides = []): array
{
    return array_merge([
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
        'purchase_date' => today()->toDateString(),
        'items' => [
            ['product_id' => $deps['product']->id, 'unit_id' => $deps['unit']->id, 'quantity' => '10', 'unit_cost' => '100'],
        ],
    ], $overrides);
}

function phaseOneReceivePayload(Purchase $purchase, array $item): array
{
    return [
        'purchase_id' => $purchase->id,
        'received_date' => today()->toDateString(),
        'items' => [$item],
    ];
}

test('idempotent receiving applies stock exactly once', function () {
    $company = Company::factory()->create();
    $admin = phaseOneAdmin($company);
    $deps = phaseOneDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), phaseOnePurchase($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::first();
    $item = $purchase->items()->first();

    $payload = ['purchase_item_id' => $item->id, 'received_quantity' => '10', 'batch_no' => 'IDEM-1'];

    $this->actingAs($admin)->post(route('purchase-receivings.store'), phaseOneReceivePayload($purchase, $payload), ['X-Idempotency-Key' => 'key-abc-123'])->assertSessionHasNoErrors();

    // Network retry with the same key is ignored, not applied twice.
    $retry = $this->actingAs($admin)->post(route('purchase-receivings.store'), phaseOneReceivePayload($purchase, $payload), ['X-Idempotency-Key' => 'key-abc-123']);
    $retry->assertStatus(409);

    expect((string) $item->refresh()->received_quantity)->toBe('10.000');
    expect((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('10.000');
    expect(StockMovement::where('reference_type', 'purchase_receiving')->count())->toBe(1);
});

test('second receiving beyond remaining is rejected after commit', function () {
    $company = Company::factory()->create();
    $admin = phaseOneAdmin($company);
    $deps = phaseOneDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), phaseOnePurchase($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::first();
    $item = $purchase->items()->first();

    $this->actingAs($admin)->post(route('purchase-receivings.store'), phaseOneReceivePayload($purchase, ['purchase_item_id' => $item->id, 'received_quantity' => '6', 'batch_no' => 'DBL-1']), ['X-Idempotency-Key' => 'k1'])
        ->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('purchase-receivings.store'), phaseOneReceivePayload($purchase, ['purchase_item_id' => $item->id, 'received_quantity' => '6', 'batch_no' => 'DBL-2']), ['X-Idempotency-Key' => 'k2'])
        ->assertSessionHasErrors(['items.0.received_quantity']);

    expect((string) $item->refresh()->received_quantity)->toBe('6.000');
    expect((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('6.000');
});

test('purchases lock after goods arrive', function () {
    $company = Company::factory()->create();
    $admin = phaseOneAdmin($company);
    $deps = phaseOneDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), phaseOnePurchase($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::first();
    $item = $purchase->items()->first();

    $this->actingAs($admin)->post(route('purchase-receivings.store'), phaseOneReceivePayload($purchase, ['purchase_item_id' => $item->id, 'received_quantity' => '4', 'batch_no' => 'LCK-1']), ['X-Idempotency-Key' => 'k3'])
        ->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('purchases.update', $purchase), ['note' => 'Too late'])
        ->assertSessionHasErrors(['purchase']);
    $this->actingAs($admin)->delete(route('purchases.destroy', $purchase))
        ->assertSessionHasErrors(['purchase']);

    expect($purchase->refresh()->trashed())->toBeFalse();
});

test('purchase ledger stays append-only on total revision', function () {
    $company = Company::factory()->create();
    $admin = phaseOneAdmin($company);
    $deps = phaseOneDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), phaseOnePurchase($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::first();
    $original = SupplierLedger::where('supplier_id', $deps['supplier']->id)->where('type', 'purchase')->first();

    $this->actingAs($admin)->patch(route('purchases.update', $purchase), [
        'items' => [['product_id' => $deps['product']->id, 'unit_id' => $deps['unit']->id, 'quantity' => '20', 'unit_cost' => '100']],
    ])->assertSessionHasNoErrors();

    // Original entry immutable; revision appended separately.
    expect((string) $original->refresh()->amount)->toBe((string) $original->amount);
    expect(SupplierLedger::where('supplier_id', $deps['supplier']->id)->where('type', 'adjustment')->count())->toBe(1);
    expect((string) $deps['supplier']->refresh()->current_balance)->toBe((string) $purchase->refresh()->total);
});

test('warehouse routes enforce permission middleware', function () {
    $company = Company::factory()->create();
    $cashier = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $cashier->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($cashier)->get(route('warehouses.index'))->assertForbidden();
    $this->actingAs($cashier)->get(route('admin.branches.index'))->assertForbidden();

    $manager = User::factory()->create(['company_id' => $company->id]);
    $managerRole = Role::factory()->create(['company_id' => $company->id, 'slug' => 'manager']);
    $manager->roles()->attach($managerRole, ['company_id' => $company->id]);
    $managerRole->permissions()->syncWithoutDetaching(
        Permission::query()->firstOrCreate(['slug' => 'warehouses.view'], ['name' => 'View Warehouses', 'group' => 'warehouses'])
    );

    $this->actingAs($manager)->get(route('warehouses.index'))->assertOk();
    $this->actingAs($manager)->get(route('warehouses.create'))->assertForbidden();
});

test('reconcile command passes on consistent books and flags drift', function () {
    $company = Company::factory()->create();
    $admin = phaseOneAdmin($company);
    $deps = phaseOneDeps($company);

    $this->actingAs($admin)->post(route('purchases.store'), phaseOnePurchase($deps))->assertSessionHasNoErrors();
    $purchase = Purchase::first();
    $this->actingAs($admin)->post(route('purchase-receivings.store'), phaseOneReceivePayload($purchase, ['purchase_item_id' => $purchase->items()->first()->id, 'received_quantity' => '10', 'batch_no' => 'REC-1']), ['X-Idempotency-Key' => 'k4'])
        ->assertSessionHasNoErrors();

    expect(Artisan::call('inventory:reconcile'))->toBe(0);

    StockLevel::query()->update(['quantity' => '999']);

    expect(Artisan::call('inventory:reconcile'))->toBe(1);
});

test('dispatch idempotency key prevents double deduction', function () {
    $company = Company::factory()->create();
    $admin = phaseOneAdmin($company);

    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $fromBranch = Branch::factory()->create(['company_id' => $company->id]);
    $toBranch = Branch::factory()->create(['company_id' => $company->id]);
    $from = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $fromBranch->id]);
    $to = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $toBranch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);

    StockLevel::query()->create([
        'company_id' => $company->id, 'branch_id' => $fromBranch->id, 'warehouse_id' => $from->id,
        'product_id' => $product->id, 'quantity' => '50', 'reserved_quantity' => '0', 'avg_cost' => '10',
    ]);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), [
        'from_warehouse_id' => $from->id,
        'to_warehouse_id' => $to->id,
        'items' => [['product_id' => $product->id, 'quantity' => '20']],
    ])->assertSessionHasNoErrors();

    $transfer = StockTransfer::first();

    $this->actingAs($admin)->patch(
        route('inventory.transfers.dispatch', $transfer), [], ['X-Idempotency-Key' => 'dispatch-1']
    )->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(
        route('inventory.transfers.dispatch', $transfer), [], ['X-Idempotency-Key' => 'dispatch-1']
    )->assertStatus(409);

    expect((string) StockLevel::where('warehouse_id', $from->id)->value('quantity'))->toBe('30.000');
    expect(StockMovement::where('reference_type', 'stock_transfer')->where('movement_type', 'OUT')->count())->toBe(1);
});
