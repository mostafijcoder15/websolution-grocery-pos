<?php

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeCommission;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Sale;
use App\Models\User;
use App\Models\Warehouse;
use Illuminate\Support\Str;

function commissionAdmin(Company $company): User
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

function commissionStaff(Company $company, array $slugs): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'staff-'.Str::random(6)]);
    $ids = collect($slugs)->map(fn (string $slug) => Permission::query()->firstOrCreate(
        ['slug' => $slug],
        ['name' => $slug, 'group' => 'commissions']
    )->id)->all();
    $role->permissions()->sync($ids);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function commissionSetup(Company $company): array
{
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $employee = Employee::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);

    return [$branch, $employee];
}

function commissionSale(Company $company, Branch $branch, User $cashier): Sale
{
    $warehouse = Warehouse::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Main Warehouse',
        'code' => 'WH-'.Str::random(4),
    ]);
    $register = CashRegister::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Counter 1',
        'code' => 'R1-'.Str::random(4),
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
        'sale_no' => 'S-'.Str::random(6),
        'sale_date' => now()->format('Y-m-d'),
        'total' => '2500.00',
        'paid_amount' => '2500.00',
    ]);
}

test('company administrators can create employees with unique codes', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->post(route('employees.store'), [
        'branch_id' => $branch->id,
        'employee_code' => ' emp-001 ',
        'designation' => 'Sales Assistant',
        'commission_rate' => '5.5',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $employee = Employee::first();
    expect($employee->company_id)->toBe($company->id)
        ->and($employee->employee_code)->toBe('EMP-001')
        ->and((float) $employee->commission_rate)->toBe(5.5);

    $this->actingAs($admin)->get(route('employees.show', $employee))->assertOk();
});

test('employee codes are unique per company and user links are guarded', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $user = User::factory()->create(['company_id' => $company->id]);
    $foreignUser = User::factory()->create();
    Employee::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'employee_code' => 'EMP-001', 'user_id' => $user->id]);

    $payload = ['branch_id' => $branch->id, 'employee_code' => 'EMP-001', 'commission_rate' => '5'];

    $this->actingAs($admin)->post(route('employees.store'), $payload)->assertSessionHasErrors('employee_code');
    $this->actingAs($admin)->post(route('employees.store'), [...$payload, 'employee_code' => 'EMP-002', 'user_id' => $foreignUser->id])->assertSessionHasErrors('user_id');
    $this->actingAs($admin)->post(route('employees.store'), [...$payload, 'employee_code' => 'EMP-002', 'user_id' => $user->id])->assertSessionHasErrors('user_id');
    $this->actingAs($admin)->post(route('employees.store'), [...$payload, 'employee_code' => 'EMP-003', 'commission_rate' => '150'])->assertSessionHasErrors('commission_rate');

    expect(Employee::count())->toBe(1);

    $otherCompany = Company::factory()->create();
    $otherBranch = Branch::factory()->create(['company_id' => $otherCompany->id]);
    $this->actingAs(commissionAdmin($otherCompany))->post(route('employees.store'), [
        'branch_id' => $otherBranch->id, 'employee_code' => 'EMP-001',
    ])->assertRedirect()->assertSessionHasNoErrors();
});

test('employees with unpaid commissions cannot be deleted', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);

    EmployeeCommission::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id,
    ]);

    $this->actingAs($admin)->delete(route('employees.destroy', $employee))->assertSessionHasErrors('employee');
    expect(Employee::query()->whereKey($employee->id)->exists())->toBeTrue();

    $this->actingAs($admin)->get(route('employees.show', $employee))->assertOk()->assertInertia(fn ($page) => $page->where('totals.pending', fn ($value) => (float) $value > 0));
});

test('percentage commissions compute the amount server side', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        'branch_id' => $branch->id,
        'employee_id' => $employee->id,
        'commission_type' => 'percentage',
        'sale_amount' => '2000.00',
        'commission_rate' => '5',
        'commission_amount' => '9999.99',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $commission = EmployeeCommission::first();
    expect($commission->status)->toBe('pending')
        ->and($commission->commission_amount)->toBe('100.00');
});

test('fixed commissions require a flat amount and percentage requires sale figures', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);

    $base = ['branch_id' => $branch->id, 'employee_id' => $employee->id];

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        ...$base, 'commission_type' => 'fixed', 'commission_amount' => '750.50',
    ])->assertRedirect()->assertSessionHasNoErrors();
    expect(EmployeeCommission::first()->commission_amount)->toBe('750.50');

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        ...$base, 'commission_type' => 'fixed',
    ])->assertSessionHasErrors('commission_amount');

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        ...$base, 'commission_type' => 'percentage', 'commission_rate' => '5',
    ])->assertSessionHasErrors('sale_amount');

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        ...$base, 'commission_type' => 'percentage', 'sale_amount' => '1000', 'commission_rate' => '150',
    ])->assertSessionHasErrors('commission_rate');

    expect(EmployeeCommission::count())->toBe(1);
});

test('commissions validate employee branch and sale ownership', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);
    $foreignEmployee = Employee::factory()->create();
    $foreignBranch = Branch::factory()->create();
    $sale = commissionSale($company, $branch, $admin);

    $base = ['commission_type' => 'percentage', 'sale_amount' => '1000', 'commission_rate' => '5'];

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        ...$base, 'branch_id' => $branch->id, 'employee_id' => $foreignEmployee->id,
    ])->assertSessionHasErrors('employee_id');

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        ...$base, 'branch_id' => $foreignBranch->id, 'employee_id' => $employee->id,
    ])->assertSessionHasErrors('branch_id');

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        ...$base, 'branch_id' => $branch->id, 'employee_id' => $employee->id, 'sale_id' => $sale->id + 99999,
    ])->assertSessionHasErrors('sale_id');

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        ...$base, 'branch_id' => $branch->id, 'employee_id' => $employee->id, 'sale_id' => $sale->id,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(EmployeeCommission::first()->sale_id)->toBe($sale->id);
});

test('inactive employees cannot earn new commissions', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);
    $employee->update(['is_active' => false]);

    $this->actingAs($admin)->post(route('expenses.commissions.store'), [
        'branch_id' => $branch->id,
        'employee_id' => $employee->id,
        'commission_type' => 'fixed',
        'commission_amount' => '100',
    ])->assertSessionHasErrors('employee_id');
});

test('approved commissions are locked against editing and deletion', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);
    $commission = EmployeeCommission::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id,
    ]);

    $this->actingAs($admin)->patch(route('expenses.commissions.update', $commission), [
        'branch_id' => $branch->id,
        'employee_id' => $employee->id,
        'commission_type' => 'fixed',
        'commission_amount' => '10',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $commission->forceFill(['status' => 'approved'])->save();

    $this->actingAs($admin)->patch(route('expenses.commissions.update', $commission), [
        'branch_id' => $branch->id,
        'employee_id' => $employee->id,
        'commission_type' => 'fixed',
        'commission_amount' => '10',
    ])->assertSessionHasErrors('commission');

    $this->actingAs($admin)->delete(route('expenses.commissions.destroy', $commission))->assertSessionHasErrors('commission');
});

test('approve and pay follow the pending approved paid lifecycle', function () {
    $company = Company::factory()->create();
    $creator = commissionAdmin($company);
    $approver = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);
    $commission = EmployeeCommission::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id,
    ]);

    $this->actingAs($approver)->patch(route('expenses.commissions.pay', $commission))->assertSessionHasErrors('status');

    $this->actingAs($creator)->patch(route('expenses.commissions.approve', $commission))->assertRedirect()->assertSessionHasNoErrors();
    $approved = $commission->refresh();
    expect($approved->status)->toBe('approved')->and($approved->approved_by)->toBe($creator->id);

    // A different approver completes the flow; creator self-approval is covered separately.
    $this->actingAs($approver)->patch(route('expenses.commissions.pay', $commission))->assertRedirect()->assertSessionHasNoErrors();
    $paid = $commission->refresh();
    expect($paid->status)->toBe('paid')->and($paid->paid_at)->not->toBeNull();

    $this->actingAs($approver)->patch(route('expenses.commissions.approve', $commission))->assertSessionHasErrors('status');
});

test('employees cannot approve their own commissions', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    [$branch] = commissionSetup($company);
    $staffUser = commissionStaff($company, ['commissions.view', 'commissions.approve']);
    $employee = Employee::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'user_id' => $staffUser->id,
    ]);
    $commission = EmployeeCommission::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id,
    ]);

    $this->actingAs($staffUser)->patch(route('expenses.commissions.approve', $commission))->assertSessionHasErrors('commission');
    expect($commission->refresh()->status)->toBe('pending');

    $this->actingAs($admin)->patch(route('expenses.commissions.approve', $commission))->assertRedirect()->assertSessionHasNoErrors();
});

test('company users cannot access another company commissions or employees', function () {
    $company = Company::factory()->create();
    $employee = Employee::factory()->create();
    $commission = EmployeeCommission::factory()->create();

    $this->actingAs(commissionAdmin($company))->get(route('employees.show', $employee))->assertForbidden();
    $this->actingAs(commissionAdmin($company))->get(route('expenses.commissions.show', $commission))->assertForbidden();
    $this->actingAs(commissionAdmin($company))->patch(route('expenses.commissions.approve', $commission))->assertForbidden();
});

test('users without payout permission cannot approve pay or export', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);
    $commission = EmployeeCommission::factory()->approved()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id, 'approved_by' => $admin->id,
    ]);
    $staff = commissionStaff($company, ['commissions.view']);

    $this->actingAs($staff)->patch(route('expenses.commissions.pay', $commission))->assertForbidden();
    $this->actingAs($staff)->patch(route('expenses.commissions.approve', EmployeeCommission::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id,
    ])))->assertForbidden();
    $this->actingAs(User::factory()->create(['company_id' => $company->id]))->get(route('expenses.commissions.export'))->assertForbidden();
});

test('commission summaries respect status and tenancy', function () {
    $company = Company::factory()->create();
    $admin = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);

    EmployeeCommission::factory()->approved()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id, 'commission_amount' => '200.00',
    ]);
    EmployeeCommission::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id, 'commission_amount' => '1000.00',
    ]);
    EmployeeCommission::factory()->paid()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id, 'commission_amount' => '50.00',
    ]);
    EmployeeCommission::factory()->approved()->create(['commission_amount' => '9999.00']);

    $this->actingAs($admin)->get(route('expenses.commissions.index'))->assertOk()->assertInertia(fn ($page) => $page
        ->where('summary.cards.pending', '1000.00')
        ->where('summary.cards.approved', '200.00')
        ->where('summary.cards.paid', '50.00'));
});

test('commission lifecycle events are written to the audit log', function () {
    $company = Company::factory()->create();
    $creator = commissionAdmin($company);
    $approver = commissionAdmin($company);
    [$branch, $employee] = commissionSetup($company);
    $commission = EmployeeCommission::factory()->create([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'employee_id' => $employee->id,
    ]);

    $this->actingAs($approver)->patch(route('expenses.commissions.approve', $commission))->assertRedirect();
    $this->actingAs($approver)->patch(route('expenses.commissions.pay', $commission))->assertRedirect();

    expect(AuditLog::query()->where('entity_type', 'employee_commission')->where('entity_id', $commission->id)->where('action', 'Commission Approved')->exists())->toBeTrue();
    expect(AuditLog::query()->where('entity_type', 'employee_commission')->where('entity_id', $commission->id)->where('action', 'Commission Paid')->exists())->toBeTrue();
    expect($creator->id)->not->toBe($approver->id);
});
