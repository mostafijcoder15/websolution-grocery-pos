<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\StockMovementMeta;

/**
 * The Expenses, Inventory, Stock Movements and Expiry entries in the Reports
 * sidebar were relinked onto the screens that were already fully built rather
 * than rebuilt, so these tests pin the behaviour those screens are now
 * advertising as reports.
 */
function relinkUser(Company $company, string $roleSlug, ?Branch $branch = null): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'is_active' => true,
    ]);

    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => $roleSlug]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach ([
        'stock.view',
        'stock_movements.view',
        'stock_movements.export',
        'batches.view',
        'expenses.view',
        'expenses.view_reports',
        'expenses.export',
    ] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'stock']),
        );
    }

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product}
 */
function relinkStock(Company $company, Branch $branch, string $quantity = '40', string $avgCost = '25'): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'min_stock' => '10',
        'reorder_level' => '10',
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'quantity' => $quantity,
        'reserved_quantity' => '0',
        'avg_cost' => $avgCost,
    ]);

    return compact('branch', 'warehouse', 'product');
}

test('the inventory summary respects the filters the list is showing', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = relinkUser($company, 'admin', $branch);

    $own = relinkStock($company, $branch, '40', '25');      // value 1000
    $other = relinkStock($company, $branch, '10', '10');   // value 100

    $this->actingAs($admin)->get('/inventory')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/index')
            ->where('summary.lines', 2)
            ->where('summary.value', '1100.0000000')
        );

    // Filtered to one warehouse, the tiles must match the rows underneath.
    $this->actingAs($admin)->get('/inventory?warehouse='.$other['warehouse']->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('levels.total', 1)
            ->where('summary.lines', 1)
            ->where('summary.quantity', '10.000')
            ->where('summary.value', '100.0000000')
        );

    $this->actingAs($admin)->get('/inventory?warehouse='.$own['warehouse']->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.lines', 1)
            ->where('summary.quantity', '40.000')
            ->where('summary.value', '1000.0000000')
        );
});

test('the expense report is branch scoped for a branch assigned user', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $admin = relinkUser($company, 'admin', $ownBranch);
    $manager = relinkUser($company, 'manager', $ownBranch);

    foreach ([[$ownBranch, '100.00'], [$otherBranch, '900.00']] as [$branch, $amount]) {
        $category = ExpenseCategory::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);

        Expense::factory()->create([
            'company_id' => $company->id,
            'branch_id' => $branch->id,
            'category_id' => $category->id,
            'amount' => $amount,
            'expense_date' => now()->toDateString(),
            'status' => 'approved',
        ]);
    }

    // A branch assigned manager must not see the whole company.
    $this->actingAs($manager)->get('/expenses/report')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('expenses/report')
            ->where('summary.cards.month', '100.00')
        );

    // And must not be able to widen the scope with a branch_id filter.
    $this->actingAs($manager)->get('/expenses/report?branch_id='.$otherBranch->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.cards.month', '100.00'));

    $this->actingAs($admin)->get('/expenses/report')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.cards.month', '1000.00'));
});

test('sale and sales return movements are filterable and link to their source', function () {
    expect(StockMovementMeta::references())->toHaveKeys(['sale', 'sales_return'])
        ->and(StockMovementMeta::sourceRoute('sale'))->toBe('sales.show')
        ->and(StockMovementMeta::sourceRoute('sales_return'))->toBe('sales-returns.show');

    $this->actingAs(User::factory()->create())->get('/')->assertRedirect();
});

test('the stock movements summary reports value as well as quantity', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = relinkUser($company, 'admin', $branch);
    $stock = relinkStock($company, $branch);

    foreach ([['IN', '10', '20'], ['OUT', '4', '20']] as [$type, $quantity, $cost]) {
        StockMovement::query()->create([
            'company_id' => $company->id,
            'branch_id' => $branch->id,
            'warehouse_id' => $stock['warehouse']->id,
            'product_id' => $stock['product']->id,
            'reference_type' => 'stock_in',
            'movement_type' => $type,
            'quantity' => $quantity,
            'unit_cost' => $cost,
            'balance_after' => '40',
        ]);
    }

    $this->actingAs($admin)->get('/inventory/movements')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/movements/index')
            ->where('summary.in_qty', '10.000')
            ->where('summary.out_qty', '4.000')
            ->where('summary.net_qty', '6.000')
            ->where('summary.in_value', '200.00')
            ->where('summary.out_value', '80.00')
            ->where('summary.net_value', '120.00')
        );
});

test('the relinked report screens are all reachable', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = relinkUser($company, 'admin', $branch);
    relinkStock($company, $branch);

    foreach (['/expenses/report', '/inventory', '/inventory/movements', '/inventory/expiry'] as $url) {
        $this->actingAs($admin)->get($url)->assertOk();
    }
});
