<?php

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Role;
use App\Models\User;

function auditAdmin(Company $company): User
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

function auditEntry(Company $company, Branch $branch, User $user, string $action = 'Expense Approved'): AuditLog
{
    return AuditLog::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'user_id' => $user->id,
        'action' => $action,
        'entity_type' => 'expense',
        'entity_id' => 1,
        'old_data' => ['status' => 'pending_approval'],
        'new_data' => ['status' => 'approved'],
        'ip_address' => '127.0.0.1',
        'user_agent' => 'Pest',
    ]);
}

test('company administrators can list and filter their audit trail', function () {
    $company = Company::factory()->create();
    $admin = auditAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    auditEntry($company, $branch, $admin, 'Expense Approved');
    auditEntry($company, $branch, $admin, 'Commission Paid');
    auditEntry(Company::factory()->create(), Branch::factory()->create(), User::factory()->create(), 'Foreign Action');

    $this->actingAs($admin)->get(route('admin.audit-logs.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('logs.total', 2));

    $this->actingAs($admin)->get(route('admin.audit-logs.index', ['search' => 'Commission']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('logs.total', 1));

    $this->actingAs($admin)->get(route('admin.audit-logs.index', ['entity_type' => 'expense', 'branch' => $branch->id, 'user' => $admin->id]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('logs.total', 2));
});

test('audit log details show before and after values', function () {
    $company = Company::factory()->create();
    $admin = auditAdmin($company);
    $log = auditEntry($company, Branch::factory()->create(['company_id' => $company->id]), $admin);

    $this->actingAs($admin)->get(route('admin.audit-logs.show', $log))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('log.action', 'Expense Approved')
            ->where('log.old_data.status', 'pending_approval')
            ->where('log.new_data.status', 'approved'));
});

test('company users cannot access another company audit trail', function () {
    $company = Company::factory()->create();
    $log = auditEntry(Company::factory()->create(), Branch::factory()->create(), User::factory()->create());

    $this->actingAs(auditAdmin($company))->get(route('admin.audit-logs.show', $log))->assertForbidden();
});

test('users without audit permission are blocked', function () {
    $company = Company::factory()->create();
    $staff = User::factory()->create(['company_id' => $company->id]);

    $this->actingAs($staff)->get(route('admin.audit-logs.index'))->assertForbidden();
});

test('platform administrators see every company trail', function () {
    $platform = User::factory()->create(['company_id' => null]);
    $first = Company::factory()->create();
    $second = Company::factory()->create();
    auditEntry($first, Branch::factory()->create(['company_id' => $first->id]), auditAdmin($first));
    auditEntry($second, Branch::factory()->create(['company_id' => $second->id]), auditAdmin($second));

    $this->actingAs($platform)->get(route('admin.audit-logs.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('logs.total', 2));
});
