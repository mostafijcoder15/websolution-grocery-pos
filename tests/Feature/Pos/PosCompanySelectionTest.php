<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\Sale;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function selCompanyDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->main()->create(['company_id' => $company->id, 'is_active' => true]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'is_active' => true]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'price' => '120.00',
        'cost_price' => '80.00',
        'is_active' => true,
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'batch_id' => null,
        'quantity' => '10',
        'reserved_quantity' => '0',
        'avg_cost' => '80',
    ]);

    return compact('branch', 'warehouse', 'product');
}

function posPlatformUser(): User
{
    return User::factory()->create(['company_id' => null]);
}

test('platform user without a company selection sees the fallback screen instead of a 422', function () {
    $user = posPlatformUser();

    $this->actingAs($user)->get(route('pos.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('pos/index')
            ->where('setup.status', 'company')
            ->where('context', null)
            ->missing('companyOptions'));
});

test('platform user who picked a fully set-up company opens the till', function () {
    $company = Company::factory()->create(['is_active' => true]);
    selCompanyDeps($company);
    $user = posPlatformUser();

    $this->actingAs($user)->get(route('pos.index', ['company_id' => $company->id]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('pos/index')
            ->where('context.company.id', $company->id)
            ->where('setup', null));
});

test('platform user who picked a company without a warehouse gets one provisioned and opens the till', function () {
    $company = Company::factory()->create(['is_active' => true]);
    Branch::factory()->main()->create(['company_id' => $company->id, 'is_active' => true]);
    $user = posPlatformUser();

    $this->actingAs($user)->get(route('pos.index', ['company_id' => $company->id]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('pos/index')
            ->where('setup', null)
            ->where('context.company.id', $company->id));

    expect(Warehouse::query()->where('company_id', $company->id)->where('is_active', true)->exists())->toBeTrue();
});

test('platform user who picked a company without a branch gets a Main Branch provisioned and opens the till', function () {
    $company = Company::factory()->create(['is_active' => true]);
    $user = posPlatformUser();

    $this->actingAs($user)->get(route('pos.index', ['company_id' => $company->id]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('pos/index')
            ->where('setup', null)
            ->where('context.company.id', $company->id));

    expect(Branch::query()->where('company_id', $company->id)->where('is_active', true)->exists())->toBeTrue();
});

test('company user in a fresh company with no branch or warehouse opens the till directly', function () {
    $company = Company::factory()->create(['is_active' => true]);
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin', 'is_system' => true]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('pos.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('pos/index')
            ->where('setup', null)
            ->where('context.company.id', $company->id)
            ->missing('companyOptions'));

    $branch = Branch::query()->where('company_id', $company->id)->where('is_active', true)->first();
    expect($branch)->not->toBeNull();

    $warehouse = Warehouse::query()->where('company_id', $company->id)->where('is_active', true)->first();
    expect($warehouse)->not->toBeNull()
        ->and($warehouse->branch_id)->toBe($branch->id);
});

test('company user in a fresh company can complete a sale after provisioning', function () {
    $company = Company::factory()->create(['is_active' => true]);
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'price' => '120.00',
        'cost_price' => '80.00',
        'is_active' => true,
    ]);
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin', 'is_system' => true]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    // First hit provisions the Main Branch + Main Warehouse.
    $this->actingAs($user)->get(route('pos.index'))->assertOk();

    $warehouse = Warehouse::query()->where('company_id', $company->id)->firstOrFail();
    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $warehouse->branch_id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'batch_id' => null,
        'quantity' => '10',
        'reserved_quantity' => '0',
        'avg_cost' => '80',
    ]);

    $response = $this->actingAs($user)->postJson(route('pos.checkout'), [
        'items' => [['product_id' => $product->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '120.00']],
        'tendered' => '120.00',
        'idempotency_key' => uniqid('pos-'),
    ]);

    $response->assertCreated();

    $sale = Sale::query()->where('company_id', $company->id)->firstOrFail();
    expect($sale->branch_id)->toBe($warehouse->branch_id);
});

test('platform user cannot pick an inactive company', function () {
    $company = Company::factory()->inactive()->create();
    selCompanyDeps($company);
    $user = posPlatformUser();

    $this->actingAs($user)->get(route('pos.index', ['company_id' => $company->id]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('pos/index')
            ->where('setup.status', 'company')
            ->where('context', null));
});

test('platform user checkout works with the selected company in the payload', function () {
    $company = Company::factory()->create(['is_active' => true]);
    $deps = selCompanyDeps($company);
    $user = posPlatformUser();

    $response = $this->actingAs($user)->postJson(route('pos.checkout'), [
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
        'payments' => [['method' => 'cash', 'amount' => '240.00']],
        'tendered' => '300.00',
        'idempotency_key' => uniqid('pos-'),
    ]);

    $response->assertCreated();

    expect(Sale::query()->where('company_id', $company->id)->count())->toBe(1);
});

test('platform user checkout without a company selection is rejected', function () {
    $company = Company::factory()->create(['is_active' => true]);
    $deps = selCompanyDeps($company);
    $user = posPlatformUser();

    $response = $this->actingAs($user)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '120.00']],
        'tendered' => '120.00',
        'idempotency_key' => uniqid('pos-'),
    ]);

    $response->assertStatus(422);
});

test('company user ignores a forged company_id in the payload and sells in their own company', function () {
    $own = Company::factory()->create(['is_active' => true]);
    $deps = selCompanyDeps($own);
    $other = Company::factory()->create(['is_active' => true]);
    $admin = User::factory()->create(['company_id' => $own->id]);
    $role = Role::factory()->create(['company_id' => $own->id, 'slug' => 'admin', 'is_system' => true]);
    $admin->roles()->attach($role, ['company_id' => $own->id]);

    $response = $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'company_id' => $other->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '120.00']],
        'tendered' => '120.00',
        'idempotency_key' => uniqid('pos-'),
    ]);

    $response->assertCreated();

    expect(Sale::query()->where('company_id', $own->id)->count())->toBe(1)
        ->and(Sale::query()->where('company_id', $other->id)->count())->toBe(0);
});
