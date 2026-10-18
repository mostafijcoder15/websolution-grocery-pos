<?php

use App\Models\Branch;
use App\Models\Company;
use App\Models\Role;
use App\Models\User;

function branchAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('company administrators can create branches with same-company managers', function () {
    $company = Company::factory()->create();
    $manager = User::factory()->create(['company_id' => $company->id]);

    $this->actingAs(branchAdmin($company))->post(route('admin.branches.store'), [
        'name' => 'Downtown Branch',
        'code' => ' downtown ',
        'manager_id' => $manager->id,
        'is_active' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(Branch::first()->company_id)->toBe($company->id)
        ->and(Branch::first()->code)->toBe('DOWNTOWN')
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
    $admin = branchAdmin($company);

    $this->actingAs($admin)->post(route('admin.branches.store'), ['name' => 'Duplicate', 'code' => 'MAIN'])->assertSessionHasErrors('code');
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
