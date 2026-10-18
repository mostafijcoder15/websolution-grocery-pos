<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\DeadStockReport;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function deadStockAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function deadStockDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);

    return compact('branch', 'warehouse', 'product');
}

function makeLevel(Company $company, array $deps, array $overrides = []): StockLevel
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

test('generate snapshots classify slow, obsolete and expired lines', function () {
    $company = Company::factory()->create();
    $admin = deadStockAdmin($company);
    $deps = deadStockDeps($company);

    makeLevel($company, $deps, ['last_sold_at' => now()->subDays(10)]);
    $stale = deadStockDeps($company);
    makeLevel($company, $stale, ['last_sold_at' => now()->subDays(100)]);
    $fresh = deadStockDeps($company);
    makeLevel($company, $fresh, ['last_sold_at' => now()->subDays(2)]);

    $expiredDeps = deadStockDeps($company);
    $batch = Batch::query()->create([
        'company_id' => $company->id,
        'product_id' => $expiredDeps['product']->id,
        'warehouse_id' => $expiredDeps['warehouse']->id,
        'batch_no' => 'DEAD-EXP',
        'expiry_date' => today()->subDays(5)->toDateString(),
        'received_qty' => '10',
        'remaining_qty' => '10',
    ]);
    makeLevel($company, $expiredDeps, ['batch_id' => $batch->id, 'last_sold_at' => now()->subDays(2)]);

    $this->actingAs($admin)->post(route('inventory.dead-stock.generate'), ['slow_days' => 7, 'obsolete_days' => 30])
        ->assertRedirect()->assertSessionHasNoErrors();

    expect(DeadStockReport::where('status', 'slow_moving')->count())->toBe(1)
        ->and(DeadStockReport::where('status', 'obsolete')->count())->toBe(1)
        ->and(DeadStockReport::where('status', 'expired')->count())->toBe(1);

    // Re-running today refreshes instead of duplicating.
    $this->actingAs($admin)->post(route('inventory.dead-stock.generate'), ['slow_days' => 7, 'obsolete_days' => 30])
        ->assertSessionHasNoErrors();
    expect(DeadStockReport::count())->toBe(3);

    $this->actingAs($admin)->get(route('inventory.dead-stock.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/dead-stock/index')
            ->where('reports.total', 3)
            ->where('summary.open', 3));

    $this->actingAs($admin)->get(route('inventory.dead-stock.index', ['status' => 'expired']))
        ->assertInertia(fn ($page) => $page->where('reports.total', 1));
});

test('resolve records clearance action and scoping is enforced', function () {
    $company = Company::factory()->create();
    $admin = deadStockAdmin($company);
    $deps = deadStockDeps($company);
    makeLevel($company, $deps, ['last_sold_at' => now()->subDays(60)]);

    $this->actingAs($admin)->post(route('inventory.dead-stock.generate'), ['slow_days' => 7, 'obsolete_days' => 30])
        ->assertSessionHasNoErrors();

    $report = DeadStockReport::first();

    $this->actingAs($admin)->patch(route('inventory.dead-stock.resolve', $report), ['action_taken' => '20% clearance sale'])
        ->assertSessionHasNoErrors();
    expect($report->refresh()->action_taken)->toBe('20% clearance sale')
        ->and($report->refresh()->resolved_by)->toBe($admin->id);

    $this->actingAs($admin)->patch(route('inventory.dead-stock.resolve', $report), ['action_taken' => ''])
        ->assertSessionHasErrors('action_taken');

    $outsider = Company::factory()->create();
    $outsiderAdmin = deadStockAdmin($outsider);
    $this->actingAs($outsiderAdmin)->patch(route('inventory.dead-stock.resolve', $report), ['action_taken' => 'x'])->assertForbidden();

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);
    $this->actingAs($user)->get(route('inventory.dead-stock.index'))->assertForbidden();
    $this->actingAs($user)->post(route('inventory.dead-stock.generate'), ['slow_days' => 7, 'obsolete_days' => 30])->assertForbidden();
});
