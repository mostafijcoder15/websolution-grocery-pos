<?php

use App\Models\Branch;
use App\Models\Company;
use App\Models\Discount;
use App\Models\DiscountApplicable;
use App\Models\Product;
use App\Models\Role;
use App\Models\User;

function discountAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

/** @return array<string, mixed> */
function discountPayload(array $overrides = []): array
{
    return [
        'name' => 'Flash Sale',
        'description' => 'Weekend flash sale',
        'discount_type' => 'percentage',
        'discount_value' => '15',
        'applicable_on' => 'all',
        'min_purchase_amount' => null,
        'max_discount_amount' => null,
        'valid_from' => now()->toDateString(),
        'valid_until' => now()->addDays(10)->toDateString(),
        'max_usage_count' => null,
        'is_active' => true,
        ...$overrides,
    ];
}

test('company administrators can create a discount', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);

    $this->actingAs($admin)->get(route('discounts.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('discounts/create')
            ->where('companyId', $company->id)
            ->where('companyName', $company->name));

    $response = $this->actingAs($admin)->post(route('discounts.store'), discountPayload([
        'name' => '  Flash Sale  ',
        'min_purchase_amount' => '250.50',
        'max_usage_count' => 100,
    ]))->assertSessionHasNoErrors();

    $discount = Discount::first();

    $response->assertRedirect(route('discounts.show', $discount));

    expect($discount->name)->toBe('Flash Sale')
        ->and($discount->company_id)->toBe($company->id)
        ->and($discount->discount_type)->toBe('percentage')
        ->and($discount->discount_value)->toBe('15.00')
        ->and($discount->applicable_on)->toBe('all')
        ->and($discount->min_purchase_amount)->toBe('250.50')
        ->and($discount->max_usage_count)->toBe(100)
        ->and($discount->usage_count)->toBe(0)
        ->and($discount->is_active)->toBeTrue();

    $this->actingAs($admin)->get(route('discounts.show', $discount))->assertOk();
});

test('discount names are unique per company and the type and window are validated', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);

    Discount::factory()->create(['company_id' => $company->id, 'name' => 'Fresh Deal']);

    foreach (['Fresh Deal', 'fresh deal', '  FRESH DEAL  '] as $name) {
        $this->actingAs($admin)->post(route('discounts.store'), discountPayload(['name' => $name]))
            ->assertSessionHasErrors('name');
    }

    $this->actingAs($admin)->post(route('discounts.store'), discountPayload([
        'discount_type' => 'not_a_type',
    ]))->assertSessionHasErrors('discount_type');

    $this->actingAs($admin)->post(route('discounts.store'), discountPayload([
        'applicable_on' => 'suppliers',
    ]))->assertSessionHasErrors('applicable_on');

    $this->actingAs($admin)->post(route('discounts.store'), discountPayload([
        'valid_from' => now()->addDays(30)->toDateString(),
        'valid_until' => now()->toDateString(),
    ]))->assertSessionHasErrors('valid_until');

    $this->actingAs($admin)->post(route('discounts.store'), discountPayload([
        'discount_value' => '150',
    ]))->assertSessionHasErrors('discount_value');
});

test('cross-company discount access is rejected', function () {
    $company = Company::factory()->create();
    $foreignCompany = Company::factory()->create();
    $foreignDiscount = Discount::factory()->create(['company_id' => $foreignCompany->id]);
    $admin = discountAdmin($company);

    $this->actingAs($admin)->get(route('discounts.show', $foreignDiscount))->assertForbidden();
    $this->actingAs($admin)->get(route('discounts.edit', $foreignDiscount))->assertForbidden();
    $this->actingAs($admin)->patch(route('discounts.update', $foreignDiscount), discountPayload())->assertForbidden();
    $this->actingAs($admin)->patch(route('discounts.status', $foreignDiscount))->assertForbidden();
    $this->actingAs($admin)->delete(route('discounts.destroy', $foreignDiscount))->assertForbidden();

    expect($foreignDiscount->fresh()->name)->not->toBe('Flash Sale');
});

test('discount edit form receives every field needed to save', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $discount = Discount::factory()->create([
        'company_id' => $company->id,
        'name' => 'Winter Deal',
        'min_purchase_amount' => '100.00',
        'max_usage_count' => 25,
        'valid_from' => now()->toDateString(),
        'valid_until' => now()->addDays(5)->toDateString(),
    ]);

    $response = $this->actingAs($admin)->get(route('discounts.edit', $discount));

    $response->assertOk()->assertInertia(fn ($page) => $page
        ->component('discounts/edit')
        ->where('discount.company_id', $company->id)
        ->where('discount.name', 'Winter Deal')
        ->where('discount.min_purchase_amount', '100.00')
        ->where('discount.max_usage_count', 25)
        ->where('discount.valid_from', now()->toDateString())
        ->where('discount.valid_until', now()->addDays(5)->toDateString())
        ->where('companyName', $company->name));

    $form = $response->viewData('page')['props']['discount'];

    $this->actingAs($admin)->patch(route('discounts.update', $discount), [
        ...$form,
        'name' => 'Winter Deal Updated',
    ])->assertRedirect(route('discounts.show', $discount))->assertSessionHasNoErrors();

    $fresh = $discount->fresh();
    expect($fresh->name)->toBe('Winter Deal Updated')
        ->and($fresh->min_purchase_amount)->toBe('100.00')
        ->and($fresh->max_usage_count)->toBe(25)
        ->and($fresh->usage_count)->toBe(0)
        ->and($fresh->valid_from->toDateString())->toBe(now()->toDateString());
});

test('partial updates leave untouched limits alone', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);

    $discount = Discount::factory()->create([
        'company_id' => $company->id,
        'name' => 'Keep Limits',
        'min_purchase_amount' => '500.00',
        'max_discount_amount' => '250.00',
        'max_usage_count' => 40,
    ]);

    $this->actingAs($admin)->patch(route('discounts.update', $discount), [
        'name' => 'Keep Limits Renamed',
        'discount_type' => 'percentage',
        'discount_value' => '10',
        'valid_from' => now()->toDateString(),
        'valid_until' => now()->addDays(2)->toDateString(),
    ])->assertSessionHasNoErrors();

    $fresh = $discount->fresh();
    expect($fresh->name)->toBe('Keep Limits Renamed')
        ->and($fresh->min_purchase_amount)->toBe('500.00')
        ->and($fresh->max_discount_amount)->toBe('250.00')
        ->and($fresh->max_usage_count)->toBe(40)
        ->and($fresh->is_active)->toBeTrue()
        ->and($fresh->usage_count)->toBe(0);
});

test('discount targets are stored with morph aliases and exposed on the detail page', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);
    $discount = Discount::factory()->forProducts()->create(['company_id' => $company->id]);

    $products = Product::factory()->count(2)->create(['company_id' => $company->id]);

    $this->actingAs($admin)->patch(route('discounts.targets', $discount), [
        'target_ids' => $products->pluck('id')->all(),
    ])->assertSessionHasNoErrors();

    expect(DiscountApplicable::where('discount_id', $discount->id)->count())->toBe(2)
        ->and(DiscountApplicable::where('discount_id', $discount->id)->pluck('applicable_type')->unique()->all())->toBe(['product']);

    $this->actingAs($admin)->get(route('discounts.show', $discount))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('discounts/show')
            ->where('discount.target_count', 2)
            ->has('targets', 2)
            ->where('targets.0.type', 'product')
            ->has('availableTargets', 2));

    // Re-assigning replaces the previous selection.
    $this->actingAs($admin)->patch(route('discounts.targets', $discount), [
        'target_ids' => [$products->first()->id],
    ])->assertSessionHasNoErrors();

    expect(DiscountApplicable::where('discount_id', $discount->id)->pluck('applicable_id')->all())->toBe([$products->first()->id]);
});

test('discount targets must belong to the company and match the applicable scope', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);
    $foreignProduct = Product::factory()->create(['company_id' => Company::factory()->create()->id]);

    $scoped = Discount::factory()->forProducts()->create(['company_id' => $company->id]);
    $this->actingAs($admin)->patch(route('discounts.targets', $scoped), ['target_ids' => [$foreignProduct->id]])
        ->assertSessionHasErrors('target_ids.0');

    $everywhere = Discount::factory()->create(['company_id' => $company->id, 'applicable_on' => 'all']);
    $ownProduct = Product::factory()->create(['company_id' => $company->id]);
    $this->actingAs($admin)->patch(route('discounts.targets', $everywhere), ['target_ids' => [$ownProduct->id]])
        ->assertSessionHasErrors('target_ids');
});

test('switching the discount scope clears targets of the previous type', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);
    $discount = Discount::factory()->forProducts()->create(['company_id' => $company->id]);

    $product = Product::factory()->create(['company_id' => $company->id]);
    DiscountApplicable::create([
        'discount_id' => $discount->id,
        'applicable_id' => $product->id,
        'applicable_type' => 'product',
    ]);

    $this->actingAs($admin)->patch(route('discounts.update', $discount), [
        'name' => $discount->name,
        'discount_type' => 'percentage',
        'discount_value' => '10',
        'applicable_on' => 'all',
        'valid_from' => now()->toDateString(),
        'valid_until' => now()->addDays(2)->toDateString(),
    ])->assertSessionHasNoErrors();

    expect(DiscountApplicable::where('discount_id', $discount->id)->count())->toBe(0);
});

test('discount status can be toggled and the listing supports search, filter and sort', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);

    Discount::factory()->create(['company_id' => $company->id, 'name' => 'Alpha Deal']);
    $inactive = Discount::factory()->inactive()->create(['company_id' => $company->id, 'name' => 'Beta Deal']);
    Discount::factory()->create(['company_id' => Company::factory()->create()->id, 'name' => 'Foreign Deal']);

    $this->actingAs($admin)->patch(route('discounts.status', $inactive), ['is_active' => true])
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($inactive->fresh()->is_active)->toBeTrue();

    $this->actingAs($admin)->get(route('discounts.index', ['search' => 'alpha']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('discounts/index')
            ->where('discounts.total', 1)
            ->where('summary.total', 2));

    $this->actingAs($admin)->get(route('discounts.index', ['status' => 'active']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('discounts.total', 2));

    $this->actingAs($admin)->get(route('discounts.index', ['type' => 'percentage']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('discounts.total', 2));

    $this->actingAs($admin)->get(route('discounts.index', ['applicable_on' => 'all']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('discounts.total', 2));

    $this->actingAs($admin)->get(route('discounts.index', ['sort' => 'name', 'direction' => 'desc']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('discounts.data.0.name', 'Beta Deal'));
});

test('used discounts cannot be deleted but unused ones can', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);

    $used = Discount::factory()->used()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->delete(route('discounts.destroy', $used))
        ->assertSessionHasErrors('discount');
    expect(Discount::whereKey($used->id)->exists())->toBeTrue();

    $targeted = Discount::factory()->forProducts()->create(['company_id' => $company->id]);
    $product = Product::factory()->create(['company_id' => $company->id]);
    DiscountApplicable::create([
        'discount_id' => $targeted->id,
        'applicable_id' => $product->id,
        'applicable_type' => 'product',
    ]);

    $this->actingAs($admin)->delete(route('discounts.destroy', $targeted))
        ->assertRedirect(route('discounts.index'));
    expect(Discount::whereKey($targeted->id)->exists())->toBeFalse()
        ->and(DiscountApplicable::where('discount_id', $targeted->id)->count())->toBe(0);
});

test('invalid discount payloads are rejected', function () {
    $company = Company::factory()->create();
    $admin = discountAdmin($company);

    $this->actingAs($admin)->post(route('discounts.store'), discountPayload(['name' => 'x']))
        ->assertSessionHasErrors('name');

    $this->actingAs($admin)->post(route('discounts.store'), discountPayload(['discount_value' => null]))
        ->assertSessionHasErrors('discount_value');

    $this->actingAs($admin)->post(route('discounts.store'), discountPayload(['valid_from' => null]))
        ->assertSessionHasErrors('valid_from');

    // An omitted type falls back to the default rather than failing.
    $this->actingAs($admin)->post(route('discounts.store'), discountPayload([
        'name' => 'Default Type',
        'discount_type' => null,
    ]))->assertSessionHasNoErrors();

    expect(Discount::where('name', 'Default Type')->first()?->discount_type)->toBe('percentage');
});
