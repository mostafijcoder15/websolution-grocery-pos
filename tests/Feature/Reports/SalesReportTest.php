<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\Sale;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PosService;
use App\Services\SalesReportService;

function salesReportUser(
    Company $company,
    ?Branch $branch = null,
    string $name = 'Report Admin',
    string $roleSlug = 'admin',
): User {
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'name' => $name,
        'is_active' => true,
    ]);

    $role = Role::factory()->create([
        'company_id' => $company->id,
        'slug' => $roleSlug,
    ]);

    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['pos.view', 'pos.view_sales', 'sales.view_reports'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(
                ['slug' => $slug],
                ['name' => $slug, 'group' => 'sales'],
            ),
        );
    }

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product}
 */
function salesReportStock(Company $company, Branch $branch): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
    ]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'price' => '100.00',
        'cost_price' => '60.00',
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'batch_id' => null,
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '60',
    ]);

    return compact('branch', 'warehouse', 'product');
}

function salesReportCheckout(User $actor, array $stock, string $saleDate): Sale
{
    $sale = app(PosService::class)->checkout($actor, [
        'branch_id' => $stock['branch']->id,
        'warehouse_id' => $stock['warehouse']->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '500.00']],
        'idempotency_key' => uniqid('sales-report-'),
    ]);

    Sale::query()->whereKey($sale->id)->update(['sale_date' => $saleDate]);

    return $sale;
}

test('the report honours an explicit date range and compares the equal length period before it', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = salesReportUser($company, $branch);

    $stock = salesReportStock($company, $branch);
    salesReportCheckout($admin, $stock, '2026-05-10');
    salesReportCheckout($admin, $stock, '2026-05-05');

    $this->actingAs($admin)
        ->get('/reports/sales?from=2026-05-08&to=2026-05-14')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('filters.from', '2026-05-08')
            ->where('filters.to', '2026-05-14')
            ->where('summary.orders', 1)
            ->where('summary.net_sales', '500.00')
            ->where('previous.from', '2026-05-01')
            ->where('previous.to', '2026-05-07')
            ->where('previous.length', 7)
            ->where('previous.summary.orders', 1)
            ->where('previous.summary.net_sales', '500.00')
        );
});

test('the report falls back to the current month when no dates are supplied', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = salesReportUser($company, $branch);

    $this->actingAs($admin)
        ->get('/reports/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('filters.from', today()->startOfMonth()->toDateString())
            ->where('filters.to', today()->toDateString())
            ->has('previous')
            ->where('previous.summary.orders', 0)
        );
});

test('the cashier filter only offers active users from the actor company', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = salesReportUser($company, $branch, 'Zed Admin');

    User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Alice Cashier',
        'is_active' => true,
    ]);
    User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Bob Inactive',
        'is_active' => false,
    ]);

    $otherCompany = Company::factory()->create();
    User::factory()->create([
        'company_id' => $otherCompany->id,
        'name' => 'Yara Foreign',
        'is_active' => true,
    ]);

    $this->actingAs($admin)
        ->get('/reports/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->has('cashiers', 2)
            ->where('cashiers.0.name', 'Alice Cashier')
            ->where('cashiers.1.name', 'Zed Admin')
        );
});

test('a branch scoped manager only sees cashiers from their own branch', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);
    $manager = salesReportUser($company, $ownBranch, 'Zed Manager', 'manager');

    User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $ownBranch->id,
        'name' => 'Alice Own',
        'is_active' => true,
    ]);
    User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $otherBranch->id,
        'name' => 'Yara Other',
        'is_active' => true,
    ]);

    $this->actingAs($manager)
        ->get('/reports/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->has('cashiers', 2)
            ->where('cashiers.0.name', 'Alice Own')
            ->where('cashiers.1.name', 'Zed Manager')
        );
});

test('comparison returns null when the range is missing or inverted', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = salesReportUser($company, $branch);
    $service = app(SalesReportService::class);

    expect($service->comparison($admin, ['from' => null, 'to' => null]))->toBeNull()
        ->and($service->comparison($admin, ['from' => '2026-05-10', 'to' => '2026-05-01']))->toBeNull();
});
