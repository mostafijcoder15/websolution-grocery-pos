<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockMovement;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function movementSpecAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function movementSpecDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);

    return compact('branch', 'warehouse', 'product');
}

function makeSpecMovement(Company $company, array $deps, array $overrides = []): StockMovement
{
    return StockMovement::query()->create(array_merge([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'reference_type' => 'stock_in',
        'reference_id' => 1,
        'reference_no' => 'SIN-2026-000001',
        'movement_type' => 'IN',
        'quantity' => '10',
        'unit_cost' => '50',
        'balance_after' => '10',
        'created_by' => null,
    ], $overrides));
}

test('every writing reference type is filterable including stock out', function () {
    $company = Company::factory()->create();
    $admin = movementSpecAdmin($company);
    $deps = movementSpecDeps($company);

    makeSpecMovement($company, $deps, ['reference_type' => 'stock_out', 'reference_no' => 'STO-1', 'movement_type' => 'OUT', 'quantity' => '3', 'balance_after' => '7']);
    makeSpecMovement($company, $deps, ['reference_type' => 'purchase', 'reference_no' => 'PUR-1']);

    $this->actingAs($admin)->get(route('inventory.movements.index', ['reference' => 'stock_out']))
        ->assertInertia(fn ($page) => $page->where('movements.total', 1));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['reference' => 'purchase']))
        ->assertInertia(fn ($page) => $page->where('movements.total', 1));
});

test('summary honors filters with net movement', function () {
    $company = Company::factory()->create();
    $admin = movementSpecAdmin($company);
    $deps = movementSpecDeps($company);

    makeSpecMovement($company, $deps, ['movement_type' => 'IN', 'quantity' => '10']);
    makeSpecMovement($company, $deps, ['movement_type' => 'OUT', 'quantity' => '4', 'reference_type' => 'stock_out']);

    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherWarehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $otherBranch->id]);
    makeSpecMovement($company, ['branch' => $otherBranch, 'warehouse' => $otherWarehouse, 'product' => $deps['product']], ['movement_type' => 'IN', 'quantity' => '100']);

    $this->actingAs($admin)->get(route('inventory.movements.index', ['warehouse' => $deps['warehouse']->id]))
        ->assertInertia(fn ($page) => $page
            ->where('movements.total', 2)
            ->where('summary.total', 2)
            ->where('summary.in_qty', '10.000')
            ->where('summary.out_qty', '4.000')
            ->where('summary.net_qty', '6.000'));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['branch' => $otherBranch->id]))
        ->assertInertia(fn ($page) => $page
            ->where('movements.total', 1)
            ->where('summary.total', 1));
});

test('branch, user, sorting and pagination filters work', function () {
    $company = Company::factory()->create();
    $admin = movementSpecAdmin($company);
    $deps = movementSpecDeps($company);

    makeSpecMovement($company, $deps, ['quantity' => '5', 'created_by' => $admin->id]);
    makeSpecMovement($company, $deps, ['quantity' => '20', 'reference_no' => 'SIN-2']);

    $this->actingAs($admin)->get(route('inventory.movements.index', ['user' => $admin->id]))
        ->assertInertia(fn ($page) => $page->where('movements.total', 1));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['sort' => 'qty_desc']))
        ->assertInertia(fn ($page) => $page->where('movements.data.0.reference_no', 'SIN-2'));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['per_page' => 50]))
        ->assertInertia(fn ($page) => $page->where('movements.per_page', 50));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['per_page' => 999]))
        ->assertInertia(fn ($page) => $page->where('movements.per_page', 15));
});

test('movement details show source links with isolation', function () {
    $company = Company::factory()->create();
    $admin = movementSpecAdmin($company);
    $deps = movementSpecDeps($company);

    $movement = makeSpecMovement($company, $deps);

    $this->actingAs($admin)->get(route('inventory.movements.show', $movement))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/movements/show')
            ->where('movement.id', $movement->id)
            ->where('referenceLabel', 'Stock In')
            ->where('sourceHref', '/inventory/stock-in/1'));

    $other = Company::factory()->create();
    $otherAdmin = movementSpecAdmin($other);

    $this->actingAs($otherAdmin)->get(route('inventory.movements.show', $movement))->assertForbidden();
});

test('csv export respects filters and company isolation', function () {
    $company = Company::factory()->create();
    $admin = movementSpecAdmin($company);
    $deps = movementSpecDeps($company);

    makeSpecMovement($company, $deps, ['reference_no' => 'SIN-1', 'movement_type' => 'IN', 'quantity' => '10']);
    makeSpecMovement($company, $deps, ['reference_no' => 'STO-1', 'reference_type' => 'stock_out', 'movement_type' => 'OUT', 'quantity' => '4']);

    $other = Company::factory()->create();
    makeSpecMovement($other, movementSpecDeps($other), ['reference_no' => 'FOREIGN']);

    $response = $this->actingAs($admin)->get(route('inventory.movements.export', ['type' => 'OUT']));
    $response->assertOk()->assertHeader('content-type', 'text/csv; charset=UTF-8');
    $body = $response->streamedContent();
    expect($body)->toContain('STO-1')->not->toContain('SIN-1')->not->toContain('FOREIGN');

    $this->actingAs(movementSpecAdmin($other))->get(route('inventory.movements.export'))
        ->assertOk();

    // Users without the export permission are blocked.
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.movements.export'))->assertForbidden();
});
