<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\CustomerGroup;
use App\Models\Product;
use App\Models\Promotion;
use App\Models\PromotionProduct;
use App\Models\Role;
use App\Models\User;

function promotionAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('company administrators can create a promotion', function () {
    $company = Company::factory()->create();
    $admin = promotionAdmin($company);

    $this->actingAs($admin)->get(route('promotions.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('promotions/create')
            ->where('companyId', $company->id)
            ->where('companyName', $company->name));

    $response = $this->actingAs($admin)->post(route('promotions.store'), [
        'name' => '  Summer Sale  ',
        'type' => 'percentage',
        'value' => '20',
        'min_quantity' => 2,
        'max_uses_total' => 25,
        'start_date' => now()->toDateString(),
        'end_date' => now()->addDays(30)->toDateString(),
        'is_active' => 1,
    ])->assertSessionHasNoErrors();

    $promotion = Promotion::first();

    $response->assertRedirect(route('promotions.show', $promotion));

    expect($promotion->company_id)->toBe($company->id)
        ->and($promotion->name)->toBe('Summer Sale')
        ->and($promotion->type)->toBe('percentage')
        ->and($promotion->value)->toBe('20.00')
        ->and($promotion->min_quantity)->toBe(2)
        ->and($promotion->max_uses_total)->toBe(25)
        ->and($promotion->is_active)->toBeTrue();

    $this->actingAs($admin)->get(route('promotions.show', $promotion))->assertOk();
});

test('promotion names are unique per company', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $admin = promotionAdmin($company);

    Promotion::factory()->create(['company_id' => $company->id, 'name' => 'Fresh Deal']);

    foreach (['Fresh Deal', 'fresh deal', '  FRESH DEAL  '] as $name) {
        $this->actingAs($admin)->post(route('promotions.store'), [
            'name' => $name,
            'type' => 'percentage',
            'value' => '10',
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
        ])->assertSessionHasErrors('name');
    }

    $this->actingAs(promotionAdmin($other))->post(route('promotions.store'), [
        'name' => 'Fresh Deal',
        'type' => 'percentage',
        'value' => '10',
        'start_date' => now()->toDateString(),
        'end_date' => now()->addDays(30)->toDateString(),
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(Promotion::where('name', 'Fresh Deal')->count())->toBe(2);
});

test('end date must be on or after start date', function () {
    $company = Company::factory()->create();
    $admin = promotionAdmin($company);

    $this->actingAs($admin)->post(route('promotions.store'), [
        'name' => 'Bad Dates',
        'type' => 'percentage',
        'value' => '10',
        'start_date' => now()->addDays(30)->toDateString(),
        'end_date' => now()->toDateString(),
    ])->assertSessionHasErrors('end_date');
});

test('cross-company promotion access is rejected', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();
    $foreignPromotion = Promotion::factory()->create(['company_id' => $otherCompany->id]);
    $admin = promotionAdmin($company);

    $this->actingAs($admin)->get(route('promotions.show', $foreignPromotion))->assertForbidden();
    $this->actingAs($admin)->get(route('promotions.edit', $foreignPromotion))->assertForbidden();
    $this->actingAs($admin)->patch(route('promotions.update', $foreignPromotion), [
        'name' => 'Hijacked',
        'type' => 'percentage',
        'value' => '99',
        'start_date' => now()->toDateString(),
        'end_date' => now()->addDays(30)->toDateString(),
    ])->assertForbidden();
    $this->actingAs($admin)->patch(route('promotions.status', $foreignPromotion))->assertForbidden();
    $this->actingAs($admin)->delete(route('promotions.destroy', $foreignPromotion))->assertForbidden();

    expect($foreignPromotion->refresh()->name)->not->toBe('Hijacked');
});

test('promotions can be updated including their branch scope and name uniqueness', function () {
    $company = Company::factory()->create();
    $admin = promotionAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $promotion = Promotion::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Spring Deal',
    ]);

    $payload = [
        'name' => 'Spring Deal',
        'type' => 'fixed',
        'value' => '150',
        'min_quantity' => 2,
        'max_uses_total' => 50,
        'start_date' => now()->toDateString(),
        'end_date' => now()->addDays(10)->toDateString(),
        'is_active' => true,
    ];

    $this->actingAs($admin)->patch(route('promotions.update', $promotion), [...$payload, 'branch_id' => $otherBranch->id])
        ->assertRedirect(route('promotions.show', $promotion))
        ->assertSessionHasNoErrors();

    $promotion->refresh();
    expect($promotion->branch_id)->toBe($otherBranch->id)
        ->and($promotion->value)->toBe('150.00')
        ->and($promotion->min_quantity)->toBe(2)
        ->and($promotion->max_uses_total)->toBe(50)
        ->and($promotion->is_active)->toBeTrue();

    $this->actingAs($admin)->patch(route('promotions.update', $promotion), [...$payload, 'branch_id' => null])
        ->assertSessionHasNoErrors();
    expect($promotion->fresh()->branch_id)->toBeNull();

    $this->actingAs($admin)->patch(route('promotions.update', $promotion), ['name' => 'Spring Deal Renamed'])
        ->assertSessionHasNoErrors();
    expect($promotion->fresh()->name)->toBe('Spring Deal Renamed')
        ->and($promotion->type)->toBe('fixed')
        ->and($promotion->value)->toBe('150.00')
        ->and($promotion->is_active)->toBeTrue();

    Promotion::factory()->create(['company_id' => $company->id, 'name' => 'Taken Deal']);

    $this->actingAs($admin)->patch(route('promotions.update', $promotion), [...$payload, 'name' => 'Taken Deal'])
        ->assertSessionHasErrors('name');
    expect($promotion->fresh()->name)->toBe('Spring Deal Renamed');
});

test('promotion edit form receives every field needed to save', function () {
    $company = Company::factory()->create();
    $admin = promotionAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $promotion = Promotion::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Winter Deal',
        'start_date' => now()->toDateString(),
        'end_date' => now()->addDays(5)->toDateString(),
    ]);

    $response = $this->actingAs($admin)->get(route('promotions.edit', $promotion));

    $response->assertOk()->assertInertia(fn ($page) => $page
        ->component('promotions/edit')
        ->where('promotion.id', $promotion->id)
        ->where('promotion.company_id', $company->id)
        ->where('promotion.branch_id', $branch->id)
        ->where('promotion.name', 'Winter Deal')
        ->where('promotion.start_date', now()->toDateString())
        ->where('promotion.end_date', now()->addDays(5)->toDateString())
        ->where('companyName', $company->name)
        ->has('branches', 1));

    $form = $response->viewData('page')['props']['promotion'];

    $this->actingAs($admin)->patch(route('promotions.update', $promotion), [
        ...$form,
        'name' => 'Winter Deal Updated',
    ])->assertRedirect(route('promotions.show', $promotion))->assertSessionHasNoErrors();

    expect($promotion->fresh()->name)->toBe('Winter Deal Updated')
        ->and($promotion->fresh()->branch_id)->toBe($branch->id)
        ->and($promotion->fresh()->start_date->toDateString())->toBe(now()->toDateString())
        ->and($promotion->fresh()->is_active)->toBeTrue();
});

test('updates must be sent with patch the way the inertia form submits them', function () {
    $company = Company::factory()->create();
    $admin = promotionAdmin($company);

    $promotion = Promotion::factory()->create([
        'company_id' => $company->id,
        'name' => 'Inertia Deal',
    ]);

    $payload = [
        'name' => 'Inertia Deal Renamed',
        'type' => 'percentage',
        'value' => '30',
        'min_quantity' => null,
        'max_uses_total' => null,
        'start_date' => now()->toDateString(),
        'end_date' => now()->addDays(3)->toDateString(),
        'is_active' => true,
    ];

    $response = $this->actingAs($admin)->json('PATCH', route('promotions.update', $promotion), $payload, [
        'X-Inertia' => 'true',
        'X-Requested-With' => 'XMLHttpRequest',
    ]);

    $response->assertStatus(303)
        ->assertHeader('Location', url("/promotions/{$promotion->id}"));

    expect($promotion->fresh()->name)->toBe('Inertia Deal Renamed')
        ->and($promotion->fresh()->value)->toBe('30.00');

    $this->actingAs($admin)
        ->json('PUT', route('promotions.update', $promotion), $payload, ['X-Inertia' => 'true'])
        ->assertStatus(405);
});

test('promotions referenced by products cannot be deleted', function () {
    $company = Company::factory()->create();
    $admin = promotionAdmin($company);

    $used = Promotion::factory()->create(['company_id' => $company->id]);
    $product = Product::factory()->create(['company_id' => $company->id]);
    PromotionProduct::create(['promotion_id' => $used->id, 'product_id' => $product->id]);

    $this->actingAs($admin)->delete(route('promotions.destroy', $used))
        ->assertSessionHasErrors('promotion');
    expect(Promotion::whereKey($used->id)->exists())->toBeTrue();

    $free = Promotion::factory()->create(['company_id' => $company->id]);
    $this->actingAs($admin)->delete(route('promotions.destroy', $free))
        ->assertRedirect(route('promotions.index'));
    expect(Promotion::whereKey($free->id)->exists())->toBeFalse();
});

test('promotion status can be toggled and listing supports search, filter and sort', function () {
    $company = Company::factory()->create();
    $admin = promotionAdmin($company);

    Promotion::factory()->create(['company_id' => $company->id, 'name' => 'Alpha Promo', 'created_at' => now()->subHour()]);
    $inactive = Promotion::factory()->inactive()->create(['company_id' => $company->id, 'name' => 'Beta Promo', 'created_at' => now()]);
    Promotion::factory()->create(['company_id' => Company::factory()->create()->id, 'name' => 'Foreign Promo']);

    $this->actingAs($admin)->patch(route('promotions.status', $inactive), ['is_active' => true])
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($inactive->refresh()->is_active)->toBeTrue();

    $this->actingAs($admin)->get(route('promotions.index', ['search' => 'alpha']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('promotions/index')
            ->where('promotions.total', 1)
            ->where('summary.total', 2));

    $this->actingAs($admin)->get(route('promotions.index', ['status' => 'inactive']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('promotions.total', 0));

    $this->actingAs($admin)->get(route('promotions.index', ['type' => 'percentage']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('promotions.total', 2));

    $this->actingAs($admin)->get(route('promotions.index', ['sort' => 'created', 'direction' => 'desc']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('promotions.data.0.name', 'Beta Promo'));
});

test('promotion details expose targets and management flags', function () {
    $company = Company::factory()->create();
    $admin = promotionAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $promotion = Promotion::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Weekend Deal',
    ]);
    $product = Product::factory()->create(['company_id' => $company->id]);
    $category = Category::factory()->create(['company_id' => $company->id]);
    $customerGroup = CustomerGroup::create([
        'company_id' => $company->id,
        'name' => 'Wholesale',
        'discount_percent' => 7,
    ]);
    $promotion->products()->attach($product->id);
    $promotion->categories()->attach($category->id);
    $promotion->customerGroups()->attach($customerGroup->id);

    $this->actingAs($admin)->get(route('promotions.show', $promotion))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('promotions/show')
            ->where('promotion.id', $promotion->id)
            ->where('promotion.branch_id', $branch->id)
            ->where('promotion.product_count', 1)
            ->where('promotion.products.0.id', $product->id)
            ->where('promotion.products.0.name', $product->name)
            ->where('promotion.products.0.sku', $product->sku)
            ->where('promotion.categories.0.id', $category->id)
            ->where('promotion.categories.0.name', $category->name)
            ->where('promotion.customer_groups.0.id', $customerGroup->id)
            ->where('promotion.customer_groups.0.name', 'Wholesale')
            ->where('canUpdate', true)
            ->where('canDelete', true));
});
