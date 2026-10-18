<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\LoyaltyProgram;
use App\Models\LoyaltyTransaction;
use App\Models\Product;
use App\Models\Role;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\SalesReturnService;

function loyaltyAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

/** @return array<string, mixed> */
function loyaltyDeps(Company $company, string $price = '400.00'): array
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

function loyaltyCustomer(Company $company, Branch $branch, int $points = 0): Customer
{
    $customer = Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Loyal Member '.uniqid(),
        'phone' => '019'.str_pad((string) random_int(10000000, 99999999), 8, '0'),
        'current_balance' => '0',
        'credit_limit' => '5000',
        'loyalty_points' => $points,
        'is_active' => true,
    ]);

    return $customer;
}

/** @return array<string, mixed> */
function loyaltyCheckout($test, User $admin, array $deps, array $overrides = []): Sale
{
    $response = $test->actingAs($admin)->postJson(route('pos.checkout'), array_merge([
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '400']],
        'idempotency_key' => 'loyalty-'.uniqid(),
    ], $overrides));

    $response->assertCreated();

    return Sale::query()->findOrFail($response->json('data.id'));
}

test('company administrators can create a loyalty program', function () {
    $company = Company::factory()->create();
    $admin = loyaltyAdmin($company);

    $this->actingAs($admin)->get(route('loyalty.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('loyalty/create')
            ->where('companyId', $company->id));

    $response = $this->actingAs($admin)->post(route('loyalty.store'), [
        'name' => '  Standard Points  ',
        'points_per_currency' => '0.5000',
        'redemption_rate' => '50',
    ])->assertSessionHasNoErrors();

    $program = LoyaltyProgram::first();
    $response->assertRedirect(route('loyalty.show', $program));

    expect($program->name)->toBe('Standard Points')
        ->and($program->company_id)->toBe($company->id)
        ->and($program->points_per_currency)->toBe('0.5000')
        ->and($program->redemption_rate)->toBe('50.0000')
        ->and($program->is_active)->toBeTrue();

    $this->actingAs($admin)->get(route('loyalty.show', $program))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('loyalty/show')
            ->where('program.name', 'Standard Points')
            ->where('program.transactions_count', 0));
});

test('program names are unique per company and rates are validated', function () {
    $company = Company::factory()->create();
    $admin = loyaltyAdmin($company);

    LoyaltyProgram::factory()->create(['company_id' => $company->id, 'name' => 'Standard Points']);

    $this->actingAs($admin)->post(route('loyalty.store'), ['name' => 'Standard Points', 'points_per_currency' => '1', 'redemption_rate' => '10'])
        ->assertSessionHasErrors('name');

    $this->actingAs($admin)->post(route('loyalty.store'), ['name' => 'No Rate', 'redemption_rate' => '10'])
        ->assertSessionHasErrors('points_per_currency');

    $this->actingAs($admin)->post(route('loyalty.store'), ['name' => 'Negative', 'points_per_currency' => '-1', 'redemption_rate' => '10'])
        ->assertSessionHasErrors('points_per_currency');
});

test('a sale earns points for a member and the ledger stays consistent', function () {
    $company = Company::factory()->create();
    $admin = loyaltyAdmin($company);
    $deps = loyaltyDeps($company);

    LoyaltyProgram::factory()->create([
        'company_id' => $company->id,
        'points_per_currency' => '0.2500',
        'redemption_rate' => '100',
    ]);

    $customer = loyaltyCustomer($company, $deps['branch']);

    // 400 × 0.25 = 100 points.
    $sale = loyaltyCheckout($this, $admin, $deps, ['customer_id' => $customer->id]);

    $customer->refresh();
    $transaction = LoyaltyTransaction::firstOrFail();

    expect($customer->loyalty_points)->toBe(100)
        ->and($transaction->type)->toBe('earn')
        ->and($transaction->points)->toBe(100)
        ->and($transaction->balance_after)->toBe(100)
        ->and($transaction->sale_id)->toBe($sale->id);

    // A second sale adds to the running balance.
    loyaltyCheckout($this, $admin, $deps, ['customer_id' => $customer->id]);

    expect($customer->fresh()->loyalty_points)->toBe(200)
        ->and(LoyaltyTransaction::orderByDesc('id')->first()->balance_after)->toBe(200);
});

test('no points are earned without a member or an active program', function () {
    $company = Company::factory()->create();
    $admin = loyaltyAdmin($company);
    $deps = loyaltyDeps($company);

    $program = LoyaltyProgram::factory()->create(['company_id' => $company->id, 'points_per_currency' => '1.0000']);
    $customer = loyaltyCustomer($company, $deps['branch']);

    loyaltyCheckout($this, $admin, $deps);
    expect($customer->fresh()->loyalty_points)->toBe(0)
        ->and(LoyaltyTransaction::count())->toBe(0);

    $program->update(['is_active' => false]);
    loyaltyCheckout($this, $admin, $deps, ['customer_id' => $customer->id]);
    expect($customer->fresh()->loyalty_points)->toBe(0)
        ->and(LoyaltyTransaction::count())->toBe(0);
});

test('points can be redeemed at the till and never exceed the balance', function () {
    $company = Company::factory()->create();
    $admin = loyaltyAdmin($company);
    $deps = loyaltyDeps($company);

    LoyaltyProgram::factory()->create([
        'company_id' => $company->id,
        'points_per_currency' => '0.0000',
        'redemption_rate' => '100',
    ]);

    $customer = loyaltyCustomer($company, $deps['branch'], 250);

    // 250 points at 100 per ৳1 = ৳2.50 off a ৳400 sale.
    $quote = $this->actingAs($admin)->postJson(route('pos.quote'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'customer_id' => $customer->id,
        'redeem_points' => 250,
    ]);
    $quote->assertOk();
    expect($quote->json('data.points_redeemed'))->toBe(250)
        ->and($quote->json('data.points_value'))->toBe('2.50')
        ->and($quote->json('data.totals.grand_total'))->toBe('397.50')
        ->and($quote->json('data.points_available'))->toBe(250);

    $sale = loyaltyCheckout($this, $admin, $deps, [
        'customer_id' => $customer->id,
        'redeem_points' => 250,
        'payments' => [['method' => 'cash', 'amount' => '397.50']],
    ]);

    $redemption = LoyaltyTransaction::where('type', 'redeem')->firstOrFail();

    expect($sale->total_discount)->toBe('2.50')
        ->and($sale->total)->toBe('397.50')
        ->and($customer->fresh()->loyalty_points)->toBe(0)
        ->and($redemption->points)->toBe(-250)
        ->and($redemption->balance_after)->toBe(0)
        ->and($redemption->sale_id)->toBe($sale->id);

    // Spending more than the balance is refused before anything is written.
    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'customer_id' => $customer->id,
        'redeem_points' => 500,
        'payments' => [['method' => 'cash', 'amount' => '400']],
        'idempotency_key' => 'loyalty-'.uniqid(),
    ])->assertStatus(422)->assertJsonValidationErrors('redeem_points');

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'redeem_points' => 100,
        'payments' => [['method' => 'cash', 'amount' => '400']],
        'idempotency_key' => 'loyalty-'.uniqid(),
    ])->assertStatus(422)->assertJsonValidationErrors('redeem_points');
});

test('partial point values are rejected until they are worth a full unit', function () {
    $company = Company::factory()->create();
    $admin = loyaltyAdmin($company);
    $deps = loyaltyDeps($company);

    LoyaltyProgram::factory()->create([
        'company_id' => $company->id,
        'points_per_currency' => '0.0000',
        'redemption_rate' => '100',
    ]);

    $customer = loyaltyCustomer($company, $deps['branch'], 50);

    $this->actingAs($admin)->postJson(route('pos.quote'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'customer_id' => $customer->id,
        'redeem_points' => 50,
    ])->assertStatus(422)->assertJsonValidationErrors('redeem_points');
});

test('managers can grant, deduct and expire points from the member ledger', function () {
    $company = Company::factory()->create();
    $admin = loyaltyAdmin($company);
    $program = LoyaltyProgram::factory()->create(['company_id' => $company->id]);
    $customer = loyaltyCustomer($company, Branch::factory()->create(['company_id' => $company->id]), 100);

    $this->actingAs($admin)->patch(route('loyalty.adjust', $program), [
        'customer_id' => $customer->id,
        'type' => 'adjust',
        'points' => 40,
        'note' => 'Goodwill bonus',
    ])->assertSessionHasNoErrors();
    expect($customer->fresh()->loyalty_points)->toBe(140);

    $this->actingAs($admin)->patch(route('loyalty.adjust', $program), [
        'customer_id' => $customer->id,
        'type' => 'adjust',
        'points' => -15,
        'note' => 'Correction',
    ])->assertSessionHasNoErrors();
    expect($customer->fresh()->loyalty_points)->toBe(125);

    $this->actingAs($admin)->patch(route('loyalty.adjust', $program), [
        'customer_id' => $customer->id,
        'type' => 'expire',
        'points' => 25,
        'note' => 'Annual expiry',
    ])->assertSessionHasNoErrors();
    expect($customer->fresh()->loyalty_points)->toBe(100);

    expect(LoyaltyTransaction::where('type', 'adjust')->count())->toBe(2)
        ->and(LoyaltyTransaction::where('type', 'expire')->first()->points)->toBe(-25);

    // Draining more than the balance is refused.
    $this->actingAs($admin)->patch(route('loyalty.adjust', $program), [
        'customer_id' => $customer->id,
        'type' => 'adjust',
        'points' => -500,
        'note' => 'Too much',
    ])->assertSessionHasErrors('points');
    expect($customer->fresh()->loyalty_points)->toBe(100);
});

test('a member of another company cannot be adjusted', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $admin = loyaltyAdmin($company);
    $program = LoyaltyProgram::factory()->create(['company_id' => $company->id]);
    $foreign = loyaltyCustomer($other, Branch::factory()->create(['company_id' => $other->id]));

    $this->actingAs($admin)->patch(route('loyalty.adjust', $program), [
        'customer_id' => $foreign->id,
        'type' => 'adjust',
        'points' => 100,
    ])->assertSessionHasErrors('customer_id');
});

test('a completed return reverses the points the sale earned', function () {
    $company = Company::factory()->create();
    $admin = loyaltyAdmin($company);
    $deps = loyaltyDeps($company);

    LoyaltyProgram::factory()->create(['company_id' => $company->id, 'points_per_currency' => '1.0000']);
    $customer = loyaltyCustomer($company, $deps['branch']);

    $sale = loyaltyCheckout($this, $admin, $deps, ['customer_id' => $customer->id]);
    expect($customer->fresh()->loyalty_points)->toBe(400);

    $return = app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [[
            'sale_item_id' => SaleItem::where('sale_id', $sale->id)->firstOrFail()->id,
            'quantity' => '1',
        ]],
        'refund_method' => 'cash',
        'reason' => 'Damaged on arrival',
    ]);

    // No approval threshold is configured, so the return completes straight away.
    expect($return->status)->toBe('completed');

    expect($customer->fresh()->loyalty_points)->toBe(0);

    $reversal = LoyaltyTransaction::where('type', 'adjust')->firstOrFail();

    expect($reversal->points)->toBe(-400)
        ->and($reversal->balance_after)->toBe(0)
        ->and($reversal->note)->toContain('Reversed by return');
});

test('cross-company loyalty program access is rejected', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $foreignProgram = LoyaltyProgram::factory()->create(['company_id' => $other->id]);
    $admin = loyaltyAdmin($company);

    $this->actingAs($admin)->get(route('loyalty.show', $foreignProgram))->assertForbidden();
    $this->actingAs($admin)->get(route('loyalty.edit', $foreignProgram))->assertForbidden();
    $this->actingAs($admin)->patch(route('loyalty.update', $foreignProgram), ['name' => 'Hijacked'])->assertForbidden();
});
