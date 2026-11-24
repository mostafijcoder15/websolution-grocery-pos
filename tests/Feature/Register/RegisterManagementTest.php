<?php

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Payment;
use App\Models\RegisterTransaction;
use App\Models\Role;
use App\Models\User;

function registerAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::query()->firstOrCreate(
        ['company_id' => $company->id, 'slug' => 'admin'],
        ['name' => 'Admin', 'guard' => 'web', 'is_system' => true]
    );
    grantAllPermissions($role);
    $user->roles()->syncWithoutDetaching([$role->id => ['company_id' => $company->id]]);

    return $user;
}

function registerSetup(Company $company): array
{
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $register = CashRegister::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);

    return [$branch, $register];
}

function registerPayment(CashRegisterSession $session, string $method, string $amount, string $direction = 'in', string $status = 'completed'): Payment
{
    return Payment::query()->create([
        'company_id' => $session->company_id,
        'branch_id' => $session->branch_id,
        'register_session_id' => $session->id,
        'payment_method' => $method,
        'amount' => $amount,
        'direction' => $direction,
        'status' => $status,
        'paid_by' => $session->opened_by,
    ]);
}

test('company administrators can create registers with branch scoped codes', function () {
    $company = Company::factory()->create();
    $admin = registerAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->post(route('cash-registers.store'), [
        'branch_id' => $branch->id,
        'name' => 'Front Counter',
        'code' => ' r1 ',
        'location' => 'Ground floor',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $register = CashRegister::first();
    expect($register->code)->toBe('R1')->and($register->is_active)->toBeTrue();

    $this->actingAs($admin)->post(route('cash-registers.store'), [
        'branch_id' => $branch->id, 'name' => 'Duplicate', 'code' => 'R1',
    ])->assertSessionHasErrors('code');

    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);
    $this->actingAs($admin)->post(route('cash-registers.store'), [
        'branch_id' => $otherBranch->id, 'name' => 'Same code elsewhere', 'code' => 'R1',
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(CashRegister::count())->toBe(2);
});

test('register creation guards branch ownership and cashier assignment', function () {
    $company = Company::factory()->create();
    $admin = registerAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $foreignBranch = Branch::factory()->create();
    $foreignUser = User::factory()->create();

    $this->actingAs($admin)->post(route('cash-registers.store'), [
        'branch_id' => $foreignBranch->id, 'name' => 'Foreign Register', 'code' => 'X1',
    ])->assertSessionHasErrors('branch_id');

    $this->actingAs($admin)->post(route('cash-registers.store'), [
        'branch_id' => $branch->id, 'name' => 'Front', 'code' => 'R1', 'assigned_user_id' => $foreignUser->id,
    ])->assertSessionHasErrors('assigned_user_id');

    expect(CashRegister::count())->toBe(0);
});

test('registers with sessions cannot be deleted and open ones cannot be deactivated', function () {
    $company = Company::factory()->create();
    $admin = registerAdmin($company);
    [$branch, $register] = registerSetup($company);
    CashRegisterSession::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'register_id' => $register->id, 'opened_by' => $admin->id,
    ]);

    $this->actingAs($admin)->delete(route('cash-registers.destroy', $register))->assertSessionHasErrors('register');
    $this->actingAs($admin)->patch(route('cash-registers.status', $register), ['is_active' => false])->assertSessionHasErrors('register');
    expect($register->refresh()->is_active)->toBeTrue();
});

test('sessions open with one active session per register', function () {
    $company = Company::factory()->create();
    $admin = registerAdmin($company);
    [$branch, $register] = registerSetup($company);

    $this->actingAs($admin)->post(route('cash-registers.sessions.store'), [
        'register_id' => $register->id, 'opening_cash' => '5000.00',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $session = CashRegisterSession::first();
    expect($session->status)->toBe('open')->and($session->opened_by)->toBe($admin->id);

    $this->actingAs($admin)->post(route('cash-registers.sessions.store'), [
        'register_id' => $register->id, 'opening_cash' => '100',
    ])->assertSessionHasErrors('register_id');

    $inactive = CashRegister::factory()->inactive()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $this->actingAs($admin)->post(route('cash-registers.sessions.store'), [
        'register_id' => $inactive->id, 'opening_cash' => '100',
    ])->assertSessionHasErrors('register_id');
});

test('cash movements post ledger rows on open sessions only', function () {
    $company = Company::factory()->create();
    $admin = registerAdmin($company);
    [$branch, $register] = registerSetup($company);
    $session = CashRegisterSession::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'register_id' => $register->id, 'opened_by' => $admin->id,
    ]);

    foreach (['cash_in', 'cash_out', 'cash_drop', 'cash_replenishment'] as $type) {
        $this->actingAs($admin)->post(route('cash-registers.sessions.movements.store', $session), [
            'type' => $type, 'amount' => '100.00', 'note' => 'Test '.$type,
        ])->assertRedirect()->assertSessionHasNoErrors();
    }

    expect(RegisterTransaction::query()->where('session_id', $session->id)->count())->toBe(4);

    $this->actingAs($admin)->post(route('cash-registers.sessions.movements.store', $session), [
        'type' => 'sale_cash', 'amount' => '10',
    ])->assertSessionHasErrors('type');

    $session->forceFill(['status' => 'closed'])->save();
    $this->actingAs($admin)->post(route('cash-registers.sessions.movements.store', $session), [
        'type' => 'cash_in', 'amount' => '10',
    ])->assertSessionHasErrors('session');
});

test('closing reconciles live cash drawer math exactly once per source', function () {
    $company = Company::factory()->create();
    $creator = registerAdmin($company);
    $closer = registerAdmin($company);
    [$branch, $register] = registerSetup($company);
    $session = CashRegisterSession::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'register_id' => $register->id,
        'opened_by' => $creator->id, 'opening_cash' => '1000.00',
    ]);

    registerPayment($session, 'cash', '500.00', 'in');
    registerPayment($session, 'cash', '100.00', 'out');
    registerPayment($session, 'cash', '999.00', 'in', 'cancelled');
    registerPayment($session, 'card', '250.00', 'in');

    $this->actingAs($creator)->post(route('cash-registers.sessions.movements.store', $session), [
        'type' => 'cash_in', 'amount' => '200.00',
    ])->assertRedirect();

    // Approved cash expense posts exactly one ledger row; close must count it once.
    $category = ExpenseCategory::factory()->create(['company_id' => $company->id]);
    $expense = Expense::factory()->pending()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'category_id' => $category->id,
        'payment_method' => 'cash', 'register_session_id' => $session->id, 'amount' => '50.00', 'created_by' => $creator->id,
    ]);
    $this->actingAs($closer)->patch(route('expenses.approve', $expense))->assertRedirect()->assertSessionHasNoErrors();

    // 1000 + 500 - 100 + 200 - 50 = 1550. Cancelled payment and card sale excluded.
    $this->actingAs($closer)->patch(route('cash-registers.sessions.close', $session), [
        'actual_cash' => '1550.00',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $closed = $session->refresh();
    expect($closed->status)->toBe('closed')
        ->and($closed->expected_cash)->toBe('1550.00')
        ->and($closed->difference)->toBe('0.00')
        ->and($closed->closed_by)->toBe($closer->id)
        ->and(RegisterTransaction::query()->where('session_id', $session->id)->where('type', 'expense')->count())->toBe(1);

    $this->actingAs($closer)->patch(route('cash-registers.sessions.close', $session), [
        'actual_cash' => '1',
    ])->assertSessionHasErrors('session');
});

test('shortages and overages are recorded as the signed difference', function () {
    $company = Company::factory()->create();
    $admin = registerAdmin($company);
    [$branch, $register] = registerSetup($company);
    $session = CashRegisterSession::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'register_id' => $register->id,
        'opened_by' => $admin->id, 'opening_cash' => '100.00',
    ]);

    $this->actingAs($admin)->patch(route('cash-registers.sessions.close', $session), [
        'actual_cash' => '90.00',
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($session->refresh()->difference)->toBe('-10.00');
});

test('company users cannot access another company registers or sessions', function () {
    $company = Company::factory()->create();
    $register = CashRegister::factory()->create();
    $session = CashRegisterSession::factory()->create();

    $this->actingAs(registerAdmin($company))->get(route('cash-registers.show', $register))->assertForbidden();
    $this->actingAs(registerAdmin($company))->get(route('cash-registers.sessions.show', $session))->assertForbidden();
    $this->actingAs(registerAdmin($company))->patch(route('cash-registers.sessions.close', $session), ['actual_cash' => '1'])->assertForbidden();
});

test('users without session permission cannot move cash or close', function () {
    $company = Company::factory()->create();
    $admin = registerAdmin($company);
    [$branch, $register] = registerSetup($company);
    $session = CashRegisterSession::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'register_id' => $register->id, 'opened_by' => $admin->id,
    ]);
    $staff = User::factory()->create(['company_id' => $company->id]);

    $this->actingAs($staff)->post(route('cash-registers.sessions.movements.store', $session), [
        'type' => 'cash_in', 'amount' => '10',
    ])->assertForbidden();
    $this->actingAs($staff)->patch(route('cash-registers.sessions.close', $session), ['actual_cash' => '10'])->assertForbidden();
});

test('session lifecycle events are written to the audit log', function () {
    $company = Company::factory()->create();
    $admin = registerAdmin($company);
    [$branch, $register] = registerSetup($company);

    $this->actingAs($admin)->post(route('cash-registers.sessions.store'), [
        'register_id' => $register->id, 'opening_cash' => '100.00',
    ])->assertRedirect();

    $session = CashRegisterSession::first();

    $this->actingAs($admin)->post(route('cash-registers.sessions.movements.store', $session), [
        'type' => 'cash_in', 'amount' => '50.00',
    ])->assertRedirect();

    $this->actingAs($admin)->patch(route('cash-registers.sessions.close', $session), [
        'actual_cash' => '150.00',
    ])->assertRedirect();

    expect(AuditLog::query()->where('entity_type', 'cash_register_session')->where('entity_id', $session->id)->where('action', 'Register Session Opened')->exists())->toBeTrue();
    expect(AuditLog::query()->where('entity_type', 'register_transaction')->where('action', 'Register Cash Movement')->exists())->toBeTrue();
    expect(AuditLog::query()->where('entity_type', 'cash_register_session')->where('entity_id', $session->id)->where('action', 'Register Session Closed')->exists())->toBeTrue();
});
