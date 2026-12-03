<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function stockAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function stockDeps(Company $company, array $overrides = []): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(array_merge([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'reorder_level' => '5',
        'min_stock' => '2',
    ], $overrides));

    return compact('branch', 'warehouse', 'product', 'unit');
}

function stockLevel(Company $company, Branch $branch, Warehouse $warehouse, Product $product, string $quantity, string $reserved = '0'): StockLevel
{
    return StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'quantity' => $quantity,
        'reserved_quantity' => $reserved,
        'avg_cost' => '100',
    ]);
}

test('stock overview lists scoped levels with summary and expiring batches', function () {
    $company = Company::factory()->create();
    $admin = stockAdmin($company);
    $deps = stockDeps($company);
    stockLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '20');

    Batch::query()->create([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'batch_no' => 'EXP-001',
        'expiry_date' => today()->addDays(10)->toDateString(),
        'received_qty' => '20',
        'remaining_qty' => '20',
    ]);

    // Foreign company stock must stay invisible.
    $other = Company::factory()->create();
    $otherDeps = stockDeps($other);
    stockLevel($other, $otherDeps['branch'], $otherDeps['warehouse'], $otherDeps['product'], '99');

    $this->actingAs($admin)->get(route('inventory.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/index')
            ->where('levels.total', 1)
            ->where('summary.lines', 1)
            ->where('summary.low', 0)
            ->where('summary.out', 0)
            ->where('summary.expiring', 1)
            ->where('canViewMovements', true)
            ->has('expiring', 1));
});

test('stock status filters isolate low and out of stock lines', function () {
    $company = Company::factory()->create();
    $admin = stockAdmin($company);

    $healthy = stockDeps($company);
    stockLevel($company, $healthy['branch'], $healthy['warehouse'], $healthy['product'], '50');

    $low = stockDeps($company);
    stockLevel($company, $low['branch'], $low['warehouse'], $low['product'], '3');

    $out = stockDeps($company);
    stockLevel($company, $out['branch'], $out['warehouse'], $out['product'], '0');

    $this->actingAs($admin)->get(route('inventory.index', ['status' => 'low']))
        ->assertInertia(fn ($page) => $page->where('levels.total', 1));

    $this->actingAs($admin)->get(route('inventory.index', ['status' => 'out']))
        ->assertInertia(fn ($page) => $page->where('levels.total', 1));

    $this->actingAs($admin)->get(route('inventory.index', ['status' => 'in_stock']))
        ->assertInertia(fn ($page) => $page->where('levels.total', 2));

    $this->actingAs($admin)->get(route('inventory.index', ['search' => $low['product']->name]))
        ->assertInertia(fn ($page) => $page->where('levels.total', 1));

    $this->actingAs($admin)->get(route('inventory.index', ['warehouse' => $low['warehouse']->id]))
        ->assertInertia(fn ($page) => $page->where('levels.total', 1));
});

test('users without stock permission are blocked', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.index'))->assertForbidden();
});

test('stock overview shows one row per product and warehouse with batches nested', function () {
    $company = Company::factory()->create();
    $admin = stockAdmin($company);
    $deps = stockDeps($company);

    foreach (['BATCH-A', 'BATCH-B'] as $batchNo) {
        $batch = Batch::query()->create([
            'company_id' => $company->id,
            'product_id' => $deps['product']->id,
            'warehouse_id' => $deps['warehouse']->id,
            'batch_no' => $batchNo,
            'expiry_date' => today()->addDays(60)->toDateString(),
            'received_qty' => '3',
            'remaining_qty' => '3',
        ]);
        StockLevel::query()->create([
            'company_id' => $company->id,
            'branch_id' => $deps['branch']->id,
            'warehouse_id' => $deps['warehouse']->id,
            'product_id' => $deps['product']->id,
            'batch_id' => $batch->id,
            'quantity' => '3',
            'reserved_quantity' => '0',
            'avg_cost' => '100',
        ]);
    }

    // Two batches of 3 total 6, above the reorder level of 5, so the row is not low.
    $this->actingAs($admin)->get(route('inventory.index'))
        ->assertInertia(fn ($page) => $page
            ->where('levels.total', 1)
            ->where('levels.data.0.line_count', 2)
            ->has('levels.data.0.batches', 2)
            ->where('summary.lines', 1)
            ->where('summary.low', 0));

    $this->actingAs($admin)->get(route('inventory.index', ['status' => 'low']))
        ->assertInertia(fn ($page) => $page->where('levels.total', 0));
});
