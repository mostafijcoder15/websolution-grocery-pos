<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Coupon;
use App\Models\Discount;
use App\Models\Product;
use App\Models\Role;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function couponAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

/** @return array<string, mixed> */
function couponDeps(Company $company, string $price = '400.00'): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'price' => $price,
        'cost_price' => '200.00',
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'batch_id' => null,
        'quantity' => '500',
        'reserved_quantity' => '0',
        'avg_cost' => '200',
    ]);

    return compact('branch', 'warehouse', 'product', 'unit', 'category');
}

test('company administrators can issue a coupon against a discount', function () {
    $company = Company::factory()->create();
    $admin = couponAdmin($company);
    $discount = Discount::factory()->create(['company_id' => $company->id, 'name' => 'Welcome Deal']);

    $this->actingAs($admin)->get(route('coupons.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('coupons/create')
            ->where('companyId', $company->id)
            ->has('discounts', 1));

    $response = $this->actingAs($admin)->post(route('coupons.store'), [
        'code' => '  welcome10 ',
        'discount_id' => $discount->id,
    ])->assertSessionHasNoErrors();

    $coupon = Coupon::first();

    $response->assertRedirect(route('coupons.index'));

    expect($coupon->code)->toBe('WELCOME10')
        ->and($coupon->company_id)->toBe($company->id)
        ->and($coupon->discount_id)->toBe($discount->id)
        ->and($coupon->is_used)->toBeFalse();
});

test('coupon codes are unique per company and validated', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $admin = couponAdmin($company);
    $discount = Discount::factory()->create(['company_id' => $company->id]);

    Coupon::query()->create(['company_id' => $company->id, 'code' => 'WELCOME10', 'discount_id' => $discount->id]);

    $this->actingAs($admin)->post(route('coupons.store'), ['code' => 'welcome10', 'discount_id' => $discount->id])
        ->assertSessionHasErrors('code');

    $this->actingAs($admin)->post(route('coupons.store'), ['code' => 'has spaces', 'discount_id' => $discount->id])
        ->assertSessionHasErrors('code');

    $this->actingAs($admin)->post(route('coupons.store'), ['code' => 'NODISCOUNT'])
        ->assertSessionHasErrors('discount_id');

    // A discount from another company must not be linkable.
    $foreignDiscount = Discount::factory()->create(['company_id' => $other->id]);
    $this->actingAs($admin)->post(route('coupons.store'), ['code' => 'FOREIGN', 'discount_id' => $foreignDiscount->id])
        ->assertSessionHasErrors('discount_id');

    // The same code is fine for a different company.
    $foreignAdmin = couponAdmin($other);
    $this->actingAs($foreignAdmin)->post(route('coupons.store'), ['code' => 'WELCOME10', 'discount_id' => $foreignDiscount->id])
        ->assertSessionHasNoErrors();

    expect(Coupon::where('code', 'WELCOME10')->count())->toBe(2);
});

test('an exhausted or inactive discount cannot be linked to a coupon', function () {
    $company = Company::factory()->create();
    $admin = couponAdmin($company);

    $inactive = Discount::factory()->inactive()->create(['company_id' => $company->id]);
    $exhausted = Discount::factory()->create([
        'company_id' => $company->id,
        'usage_count' => 5,
        'max_usage_count' => 5,
    ]);

    $this->actingAs($admin)->post(route('coupons.store'), ['code' => 'INACTIVE', 'discount_id' => $inactive->id])
        ->assertSessionHasErrors('discount_id');

    $this->actingAs($admin)->post(route('coupons.store'), ['code' => 'EXHAUSTED', 'discount_id' => $exhausted->id])
        ->assertSessionHasErrors('discount_id');

    expect(Coupon::count())->toBe(0);
});

test('used coupons cannot be deleted but can be reset', function () {
    $company = Company::factory()->create();
    $admin = couponAdmin($company);
    $discount = Discount::factory()->create(['company_id' => $company->id]);

    $available = Coupon::query()->create(['company_id' => $company->id, 'code' => 'AVAILABLE', 'discount_id' => $discount->id]);
    $used = Coupon::query()->create([
        'company_id' => $company->id,
        'code' => 'USED',
        'discount_id' => $discount->id,
        'is_used' => true,
        'used_on' => now(),
    ]);

    $this->actingAs($admin)->delete(route('coupons.destroy', $used))
        ->assertSessionHasErrors('coupon');
    expect(Coupon::whereKey($used->id)->exists())->toBeTrue();

    $this->actingAs($admin)->patch(route('coupons.reset', $used))
        ->assertRedirect();
    expect($used->fresh()->is_used)->toBeFalse()
        ->and($used->fresh()->used_on)->toBeNull();

    $this->actingAs($admin)->delete(route('coupons.destroy', $available))
        ->assertRedirect(route('coupons.index'));
    expect(Coupon::whereKey($available->id)->exists())->toBeFalse();
});

test('coupon listing supports search, filter and sort', function () {
    $company = Company::factory()->create();
    $admin = couponAdmin($company);
    $discount = Discount::factory()->create(['company_id' => $company->id]);

    Coupon::query()->create(['company_id' => $company->id, 'code' => 'ALPHA10', 'discount_id' => $discount->id]);
    Coupon::query()->create(['company_id' => $company->id, 'code' => 'BETA20', 'discount_id' => $discount->id, 'is_used' => true, 'used_on' => now()]);
    Coupon::query()->create(['company_id' => Company::factory()->create()->id, 'code' => 'FOREIGN30', 'discount_id' => Discount::factory()->create()->id]);

    $this->actingAs($admin)->get(route('coupons.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('coupons/index')
            ->where('coupons.total', 2)
            ->where('summary.total', 2)
            ->where('summary.available', 1)
            ->where('summary.used', 1));

    $this->actingAs($admin)->get(route('coupons.index', ['search' => 'alpha']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('coupons.total', 1));

    $this->actingAs($admin)->get(route('coupons.index', ['status' => 'used']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('coupons.total', 1));
});

test('cross-company coupon access is rejected', function () {
    $company = Company::factory()->create();
    $foreign = Company::factory()->create();
    $discount = Discount::factory()->create(['company_id' => $foreign->id]);
    $coupon = Coupon::query()->create(['company_id' => $foreign->id, 'code' => 'FOREIGN', 'discount_id' => $discount->id]);
    $admin = couponAdmin($company);

    $this->actingAs($admin)->get(route('coupons.show', $coupon))->assertForbidden();
    $this->actingAs($admin)->get(route('coupons.edit', $coupon))->assertForbidden();
    $this->actingAs($admin)->patch(route('coupons.update', $coupon), ['code' => 'HIJACK'])->assertForbidden();
    $this->actingAs($admin)->patch(route('coupons.reset', $coupon))->assertForbidden();
    $this->actingAs($admin)->delete(route('coupons.destroy', $coupon))->assertForbidden();

    expect($coupon->fresh()->code)->toBe('FOREIGN');
});

test('a coupon is redeemable once at the till and is labelled on the sale line', function () {
    $company = Company::factory()->create();
    $admin = couponAdmin($company);
    $deps = couponDeps($company);

    $discount = Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 25,
        'applicable_on' => 'all',
    ]);
    $coupon = Coupon::query()->create(['company_id' => $company->id, 'code' => 'SAVE25', 'discount_id' => $discount->id]);

    $body = [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'coupon_code' => 'save25',
    ];

    $quote = $this->actingAs($admin)->postJson(route('pos.quote'), $body);
    $quote->assertOk();
    expect($quote->json('data.totals.total_discount'))->toBe('100.00')
        ->and($quote->json('data.totals.grand_total'))->toBe('300.00')
        ->and($quote->json('data.coupon_code'))->toBe('SAVE25');

    // A preview must not burn the coupon.
    expect($coupon->fresh()->is_used)->toBeFalse();

    $response = $this->actingAs($admin)->postJson(route('pos.checkout'), [
        ...$body,
        'payments' => [['method' => 'cash', 'amount' => '300']],
        'idempotency_key' => 'coupon-'.uniqid(),
    ]);
    $response->assertCreated();

    $sale = Sale::query()->findOrFail($response->json('data.id'));
    $item = SaleItem::query()->where('sale_id', $sale->id)->firstOrFail();

    expect($sale->total_discount)->toBe('100.00')
        ->and($sale->total)->toBe('300.00')
        ->and($item->discount_type)->toBe('coupon')
        ->and($item->discount_id)->toBe($discount->id)
        ->and($coupon->fresh()->is_used)->toBeTrue()
        ->and($coupon->fresh()->used_on)->not->toBeNull()
        ->and($discount->fresh()->usage_count)->toBe(1);

    // Second redemption is refused, at the till and at checkout.
    $this->actingAs($admin)->postJson(route('pos.quote'), $body)
        ->assertStatus(422)
        ->assertJsonValidationErrors('coupon_code');

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        ...$body,
        'payments' => [['method' => 'cash', 'amount' => '300']],
        'idempotency_key' => 'coupon-'.uniqid(),
    ])->assertStatus(422)->assertJsonValidationErrors('coupon_code');

    expect(Sale::count())->toBe(1);
});

test('an unknown or expired coupon code is rejected', function () {
    $company = Company::factory()->create();
    $admin = couponAdmin($company);
    $deps = couponDeps($company);

    $expired = Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 10,
        'valid_from' => now()->subDays(10)->toDateString(),
        'valid_until' => now()->subDay()->toDateString(),
    ]);
    Coupon::query()->create(['company_id' => $company->id, 'code' => 'EXPIRED', 'discount_id' => $expired->id]);

    $body = [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
    ];

    $this->actingAs($admin)->postJson(route('pos.quote'), [...$body, 'coupon_code' => 'NOPE'])
        ->assertStatus(422)->assertJsonValidationErrors('coupon_code');

    $this->actingAs($admin)->postJson(route('pos.quote'), [...$body, 'coupon_code' => 'EXPIRED'])
        ->assertStatus(422)->assertJsonValidationErrors('coupon_code');
});

test('a coupon replaces automatic campaigns on the same sale', function () {
    $company = Company::factory()->create();
    $admin = couponAdmin($company);
    $deps = couponDeps($company);

    Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 50,
        'applicable_on' => 'all',
    ]);
    $couponDiscount = Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 10,
        'applicable_on' => 'all',
    ]);
    Coupon::query()->create(['company_id' => $company->id, 'code' => 'TENOFF', 'discount_id' => $couponDiscount->id]);

    $body = [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
    ];

    // Without a coupon the 50% campaign wins.
    $campaign = $this->actingAs($admin)->postJson(route('pos.quote'), $body);
    $campaign->assertOk();
    expect($campaign->json('data.totals.total_discount'))->toBe('200.00');

    // With a coupon only the coupon's 10% is applied — the two never stack.
    $couponed = $this->actingAs($admin)->postJson(route('pos.quote'), [...$body, 'coupon_code' => 'TENOFF']);
    $couponed->assertOk();
    expect($couponed->json('data.totals.total_discount'))->toBe('40.00')
        ->and($couponed->json('data.applied_discounts.0.id'))->toBe($couponDiscount->id);
});
