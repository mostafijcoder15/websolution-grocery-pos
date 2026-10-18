<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function expiryAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function expiryDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);

    return compact('branch', 'warehouse', 'product');
}

function makeExpiryBatch(Company $company, array $deps, array $overrides = []): Batch
{
    return Batch::query()->create(array_merge([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'batch_no' => 'E-'.strtoupper(substr(md5((string) random_int(1, 999999)), 0, 8)),
        'expiry_date' => today()->addDays(10)->toDateString(),
        'received_qty' => '50',
        'remaining_qty' => '40',
        'unit_cost' => '120',
        'qc_status' => 'pending',
        'status' => 'active',
    ], $overrides));
}

test('expiry dashboard is scoped with buckets and summary', function () {
    $company = Company::factory()->create();
    $admin = expiryAdmin($company);
    $deps = expiryDeps($company);
    makeExpiryBatch($company, $deps, ['batch_no' => 'EXP-PAST', 'expiry_date' => today()->subDays(2)->toDateString()]);
    makeExpiryBatch($company, $deps, ['batch_no' => 'EXP-WEEK', 'expiry_date' => today()->addDays(5)->toDateString()]);
    makeExpiryBatch($company, $deps, ['batch_no' => 'EXP-LATE', 'expiry_date' => today()->addDays(90)->toDateString()]);
    makeExpiryBatch($company, $deps, ['batch_no' => 'EXP-EMPTY', 'expiry_date' => today()->subDays(1)->toDateString(), 'remaining_qty' => '0']);

    $other = Company::factory()->create();
    makeExpiryBatch($other, expiryDeps($other), ['batch_no' => 'FOREIGN']);

    // Default bucket: at risk within 30 days (past + week).
    $this->actingAs($admin)->get(route('inventory.expiry.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/expiry/index')
            ->where('batches.total', 2)
            ->where('summary.expired', 1)
            ->where('summary.week', 1)
            ->where('summary.month', 2));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['bucket' => 'expired']))
        ->assertInertia(fn ($page) => $page->where('batches.total', 1));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['bucket' => 'week']))
        ->assertInertia(fn ($page) => $page->where('batches.total', 1));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['bucket' => 'days_60']))
        ->assertInertia(fn ($page) => $page->where('batches.total', 2));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['search' => 'EXP-PAST']))
        ->assertInertia(fn ($page) => $page->where('batches.total', 1));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['warehouse' => $deps['warehouse']->id, 'bucket' => 'days_60']))
        ->assertInertia(fn ($page) => $page->where('batches.total', 2));
});

test('users without batches permission are blocked from expiry', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.expiry.index'))->assertForbidden();
});
