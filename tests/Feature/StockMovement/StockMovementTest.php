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

function movementAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function movementDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);

    return compact('branch', 'warehouse', 'product');
}

function makeMovement(Company $company, array $deps, array $overrides = []): StockMovement
{
    return StockMovement::query()->create(array_merge([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'reference_type' => 'purchase_receiving',
        'reference_no' => 'GRN-001',
        'movement_type' => 'IN',
        'quantity' => '10',
        'unit_cost' => '100',
        'balance_after' => '10',
        'created_by' => null,
    ], $overrides));
}

test('movements list is scoped with filters and summary', function () {
    $company = Company::factory()->create();
    $admin = movementAdmin($company);
    $deps = movementDeps($company);
    makeMovement($company, $deps, ['reference_no' => 'GRN-001', 'movement_type' => 'IN', 'quantity' => '10']);
    makeMovement($company, $deps, ['reference_no' => 'ADJ-001', 'reference_type' => 'stock_adjustment', 'movement_type' => 'OUT', 'quantity' => '4', 'balance_after' => '6']);

    $other = Company::factory()->create();
    makeMovement($other, movementDeps($other), ['reference_no' => 'FOREIGN']);

    $this->actingAs($admin)->get(route('inventory.movements.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/movements/index')
            ->where('movements.total', 2)
            ->where('summary.total', 2));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['type' => 'OUT']))
        ->assertInertia(fn ($page) => $page->where('movements.total', 1));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['reference' => 'stock_adjustment']))
        ->assertInertia(fn ($page) => $page->where('movements.total', 1));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['search' => 'GRN-001']))
        ->assertInertia(fn ($page) => $page->where('movements.total', 1));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['warehouse' => $deps['warehouse']->id]))
        ->assertInertia(fn ($page) => $page->where('movements.total', 2));

    $this->actingAs($admin)->get(route('inventory.movements.index', ['from' => today()->toDateString(), 'to' => today()->toDateString()]))
        ->assertInertia(fn ($page) => $page->where('movements.total', 2));
});

test('users without movement permission are blocked', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.movements.index'))->assertForbidden();
});
