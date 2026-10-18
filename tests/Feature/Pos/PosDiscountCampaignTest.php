<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\Discount;
use App\Models\DiscountApplicable;
use App\Models\Product;
use App\Models\Role;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use Tests\TestCase;

function campaignAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function campaignCustomer(Company $company, Branch $branch): Customer
{
    return Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Campaign Customer '.uniqid(),
        'phone' => '019'.str_pad((string) random_int(10000000, 99999999), 8, '0'),
        'current_balance' => '0',
        'credit_limit' => '5000',
        'is_active' => true,
    ]);
}

/** @return array<string, mixed> */
function discountPosDeps(Company $company, array $productOverrides = []): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(array_merge([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'price' => '200.00',
        'cost_price' => '100.00',
    ], $productOverrides));

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'batch_id' => null,
        'quantity' => '500',
        'reserved_quantity' => '0',
        'avg_cost' => '100',
    ]);

    return compact('branch', 'warehouse', 'product', 'unit', 'category');
}

/** @return array<string, mixed> */
function discountPosQuote(TestCase $test, User $user, array $deps, array $overrides = []): array
{
    $response = $test->actingAs($user)->postJson(route('pos.quote'), array_merge([
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
    ], $overrides));

    $response->assertOk();

    return $response->json('data');
}

/** @return array<string, mixed> */
function discountPosCheckout(TestCase $test, User $user, array $deps, array $overrides = []): Sale
{
    $response = $test->actingAs($user)->postJson(route('pos.checkout'), array_merge([
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '1000']],
        'idempotency_key' => uniqid('discount-', true),
    ], $overrides));

    $response->assertCreated();

    return Sale::query()->findOrFail($response->json('data.id'));
}

test('an active percentage campaign discount is applied to the till total', function () {
    $company = Company::factory()->create();
    $admin = campaignAdmin($company);
    $deps = discountPosDeps($company);

    Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 10,
        'applicable_on' => 'all',
    ]);

    $quote = discountPosQuote($this, $admin, $deps);

    expect($quote['totals']['subtotal'])->toBe('200.00')
        ->and($quote['totals']['total_discount'])->toBe('20.00')
        ->and($quote['totals']['grand_total'])->toBe('180.00')
        ->and($quote['applied_discounts'])->toHaveCount(1)
        ->and($quote['applied_discounts'][0]['amount'])->toBe('20.00')
        ->and($quote['applied_discounts'][0]['discount_type'])->toBe('percentage');

    // Quoting is a preview: it must never consume the campaign allowance.
    expect(Discount::first()->usage_count)->toBe(0);
});

test('checkout consumes the campaign allowance and records the discount on the line', function () {
    $company = Company::factory()->create();
    $admin = campaignAdmin($company);
    $deps = discountPosDeps($company);

    $discount = Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 25,
        'applicable_on' => 'all',
    ]);

    $sale = discountPosCheckout($this, $admin, $deps);

    $item = SaleItem::query()->where('sale_id', $sale->id)->firstOrFail();

    expect($sale->total_discount)->toBe('50.00')
        ->and($sale->total)->toBe('150.00')
        ->and($item->discount)->toBe('50.00')
        ->and($item->discount_type)->toBe('discount')
        ->and($item->discount_id)->toBe($discount->id)
        ->and($discount->fresh()->usage_count)->toBe(1);
});

test('campaign discounts respect validity windows, activation and scope', function () {
    $company = Company::factory()->create();
    $admin = campaignAdmin($company);
    $deps = discountPosDeps($company);

    Discount::factory()->inactive()->create([
        'company_id' => $company->id, 'discount_type' => 'percentage', 'discount_value' => 50, 'applicable_on' => 'all',
    ]);
    Discount::factory()->create([
        'company_id' => $company->id, 'discount_type' => 'percentage', 'discount_value' => 50, 'applicable_on' => 'all',
        'valid_from' => now()->subDays(10)->toDateString(),
        'valid_until' => now()->subDay()->toDateString(),
    ]);
    Discount::factory()->create([
        'company_id' => $company->id, 'discount_type' => 'percentage', 'discount_value' => 50, 'applicable_on' => 'all',
        'valid_from' => now()->addDays(3)->toDateString(),
        'valid_until' => now()->addDays(9)->toDateString(),
    ]);
    Discount::factory()->create([
        'company_id' => $company->id, 'discount_type' => 'percentage', 'discount_value' => 50,
        'applicable_on' => 'products',
        'valid_from' => now()->toDateString(),
        'valid_until' => now()->addDays(9)->toDateString(),
    ]);

    $quote = discountPosQuote($this, $admin, $deps);

    expect($quote['totals']['total_discount'])->toBe('0.00')
        ->and($quote['applied_discounts'])->toBe([]);
});

test('a product scoped campaign only discounts its targeted lines', function () {
    $company = Company::factory()->create();
    $admin = campaignAdmin($company);
    $deps = discountPosDeps($company);

    $other = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'price' => '300.00',
        'cost_price' => '150.00',
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $other->id,
        'batch_id' => null,
        'quantity' => '500',
        'reserved_quantity' => '0',
        'avg_cost' => '150',
    ]);

    $discount = Discount::factory()->forProducts()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 10,
    ]);
    DiscountApplicable::create([
        'discount_id' => $discount->id,
        'applicable_id' => $deps['product']->id,
        'applicable_type' => 'product',
    ]);

    $quote = discountPosQuote($this, $admin, $deps, [
        'items' => [
            ['product_id' => $deps['product']->id, 'quantity' => '1'],
            ['product_id' => $other->id, 'quantity' => '1'],
        ],
    ]);

    // 200 → 180 and 300 untouched.
    expect($quote['totals']['subtotal'])->toBe('500.00')
        ->and($quote['totals']['total_discount'])->toBe('20.00')
        ->and($quote['totals']['grand_total'])->toBe('480.00');

    $discounted = collect($quote['lines'])->firstWhere('product_id', $deps['product']->id);
    $untouched = collect($quote['lines'])->firstWhere('product_id', $other->id);

    expect($discounted['discount_id'])->toBe($discount->id)
        ->and($discounted['line_discount'])->toBe('20.00')
        ->and($untouched['discount_id'])->toBeNull()
        ->and($untouched['line_discount'])->toBe('0.00');
});

test('category and customer scoped campaigns match through their targets', function () {
    $company = Company::factory()->create();
    $admin = campaignAdmin($company);
    $deps = discountPosDeps($company);

    $categoryDiscount = Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'fixed_amount',
        'discount_value' => 30,
        'applicable_on' => 'categories',
        'valid_from' => now()->toDateString(),
        'valid_until' => now()->addDays(5)->toDateString(),
    ]);
    DiscountApplicable::create([
        'discount_id' => $categoryDiscount->id,
        'applicable_id' => $deps['category']->id,
        'applicable_type' => 'category',
    ]);

    $quote = discountPosQuote($this, $admin, $deps);

    expect($quote['totals']['total_discount'])->toBe('30.00')
        ->and($quote['applied_discounts'][0]['applicable_on'])->toBe('categories');

    // A customer-scoped campaign needs a matching customer on the sale.
    $customer = campaignCustomer($company, $deps['branch']);
    $customerDiscount = Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 50,
        'applicable_on' => 'customers',
        'valid_from' => now()->toDateString(),
        'valid_until' => now()->addDays(5)->toDateString(),
    ]);
    DiscountApplicable::create([
        'discount_id' => $customerDiscount->id,
        'applicable_id' => $customer->id,
        'applicable_type' => 'customer',
    ]);

    $withoutCustomer = discountPosQuote($this, $admin, $deps);
    expect($withoutCustomer['totals']['total_discount'])->toBe('30.00');

    $withCustomer = discountPosQuote($this, $admin, $deps, ['customer_id' => $customer->id]);
    expect($withCustomer['totals']['total_discount'])->toBe('100.00')
        ->and(collect($withCustomer['applied_discounts'])->pluck('id')->all())->toBe([$customerDiscount->id]);
});

test('minimum purchase, maximum discount and usage caps are enforced', function () {
    $company = Company::factory()->create();
    $admin = campaignAdmin($company);
    $deps = discountPosDeps($company);

    Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 20,
        'applicable_on' => 'all',
        'min_purchase_amount' => 500,
        'valid_from' => now()->toDateString(),
        'valid_until' => now()->addDays(5)->toDateString(),
    ]);

    // 200 < 500 minimum: no discount.
    $belowMinimum = discountPosQuote($this, $admin, $deps);
    expect($belowMinimum['totals']['total_discount'])->toBe('0.00');

    $capped = Discount::query()->orderByDesc('id')->first();
    $capped->update([
        'min_purchase_amount' => 0,
        'discount_value' => 90,
        'max_discount_amount' => 25,
    ]);

    $withCap = discountPosQuote($this, $admin, $deps);
    expect($withCap['totals']['total_discount'])->toBe('25.00')
        ->and($withCap['applied_discounts'][0]['amount'])->toBe('25.00');

    $capped->update(['max_usage_count' => 1]);
    discountPosCheckout($this, $admin, $deps);
    expect($capped->fresh()->usage_count)->toBe(1);

    $exhausted = discountPosQuote($this, $admin, $deps);
    expect($exhausted['totals']['total_discount'])->toBe('0.00')
        ->and($exhausted['applied_discounts'])->toBe([]);
});

test('a campaign still applies under a cashier discount but the line keeps the manual label', function () {
    $company = Company::factory()->create();
    $admin = campaignAdmin($company);
    $deps = discountPosDeps($company);

    Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 10,
        'applicable_on' => 'all',
    ]);

    $sale = discountPosCheckout($this, $admin, $deps, [
        'items' => [[
            'product_id' => $deps['product']->id,
            'quantity' => '1',
            'discount_type' => 'percent',
            'discount_value' => '20',
        ]],
    ]);

    $item = SaleItem::query()->where('sale_id', $sale->id)->firstOrFail();

    // 200 − 40 cashier (20%) − 16 campaign (10% of the 160 remainder). The
    // single discount_type column keeps the existing convention: a special
    // discount is only labelled when it is the line's only discount.
    expect($sale->total_discount)->toBe('56.00')
        ->and($sale->total)->toBe('144.00')
        ->and($item->discount)->toBe('56.00')
        ->and($item->discount_type)->toBe('manual')
        ->and($item->discount_id)->toBeNull();
});

test('campaign discounts stack with the customer group percentage', function () {
    $company = Company::factory()->create();
    $admin = campaignAdmin($company);
    $deps = discountPosDeps($company);

    $group = CustomerGroup::query()->create([
        'company_id' => $company->id,
        'name' => 'Loyal '.uniqid(),
        'discount_percent' => 5,
        'is_active' => true,
    ]);
    $customer = campaignCustomer($company, $deps['branch']);
    $customer->update(['group_id' => $group->id]);

    Discount::factory()->create([
        'company_id' => $company->id,
        'discount_type' => 'percentage',
        'discount_value' => 10,
        'applicable_on' => 'all',
    ]);

    // 200 − 5% group (10.00) − 10% campaign on the 190 remainder (19.00).
    $quote = discountPosQuote($this, $admin, $deps, ['customer_id' => $customer->id]);

    expect($quote['group_discount_percent'])->toBe('5.00')
        ->and($quote['totals']['total_discount'])->toBe('29.00')
        ->and($quote['totals']['grand_total'])->toBe('171.00');
});
