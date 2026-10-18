<?php

use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\DeadStockReport;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function deadStockSpecAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function deadStockSpecDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $brand = Brand::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'brand_id' => $brand->id, 'unit_id' => $unit->id]);

    return compact('branch', 'warehouse', 'product', 'category', 'brand');
}

function makeSpecLevel(Company $company, array $deps, array $overrides = []): StockLevel
{
    return StockLevel::query()->create(array_merge([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'quantity' => '25',
        'reserved_quantity' => '0',
        'avg_cost' => '80',
    ], $overrides));
}

test('stock without sales history is never sold, not backdated', function () {
    $company = Company::factory()->create();
    $admin = deadStockSpecAdmin($company);
    $deps = deadStockSpecDeps($company);

    // Old receipt, zero sales: must not inherit the receipt date.
    makeSpecLevel($company, $deps, ['last_received_at' => now()->subDays(200)]);

    $this->actingAs($admin)->post(route('inventory.dead-stock.generate'), ['slow_days' => 30, 'obsolete_days' => 90])
        ->assertSessionHasNoErrors();

    $report = DeadStockReport::first();
    expect($report->status)->toBe('never_sold')
        ->and($report->last_sold_date)->toBeNull()
        ->and($report->days_since_sale)->toBeNull();

    $this->actingAs($admin)->get(route('inventory.dead-stock.index', ['status' => 'never_sold']))
        ->assertInertia(fn ($page) => $page
            ->where('reports.total', 1)
            ->where('summary.never_sold', 1));
});

test('zero stock never qualifies even when ancient', function () {
    $company = Company::factory()->create();
    $admin = deadStockSpecAdmin($company);
    $deps = deadStockSpecDeps($company);

    makeSpecLevel($company, $deps, ['quantity' => '0', 'last_sold_at' => now()->subDays(400)]);

    $this->actingAs($admin)->post(route('inventory.dead-stock.generate'), ['slow_days' => 30, 'obsolete_days' => 90])
        ->assertSessionHasNoErrors();

    expect(DeadStockReport::count())->toBe(0);

    $this->actingAs($admin)->get(route('inventory.dead-stock.index'))
        ->assertInertia(fn ($page) => $page
            ->where('reports.total', 0)
            ->where('summary.open', 0));
});

test('warehouse positions classify independently with scoped summary', function () {
    $company = Company::factory()->create();
    $admin = deadStockSpecAdmin($company);
    $deps = deadStockSpecDeps($company);

    $warehouseB = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);

    makeSpecLevel($company, $deps, ['last_sold_at' => now()->subDays(120)]);
    makeSpecLevel($company, array_merge($deps, ['warehouse' => $warehouseB]), ['last_sold_at' => now()->subDays(5)]);

    $this->actingAs($admin)->post(route('inventory.dead-stock.generate'), ['slow_days' => 30, 'obsolete_days' => 90])
        ->assertSessionHasNoErrors();

    // Only the stale warehouse qualifies; the fresh one stays out.
    expect(DeadStockReport::count())->toBe(1);

    $this->actingAs($admin)->get(route('inventory.dead-stock.index', ['warehouse' => $deps['warehouse']->id]))
        ->assertInertia(fn ($page) => $page
            ->where('reports.total', 1)
            ->where('summary.open', 1)
            ->where('summary.open_value', '2000.00'));

    $this->actingAs($admin)->get(route('inventory.dead-stock.index', ['warehouse' => $warehouseB->id]))
        ->assertInertia(fn ($page) => $page
            ->where('reports.total', 0)
            ->where('summary.open', 0));
});

test('category, brand, sorting and pagination filters work', function () {
    $company = Company::factory()->create();
    $admin = deadStockSpecAdmin($company);
    $deps = deadStockSpecDeps($company);

    makeSpecLevel($company, $deps, ['last_sold_at' => now()->subDays(200), 'quantity' => '10']);

    $otherCategory = Category::factory()->create(['company_id' => $company->id]);
    $otherProduct = Product::factory()->create([
        'company_id' => $company->id, 'category_id' => $otherCategory->id,
        'brand_id' => $deps['brand']->id, 'unit_id' => Unit::factory()->create(['company_id' => $company->id])->id,
    ]);
    makeSpecLevel($company, array_merge($deps, ['product' => $otherProduct]), ['last_sold_at' => now()->subDays(100), 'quantity' => '50']);

    $this->actingAs($admin)->post(route('inventory.dead-stock.generate'), ['slow_days' => 30, 'obsolete_days' => 90])
        ->assertSessionHasNoErrors();

    $this->actingAs($admin)->get(route('inventory.dead-stock.index', ['category' => $deps['category']->id]))
        ->assertInertia(fn ($page) => $page->where('reports.total', 1));

    $this->actingAs($admin)->get(route('inventory.dead-stock.index', ['brand' => $deps['brand']->id]))
        ->assertInertia(fn ($page) => $page->where('reports.total', 2));

    $this->actingAs($admin)->get(route('inventory.dead-stock.index', ['sort' => 'value_desc']))
        ->assertInertia(fn ($page) => $page->where('reports.data.0.current_stock', '50.000'));

    $this->actingAs($admin)->get(route('inventory.dead-stock.index', ['per_page' => 50]))
        ->assertInertia(fn ($page) => $page->where('reports.per_page', 50));
});

test('report details show live position with isolation', function () {
    $company = Company::factory()->create();
    $admin = deadStockSpecAdmin($company);
    $deps = deadStockSpecDeps($company);

    makeSpecLevel($company, $deps, ['last_sold_at' => now()->subDays(120)]);

    $this->actingAs($admin)->post(route('inventory.dead-stock.generate'), ['slow_days' => 30, 'obsolete_days' => 90])
        ->assertSessionHasNoErrors();

    $report = DeadStockReport::first();

    $this->actingAs($admin)->get(route('inventory.dead-stock.show', $report))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/dead-stock/show')
            ->where('report.id', $report->id)
            ->where('live.quantity', '25.000')
            ->where('canResolve', true));

    $other = Company::factory()->create();
    $otherAdmin = deadStockSpecAdmin($other);

    $this->actingAs($otherAdmin)->get(route('inventory.dead-stock.show', $report))->assertForbidden();
});

test('export respects filters and isolation with permission', function () {
    $company = Company::factory()->create();
    $admin = deadStockSpecAdmin($company);
    $deps = deadStockSpecDeps($company);

    makeSpecLevel($company, $deps, ['last_sold_at' => now()->subDays(120)]);

    $other = Company::factory()->create();
    $otherDeps = deadStockSpecDeps($other);
    makeSpecLevel($other, $otherDeps, ['last_sold_at' => now()->subDays(200)]);

    $this->actingAs($admin)->post(route('inventory.dead-stock.generate'), ['slow_days' => 30, 'obsolete_days' => 90])
        ->assertSessionHasNoErrors();
    $this->actingAs(deadStockSpecAdmin($other))->post(route('inventory.dead-stock.generate'), ['slow_days' => 30, 'obsolete_days' => 90])
        ->assertSessionHasNoErrors();

    $response = $this->actingAs($admin)->get(route('inventory.dead-stock.export', ['status' => 'obsolete']));
    $response->assertOk()->assertHeader('content-type', 'text/csv; charset=UTF-8');
    $body = $response->streamedContent();
    expect($body)->toContain($deps['product']->name)->not->toContain($otherDeps['product']->name);

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.dead-stock.export'))->assertForbidden();
});
