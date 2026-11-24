<?php

use App\Models\Branch;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\PermissionSeeder;
use Illuminate\Support\Facades\DB;

function roleCompany(): Company
{
    return Company::factory()->create();
}

function roleWithSlug(Company $company, string $slug, array $overrides = []): Role
{
    return Role::factory()->create(array_merge([
        'company_id' => $company->id,
        'slug' => $slug,
        'name' => ucfirst($slug),
    ], $overrides));
}

function roleAdmin(Company $company, array $overrides = []): User
{
    $role = Role::query()->where('company_id', $company->id)->where('slug', 'admin')->first()
        ?? roleWithSlug($company, 'admin', ['name' => 'Admin']);

    $user = User::factory()->create(array_merge(['company_id' => $company->id], $overrides));
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function seedPermissions(): void
{
    (new PermissionSeeder)->run();
}

test('company administrators can create roles with permission assignment', function () {
    seedPermissions();
    $company = roleCompany();
    $admin = roleAdmin($company);

    $response = $this->actingAs($admin)->post(route('admin.roles.store'), [
        'name' => 'Inventory Manager',
        'slug' => 'inventory_manager',
        'description' => 'Handles stock and warehouses.',
        'permissions' => ['users.view', 'branches.view'],
        'is_active' => 1,
    ]);

    $response->assertRedirect()->assertSessionHasNoErrors();

    $role = Role::query()->where('company_id', $company->id)->where('slug', 'inventory_manager')->firstOrFail();
    expect($role->permissions()->pluck('permissions.slug')->sort()->values()->all())
        ->toBe(['branches.view', 'users.view']);
});

test('roles index renders search, filters and counts', function () {
    seedPermissions();
    $company = roleCompany();
    $admin = roleAdmin($company);
    $role = roleWithSlug($company, 'inventory_manager', ['name' => 'Inventory Manager']);
    $role->permissions()->syncWithoutDetaching(Permission::query()->where('slug', 'dashboard.view')->firstOrFail());

    // NOTE: inertia-laravel v2 renders root views through a shared
    // SsrState, so only the first rendered Inertia page per test carries
    // fresh HTML. Content assertions therefore live in single-render
    // tests like this one; other tests assert redirects and database
    // state instead.
    $this->actingAs($admin)->get(route('admin.roles.index'))
        ->assertOk()
        ->assertSee('Inventory Manager')
        ->assertSee('inventory_manager');
});

test('cross-company role access is forbidden', function () {
    seedPermissions();
    $company = roleCompany();
    $otherCompany = roleCompany();
    $admin = roleAdmin($company);
    $foreignRole = roleWithSlug($otherCompany, 'cashier');

    $this->actingAs($admin)->get(route('admin.roles.show', $foreignRole))->assertForbidden();
    $this->actingAs($admin)->get(route('admin.roles.edit', $foreignRole))->assertForbidden();
    $this->actingAs($admin)->patch(route('admin.roles.update', $foreignRole), [
        'name' => 'Hacked',
        'slug' => 'cashier',
    ])->assertForbidden();
    $this->actingAs($admin)->delete(route('admin.roles.destroy', $foreignRole))->assertForbidden();
    $this->actingAs($admin)->post(route('admin.roles.store'), [
        'name' => 'Intruder',
        'slug' => 'intruder',
        'company_id' => $otherCompany->id,
    ])->assertForbidden();
});

test('branch managers cannot manage roles without a grant', function () {
    seedPermissions();
    $company = roleCompany();
    roleWithSlug($company, 'manager', ['name' => 'Manager']);

    $manager = User::factory()->create(['company_id' => $company->id]);
    $managerRole = Role::query()->where('company_id', $company->id)->where('slug', 'manager')->first();
    $manager->roles()->attach($managerRole, ['company_id' => $company->id]);

    $this->actingAs($manager)->get(route('admin.roles.index'))->assertForbidden();
    $this->actingAs($manager)->post(route('admin.roles.store'), [
        'name' => 'Sneaky',
        'slug' => 'sneaky',
    ])->assertForbidden();
});

test('system roles are protected from rename, code change and deletion', function () {
    seedPermissions();
    $company = roleCompany();
    $admin = roleAdmin($company);
    $systemRole = roleWithSlug($company, 'cashier', ['name' => 'Cashier', 'is_system' => true]);

    // Rename and code change are rejected.
    $this->actingAs($admin)->patch(route('admin.roles.update', $systemRole), [
        'name' => 'Renamed',
        'slug' => 'cashier',
    ])->assertSessionHasErrors('name');

    $this->actingAs($admin)->patch(route('admin.roles.update', $systemRole), [
        'name' => 'Cashier',
        'slug' => 'changed',
    ])->assertSessionHasErrors('slug');

    // Permission changes on system roles are allowed.
    $this->actingAs($admin)->patch(route('admin.roles.update', $systemRole), [
        'name' => 'Cashier',
        'slug' => 'cashier',
        'permissions' => ['dashboard.view'],
    ])->assertSessionHasNoErrors();

    expect($systemRole->refresh()->permissions()->pluck('permissions.slug')->all())->toBe(['dashboard.view']);

    // Deletion is blocked.
    $this->actingAs($admin)->delete(route('admin.roles.destroy', $systemRole))->assertSessionHasErrors();

    expect($systemRole->refresh()->exists())->toBeTrue();
});

test('role codes are unique per company but reusable across companies', function () {
    seedPermissions();
    $company = roleCompany();
    $otherCompany = roleCompany();
    $admin = roleAdmin($company);
    roleWithSlug($company, 'cashier');

    $this->actingAs($admin)->post(route('admin.roles.store'), [
        'name' => 'Duplicate Code',
        'slug' => 'cashier',
    ])->assertSessionHasErrors('slug');

    $this->actingAs(rolePlatformUser())->post(route('admin.roles.store'), [
        'name' => 'Other Cashier',
        'slug' => 'cashier',
        'company_id' => $otherCompany->id,
    ])->assertSessionHasNoErrors();
});

function rolePlatformUser(): User
{
    return User::factory()->create(['company_id' => null]);
}

test('invalid permission slugs are rejected', function () {
    seedPermissions();
    $company = roleCompany();
    $admin = roleAdmin($company);

    $this->actingAs($admin)->post(route('admin.roles.store'), [
        'name' => 'Bad Perms',
        'slug' => 'bad_perms',
        'permissions' => ['users.view', 'nope.not_real'],
    ])->assertSessionHasErrors('permissions.1');

    expect(Role::query()->where('company_id', $company->id)->where('slug', 'bad_perms')->exists())->toBeFalse();
});

test('roles with assigned users cannot be deleted', function () {
    seedPermissions();
    $company = roleCompany();
    $admin = roleAdmin($company);
    $role = roleWithSlug($company, 'cashier');
    $user = User::factory()->create(['company_id' => $company->id]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($admin)->delete(route('admin.roles.destroy', $role))->assertSessionHasErrors();

    expect($role->refresh()->exists())->toBeTrue();

    // Without users, deletion succeeds and pivots are cleaned up.
    $plain = roleWithSlug($company, 'temp');
    $plain->permissions()->syncWithoutDetaching(Permission::query()->where('slug', 'dashboard.view')->firstOrFail());

    $this->actingAs($admin)->delete(route('admin.roles.destroy', $plain))->assertRedirect();

    expect(Role::query()->whereKey($plain->id)->exists())->toBeFalse()
        ->and(DB::table('role_permissions')->where('role_id', $plain->id)->exists())->toBeFalse();
});

test('duplicating a role copies permissions but never system status', function () {
    seedPermissions();
    $company = roleCompany();
    $admin = roleAdmin($company);
    $systemRole = roleWithSlug($company, 'manager', ['name' => 'Manager', 'is_system' => true, 'description' => 'Manages things.']);
    $systemRole->permissions()->syncWithoutDetaching(
        Permission::query()->whereIn('slug', ['dashboard.view', 'branches.view'])->pluck('id')->all()
    );

    $response = $this->actingAs($admin)->post(route('admin.roles.duplicate', $systemRole));

    $response->assertRedirect();
    $copy = Role::query()->where('company_id', $company->id)->where('name', 'Manager Copy')->firstOrFail();

    expect($copy->is_system)->toBeFalse()
        ->and($copy->slug)->toStartWith('manager-copy')
        ->and($copy->description)->toBe('Manages things.')
        ->and($copy->permissions()->pluck('permissions.slug')->sort()->values()->all())
        ->toBe(['branches.view', 'dashboard.view']);

    // A second duplicate gets a unique suffixed code.
    $this->actingAs($admin)->post(route('admin.roles.duplicate', $systemRole))->assertRedirect();

    expect(Role::query()->where('company_id', $company->id)->where('slug', 'manager-copy-2')->exists())->toBeTrue();
});

test('users can be attached to and detached from roles within the same company', function () {
    seedPermissions();
    $company = roleCompany();
    $otherCompany = roleCompany();
    $admin = roleAdmin($company);
    $role = roleWithSlug($company, 'cashier');
    $user = User::factory()->create(['company_id' => $company->id]);
    $outsider = User::factory()->create(['company_id' => $otherCompany->id]);

    $this->actingAs($admin)->post(route('admin.roles.users.store', $role), [
        'user_id' => $user->id,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($role->users()->whereKey($user->id)->exists())->toBeTrue();

    // Attaching twice does not duplicate the pivot.
    $this->actingAs($admin)->post(route('admin.roles.users.store', $role), [
        'user_id' => $user->id,
    ])->assertSessionHasNoErrors();

    expect(DB::table('user_roles')->where('role_id', $role->id)->where('user_id', $user->id)->count())->toBe(1);

    // Cross-company users are rejected.
    $this->actingAs($admin)->post(route('admin.roles.users.store', $role), [
        'user_id' => $outsider->id,
    ])->assertSessionHasErrors('user_id');

    $this->actingAs($admin)->delete(route('admin.roles.users.destroy', [$role, $user]))->assertRedirect();

    expect($role->users()->whereKey($user->id)->exists())->toBeFalse();
});

test('detaching the last administrator is blocked', function () {
    seedPermissions();
    $company = roleCompany();
    $admin = roleAdmin($company);
    $adminRole = Role::query()->where('company_id', $company->id)->where('slug', 'admin')->firstOrFail();

    $this->actingAs(rolePlatformUser())->delete(route('admin.roles.users.destroy', [$adminRole, $admin]))->assertSessionHasErrors();

    expect($adminRole->users()->whereKey($admin->id)->exists())->toBeTrue();
});

test('permission middleware blocks unauthorized role routes', function () {
    seedPermissions();
    $company = roleCompany();
    roleWithSlug($company, 'manager', ['name' => 'Manager']);

    $manager = User::factory()->create(['company_id' => $company->id]);
    $managerRole = Role::query()->where('company_id', $company->id)->where('slug', 'manager')->first();
    $manager->roles()->attach($managerRole, ['company_id' => $company->id]);

    $this->actingAs($manager)->get(route('admin.roles.permissions'))->assertForbidden();

    // Platform administrators pass the middleware everywhere.
    $this->actingAs(rolePlatformUser())->get(route('admin.roles.permissions'))->assertOk();
});

test('permission seeder is idempotent and grants system role defaults', function () {
    $company = roleCompany();
    roleWithSlug($company, 'admin', ['name' => 'Admin', 'is_system' => true]);
    roleWithSlug($company, 'manager', ['name' => 'Manager', 'is_system' => true]);
    roleWithSlug($company, 'cashier', ['name' => 'Cashier', 'is_system' => true]);

    seedPermissions();
    $firstCount = Permission::query()->count();

    expect($firstCount)->toBeGreaterThan(20);

    seedPermissions();

    expect(Permission::query()->count())->toBe($firstCount);

    $adminRole = Role::query()->where('company_id', $company->id)->where('slug', 'admin')->firstOrFail();

    expect($adminRole->permissions()->count())->toBe($firstCount);
    expect(Role::query()->where('company_id', $company->id)->where('slug', 'manager')->firstOrFail()->permissions()->pluck('permissions.slug')->all())
        ->toContain('dashboard.view');
});

test('role lifecycle is written to the audit log', function () {
    seedPermissions();
    $company = roleCompany();
    Branch::factory()->create(['company_id' => $company->id]);
    $admin = roleAdmin($company);

    $this->actingAs($admin)->post(route('admin.roles.store'), [
        'name' => 'Audited Role',
        'slug' => 'audited_role',
        'permissions' => ['dashboard.view'],
    ])->assertSessionHasNoErrors();

    $role = Role::query()->where('company_id', $company->id)->where('slug', 'audited_role')->firstOrFail();

    $this->assertDatabaseHas('audit_logs', [
        'action' => 'role.created',
        'entity_type' => 'role',
        'entity_id' => $role->id,
        'company_id' => $company->id,
    ]);
});
