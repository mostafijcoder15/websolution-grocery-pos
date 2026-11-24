<?php

use App\Models\Branch;
use App\Models\Brand;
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
use App\Services\SalesReturnService;

/**
 * Product performance.
 *
 * Two rules are pinned here because both are currently violated elsewhere in
 * the application: returned units must be netted out of quantity, and
 * revenue must exclude tax. `mv_product_performance` and
 * `DashboardController::topProducts()` do neither.
 */
function productsUser(Company $company, string $roleSlug, ?Branch $branch = null): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'is_active' => true,
    ]);

    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => $roleSlug]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['pos.view', 'pos.view_sales', 'products.view_reports', 'products.export'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'products']),
        );
    }

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product, category: Category, brand: Brand}
 */
function productsStock(Company $company, Branch $branch): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $brand = Brand::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'brand_id' => $brand->id,
        'unit_id' => $unit->id,
        'sku' => 'SKU-'.strtoupper(uniqid()),
        'price' => '100.00',
        'cost_price' => '60.00',
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '60',
    ]);

    return compact('branch', 'warehouse', 'product', 'category', 'brand', 'unit');
}

function productsCheckout(User $actor, array $stock, int $quantity = 5): Sale
{
    return app(PosService::class)->checkout($actor, [
        'branch_id' => $stock['branch']->id,
        'warehouse_id' => $stock['warehouse']->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => (string) $quantity]],
        'payments' => [['method' => 'cash', 'amount' => (string) ($quantity * 100)]],
        'idempotency_key' => uniqid('products-'),
    ]);
}

test('the report reconciles revenue, cost and margin per product', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = productsUser($company, 'admin', $branch);
    $stock = productsStock($company, $branch);

    productsCheckout($admin, $stock, 5); // 500 revenue, 300 cost

    $this->actingAs($admin)->get('/reports/products')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('reports/products')
            ->where('summary.products_sold', 1)
            ->where('summary.qty_sold', 5)
            ->where('summary.revenue', '500.00')
            ->where('summary.cost', '300.00')
            ->where('summary.profit', '200.00')
            ->where('summary.margin', 40)
            ->has('byProduct', 1)
            ->has('byCategory', 1)
            ->has('byBrand', 1)
            ->has('trend', 1)
            ->where('leaderboard.total', 1)
            ->where('canExport', true)
        );
});

test('returned units are netted out of quantity and cost', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = productsUser($company, 'admin', $branch);
    $stock = productsStock($company, $branch);

    $sale = productsCheckout($admin, $stock, 10); // 1000 revenue, 600 cost

    app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $sale->items()->first()->id, 'quantity' => '4']],
        'refund_method' => 'cash',
        'reason' => 'Partial return',
    ]);

    $this->actingAs($admin)->get('/reports/products')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            // 10 sold less 4 returned.
            ->where('summary.qty_sold', 6)
            // Gross revenue keeps the invoiced line value...
            ->where('summary.gross_revenue', '1000.00')
            // ...400 comes back out as a return...
            ->where('summary.returns', '400.00')
            ->where('summary.revenue', '600.00')
            // ...and only 6 units of cost remain.
            ->where('summary.cost', '360.00')
            ->where('summary.profit', '240.00')
        );
});

test('a fully returned product nets to zero profit', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = productsUser($company, 'admin', $branch);
    $stock = productsStock($company, $branch);

    $sale = productsCheckout($admin, $stock, 5);

    app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $sale->items()->first()->id, 'quantity' => '5']],
        'refund_method' => 'cash',
        'reason' => 'Full return',
    ]);

    $this->actingAs($admin)->get('/reports/products')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.qty_sold', 0)
            ->where('summary.returns', '500.00')
            ->where('summary.revenue', '0.00')
            ->where('summary.cost', '0.00')
            ->where('summary.profit', '0.00')
        );
});

test('category and brand filters attribute a multi category invoice correctly', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = productsUser($company, 'admin', $branch);

    $first = productsStock($company, $branch);
    $second = productsStock($company, $branch);

    productsCheckout($admin, $first, 5);

    app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $second['warehouse']->id,
        'items' => [['product_id' => $second['product']->id, 'quantity' => '3']],
        'payments' => [['method' => 'cash', 'amount' => '300.00']],
        'idempotency_key' => uniqid('products-'),
    ]);

    $this->actingAs($admin)->get('/reports/products')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.products_sold', 2)
            ->where('summary.qty_sold', 8)
            ->has('byCategory', 2)
        );

    $this->actingAs($admin)->get('/reports/products?category_id='.$first['category']->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.products_sold', 1)
            ->where('summary.qty_sold', 5)
            ->has('byCategory', 1)
        );

    $this->actingAs($admin)->get('/reports/products?brand_id='.$second['brand']->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.qty_sold', 3)
            ->has('byBrand', 1)
        );
});

test('a branch scoped manager cannot widen their view with a branch_id filter', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $admin = productsUser($company, 'admin', $ownBranch);
    $manager = productsUser($company, 'manager', $ownBranch);

    productsCheckout($admin, productsStock($company, $ownBranch), 5);
    productsCheckout($admin, productsStock($company, $otherBranch), 9);

    $this->actingAs($manager)->get('/reports/products')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.qty_sold', 5));

    $this->actingAs($manager)->get('/reports/products?branch_id='.$otherBranch->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.qty_sold', 5)
            ->where('filters.branch_id', $ownBranch->id)
        );
});

test('a report never returns another company products', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = productsUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $otherAdmin = productsUser($otherCompany, 'admin', Branch::factory()->create(['company_id' => $otherCompany->id]));

    productsCheckout($admin, productsStock($company, Branch::factory()->create(['company_id' => $company->id])), 5);
    productsCheckout($otherAdmin, productsStock($otherCompany, Branch::factory()->create(['company_id' => $otherCompany->id])), 9);

    $this->actingAs($admin)->get('/reports/products')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.qty_sold', 5));
});

test('the report requires its own permission and honours the export permission', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = productsUser($company, 'admin', $branch);

    $viewer = User::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $viewerRole = Role::factory()->create(['company_id' => $company->id, 'slug' => 'viewer']);
    $viewer->roles()->attach($viewerRole, ['company_id' => $company->id]);
    foreach (['pos.view', 'pos.view_sales'] as $slug) {
        $viewerRole->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'products']),
        );
    }

    $this->actingAs($viewer)->get('/reports/products')->assertForbidden();
    $this->actingAs($viewer)->get('/reports/products/export')->assertForbidden();

    $this->actingAs($admin)->get('/reports/products/export')->assertOk();
});

test('the export matches the report under identical filters', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = productsUser($company, 'admin', $branch);
    $stock = productsStock($company, $branch);

    productsCheckout($admin, $stock, 5);
    productsCheckout($admin, productsStock($company, $branch), 2);

    $report = $this->actingAs($admin)->get('/reports/products')->assertOk();
    $reported = $report->viewData('page')['props']['leaderboard']['total'];

    $csv = $this->actingAs($admin)->get('/reports/products/export')->assertOk();

    ob_start();
    $csv->baseResponse->sendContent();
    $rows = array_values(array_filter(explode("\n", trim((string) ob_get_clean()))));

    expect($reported)->toBe(2)
        ->and(count($rows))->toBe($reported + 1)
        ->and(str_contains($rows[0], 'SKU'))->toBeTrue()
        ->and(str_contains($rows[0], 'Returned'))->toBeTrue();
});
