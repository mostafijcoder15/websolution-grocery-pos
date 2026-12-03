<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Permission;
use App\Models\PriceChangeHistory;
use App\Models\Product;
use App\Models\ProductPrice;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Support\Facades\DB;

function pricingAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function pricingProduct(Company $company): Product
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);

    return Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);
}

test('company administrators can create a retail price with history and catalog sync', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $product = pricingProduct($company);

    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '450.5000',
        'effective_from' => today()->toDateString(),
        'status' => 'approved',
        'change_reason' => 'Opening price',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $price = ProductPrice::first();
    expect($price->product_id)->toBe($product->id)
        ->and($price->price_type)->toBe('retail')
        ->and($price->branch_id)->toBeNull()
        ->and($price->approved_by)->toBe($admin->id);

    // Approved retail price syncs the product catalog column.
    expect($product->refresh()->price)->toBe('450.50');

    // History recorded old 0 → new price.
    $history = PriceChangeHistory::first();
    expect($history->product_id)->toBe($product->id)
        ->and($history->price_type)->toBe('retail')
        ->and($history->change_reason)->toBe('Opening price');

    $this->actingAs($admin)->get(route('product-prices.show', $price))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('product-prices/show')->where('price.id', $price->id));
});

test('branch pricing requires a same-company branch and retail rejects branch scope', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $product = pricingProduct($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $foreignBranch = Branch::factory()->create();

    // Missing branch → rejected.
    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'branch',
        'price' => '100',
    ])->assertSessionHasErrors(['branch_id']);

    // Foreign branch → rejected.
    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'branch',
        'branch_id' => $foreignBranch->id,
        'price' => '100',
    ])->assertSessionHasErrors(['branch_id']);

    // Retail with a branch → rejected.
    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'branch_id' => $branch->id,
        'price' => '100',
    ])->assertSessionHasErrors(['branch_id']);

    // Valid branch price → accepted and does not touch catalog columns.
    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'branch',
        'branch_id' => $branch->id,
        'price' => '480',
        'status' => 'approved',
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(ProductPrice::where('branch_id', $branch->id)->exists())->toBeTrue();
});

test('pricing validation rejects bad prices, dates and foreign products', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $product = pricingProduct($company);
    $foreignProduct = pricingProduct(Company::factory()->create());

    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $foreignProduct->id,
        'price_type' => 'retail',
        'price' => '100',
    ])->assertSessionHasErrors(['product_id']);

    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '-5',
        'effective_from' => today()->toDateString(),
        'effective_to' => today()->subDay()->toDateString(),
    ])->assertSessionHasErrors(['price', 'effective_to']);
});

test('overlapping effective dates are rejected but rejected rows are ignored', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $product = pricingProduct($company);

    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '100',
        'effective_from' => '2026-01-01',
        'effective_to' => '2026-06-30',
        'status' => 'approved',
    ])->assertSessionHasNoErrors();

    // Overlap → rejected.
    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '120',
        'effective_from' => '2026-06-01',
        'effective_to' => '2026-12-31',
    ])->assertSessionHasErrors(['effective_from']);

    // Adjacent, non-overlapping → accepted.
    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '120',
        'effective_from' => '2026-07-01',
        'effective_to' => '2026-12-31',
        'status' => 'approved',
    ])->assertSessionHasNoErrors();

    // A rejected row never blocks new entries.
    $rejected = ProductPrice::where('price', '120')->first();
    $this->actingAs($admin)->patch(route('product-prices.reject', $rejected), ['change_reason' => 'Typo'])->assertSessionHasNoErrors();

    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '130',
        'effective_from' => '2026-08-01',
        'effective_to' => '2026-09-30',
    ])->assertSessionHasNoErrors();
});

test('rejecting a price keeps the catalog consistent and future prices activate on write', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $product = pricingProduct($company);

    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '100',
        'effective_from' => today()->subDays(10)->toDateString(),
        'effective_to' => today()->addDays(10)->toDateString(),
        'status' => 'approved',
    ])->assertSessionHasNoErrors();
    expect($product->refresh()->price)->toBe('100.00');

    // Future approved price does not touch the catalog until effective.
    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '150',
        'effective_from' => today()->addDays(11)->toDateString(),
        'status' => 'approved',
    ])->assertSessionHasNoErrors();
    expect($product->refresh()->price)->toBe('100.00');

    // Once the future window arrives, a write derives the catalog from it.
    $future = ProductPrice::where('price', '150.0000')->first();
    Carbon\Carbon::setTestNow(today()->addDays(15));
    try {
        $this->actingAs($admin)->patch(route('product-prices.update', $future), [
            'change_reason' => 'Window arrived',
        ])->assertSessionHasNoErrors();
        expect($product->refresh()->price)->toBe('150.00');

        // Rejecting it keeps the last derived value (no older applicable row).
        $this->actingAs($admin)->patch(route('product-prices.reject', $future))->assertSessionHasNoErrors();
        expect($product->refresh()->price)->toBe('150.00');
    } finally {
        Carbon\Carbon::setTestNow();
    }
});

test('updating a price without status or branch keeps existing values', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $product = pricingProduct($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'branch',
        'branch_id' => $branch->id,
        'price' => '480',
        'effective_from' => today()->toDateString(),
        'status' => 'approved',
    ])->assertSessionHasNoErrors();

    $price = ProductPrice::first();

    // Cost-only update: status must not be nulled, branch must not be required again.
    $this->actingAs($admin)->patch(route('product-prices.update', $price), [
        'price' => '490',
        'change_reason' => 'Cost revision',
    ])->assertSessionHasNoErrors();

    $price->refresh();
    expect($price->status)->toBe('approved')
        ->and($price->branch_id)->toBe($branch->id)
        ->and($price->price)->toBe('490.00');
});

test('approving an overlapping pending price is blocked', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $product = pricingProduct($company);

    ProductPrice::factory()->create([
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '100',
        'effective_from' => '2026-01-01',
        'effective_to' => '2026-06-30',
        'status' => 'approved',
    ]);
    $pending = ProductPrice::factory()->pending()->create([
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '120',
        'effective_from' => '2026-05-01',
        'effective_to' => '2026-12-31',
    ]);

    $this->actingAs($admin)->patch(route('product-prices.approve', $pending))->assertSessionHasErrors(['effective_from']);
    expect($pending->refresh()->status)->toBe('pending_approval');
});

test('pending prices can be approved or rejected and approved rows cannot be deleted', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $product = pricingProduct($company);

    $this->actingAs($admin)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'wholesale',
        'price' => '400',
        'status' => 'pending_approval',
    ])->assertSessionHasNoErrors();

    $price = ProductPrice::first();

    $this->actingAs($admin)->patch(route('product-prices.approve', $price))->assertSessionHasNoErrors();
    expect($price->refresh()->status)->toBe('approved')
        ->and($product->refresh()->wholesale_price)->toBe('400.00');

    // Approved rows are protected from deletion.
    $this->actingAs($admin)->delete(route('product-prices.destroy', $price))->assertSessionHasErrors('price');
    expect($price->fresh())->not->toBeNull();

    // Price updates record history.
    $this->actingAs($admin)->patch(route('product-prices.update', $price), [
        'price' => '420',
        'change_reason' => 'Supplier hike',
    ])->assertSessionHasNoErrors();
    expect(PriceChangeHistory::where('new_price', '420.0000')->exists())->toBeTrue();
});

test('pricing listing is company scoped and supports search and filters', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $product = pricingProduct($company);
    $other = pricingProduct($company);
    $other->update(['name' => 'Sugar Premium']);

    ProductPrice::factory()->create(['product_id' => $product->id, 'price_type' => 'retail', 'status' => 'approved']);
    ProductPrice::factory()->pending()->create(['product_id' => $other->id, 'price_type' => 'wholesale']);
    ProductPrice::factory()->create(); // foreign company row

    $this->actingAs($admin)->get(route('product-prices.index', ['search' => substr($product->name, 0, 4)]))
        ->assertInertia(fn ($page) => $page->where('prices.total', 1)->where('summary.total', 2));
    $this->actingAs($admin)->get(route('product-prices.index', ['status' => 'pending_approval']))
        ->assertInertia(fn ($page) => $page->where('prices.total', 1));
    $this->actingAs($admin)->get(route('product-prices.index', ['price_type' => 'wholesale']))
        ->assertInertia(fn ($page) => $page->where('prices.total', 1));
});

test('company users cannot access another company price', function () {
    $company = Company::factory()->create();
    $admin = pricingAdmin($company);
    $price = ProductPrice::factory()->create();

    $this->actingAs($admin)->get(route('product-prices.show', $price))->assertForbidden();
    $this->actingAs($admin)->patch(route('product-prices.update', $price), ['price' => '999'])->assertForbidden();
    $this->actingAs($admin)->patch(route('product-prices.approve', $price))->assertForbidden();
    $this->actingAs($admin)->delete(route('product-prices.destroy', $price))->assertForbidden();
});

test('users without pricing permission are blocked by route middleware', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('product-prices.index'))->assertForbidden();
    $this->actingAs($user)->post(route('product-prices.store'), ['product_id' => 1, 'price_type' => 'retail', 'price' => '10'])->assertForbidden();
});

test('a user without approve permission cannot create or set an approved price', function () {
    $company = Company::factory()->create();
    $product = pricingProduct($company);
    $editor = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'price-editor']);
    $editor->roles()->attach($role, ['company_id' => $company->id]);
    $permission = Permission::query()->firstOrCreate(['slug' => 'product_prices.create'], ['name' => 'Create Product Prices', 'group' => 'product_prices']);
    DB::table('role_permissions')->insert(['role_id' => $role->id, 'permission_id' => $permission->id]);

    $this->actingAs($editor)->post(route('product-prices.store'), [
        'product_id' => $product->id,
        'price_type' => 'retail',
        'price' => '450.0000',
        'effective_from' => today()->toDateString(),
        'status' => 'approved',
    ])->assertSessionHasErrors('status');

    expect(ProductPrice::count())->toBe(0);
});
