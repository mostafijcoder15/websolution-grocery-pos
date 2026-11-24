<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Expense;
use App\Models\ExpenseCategory;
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
 * Profit & loss.
 *
 * The revenue scope is the whole point of this file: a fully returned sale
 * keeps `status = 'returned'` and its original `total`, so revenue must
 * include it and then subtract the return. The dashboard used to scope
 * revenue to 'completed' only, which dropped the revenue AND subtracted the
 * return — netting a sale that is worth exactly zero into a loss.
 */
function pnlUser(Company $company, string $roleSlug, ?Branch $branch = null): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'is_active' => true,
    ]);

    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => $roleSlug]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['pos.view', 'pos.view_sales', 'sales.view_reports', 'sales.profit_loss'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'sales']),
        );
    }

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product}
 */
function pnlStock(Company $company, Branch $branch): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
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
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '60',
    ]);

    return compact('branch', 'warehouse', 'product');
}

function pnlSale(User $actor, array $stock, int $quantity = 5): Sale
{
    return app(PosService::class)->checkout($actor, [
        'branch_id' => $stock['branch']->id,
        'warehouse_id' => $stock['warehouse']->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => (string) $quantity]],
        'payments' => [['method' => 'cash', 'amount' => (string) ($quantity * 100)]],
        'idempotency_key' => uniqid('pnl-'),
    ]);
}

test('the statement reconciles revenue, returns, cogs and expenses', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = pnlUser($company, 'admin', $branch);
    $stock = pnlStock($company, $branch);

    // 5 x 100 = 500 revenue, 5 x 60 = 300 COGS.
    pnlSale($admin, $stock, 5);

    $category = ExpenseCategory::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    Expense::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'category_id' => $category->id,
        'amount' => '120.00',
        'expense_date' => now()->toDateString(),
        'status' => 'approved',
    ]);

    $this->actingAs($admin)->get('/reports/profit-loss')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('reports/profit-loss')
            ->where('summary.orders', 1)
            ->where('summary.net_sales', '500.00')
            ->where('summary.returns_count', 0)
            ->where('summary.net_revenue', '500.00')
            ->where('summary.cogs', '300.00')
            ->where('summary.gross_profit', '200.00')
            ->where('summary.gross_margin', 40)
            ->where('summary.expenses', '120.00')
            ->where('summary.net_profit', '80.00')
            ->has('expensesByCategory', 1)
            ->has('byProduct', 1)
            ->has('trend', 1)
        );
});

test('a fully returned sale nets to zero and never shows a loss', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = pnlUser($company, 'admin', $branch);
    $stock = pnlStock($company, $branch);

    $sale = pnlSale($admin, $stock, 5);

    app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $sale->items()->first()->id, 'quantity' => '5']],
        'refund_method' => 'cash',
        'reason' => 'Customer changed mind',
    ]);

    expect($sale->refresh()->status)->toBe('returned');

    $this->actingAs($admin)->get('/reports/profit-loss')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.net_sales', '500.00')
            ->where('summary.returns_count', 1)
            ->where('summary.returns', '500.00')
            // The whole point: revenue included, return subtracted, net zero.
            ->where('summary.net_revenue', '0.00')
            ->where('summary.cogs', '0.00')
            ->where('summary.gross_profit', '0.00')
            ->where('summary.net_profit', '0.00')
        );
});

test('a partial return reduces revenue and cogs without double counting', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = pnlUser($company, 'admin', $branch);
    $stock = pnlStock($company, $branch);

    $sale = pnlSale($admin, $stock, 10); // 1000 revenue, 600 cogs

    app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $sale->items()->first()->id, 'quantity' => '4']],
        'refund_method' => 'cash',
        'reason' => 'Partial return',
    ]);

    $this->actingAs($admin)->get('/reports/profit-loss')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.net_sales', '1000.00')
            ->where('summary.returns', '400.00')
            ->where('summary.net_revenue', '600.00')
            // 4 of 10 units returned, so only 6 x 60 of cost remains.
            ->where('summary.cogs', '360.00')
            ->where('summary.gross_profit', '240.00')
        );
});

test('the dashboard and the profit loss statement agree on the same window', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = pnlUser($company, 'admin', $branch);
    $stock = pnlStock($company, $branch);

    pnlSale($admin, $stock, 5);

    $sale = pnlSale($admin, $stock, 4);
    app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $sale->items()->first()->id, 'quantity' => '4']],
        'refund_method' => 'cash',
        'reason' => 'Full return',
    ]);

    $pnl = $this->actingAs($admin)->get('/reports/profit-loss')->assertOk();
    $dashboard = $this->actingAs($admin)->get('/dashboard')->assertOk();

    $statement = $pnl->viewData('page')['props']['summary'];
    $profit = $dashboard->viewData('page')['props']['stats']['profit'];

    // 500 of surviving revenue at a 60 cost leaves 200 of gross profit. The
    // 400 sale was fully returned and must contribute nothing, not -400.
    expect((float) $statement['net_revenue'])->toBe(500.0)
        ->and((float) $statement['gross_profit'])->toBe(200.0)
        ->and((float) $profit['today'])->toBe((float) $statement['gross_profit'])
        ->and((float) $profit['margin'])->toBe((float) $statement['gross_margin']);
});

test('only approved expenses count toward net profit', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = pnlUser($company, 'admin', $branch);
    $stock = pnlStock($company, $branch);
    pnlSale($admin, $stock, 5);

    $category = ExpenseCategory::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);

    foreach (['approved' => '200.00', 'pending_approval' => '999.00', 'rejected' => '555.00', 'draft' => '777.00'] as $status => $amount) {
        Expense::factory()->create([
            'company_id' => $company->id,
            'branch_id' => $branch->id,
            'category_id' => $category->id,
            'amount' => $amount,
            'expense_date' => now()->toDateString(),
            'status' => $status,
        ]);
    }

    $this->actingAs($admin)->get('/reports/profit-loss')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.expenses', '200.00')
            ->where('summary.gross_profit', '200.00')
            ->where('summary.net_profit', '0.00')
        );
});

test('gross margin is measured on revenue net of tax', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = pnlUser($company, 'admin', $branch);
    $stock = pnlStock($company, $branch);

    pnlSale($admin, $stock, 5);

    $this->actingAs($admin)->get('/reports/profit-loss')
        ->assertOk()
        ->assertInertia(function ($page) use ($stock) {
            $products = $page->toArray()['props']['byProduct'];

            $product = collect($products)->firstWhere('product_name', $stock['product']->name);

            // line_total is tax inclusive, so revenue for margin must exclude
            // tax. With no tax configured both equal 500 and 300.
            expect((float) $product['revenue'])->toBe(500.0)
                ->and((float) $product['cost'])->toBe(300.0)
                ->and((float) $product['profit'])->toBe(200.0)
                ->and((float) $product['margin'])->toBe(40.0);
        });
});

test('a branch scoped manager cannot widen their view with a branch_id filter', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $admin = pnlUser($company, 'admin', $ownBranch);
    $manager = pnlUser($company, 'manager', $ownBranch);

    pnlSale($admin, pnlStock($company, $ownBranch), 5);
    pnlSale($admin, pnlStock($company, $otherBranch), 3);

    $this->actingAs($manager)->get('/reports/profit-loss')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.orders', 1));

    $this->actingAs($manager)->get('/reports/profit-loss?branch_id='.$otherBranch->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.orders', 1)
            ->where('filters.branch_id', $ownBranch->id)
        );
});

test('a report never returns another company figures', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = pnlUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $otherAdmin = pnlUser($otherCompany, 'admin', Branch::factory()->create(['company_id' => $otherCompany->id]));

    pnlSale($admin, pnlStock($company, Branch::factory()->create(['company_id' => $company->id])), 5);
    pnlSale($otherAdmin, pnlStock($otherCompany, Branch::factory()->create(['company_id' => $otherCompany->id])), 9);

    $this->actingAs($admin)->get('/reports/profit-loss')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.orders', 1)->where('summary.net_revenue', '500.00'));
});

test('the statement requires the profit loss permission', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = pnlUser($company, 'admin', $branch);

    $viewer = User::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $viewerRole = Role::factory()->create(['company_id' => $company->id, 'slug' => 'viewer']);
    $viewer->roles()->attach($viewerRole, ['company_id' => $company->id]);
    foreach (['pos.view', 'pos.view_sales'] as $slug) {
        $viewerRole->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'sales']),
        );
    }

    $this->actingAs($viewer)->get('/reports/profit-loss')->assertForbidden();
    $this->actingAs($admin)->get('/reports/profit-loss')->assertOk();
});

test('an inverted date range is rejected', function () {
    $company = Company::factory()->create();
    $admin = pnlUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    $this->actingAs($admin)
        ->from('/reports/profit-loss')
        ->get('/reports/profit-loss?from=2026-05-10&to=2026-05-01')
        ->assertSessionHasErrors('to');
});
