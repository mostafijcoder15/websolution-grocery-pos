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

function alertAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function alertDeps(Company $company, array $productOverrides = []): array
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
    ], $productOverrides));

    return compact('branch', 'warehouse', 'product');
}

test('alerts unify out, low, expired, failed qc and expiring lines', function () {
    $company = Company::factory()->create();
    $admin = alertAdmin($company);

    $out = alertDeps($company);
    StockLevel::query()->create(['company_id' => $company->id, 'branch_id' => $out['branch']->id, 'warehouse_id' => $out['warehouse']->id, 'product_id' => $out['product']->id, 'quantity' => '0', 'avg_cost' => '10']);

    $low = alertDeps($company);
    StockLevel::query()->create(['company_id' => $company->id, 'branch_id' => $low['branch']->id, 'warehouse_id' => $low['warehouse']->id, 'product_id' => $low['product']->id, 'quantity' => '3', 'avg_cost' => '10']);

    $healthy = alertDeps($company);
    StockLevel::query()->create(['company_id' => $company->id, 'branch_id' => $healthy['branch']->id, 'warehouse_id' => $healthy['warehouse']->id, 'product_id' => $healthy['product']->id, 'quantity' => '50', 'avg_cost' => '10']);

    $expired = alertDeps($company);
    Batch::query()->create(['company_id' => $company->id, 'product_id' => $expired['product']->id, 'warehouse_id' => $expired['warehouse']->id, 'batch_no' => 'AL-EXP', 'expiry_date' => today()->subDays(1)->toDateString(), 'received_qty' => '10', 'remaining_qty' => '10']);

    $failed = alertDeps($company);
    Batch::query()->create(['company_id' => $company->id, 'product_id' => $failed['product']->id, 'warehouse_id' => $failed['warehouse']->id, 'batch_no' => 'AL-FAIL', 'expiry_date' => today()->addDays(90)->toDateString(), 'received_qty' => '10', 'remaining_qty' => '8', 'qc_status' => 'failed']);

    $expiring = alertDeps($company);
    Batch::query()->create(['company_id' => $company->id, 'product_id' => $expiring['product']->id, 'warehouse_id' => $expiring['warehouse']->id, 'batch_no' => 'AL-SOON', 'expiry_date' => today()->addDays(10)->toDateString(), 'received_qty' => '10', 'remaining_qty' => '6']);

    $other = Company::factory()->create();
    $foreign = alertDeps($other);
    StockLevel::query()->create(['company_id' => $other->id, 'branch_id' => $foreign['branch']->id, 'warehouse_id' => $foreign['warehouse']->id, 'product_id' => $foreign['product']->id, 'quantity' => '0', 'avg_cost' => '10']);

    $this->actingAs($admin)->get(route('inventory.alerts.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/alerts/index')
            ->where('alerts.total', 5)
            ->where('summary.total', 5)
            ->where('summary.out_of_stock', 1)
            ->where('summary.low_stock', 1)
            ->where('summary.expired', 1)
            ->where('summary.failed_qc', 1)
            ->where('summary.expiring_soon', 1));

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['type' => 'out_of_stock']))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 1));

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['search' => 'AL-FAIL']))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 1));

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['warehouse' => $out['warehouse']->id]))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 1));
});

test('users without stock permission are blocked from alerts', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.alerts.index'))->assertForbidden();
});
