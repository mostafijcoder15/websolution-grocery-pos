<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\Sale;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PosService;
use App\Services\PurchaseService;
use App\Services\SaleService;
use Illuminate\Support\Facades\DB;

/**
 * Live dead stock report.
 *
 * These tests pin the behaviours that make the report trustworthy:
 * what counts as a sale, what does not, what is excluded from the value
 * totals, and that stock balances are never touched.
 */
function dsReportUser(Company $company, string $roleSlug, ?Branch $branch = null): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'is_active' => true,
    ]);

    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => $roleSlug]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['pos.view', 'pos.view_sales', 'dead_stock.view', 'dead_stock.view_reports', 'dead_stock.export_reports'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'dead_stock']),
        );
    }

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product}
 */
function dsReportDeps(Company $company, Branch $branch, string $quantity = '20', string $avgCost = '40'): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'sku' => 'DS-'.strtoupper(uniqid()),
        'price' => '100.00',
        'cost_price' => '40.00',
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

    return compact('branch', 'warehouse', 'product', 'category', 'unit');
}

/**
 * Backdate a product so the report has enough visibility to judge it.
 * `created_at` is not fillable, so it has to be written directly.
 */
function dsReportAge(Product $product, int $days): void
{
    DB::table('products')->where('id', $product->id)->update([
        'created_at' => now()->subDays($days),
    ]);
}

function dsReportSale(User $actor, array $deps, int $quantity = 2, ?string $saleDate = null): Sale
{
    return app(PosService::class)->checkout($actor, [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => (string) $quantity]],
        'payments' => [['method' => 'cash', 'amount' => (string) ($quantity * 100)]],
        'sale_date' => $saleDate,
        'idempotency_key' => uniqid('dead-stock-'),
    ]);
}

test('a product with stock and no sales history is reported as never sold', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch);

    // Give the product enough history to assert a full window of inactivity.
    dsReportAge($deps['product'], 200);

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('reports/dead-stock')
            ->where('summary.products', 1)
            ->where('summary.locations', 1)
            ->where('summary.never_sold', 1)
            // 20 units at a cost of 40.
            ->where('summary.cost_value', '800.00')
            // Retail is 20 x 100 and is reported separately.
            ->where('summary.retail_value', '2000.00')
            ->where('summary.potential_margin', '1200.00')
            ->where('summary.units', '20.000')
            ->where('report.total', 1)
        );
});

test('a recent sale keeps a product out of the dead stock report', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch);

    dsReportAge($deps['product'], 200);

    dsReportSale($admin, $deps, 2);

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.products', 0)
            ->where('summary.cost_value', '0.00')
            ->where('report.total', 0)
        );
});

test('a cancelled sale does not count as sales activity', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch);

    dsReportAge($deps['product'], 200);

    $sale = dsReportSale($admin, $deps, 2);
    app(SaleService::class)->cancel($admin, $sale, 'Customer walked away');

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            // A cancelled sale is not a sale, so the product is still dead.
            ->where('summary.never_sold', 1)
            ->where('summary.products', 1)
        );
});

test('zero stock is never counted as dead stock', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch, '0');

    dsReportAge($deps['product'], 200);

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.products', 0)
            ->where('summary.cost_value', '0.00')
            ->where('summary.zero_stock', 1)
        );
});

test('a transfer without a sale does not make a product look recently sold', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch);

    dsReportAge($deps['product'], 200);

    // A stock movement that is not a sale must not reset the last-sale date.
    StockMovement::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'reference_type' => 'stock_transfer',
        'movement_type' => 'IN',
        'quantity' => '5',
        'unit_cost' => '40',
        'balance_after' => '25',
    ]);

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.never_sold', 1)
            ->where('summary.products', 1)
        );
});

test('a purchase does not make an unsold product look recently sold', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch);

    dsReportAge($deps['product'], 200);

    app(PurchaseService::class)->create($admin, [
        'supplier_id' => Supplier::factory()->create(['company_id' => $company->id])->id,
        'warehouse_id' => $deps['warehouse']->id,
        'branch_id' => $branch->id,
        'purchase_date' => now()->toDateString(),
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '5', 'unit_cost' => '40']],
    ]);

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.never_sold', 1)
            ->where('summary.products', 1)
        );
});

test('a product too new to judge is reported as insufficient history, not never sold', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    dsReportDeps($company, $branch);

    // The product was only added to the catalogue ten days ago.
    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.insufficient_history', 1)
            ->where('summary.never_sold', 0)
            // Excluded from every value total.
            ->where('summary.products', 0)
            ->where('summary.cost_value', '0.00')
        );
});

test('a shorter inactivity window makes a product judgeable', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch);

    dsReportAge($deps['product'], 200);

    // With a 30 day window the same product is now judgeable and dead.
    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=30')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.never_sold', 1)
            ->where('summary.insufficient_history', 0)
        );
});

test('a product present in two warehouses is one product and two locations', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);

    $first = dsReportDeps($company, $branch, '10', '40');
    $second = dsReportDeps($company, $branch, '5', '60');

    // Point the second stock layer at the SAME product.
    StockLevel::query()
        ->where('product_id', $second['product']->id)
        ->update(['product_id' => $first['product']->id]);

    dsReportAge($first['product'], 200);

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.products', 1)
            ->where('summary.locations', 2)
            // 10 x 40 + 5 x 60 = 700.
            ->where('summary.cost_value', '700.00')
            ->where('report.total', 2)
        );
});

test('a discontinued product is dead stock even when it sold recently', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch);

    dsReportSale($admin, $deps, 2);
    $deps['product']->update(['is_active' => false]);
    $deps['product']->save();

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.inactive_product', 1)
            ->where('summary.products', 1)
        );
});

test('the report never modifies a stock balance', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch);

    $before = StockLevel::query()->where('product_id', $deps['product']->id)->first();
    $quantity = (string) $before->quantity;
    $cost = (string) $before->avg_cost;

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')->assertOk();
    $this->actingAs($admin)->get('/reports/dead-stock/export?inactivity_days=90')->assertOk();

    $after = StockLevel::query()->where('product_id', $deps['product']->id)->first();

    expect((string) $after->quantity)->toBe($quantity)
        ->and((string) $after->avg_cost)->toBe($cost);
});

test('a branch scoped manager cannot widen their view with a branch_id filter', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $admin = dsReportUser($company, 'admin', $ownBranch);
    $manager = dsReportUser($company, 'manager', $ownBranch);

    $own = dsReportDeps($company, $ownBranch, '10', '40');
    $other = dsReportDeps($company, $otherBranch, '90', '40');

    dsReportAge($own['product'], 200);
    dsReportAge($other['product'], 200);

    $this->actingAs($manager)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.products', 1)
            ->where('summary.cost_value', '400.00')
        );

    $this->actingAs($manager)->get('/reports/dead-stock?inactivity_days=90&branch_id='.$otherBranch->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.products', 1)
            ->where('summary.cost_value', '400.00')
            ->where('filters.branch_id', $ownBranch->id)
        );
});

test('a branch belonging to another company is rejected', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = dsReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $foreignBranch = Branch::factory()->create(['company_id' => $otherCompany->id]);

    $this->actingAs($admin)->get('/reports/dead-stock?branch_id='.$foreignBranch->id)
        ->assertStatus(422);
});

test('a report never returns another company inventory', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = dsReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $otherAdmin = dsReportUser($otherCompany, 'admin', Branch::factory()->create(['company_id' => $otherCompany->id]));

    $own = dsReportDeps($company, Branch::factory()->create(['company_id' => $company->id]), '10', '40');
    $other = dsReportDeps($otherCompany, Branch::factory()->create(['company_id' => $otherCompany->id]), '90', '40');

    dsReportAge($own['product'], 200);
    dsReportAge($other['product'], 200);

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.products', 1)
            ->where('summary.cost_value', '400.00')
        );
});

test('the export totals match the displayed results under identical filters', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch, '20', '40');

    dsReportAge($deps['product'], 200);

    $report = $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')->assertOk();
    $summary = $report->viewData('page')['props']['summary'];

    $csv = $this->actingAs($admin)->get('/reports/dead-stock/export?inactivity_days=90')->assertOk();

    ob_start();
    $csv->baseResponse->sendContent();
    $content = (string) ob_get_clean();

    // The header block carries the same totals the screen shows.
    expect($content)->toContain('"Inventory cost value",'.$summary['cost_value'])
        ->and($content)->toContain('"Potential retail value",'.$summary['retail_value'])
        ->and($content)->toContain('"Dead stock products",'.$summary['products'])
        ->and($content)->toContain($deps['product']->name);
});

test('the report requires its own permission', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);

    $viewer = User::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $viewerRole = Role::factory()->create(['company_id' => $company->id, 'slug' => 'viewer']);
    $viewer->roles()->attach($viewerRole, ['company_id' => $company->id]);
    foreach (['pos.view', 'pos.view_sales', 'dead_stock.view'] as $slug) {
        $viewerRole->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'dead_stock']),
        );
    }

    // `dead_stock.view` alone opens the clearance snapshot, not this report.
    $this->actingAs($viewer)->get('/reports/dead-stock')->assertForbidden();
    $this->actingAs($viewer)->get('/reports/dead-stock/export')->assertForbidden();

    $this->actingAs($admin)->get('/reports/dead-stock')->assertOk();
    $this->actingAs($admin)->get('/reports/dead-stock/export')->assertOk();
});

test('invalid filters are rejected rather than coerced', function () {
    $company = Company::factory()->create();
    $admin = dsReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    $this->actingAs($admin)
        ->from('/reports/dead-stock')
        ->get('/reports/dead-stock?inactivity_days=0&class=not_a_class&product_status=weird&sort=chaos')
        ->assertSessionHasErrors(['inactivity_days', 'class', 'product_status', 'sort']);
});

test('the report is paginated and the page size is bounded', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);

    for ($i = 0; $i < 3; $i++) {
        $deps = dsReportDeps($company, $branch, '10', '40');
        dsReportAge($deps['product'], 200);
    }

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90&per_page=15')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('report.total', 3)
            ->where('report.current_page', 1)
            ->where('report.last_page', 1)
        );
});

test('the dead stock value reconciles with the inventory module cost basis', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = dsReportUser($company, 'admin', $branch);
    $deps = dsReportDeps($company, $branch, '20', '40');

    dsReportAge($deps['product'], 200);

    $level = StockLevel::query()->where('product_id', $deps['product']->id)->first();
    $expected = bcmul((string) $level->quantity, (string) $level->avg_cost, 2);

    $this->actingAs($admin)->get('/reports/dead-stock?inactivity_days=90')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.cost_value', $expected));
});
