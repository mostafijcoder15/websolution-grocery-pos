<?php

use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\Customer;
use App\Models\CustomerLedger;
use App\Models\Payment;
use App\Models\Role;
use App\Models\Sale;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\CustomerDueService;

function receivableAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function receivableCustomer(Company $company, Branch $branch, string $balance = '0'): Customer
{
    return Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Receivable Customer '.uniqid(),
        'phone' => '019'.str_pad((string) random_int(10000000, 99999999), 8, '0'),
        'opening_balance' => $balance,
        'current_balance' => $balance,
        'is_active' => true,
    ]);
}

function receivableSale(Company $company, Branch $branch, User $cashier, Customer $customer, string $total, string $due, string $saleDate): Sale
{
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $register = CashRegister::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Register '.uniqid(),
        'code' => 'REG-'.uniqid(),
        'is_active' => true,
    ]);
    $session = CashRegisterSession::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'register_id' => $register->id,
        'opened_by' => $cashier->id,
        'status' => 'open',
    ]);

    return Sale::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'register_session_id' => $session->id,
        'cashier_id' => $cashier->id,
        'customer_id' => $customer->id,
        'sale_no' => 'S-'.uniqid(),
        'sale_date' => $saleDate,
        'status' => 'completed',
        'payment_status' => $due === '0.00' ? 'paid' : 'partial',
        'subtotal' => $total,
        'total' => $total,
        'paid_amount' => bcsub($total, $due, 2),
        'due_amount' => $due,
        'created_by' => $cashier->id,
    ]);
}

test('overpayment allocates to sales and keeps the excess as advance', function () {
    $company = Company::factory()->create();
    $admin = receivableAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = receivableCustomer($company, $branch, '500');
    $sale = receivableSale($company, $branch, $admin, $customer, '400', '400', today()->toDateString());

    $this->actingAs($admin)->post(route('customers.payments.store', $customer), [
        'amount' => '600',
        'payment_method' => 'cash',
        'branch_id' => $branch->id,
    ])->assertSessionHasNoErrors();

    expect($sale->refresh()->payment_status)->toBe('paid')
        ->and($sale->refresh()->due_amount)->toBe('0.00')
        ->and($customer->refresh()->current_balance)->toBe('-100.00');

    $ledger = CustomerLedger::where('customer_id', $customer->id)->where('type', 'payment')->firstOrFail();
    expect($ledger->note)->toContain('advance');
});

test('reversing a collection restores dues and ledger chain', function () {
    $company = Company::factory()->create();
    $admin = receivableAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = receivableCustomer($company, $branch, '500');
    $sale = receivableSale($company, $branch, $admin, $customer, '500', '500', today()->toDateString());

    $this->actingAs($admin)->post(route('customers.payments.store', $customer), [
        'amount' => '300',
        'payment_method' => 'cash',
        'branch_id' => $branch->id,
    ])->assertSessionHasNoErrors();

    $payment = Payment::where('party_type', 'customer')->where('party_id', $customer->id)->firstOrFail();
    expect($customer->refresh()->current_balance)->toBe('200.00');

    $this->actingAs($admin)->patch(route('customers.payments.reverse', $payment), [
        'reason' => 'Wrong amount entered',
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($payment->refresh()->status)->toBe('cancelled')
        ->and($sale->refresh()->due_amount)->toBe('500.00')
        ->and($sale->refresh()->payment_status)->toBe('unpaid')
        ->and($customer->refresh()->current_balance)->toBe('500.00');

    $reversal = CustomerLedger::where('customer_id', $customer->id)->where('type', 'adjustment')->firstOrFail();
    expect($reversal->amount)->toBe('300.00');

    // Second reversal is blocked: no longer completed.
    $this->actingAs($admin)->patch(route('customers.payments.reverse', $payment))->assertStatus(422);

    // Reversed customers reappear on the due list.
    $this->actingAs($admin)->get(route('customers.due'))
        ->assertInertia(fn ($page) => $page->where('customers.total', 1));
});

test('credit sales post dues to the ledger via the due service', function () {
    $company = Company::factory()->create();
    $admin = receivableAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = receivableCustomer($company, $branch, '0');
    $sale = receivableSale($company, $branch, $admin, $customer, '800', '300', today()->toDateString());

    $entry = app(CustomerDueService::class)->postSale($sale, $admin);

    expect($entry->type)->toBe('sale')
        ->and($entry->amount)->toBe('300.00')
        ->and($customer->refresh()->current_balance)->toBe('300.00')
        ->and($customer->refresh()->total_visits)->toBe(1);

    // Fully paid and walk-in sales are no-ops.
    $paidSale = receivableSale($company, $branch, $admin, $customer, '100', '0.00', today()->toDateString());
    expect(app(CustomerDueService::class)->postSale($paidSale, $admin))->toBeNull();
});

test('reconcile command detects and repairs balance drift', function () {
    $company = Company::factory()->create();
    receivableAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = receivableCustomer($company, $branch, '400');
    CustomerLedger::query()->create([
        'company_id' => $company->id,
        'customer_id' => $customer->id,
        'type' => 'opening',
        'amount' => '400',
        'balance_before' => '0',
        'balance_after' => '400',
    ]);

    // Simulate an out-of-band write.
    $customer->update(['current_balance' => '999']);

    $this->artisan('customers:reconcile-balances', ['--company' => $company->id])
        ->assertFailed();

    $this->artisan('customers:reconcile-balances', ['--company' => $company->id, '--fix' => true])
        ->assertFailed();

    expect($customer->refresh()->current_balance)->toBe('400.00');

    $this->artisan('customers:reconcile-balances', ['--company' => $company->id])
        ->assertSuccessful();
});

test('aging buckets invoice dues and statement reconciles opening to closing', function () {
    $company = Company::factory()->create();
    $admin = receivableAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = receivableCustomer($company, $branch, '0');

    receivableSale($company, $branch, $admin, $customer, '200', '200', today()->subDays(10)->toDateString());
    receivableSale($company, $branch, $admin, $customer, '300', '300', today()->subDays(45)->toDateString());
    receivableSale($company, $branch, $admin, $customer, '400', '400', today()->subDays(100)->toDateString());
    $customer->update(['current_balance' => '900']);

    $this->actingAs($admin)->get(route('customers.aging'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('customers/aging/index')
            ->where('summary.bucket30', '200.00')
            ->where('summary.bucket60', '300.00')
            ->where('summary.bucketOver90', '400.00')
            ->where('summary.totalReceivable', '900.00'));

    $this->actingAs($admin)->get(route('customers.statement', $customer))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('customers/statement/index')
            ->where('summary.currentBalance', '900.00')
            ->where('openSales', fn ($sales) => count($sales) === 3));

    $outsider = receivableAdmin(Company::factory()->create());
    $this->actingAs($outsider)->get(route('customers.statement', $customer))->assertForbidden();
    $this->actingAs($outsider)->get(route('customers.aging'))->assertOk();
});
