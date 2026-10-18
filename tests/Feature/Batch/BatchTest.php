<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function batchAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function batchDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);

    return compact('branch', 'warehouse', 'product', 'unit', 'supplier');
}

function makeBatch(Company $company, array $deps, array $overrides = []): Batch
{
    return Batch::query()->create(array_merge([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
        'batch_no' => 'B-'.strtoupper(substr(md5((string) random_int(1, 999999)), 0, 8)),
        'manufacturing_date' => today()->subDays(10)->toDateString(),
        'expiry_date' => today()->addDays(60)->toDateString(),
        'received_qty' => '50',
        'remaining_qty' => '40',
        'unit_cost' => '120',
        'qc_status' => 'pending',
        'status' => 'active',
    ], $overrides));
}

test('batches list is scoped with filters and summary', function () {
    $company = Company::factory()->create();
    $admin = batchAdmin($company);
    $deps = batchDeps($company);
    makeBatch($company, $deps, ['batch_no' => 'FEFO-001', 'expiry_date' => today()->addDays(10)->toDateString()]);
    makeBatch($company, $deps, ['batch_no' => 'FEFO-002', 'expiry_date' => today()->addDays(90)->toDateString(), 'qc_status' => 'failed']);

    $other = Company::factory()->create();
    makeBatch($other, batchDeps($other), ['batch_no' => 'FOREIGN-001']);

    $this->actingAs($admin)->get(route('inventory.batches.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/batches/index')
            ->where('batches.total', 2)
            ->where('summary.total', 2)
            ->where('summary.expiring', 1)
            ->where('summary.failed_qc', 1));

    $this->actingAs($admin)->get(route('inventory.batches.index', ['qc' => 'failed']))
        ->assertInertia(fn ($page) => $page->where('batches.total', 1));

    $this->actingAs($admin)->get(route('inventory.batches.index', ['expiry' => 'expiring_30']))
        ->assertInertia(fn ($page) => $page->where('batches.total', 1));

    $this->actingAs($admin)->get(route('inventory.batches.index', ['search' => 'FEFO-002']))
        ->assertInertia(fn ($page) => $page->where('batches.total', 1));
});

test('batch detail shows movements and edit updates traceability only', function () {
    $company = Company::factory()->create();
    $admin = batchAdmin($company);
    $deps = batchDeps($company);
    $batch = makeBatch($company, $deps);

    $this->actingAs($admin)->get(route('inventory.batches.show', $batch))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/batches/show')
            ->where('batch.id', $batch->id)
            ->has('movements'));

    $this->actingAs($admin)->patch(route('inventory.batches.update', $batch), [
        'storage_location' => 'Aisle A · Rack 3',
        'manufacturing_date' => today()->subDays(9)->toDateString(),
        'expiry_date' => today()->addDays(70)->toDateString(),
        'best_before_date' => today()->addDays(60)->toDateString(),
        'supplier_id' => $deps['supplier']->id,
    ])->assertSessionHasNoErrors();

    expect($batch->refresh()->storage_location)->toBe('Aisle A · Rack 3');

    $this->actingAs($admin)->patch(route('inventory.batches.update', $batch), [
        'expiry_date' => today()->subDays(20)->toDateString(),
        'manufacturing_date' => today()->subDays(10)->toDateString(),
    ])->assertSessionHasErrors('expiry_date');
});

test('batch qc and status transitions are guarded', function () {
    $company = Company::factory()->create();
    $admin = batchAdmin($company);
    $deps = batchDeps($company);
    $batch = makeBatch($company, $deps);

    $this->actingAs($admin)->patch(route('inventory.batches.qc', $batch), ['qc_status' => 'passed'])
        ->assertSessionHasNoErrors();
    expect($batch->refresh()->qc_status)->toBe('passed');
    expect($batch->refresh()->qc_checked_by)->toBe($admin->id);

    $this->actingAs($admin)->patch(route('inventory.batches.status', $batch), ['status' => 'written_off'])
        ->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('inventory.batches.status', $batch), ['status' => 'active'])
        ->assertStatus(302)
        ->assertSessionHasErrors('status');

    $empty = makeBatch($company, $deps, ['remaining_qty' => '0', 'status' => 'exhausted']);
    $this->actingAs($admin)->patch(route('inventory.batches.status', $empty), ['status' => 'active'])
        ->assertSessionHasErrors('status');
});

test('cross company batches are hidden and unauthorized users blocked', function () {
    $company = Company::factory()->create();
    $admin = batchAdmin($company);
    $deps = batchDeps($company);
    $batch = makeBatch($company, $deps);

    $outsider = Company::factory()->create();
    $outsiderAdmin = batchAdmin($outsider);

    $this->actingAs($outsiderAdmin)->get(route('inventory.batches.show', $batch))->assertForbidden();
    $this->actingAs($outsiderAdmin)->patch(route('inventory.batches.update', $batch), ['storage_location' => 'X'])->assertForbidden();

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.batches.index'))->assertForbidden();
    $this->actingAs($user)->patch(route('inventory.batches.update', $batch), ['storage_location' => 'X'])->assertForbidden();
});
