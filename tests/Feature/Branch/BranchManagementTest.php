<?php

use App\Models\Branch;
use App\Models\Company;
use App\Models\Role;
use App\Models\User;
use App\Models\Warehouse;

function branchAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function branchManager(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id, 'branch_id' => null, 'is_active' => true]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'manager-'.uniqid()]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('only platform super admins can create branches', function () {
    $company = Company::factory()->create();
    $manager = User::factory()->create(['company_id' => $company->id]);
    $admin = branchAdmin($company);
    $managerUser = branchManager($company);
    $superAdmin = User::factory()->create(['company_id' => null]);

    // Managers may not create branches.
    $this->actingAs($managerUser)->post(route('admin.branches.store'), [
        'name' => 'Manager Branch',
        'code' => 'manager-branch',
    ])->assertForbidden();

    // Company admins may not create branches either.
    $this->actingAs($admin)->post(route('admin.branches.store'), [
        'name' => 'Downtown Branch',
        'code' => ' downtown ',
        'manager_id' => $manager->id,
        'is_active' => 1,
    ])->assertForbidden();

    expect(Branch::count())->toBe(0);

    // Only the platform super admin may.
    $this->actingAs($superAdmin)->post(route('admin.branches.store'), [
        'company_id' => $company->id,
        'name' => 'Uptown Branch',
        'code' => 'uptown',
        'manager_id' => $manager->id,
        'is_active' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(Branch::first()->code)->toBe('UPTOWN')
        ->and(Branch::first()->manager_id)->toBe($manager->id);
});

test('cross-company branches and managers are rejected', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $otherCompany->id]);
    $otherManager = User::factory()->create(['company_id' => $otherCompany->id]);
    $admin = branchAdmin($company);

    $this->actingAs($admin)->get(route('admin.branches.show', $branch))->assertForbidden();
    $this->actingAs($admin)->post(route('admin.branches.store'), [
        'company_id' => $otherCompany->id,
        'name' => 'Invalid branch',
        'code' => 'INVALID',
        'manager_id' => $otherManager->id,
    ])->assertForbidden();
});

test('branch codes are unique per company and main branch changes unset the previous main', function () {
    $company = Company::factory()->create();
    $main = Branch::factory()->main()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $superAdmin = User::factory()->create(['company_id' => null]);
    $admin = branchAdmin($company);

    $this->actingAs($superAdmin)->post(route('admin.branches.store'), ['company_id' => $company->id, 'name' => 'Duplicate', 'code' => 'MAIN'])->assertSessionHasErrors('code');
    $this->actingAs($admin)->patch(route('admin.branches.update', $branch), ['name' => $branch->name, 'code' => $branch->code, 'is_main' => 1, 'is_active' => 1])->assertRedirect()->assertSessionHasNoErrors();

    expect($main->refresh()->is_main)->toBeFalse()->and($branch->refresh()->is_main)->toBeTrue();
});

test('an active main branch cannot be deactivated without a replacement', function () {
    $company = Company::factory()->create();
    $main = Branch::factory()->main()->create(['company_id' => $company->id]);

    $this->actingAs(branchAdmin($company))->patch(route('admin.branches.update', $main), [
        'name' => $main->name,
        'code' => $main->code,
        'is_active' => 0,
    ])->assertSessionHasErrors('is_active');

    expect($main->refresh()->is_active)->toBeTrue();
});

test('platform super admins can delete an empty branch', function () {
    $company = Company::factory()->create();
    Branch::factory()->main()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $superAdmin = User::factory()->create(['company_id' => null]);

    $this->actingAs($superAdmin)
        ->delete(route('admin.branches.destroy', $branch))
        ->assertRedirect(route('admin.branches.index'));

    expect(Branch::query()->whereKey($branch->id)->exists())->toBeFalse();
});

test('company admins cannot delete branches', function () {
    $company = Company::factory()->create();
    Branch::factory()->main()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $this->actingAs(branchAdmin($company))
        ->delete(route('admin.branches.destroy', $branch))
        ->assertForbidden();

    expect(Branch::query()->whereKey($branch->id)->exists())->toBeTrue();
});

test('managers cannot delete branches', function () {
    $company = Company::factory()->create();
    Branch::factory()->main()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $this->actingAs(branchManager($company))
        ->delete(route('admin.branches.destroy', $branch))
        ->assertForbidden();

    expect(Branch::query()->whereKey($branch->id)->exists())->toBeTrue();
});

test('company admins cannot delete branches of another company', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();
    Branch::factory()->main()->create(['company_id' => $otherCompany->id]);
    $branch = Branch::factory()->create(['company_id' => $otherCompany->id]);

    $this->actingAs(branchAdmin($company))
        ->delete(route('admin.branches.destroy', $branch))
        ->assertForbidden();

    expect(Branch::query()->whereKey($branch->id)->exists())->toBeTrue();
});

test('main branch cannot be deleted even by platform super admins', function () {
    $company = Company::factory()->create();
    $main = Branch::factory()->main()->create(['company_id' => $company->id]);
    Branch::factory()->create(['company_id' => $company->id]);
    $superAdmin = User::factory()->create(['company_id' => null]);

    $this->actingAs($superAdmin)
        ->delete(route('admin.branches.destroy', $main))
        ->assertSessionHasErrors('branch');

    expect(Branch::query()->whereKey($main->id)->exists())->toBeTrue();
});

test('a company must keep at least one branch', function () {
    $company = Company::factory()->create();
    $only = Branch::factory()->create(['company_id' => $company->id]);
    $superAdmin = User::factory()->create(['company_id' => null]);

    $this->actingAs($superAdmin)
        ->delete(route('admin.branches.destroy', $only))
        ->assertSessionHasErrors('branch');

    expect(Branch::query()->whereKey($only->id)->exists())->toBeTrue();
});

test('branch with a warehouse cannot be deleted', function () {
    $company = Company::factory()->create();
    Branch::factory()->main()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $superAdmin = User::factory()->create(['company_id' => null]);

    $this->actingAs($superAdmin)
        ->delete(route('admin.branches.destroy', $branch))
        ->assertSessionHasErrors('branch');

    expect(Branch::query()->whereKey($branch->id)->exists())->toBeTrue();
});

test('branch with assigned users cannot be deleted', function () {
    $company = Company::factory()->create();
    Branch::factory()->main()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    User::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $superAdmin = User::factory()->create(['company_id' => null]);

    $this->actingAs($superAdmin)
        ->delete(route('admin.branches.destroy', $branch))
        ->assertSessionHasErrors('branch');

    expect(Branch::query()->whereKey($branch->id)->exists())->toBeTrue();
});
