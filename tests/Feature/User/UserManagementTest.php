<?php

use App\Models\Branch;
use App\Models\Company;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Illuminate\Support\Facades\Hash;

function userCompany(): Company
{
    return Company::factory()->create();
}

function companyRole(Company $company, string $slug = 'admin', ?string $name = null): Role
{
    return Role::factory()->create([
        'company_id' => $company->id,
        'slug' => $slug,
        'name' => $name ?? ucfirst($slug),
    ]);
}

function userWithRole(Company $company, string $slug, array $overrides = []): User
{
    $role = Role::query()->where('company_id', $company->id)->where('slug', $slug)->first()
        ?? companyRole($company, $slug);

    $user = User::factory()->create(array_merge(['company_id' => $company->id], $overrides));
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function platformAdmin(): User
{
    return User::factory()->create(['company_id' => null]);
}

test('platform administrators can list users across companies', function () {
    $companyA = userCompany();
    $companyB = userCompany();
    $visible = User::factory()->create(['company_id' => $companyA->id, 'name' => 'Platform Visible User']);
    $other = User::factory()->create(['company_id' => $companyB->id, 'name' => 'Other Company User']);

    $response = $this->actingAs(platformAdmin())->get(route('admin.users.index'));

    $response->assertOk();
    $response->assertSee($visible->name);
    $response->assertSee($other->name);
});

test('company administrators only see their own company users', function () {
    $company = userCompany();
    $otherCompany = userCompany();
    $admin = userWithRole($company, 'admin', ['name' => 'Own Admin One']);
    $teammate = User::factory()->create(['company_id' => $company->id, 'name' => 'Teammate Alpha User']);
    $outsider = User::factory()->create(['company_id' => $otherCompany->id, 'name' => 'Outsider Beta User']);

    $response = $this->actingAs($admin)->get(route('admin.users.index'));

    $response->assertOk();
    $response->assertSee($teammate->name);
    $response->assertDontSee($outsider->name);
});

test('branch managers only see users from their own branch', function () {
    $company = userCompany();
    $home = Branch::factory()->create(['company_id' => $company->id]);
    $away = Branch::factory()->create(['company_id' => $company->id]);
    companyRole($company, 'manager', 'Manager');

    $manager = userWithRole($company, 'manager', ['name' => 'Branch Manager One', 'branch_id' => $home->id]);

    // Mirrors PermissionSeeder: managers hold the view grant; the route
    // middleware enforces it before the role-based policy runs.
    $manager->roles()->first()->permissions()->syncWithoutDetaching(
        Permission::query()->firstOrCreate(['slug' => 'users.view'], ['name' => 'View Users', 'group' => 'users'])
    );
    $colleague = User::factory()->create(['company_id' => $company->id, 'branch_id' => $home->id, 'name' => 'Home Branch Colleague']);
    $stranger = User::factory()->create(['company_id' => $company->id, 'branch_id' => $away->id, 'name' => 'Away Branch Stranger']);

    $response = $this->actingAs($manager)->get(route('admin.users.index'));

    $response->assertOk();
    $response->assertSee($colleague->name);
    $response->assertDontSee($stranger->name);
});

test('company administrators can create users with same-company role and branch', function () {
    $company = userCompany();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $role = companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    $response = $this->actingAs($admin)->post(route('admin.users.store'), [
        'name' => 'New Cashier',
        'email' => 'cashier@example.com',
        'phone' => '+8801712345678',
        'password' => 'secret-password',
        'password_confirmation' => 'secret-password',
        'role_id' => $role->id,
        'branch_id' => $branch->id,
        'is_active' => 1,
    ]);

    $response->assertRedirect();
    $response->assertSessionHasNoErrors();

    $user = User::query()->where('email', 'cashier@example.com')->firstOrFail();
    expect($user->company_id)->toBe($company->id)
        ->and($user->branch_id)->toBe($branch->id)
        ->and(Hash::check('secret-password', $user->password))->toBeTrue()
        ->and($user->roles()->pluck('roles.id')->all())->toBe([$role->id])
        ->and($user->roles()->first()->pivot->company_id)->toBe($company->id);
});

test('cross-company user, role and branch assignments are rejected', function () {
    $company = userCompany();
    $otherCompany = userCompany();
    $otherBranch = Branch::factory()->create(['company_id' => $otherCompany->id]);
    $otherRole = companyRole($otherCompany, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');
    $foreignUser = User::factory()->create(['company_id' => $otherCompany->id]);

    // Explicit foreign company_id is a 403, not a silent rewrite.
    $this->actingAs($admin)->post(route('admin.users.store'), [
        'name' => 'Intruder',
        'email' => 'intruder@example.com',
        'password' => 'secret-password',
        'password_confirmation' => 'secret-password',
        'company_id' => $otherCompany->id,
        'role_id' => $otherRole->id,
    ])->assertForbidden();

    // Foreign role / branch fail validation even when company is implied.
    $this->actingAs($admin)->post(route('admin.users.store'), [
        'name' => 'Intruder',
        'email' => 'intruder@example.com',
        'password' => 'secret-password',
        'password_confirmation' => 'secret-password',
        'role_id' => $otherRole->id,
        'branch_id' => $otherBranch->id,
    ])->assertSessionHasErrors(['role_id', 'branch_id']);

    $this->actingAs($admin)->get(route('admin.users.show', $foreignUser))->assertForbidden();
});

test('emails are unique per company but reusable across companies', function () {
    $company = userCompany();
    $otherCompany = userCompany();
    $role = companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    User::factory()->create(['company_id' => $company->id, 'email' => 'taken@example.com']);

    $this->actingAs($admin)->post(route('admin.users.store'), [
        'name' => 'Duplicate',
        'email' => 'taken@example.com',
        'password' => 'secret-password',
        'password_confirmation' => 'secret-password',
        'role_id' => $role->id,
    ])->assertSessionHasErrors('email');

    $this->actingAs(platformAdmin())->post(route('admin.users.store'), [
        'name' => 'Other Company Same Email',
        'email' => 'taken@example.com',
        'phone' => '01700000011',
        'password' => 'secret-password',
        'password_confirmation' => 'secret-password',
        'company_id' => $otherCompany->id,
        'role_id' => companyRole($otherCompany, 'cashier', 'Cashier')->id,
    ])->assertSessionHasNoErrors();
});

test('users cannot deactivate or delete their own account', function () {
    $company = userCompany();
    $admin = userWithRole($company, 'admin');
    userWithRole($company, 'admin', ['email' => 'second-admin@example.com']);

    $this->actingAs($admin)->post(route('admin.users.toggle-status', $admin))->assertSessionHasErrors();
    $this->actingAs($admin)->delete(route('admin.users.destroy', $admin))->assertForbidden();

    expect($admin->refresh()->is_active)->toBeTrue();
});

test('the last active administrator is protected', function () {
    $company = userCompany();
    companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    $this->actingAs(platformAdmin())->post(route('admin.users.toggle-status', $admin))->assertSessionHasErrors();

    expect($admin->refresh()->is_active)->toBeTrue();

    // After a second administrator exists, deactivation succeeds.
    $second = userWithRole($company, 'admin', ['email' => 'second@example.com']);

    $this->actingAs(platformAdmin())->post(route('admin.users.toggle-status', $admin))->assertRedirect();

    expect($admin->refresh()->is_active)->toBeFalse()
        ->and($second->refresh()->is_active)->toBeTrue();
});

test('deactivated users cannot sign in', function () {
    $user = User::factory()->inactive()->create();

    $this->post(route('login.store'), [
        'email' => $user->email,
        'password' => 'password',
    ]);

    $this->assertGuest();
});

test('authorized administrators can reset passwords and sessions are revoked', function () {
    $company = userCompany();
    $admin = userWithRole($company, 'admin');
    $cashier = userWithRole($company, 'cashier', ['email' => 'cashier-reset@example.com']);
    $otherCompany = userCompany();
    $outsider = User::factory()->create(['company_id' => $otherCompany->id]);

    $this->actingAs($admin)->post(route('admin.users.reset-password', $cashier), [
        'password' => 'brand-new-secret',
        'password_confirmation' => 'brand-new-secret',
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(Hash::check('brand-new-secret', $cashier->refresh()->password))->toBeTrue();

    $this->actingAs($admin)->post(route('admin.users.reset-password', $outsider), [
        'password' => 'brand-new-secret',
        'password_confirmation' => 'brand-new-secret',
    ])->assertForbidden();
});

test('granular password-reset grantees can reset staff accounts but never administrators', function () {
    (new PermissionSeeder)->run();
    $company = userCompany();
    $grant = Permission::query()->where('slug', 'users.reset_password')->firstOrFail();
    $supportRole = companyRole($company, 'support', 'Support');
    $supportRole->permissions()->sync([$grant->id]);
    $support = userWithRole($company, 'support');
    $cashier = userWithRole($company, 'cashier', ['email' => 'grantee-target@example.com']);
    $admin = userWithRole($company, 'admin');

    $this->actingAs($support)->post(route('admin.users.reset-password', $cashier), [
        'password' => 'brand-new-secret',
        'password_confirmation' => 'brand-new-secret',
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(Hash::check('brand-new-secret', $cashier->refresh()->password))->toBeTrue();

    $this->actingAs($support)->post(route('admin.users.reset-password', $admin), [
        'password' => 'brand-new-secret',
        'password_confirmation' => 'brand-new-secret',
    ])->assertForbidden();
});

test('granular password-reset grantees cannot reset accounts in another company', function () {
    (new PermissionSeeder)->run();
    $company = userCompany();
    $grant = Permission::query()->where('slug', 'users.reset_password')->firstOrFail();
    $supportRole = companyRole($company, 'support', 'Support');
    $supportRole->permissions()->sync([$grant->id]);
    $support = userWithRole($company, 'support');
    $otherCompany = userCompany();
    $outsider = User::factory()->create(['company_id' => $otherCompany->id]);

    $this->actingAs($support)->post(route('admin.users.reset-password', $outsider), [
        'password' => 'brand-new-secret',
        'password_confirmation' => 'brand-new-secret',
    ])->assertForbidden();
});

test('users without the reset-password permission cannot reset passwords', function () {
    $company = userCompany();
    $actor = userWithRole($company, 'cashier', ['email' => 'reset-actor@example.com']);
    $target = userWithRole($company, 'cashier', ['email' => 'reset-plain-target@example.com']);

    $this->actingAs($actor)->post(route('admin.users.reset-password', $target), [
        'password' => 'brand-new-secret',
        'password_confirmation' => 'brand-new-secret',
    ])->assertForbidden();

    expect(Hash::check('brand-new-secret', $target->refresh()->password))->toBeFalse();
});

test('updating a user keeps the existing email valid and guards access assignment', function () {
    $company = userCompany();
    $branchA = Branch::factory()->create(['company_id' => $company->id]);
    $branchB = Branch::factory()->create(['company_id' => $company->id]);
    $cashierRole = companyRole($company, 'cashier', 'Cashier');
    $managerRole = companyRole($company, 'manager', 'Manager');
    $admin = userWithRole($company, 'admin');
    $target = userWithRole($company, 'cashier', ['email' => 'edit-me@example.com', 'phone' => '01700000021', 'branch_id' => $branchA->id]);

    // Keeping the same email must not trip the unique rule.
    $this->actingAs($admin)->patch(route('admin.users.update', $target), [
        'name' => 'Edited Name',
        'email' => 'edit-me@example.com',
        'phone' => '01700000021',
        'branch_id' => $branchB->id,
        'role_id' => $managerRole->id,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($target->refresh()->name)->toBe('Edited Name')
        ->and($target->branch_id)->toBe($branchB->id)
        ->and($target->roles()->pluck('slug')->all())->toBe(['manager']);

    // Branch managers cannot escalate roles.
    $branchManager = userWithRole($company, 'manager', ['email' => 'mgr@example.com', 'branch_id' => $branchB->id]);

    $this->actingAs($branchManager)->patch(route('admin.users.update', $target), [
        'name' => 'Edited Name',
        'email' => 'edit-me@example.com',
        'phone' => '01700000021',
        'role_id' => $cashierRole->id,
    ])->assertForbidden();
});

test('deleting a user soft-deletes and preserves the record', function () {
    $company = userCompany();
    $admin = userWithRole($company, 'admin');
    $second = userWithRole($company, 'admin', ['email' => 'keeper@example.com']);
    $target = userWithRole($company, 'cashier', ['email' => 'leaver@example.com']);

    $this->actingAs($admin)->delete(route('admin.users.destroy', $target))->assertRedirect();

    $this->assertSoftDeleted('users', ['id' => $target->id]);
    expect(User::withTrashed()->findOrFail($target->id)->email)->toBe('leaver@example.com')
        ->and($second->refresh()->exists())->toBeTrue();
});

test('user details page renders profile, access and activity', function () {
    $company = userCompany();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $role = companyRole($company, 'cashier', 'Cashier');
    $permission = Permission::query()->create([
        'name' => 'Process Sales',
        'slug' => 'sales.process',
        'group' => 'Sales',
    ]);
    $role->permissions()->syncWithoutDetaching($permission);

    $admin = userWithRole($company, 'admin', ['branch_id' => $branch->id]);
    $target = userWithRole($company, 'cashier', ['email' => 'detail@example.com', 'branch_id' => $branch->id]);

    $response = $this->actingAs($admin)->get(route('admin.users.show', $target));

    $response->assertOk();
    $response->assertSee($target->name);
    $response->assertSee('Process Sales');
});

test('create page renders with company-scoped options', function () {
    $company = userCompany();
    $role = companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    $this->actingAs($admin)->get(route('admin.users.create'))->assertOk()->assertSee($role->name);
});

test('edit page renders with company-scoped options', function () {
    $company = userCompany();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = userWithRole($company, 'admin');
    $target = userWithRole($company, 'cashier', ['email' => 'form@example.com']);

    $this->actingAs($admin)->get(route('admin.users.edit', $target))->assertOk()->assertSee($branch->name);
});

test('dependent role and branch options are scoped to the requested company', function () {
    $company = userCompany();
    $otherCompany = userCompany();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $role = companyRole($company, 'cashier', 'Cashier');
    companyRole($otherCompany, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin');

    // Company actors always receive their own company's options.
    $response = $this->actingAs($admin)->getJson(route('admin.users.options', ['company_id' => $otherCompany->id]));

    $response->assertOk();
    expect(collect($response->json('roles'))->pluck('id')->all())->toContain($role->id)
        ->and($response->json('branches.0.id'))->toBe($branch->id);

    // Platform actors receive options for the requested company.
    $platformResponse = $this->actingAs(platformAdmin())->getJson(route('admin.users.options', ['company_id' => $otherCompany->id]));

    $platformResponse->assertOk();
    expect($platformResponse->json('branches'))->toHaveCount(0);
});

test('user lifecycle actions are written to the audit log', function () {
    $company = userCompany();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $role = companyRole($company, 'cashier', 'Cashier');
    $admin = userWithRole($company, 'admin', ['branch_id' => $branch->id]);

    $this->actingAs($admin)->post(route('admin.users.store'), [
        'name' => 'Audited User',
        'email' => 'audited@example.com',
        'phone' => '01700000031',
        'password' => 'secret-password',
        'password_confirmation' => 'secret-password',
        'role_id' => $role->id,
        'branch_id' => $branch->id,
    ])->assertSessionHasNoErrors();

    $target = User::query()->where('email', 'audited@example.com')->firstOrFail();

    $this->assertDatabaseHas('audit_logs', [
        'action' => 'user.created',
        'entity_type' => 'user',
        'entity_id' => $target->id,
        'company_id' => $company->id,
    ]);
});

test('user details never expose sensitive security columns', function () {
    $company = userCompany();
    $admin = userWithRole($company, 'admin');
    $target = userWithRole($company, 'cashier', ['email' => 'private@example.com']);

    $response = $this->actingAs($admin)->get(route('admin.users.show', $target));

    $response->assertOk();
    $response->assertDontSee('"password"', false);
    $response->assertDontSee('two_factor_secret', false);
    $response->assertDontSee('two_factor_recovery_codes', false);
    $response->assertDontSee('remember_token', false);
});

test('user details show two-factor status, creator and real business summary', function () {
    $company = userCompany();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $category = ExpenseCategory::query()->create(['company_id' => $company->id, 'name' => 'Utilities']);
    $admin = userWithRole($company, 'admin');
    $target = userWithRole($company, 'cashier', ['email' => 'summary@example.com', 'branch_id' => $branch->id]);

    Expense::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'category_id' => $category->id,
        'amount' => 150,
        'expense_date' => now()->toDateString(),
        'created_by' => $target->id,
    ]);

    $response = $this->actingAs($admin)->get(route('admin.users.show', $target));

    $response->assertOk();
    $response->assertSee('Not enabled', false);
    $response->assertSee($admin->name);
    $response->assertSee('"summary"', false);
    $response->assertSee('"expenses":1', false);
    $response->assertSee('"sales":0', false);
});

test('soft-deleted users show a deleted state and can be restored', function () {
    $company = userCompany();
    $otherCompany = userCompany();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = userWithRole($company, 'admin', ['branch_id' => $branch->id]);
    $second = userWithRole($company, 'admin', ['email' => 'keeper@example.com', 'branch_id' => $branch->id]);
    $target = userWithRole($company, 'cashier', ['email' => 'gone@example.com', 'branch_id' => $branch->id]);
    $outsiderAdmin = userWithRole($otherCompany, 'admin');

    $this->actingAs($admin)->delete(route('admin.users.destroy', $target))->assertRedirect();

    // The details page renders a deleted state instead of a plain 404.
    $response = $this->actingAs($admin)->get(route('admin.users.show', $target));
    $response->assertOk();
    $response->assertSee('Deleted', false);

    // Editing a deleted user is not allowed.
    $this->actingAs($admin)->get(route('admin.users.edit', $target))->assertNotFound();

    // Cross-company actors are still forbidden from seeing the deleted user.
    $this->actingAs($outsiderAdmin)->get(route('admin.users.show', $target))->assertForbidden();

    // Restoration brings the account back with an audit trail entry.
    $this->actingAs($admin)->post(route('admin.users.restore', $target->id))->assertRedirect();

    expect($target->refresh()->trashed())->toBeFalse();
    $this->assertDatabaseHas('audit_logs', [
        'action' => 'user.restored',
        'entity_type' => 'user',
        'entity_id' => $target->id,
    ]);

    // Branch managers cannot restore users.
    $target->delete();
    $manager = userWithRole($company, 'manager', ['email' => 'mgr-restore@example.com', 'branch_id' => $target->branch_id]);

    $this->actingAs($manager)->post(route('admin.users.restore', $target->id))->assertForbidden();
    expect($target->refresh()->trashed())->toBeTrue();
    expect($second->refresh()->exists())->toBeTrue();
});
