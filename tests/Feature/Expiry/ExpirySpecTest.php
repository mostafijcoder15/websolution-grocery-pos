<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\ExpiryStatus;

function expirySpecAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function expirySpecDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $brand = Brand::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'brand_id' => $brand->id, 'unit_id' => $unit->id]);

    return compact('branch', 'warehouse', 'product', 'category', 'brand');
}

function makeSpecBatch(Company $company, array $deps, array $overrides = []): Batch
{
    return Batch::query()->create(array_merge([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'batch_no' => 'X-'.strtoupper(substr(md5((string) random_int(1, 999999)), 0, 8)),
        'expiry_date' => today()->addDays(10)->toDateString(),
        'received_qty' => '50',
        'remaining_qty' => '40',
        'unit_cost' => '120',
        'qc_status' => 'pending',
        'status' => 'active',
    ], $overrides));
}

test('status taxonomy classifies every boundary', function () {
    expect(ExpiryStatus::classify(today()->subDays(5)->toDateString()))->toBe(['key' => 'expired', 'days' => -5]);
    expect(ExpiryStatus::classify(today()->toDateString()))->toBe(['key' => 'today', 'days' => 0]);
    expect(ExpiryStatus::classify(today()->addDays(1)->toDateString())['key'])->toBe('critical');
    expect(ExpiryStatus::classify(today()->addDays(3)->toDateString())['key'])->toBe('critical');
    expect(ExpiryStatus::classify(today()->addDays(4)->toDateString())['key'])->toBe('soon');
    expect(ExpiryStatus::classify(today()->addDays(30)->toDateString())['key'])->toBe('soon');
    expect(ExpiryStatus::classify(today()->addDays(31)->toDateString())['key'])->toBe('upcoming');
    expect(ExpiryStatus::remainingText(-5))->toBe('Expired 5 days ago');
    expect(ExpiryStatus::remainingText(0))->toBe('Expires today');
    expect(ExpiryStatus::remainingText(12))->toBe('12 days remaining');
});

test('status filter isolates each bucket with backend days', function () {
    $company = Company::factory()->create();
    $admin = expirySpecAdmin($company);
    $deps = expirySpecDeps($company);

    makeSpecBatch($company, $deps, ['batch_no' => 'XS-OLD', 'expiry_date' => today()->subDays(2)->toDateString()]);
    makeSpecBatch($company, $deps, ['batch_no' => 'XS-TODAY', 'expiry_date' => today()->toDateString()]);
    makeSpecBatch($company, $deps, ['batch_no' => 'XS-CRIT', 'expiry_date' => today()->addDays(2)->toDateString()]);
    makeSpecBatch($company, $deps, ['batch_no' => 'XS-SOON', 'expiry_date' => today()->addDays(10)->toDateString()]);
    makeSpecBatch($company, $deps, ['batch_no' => 'XS-LATE', 'expiry_date' => today()->addDays(90)->toDateString()]);

    foreach (['expired' => 'XS-OLD', 'today' => 'XS-TODAY', 'critical' => 'XS-CRIT', 'soon' => 'XS-SOON', 'upcoming' => 'XS-LATE'] as $status => $batchNo) {
        $this->actingAs($admin)->get(route('inventory.expiry.index', ['status' => $status]))
            ->assertInertia(fn ($page) => $page
                ->where('batches.total', 1)
                ->where('batches.data.0.batch_no', $batchNo)
                ->where('batches.data.0.status', $status));
    }

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['status' => 'expired']))
        ->assertInertia(fn ($page) => $page->where('batches.data.0.remaining_text', 'Expired 2 days ago'));
});

test('summary honors filters and values expired stock', function () {
    $company = Company::factory()->create();
    $admin = expirySpecAdmin($company);
    $deps = expirySpecDeps($company);

    makeSpecBatch($company, $deps, ['batch_no' => 'XV-OLD', 'expiry_date' => today()->subDays(1)->toDateString(), 'remaining_qty' => '5', 'unit_cost' => '100']);
    makeSpecBatch($company, $deps, ['batch_no' => 'XV-SOON', 'expiry_date' => today()->addDays(9)->toDateString(), 'remaining_qty' => '8', 'unit_cost' => '50']);

    $otherWarehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);
    makeSpecBatch($company, array_merge($deps, ['warehouse' => $otherWarehouse]), ['batch_no' => 'XV-OTHER', 'expiry_date' => today()->subDays(1)->toDateString(), 'remaining_qty' => '30']);

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['warehouse' => $deps['warehouse']->id, 'status' => 'all']))
        ->assertInertia(fn ($page) => $page
            ->where('batches.total', 2)
            ->where('summary.expired', 1)
            ->where('summary.expired_qty', '5.000')
            ->where('summary.expired_value', '500.00')
            ->where('summary.soon', 1));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['status' => 'all']))
        ->assertInertia(fn ($page) => $page
            ->where('summary.expired', 2)
            ->where('batches.total', 3));
});

test('category, brand, branch and barcode filters work', function () {
    $company = Company::factory()->create();
    $admin = expirySpecAdmin($company);
    $deps = expirySpecDeps($company);

    $batch = makeSpecBatch($company, $deps, ['batch_no' => 'XF-1']);
    ProductBarcode::query()->create(['product_id' => $deps['product']->id, 'code' => '6291041500213', 'type' => 'primary', 'is_primary' => true, 'is_active' => true]);

    $otherCategory = Category::factory()->create(['company_id' => $company->id]);
    $otherProduct = Product::factory()->create(['company_id' => $company->id, 'category_id' => $otherCategory->id, 'brand_id' => $deps['brand']->id, 'unit_id' => Unit::factory()->create(['company_id' => $company->id])->id]);
    makeSpecBatch($company, array_merge($deps, ['product' => $otherProduct]), ['batch_no' => 'XF-2']);

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['status' => 'all', 'search' => '6291041500213']))
        ->assertInertia(fn ($page) => $page
            ->where('batches.total', 1)
            ->where('batches.data.0.batch_no', 'XF-1'));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['status' => 'all', 'category' => $deps['category']->id]))
        ->assertInertia(fn ($page) => $page->where('batches.total', 1));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['status' => 'all', 'brand' => $deps['brand']->id]))
        ->assertInertia(fn ($page) => $page->where('batches.total', 2));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['status' => 'all', 'branch' => $deps['branch']->id]))
        ->assertInertia(fn ($page) => $page->where('batches.total', 2));

    $this->actingAs($admin)->get(route('inventory.expiry.index', [
        'status' => 'all', 'expiry_from' => today()->toDateString(), 'expiry_to' => today()->addDays(30)->toDateString(),
    ]))->assertInertia(fn ($page) => $page->where('batches.total', 2));

    expect($batch->refresh())->not->toBeNull();
});

test('same batch number across warehouses stays separate', function () {
    $company = Company::factory()->create();
    $admin = expirySpecAdmin($company);
    $deps = expirySpecDeps($company);

    $warehouseB = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);
    makeSpecBatch($company, $deps, ['batch_no' => 'SHARED', 'expiry_date' => today()->addDays(5)->toDateString(), 'remaining_qty' => '20']);
    makeSpecBatch($company, array_merge($deps, ['warehouse' => $warehouseB]), ['batch_no' => 'SHARED', 'expiry_date' => today()->addDays(50)->toDateString(), 'remaining_qty' => '50']);

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['status' => 'all', 'search' => 'SHARED']))
        ->assertInertia(fn ($page) => $page->where('batches.total', 2));

    $this->actingAs($admin)->get(route('inventory.expiry.index', ['warehouse' => $deps['warehouse']->id, 'status' => 'all']))
        ->assertInertia(fn ($page) => $page
            ->where('batches.total', 1)
            ->where('batches.data.0.remaining_qty', '20.000'));
});

test('export respects filters and isolation with permission', function () {
    $company = Company::factory()->create();
    $admin = expirySpecAdmin($company);
    $deps = expirySpecDeps($company);

    makeSpecBatch($company, $deps, ['batch_no' => 'XE-OLD', 'expiry_date' => today()->subDays(3)->toDateString()]);
    makeSpecBatch($company, $deps, ['batch_no' => 'XE-SOON', 'expiry_date' => today()->addDays(9)->toDateString()]);

    $other = Company::factory()->create();
    makeSpecBatch($other, expirySpecDeps($other), ['batch_no' => 'XE-FOREIGN', 'expiry_date' => today()->subDays(3)->toDateString()]);

    $response = $this->actingAs($admin)->get(route('inventory.expiry.export', ['status' => 'expired']));
    $response->assertOk()->assertHeader('content-type', 'text/csv; charset=UTF-8');
    $body = $response->streamedContent();
    expect($body)->toContain('XE-OLD')->not->toContain('XE-SOON')->not->toContain('XE-FOREIGN');

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.expiry.export'))->assertForbidden();
    $this->actingAs($user)->get(route('inventory.expiry.index'))->assertForbidden();
});
