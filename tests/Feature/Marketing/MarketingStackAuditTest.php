<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Coupon;
use App\Models\Customer;
use App\Models\Discount;
use App\Models\DiscountApplicable;
use App\Models\LoyaltyProgram;
use App\Models\LoyaltyTransaction;
use App\Models\Product;
use App\Models\Role;
use App\Models\SaleItem;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

/**
 * Cross-module audit of the marketing stack: promotion -> discount -> coupon
 * -> loyalty. These cover the seams between modules rather than each module
 * on its own.
 */
function marketingAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

/** @return array<string, mixed> */
function marketingDeps(Company $company, string $price = '400.00'): array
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

test('deleting a discount no longer silently destroys its coupon codes', function () {
    $company = Company::factory()->create();
    $admin = marketingAdmin($company);
    $discount = Discount::factory()->create(['company_id' => $company->id]);
    Coupon::factory()->create(['company_id' => $company->id, 'discount_id' => $discount->id]);

    $this->actingAs($admin)->delete(route('discounts.destroy', $discount))
        ->assertSessionHasErrors('discount');

    expect(Discount::whereKey($discount->id)->exists())->toBeTrue()
        ->and(Coupon::count())->toBe(1);

    // Once the coupon is gone the discount can be removed.
    Coupon::query()->firstOrFail()->delete();

    $this->actingAs($admin)->delete(route('discounts.destroy', $discount))
        ->assertRedirect(route('discounts.index'));
    expect(Discount::whereKey($discount->id)->exists())->toBeFalse();
});

test('a redeemed coupon keeps a link to the sale that consumed it', function () {
    $company = Company::factory()->create();
    $admin = marketingAdmin($company);
    $deps = marketingDeps($company);

    LoyaltyProgram::factory()->create(['company_id' => $company->id]);

    $discount = Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 10,
    ]);
    $coupon = Coupon::query()->create(['company_id' => $company->id, 'code' => 'TRACE10', 'discount_id' => $discount->id]);

    $customer = Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'name' => 'Trace Member',
        'phone' => '01912345678',
        'current_balance' => '0',
        'credit_limit' => '5000',
        'is_active' => true,
    ]);

    $response = $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'customer_id' => $customer->id,
        'coupon_code' => 'TRACE10',
        'payments' => [['method' => 'cash', 'amount' => '360']],
        'idempotency_key' => 'audit-'.uniqid(),
    ]);
    $response->assertCreated();

    $saleId = $response->json('data.id');

    expect($coupon->fresh()->used_sale_id)->toBe($saleId)
        ->and($coupon->fresh()->usedSale?->id)->toBe($saleId)
        ->and($coupon->fresh()->usedByCustomer?->id)->toBe($customer->id);

    // Resetting a coupon clears the sale link again.
    $this->actingAs($admin)->patch(route('coupons.reset', $coupon))->assertRedirect();
    expect($coupon->fresh()->used_sale_id)->toBeNull();
});

test('sale items resolve the discount they recorded', function () {
    $company = Company::factory()->create();
    $admin = marketingAdmin($company);
    $deps = marketingDeps($company);

    LoyaltyProgram::factory()->create(['company_id' => $company->id]);

    $discount = Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 20,
    ]);
    Coupon::query()->create(['company_id' => $company->id, 'code' => 'RELATE20', 'discount_id' => $discount->id]);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'coupon_code' => 'RELATE20',
        'payments' => [['method' => 'cash', 'amount' => '320']],
        'idempotency_key' => 'audit-'.uniqid(),
    ])->assertCreated();

    $item = SaleItem::query()->where('discount_type', 'coupon')->firstOrFail();

    // The `discount` DECIMAL column shadows any same-named relation, so the
    // relation is `appliedDiscount`.
    expect($item->appliedDiscount?->id)->toBe($discount->id)
        ->and($item->appliedDiscount?->name)->toBe($discount->name)
        ->and($item->discount)->toBe('80.00');
});

test('targets of deleted products are swept from the discount target list', function () {
    $company = Company::factory()->create();
    $admin = marketingAdmin($company);
    $discount = Discount::factory()->forProducts()->create(['company_id' => $company->id]);

    $kept = Product::factory()->create(['company_id' => $company->id]);
    $doomed = Product::factory()->create(['company_id' => $company->id]);

    DiscountApplicable::query()->create([
        'discount_id' => $discount->id,
        'applicable_id' => $kept->id,
        'applicable_type' => 'product',
    ]);
    DiscountApplicable::query()->create([
        'discount_id' => $discount->id,
        'applicable_id' => $doomed->id,
        'applicable_type' => 'product',
    ]);

    // The product is deleted behind the discount's back.
    $doomed->delete();

    expect(DiscountApplicable::where('discount_id', $discount->id)->count())->toBe(2);

    $this->actingAs($admin)->patch(route('discounts.targets', $discount), [
        'target_ids' => [$kept->id],
    ])->assertSessionHasNoErrors();

    $rows = DiscountApplicable::where('discount_id', $discount->id)->get();

    expect($rows)->toHaveCount(1)
        ->and($rows->first()->applicable_id)->toBe($kept->id);
});

test('customers expose their loyalty ledger and programs their members', function () {
    $company = Company::factory()->create();
    $deps = marketingDeps($company);
    $program = LoyaltyProgram::factory()->create(['company_id' => $company->id]);

    $customer = Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'name' => 'Ledger Member',
        'phone' => '01987654321',
        'current_balance' => '0',
        'credit_limit' => '5000',
        'loyalty_points' => 250,
        'is_active' => true,
    ]);

    LoyaltyTransaction::query()->create([
        'company_id' => $company->id,
        'customer_id' => $customer->id,
        'program_id' => $program->id,
        'points' => 250,
        'type' => 'adjust',
        'balance_after' => 250,
        'note' => 'Opening balance',
    ]);

    expect($customer->loyaltyTransactions)->toHaveCount(1)
        ->and($customer->loyaltyTransactions->first()->balance_after)->toBe(250)
        ->and($program->members->pluck('id')->all())->toBe([$customer->id]);
});

test('promotions, discounts and coupons all remain independently reachable', function () {
    $company = Company::factory()->create();
    $admin = marketingAdmin($company);

    $discount = Discount::factory()->create(['company_id' => $company->id]);
    $coupon = Coupon::factory()->create(['company_id' => $company->id, 'discount_id' => $discount->id]);

    $this->actingAs($admin)->get(route('discounts.show', $discount))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('discounts/show'));

    $this->actingAs($admin)->get(route('coupons.show', $coupon))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('coupons/show')
            ->where('coupon.discount.id', $discount->id));

    $this->actingAs($admin)->get(route('loyalty.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('loyalty/index'));
});
