<?php

use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\Customer;
use App\Models\CustomerLedger;
use App\Models\Payment;
use App\Models\PaymentAllocation;
use App\Models\Role;
use App\Models\Sale;
use App\Models\User;
use App\Models\Warehouse;

function duePaymentAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function createDueCustomer(Company $company, Branch $branch, string $balance = '1000'): Customer
{
    $admin = User::query()->where('company_id', $company->id)->first();

    return Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Due Customer '.uniqid(),
        'phone' => '017'.str_pad((string) random_int(10000000, 99999999), 8, '0'),
        'opening_balance' => $balance,
        'current_balance' => $balance,
        'is_active' => true,
    ]);
}

function createDueSale(Company $company, Branch $branch, User $cashier, Customer $customer, string $total = '600', string $paid = '200'): Sale
{
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $register = CashRegister::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Main Register '.uniqid(),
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

    $due = bcsub($total, $paid, 2);

    return Sale::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'register_session_id' => $session->id,
        'cashier_id' => $cashier->id,
        'customer_id' => $customer->id,
        'sale_no' => 'S-'.uniqid(),
        'sale_date' => today()->toDateString(),
        'status' => 'completed',
        'payment_status' => $due === '0.00' ? 'paid' : 'partial',
        'subtotal' => $total,
        'total' => $total,
        'paid_amount' => $paid,
        'due_amount' => $due,
        'created_by' => $cashier->id,
    ]);
}

test('staff can collect partial and full due payments with ledger entries', function () {
    $company = Company::factory()->create();
    $admin = duePaymentAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = createDueCustomer($company, $branch, '1000');

    $this->actingAs($admin)->post(route('customers.payments.store', $customer), [
        'amount' => '400',
        'payment_method' => 'cash',
        'branch_id' => $branch->id,
        'note' => 'First collection',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $customer->refresh();
    expect($customer->current_balance)->toBe('600.00');

    $payment = Payment::where('party_type', 'customer')->where('party_id', $customer->id)->firstOrFail();
    expect($payment->amount)->toBe('400.00')
        ->and($payment->payment_method)->toBe('cash')
        ->and($payment->direction)->toBe('in');

    $ledger = CustomerLedger::where('customer_id', $customer->id)->where('type', 'payment')->firstOrFail();
    expect($ledger->amount)->toBe('-400.00')
        ->and($ledger->balance_before)->toBe('1000.00')
        ->and($ledger->balance_after)->toBe('600.00');

    $this->actingAs($admin)->post(route('customers.payments.store', $customer), [
        'amount' => '600',
        'payment_method' => 'mobile',
        'branch_id' => $branch->id,
    ])->assertSessionHasNoErrors();

    expect($customer->refresh()->current_balance)->toBe('0.00');
});

test('due payments allocate to oldest sales first', function () {
    $company = Company::factory()->create();
    $admin = duePaymentAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = createDueCustomer($company, $branch, '1000');

    $saleA = createDueSale($company, $branch, $admin, $customer, '600', '200');
    $saleB = createDueSale($company, $branch, $admin, $customer, '600', '200');

    $this->actingAs($admin)->post(route('customers.payments.store', $customer), [
        'amount' => '500',
        'payment_method' => 'cash',
        'branch_id' => $branch->id,
    ])->assertSessionHasNoErrors();

    $payment = Payment::where('party_type', 'customer')->where('party_id', $customer->id)->orderByDesc('id')->firstOrFail();
    $allocations = PaymentAllocation::where('payment_id', $payment->id)->orderBy('allocatable_id')->get();

    expect($allocations->sum('amount'))->toBe(500.0);
    expect($allocations->where('allocatable_id', $saleA->id)->sum('amount'))->toBe(400.0);
    expect($allocations->where('allocatable_id', $saleB->id)->sum('amount'))->toBe(100.0);

    expect($saleA->refresh()->payment_status)->toBe('paid')
        ->and($saleB->refresh()->due_amount)->toBe('300.00');
});

test('overpayment is accepted as an advance credit', function () {
    $company = Company::factory()->create();
    $admin = duePaymentAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = createDueCustomer($company, $branch, '300');

    $this->actingAs($admin)->post(route('customers.payments.store', $customer), [
        'amount' => '500',
        'payment_method' => 'cash',
        'branch_id' => $branch->id,
    ])->assertSessionHasNoErrors();

    // No open sales: full amount becomes an advance (negative balance).
    expect($customer->refresh()->current_balance)->toBe('-200.00');

    $ledger = CustomerLedger::where('customer_id', $customer->id)->where('type', 'payment')->firstOrFail();
    expect($ledger->amount)->toBe('-500.00')
        ->and($ledger->balance_after)->toBe('-200.00');
    expect($ledger->note)->toContain('advance');
});

test('due payment validation blocks bad input', function () {
    $company = Company::factory()->create();
    $admin = duePaymentAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = createDueCustomer($company, $branch, '300');

    $this->actingAs($admin)->post(route('customers.payments.store', $customer), [
        'amount' => '0',
        'payment_method' => 'cash',
    ])->assertSessionHasErrors(['amount']);

    $this->actingAs($admin)->post(route('customers.payments.store', $customer), [
        'amount' => '100',
        'payment_method' => 'cheque',
    ])->assertSessionHasErrors(['payment_method']);

    expect($customer->refresh()->current_balance)->toBe('300.00');
    expect(Payment::where('party_type', 'customer')->count())->toBe(0);
});

test('due list payments list ledger and receipt are scoped', function () {
    $company = Company::factory()->create();
    $admin = duePaymentAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $customer = createDueCustomer($company, $branch, '250');

    $otherCompany = Company::factory()->create();
    $otherBranch = Branch::factory()->create(['company_id' => $otherCompany->id]);
    $outsider = duePaymentAdmin($otherCompany);
    $foreign = Customer::query()->create([
        'company_id' => $otherCompany->id,
        'branch_id' => $otherBranch->id,
        'name' => 'Foreign Due',
        'current_balance' => '999',
        'is_active' => true,
    ]);

    $this->actingAs($admin)->get(route('customers.due'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('customers/due/index')->where('customers.total', 1));

    $this->actingAs($admin)->post(route('customers.payments.store', $customer), [
        'amount' => '100',
        'payment_method' => 'cash',
        'branch_id' => $branch->id,
    ])->assertSessionHasNoErrors();

    $payment = Payment::where('party_type', 'customer')->where('party_id', $customer->id)->firstOrFail();

    $this->actingAs($admin)->get(route('customers.payments.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('customers/payments/index')->where('payments.total', 1));

    $this->actingAs($admin)->get(route('customers.payments.show', $payment))->assertOk()
        ->assertInertia(fn ($page) => $page->component('customers/payments/show'));

    $this->actingAs($admin)->get(route('customers.ledger.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('customers/ledger/index'));

    $this->actingAs($outsider)->get(route('customers.payments.show', $payment))->assertForbidden();
    $this->actingAs($outsider)->post(route('customers.payments.store', $customer), [
        'amount' => '10',
        'payment_method' => 'cash',
    ])->assertForbidden();

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'viewer']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->post(route('customers.payments.store', $customer), [
        'amount' => '10',
        'payment_method' => 'cash',
    ])->assertForbidden();
});
