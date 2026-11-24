<?php

use App\Models\Company;
use App\Models\Currency;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;

function currencyPlatformUser(): User
{
    return User::factory()->create(['company_id' => null]);
}

function currencyCompanyAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function currencyCompanyManager(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'manager']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function currencyPayload(array $overrides = []): array
{
    return [
        'code' => 'EUR',
        'name' => 'Euro',
        'symbol' => '€',
        'decimal_places' => 2,
        'is_active' => 1,
        ...$overrides,
    ];
}

test('platform administrators can create currencies with normalized codes', function () {
    $this->actingAs(currencyPlatformUser())->post(route('admin.currencies.store'), currencyPayload(['code' => ' eur ']))
        ->assertRedirect()->assertSessionHasNoErrors();

    $currency = Currency::where('code', 'EUR')->firstOrFail();
    expect($currency->name)->toBe('Euro')
        ->and($currency->symbol)->toBe('€')
        ->and($currency->is_base)->toBeFalse();
});

test('currency codes must be exactly three letters and unique', function () {
    Currency::factory()->create(['code' => 'USD']);
    $user = currencyPlatformUser();

    foreach (['US', 'USDD', 'B@T', '123'] as $code) {
        $this->actingAs($user)->post(route('admin.currencies.store'), currencyPayload(['code' => $code]))
            ->assertSessionHasErrors('code');
    }

    $this->actingAs($user)->post(route('admin.currencies.store'), currencyPayload(['code' => 'USD']))
        ->assertSessionHasErrors('code');

    $this->actingAs($user)->post(route('admin.currencies.store'), currencyPayload(['name' => 'x']))
        ->assertSessionHasErrors('name');

    $this->actingAs($user)->post(route('admin.currencies.store'), currencyPayload(['decimal_places' => 5]))
        ->assertSessionHasErrors('decimal_places');

    expect(Currency::where('code', 'EUR')->exists())->toBeFalse();
});

test('setting a new base currency unsets the previous base atomically', function () {
    Currency::factory()->base()->create(['code' => 'BDT']);
    $user = currencyPlatformUser();

    $this->actingAs($user)->post(route('admin.currencies.store'), currencyPayload(['code' => 'USD', 'is_base' => 1]))
        ->assertRedirect()->assertSessionHasNoErrors();

    expect(Currency::where('is_base', true)->count())->toBe(1)
        ->and(Currency::where('code', 'USD')->firstOrFail()->is_base)->toBeTrue()
        ->and(Currency::where('code', 'BDT')->firstOrFail()->is_base)->toBeFalse();

    $this->actingAs($user)->patch(route('admin.currencies.set-base', Currency::where('code', 'BDT')->firstOrFail()))
        ->assertRedirect()->assertSessionHasNoErrors();

    expect(Currency::where('is_base', true)->count())->toBe(1)
        ->and(Currency::where('code', 'BDT')->firstOrFail()->is_base)->toBeTrue();
});

test('the base currency cannot be deactivated, unset or deleted', function () {
    $base = Currency::factory()->base()->create(['code' => 'BDT']);
    $user = currencyPlatformUser();

    $this->actingAs($user)->patch(route('admin.currencies.status', $base), ['is_active' => 0])
        ->assertSessionHasErrors('is_active');

    $this->actingAs($user)->patch(route('admin.currencies.update', $base), [
        ...currencyPayload(['code' => 'BDT']),
        'is_base' => 0,
    ])->assertSessionHasErrors('is_base');

    $this->actingAs($user)->delete(route('admin.currencies.destroy', $base))
        ->assertSessionHasErrors('code');

    expect($base->refresh()->is_base)->toBeTrue()
        ->and($base->refresh()->is_active)->toBeTrue()
        ->and(Currency::where('code', 'BDT')->exists())->toBeTrue();
});

test('currencies used by financial records cannot be deleted', function () {
    $company = Company::factory()->create(['currency' => 'USD']);
    Currency::factory()->create(['code' => 'USD']);
    $unused = Currency::factory()->create(['code' => 'EUR']);
    $user = currencyPlatformUser();

    $this->actingAs($user)->delete(route('admin.currencies.destroy', Currency::where('code', 'USD')->firstOrFail()))
        ->assertSessionHasErrors('code');

    expect(Currency::where('code', 'USD')->exists())->toBeTrue();

    $this->actingAs($user)->delete(route('admin.currencies.destroy', $unused))
        ->assertRedirect()->assertSessionHasNoErrors();

    expect($company->refresh()->exists())->toBeTrue()
        ->and(Currency::where('code', 'EUR')->exists())->toBeFalse();
});

test('company admins can fully manage global currencies', function () {
    $company = Company::factory()->create();
    Currency::factory()->base()->create(['code' => 'BDT']);
    $admin = currencyCompanyAdmin($company);

    $this->actingAs($admin)->get(route('admin.currencies.create'))->assertOk();

    $this->actingAs($admin)->post(route('admin.currencies.store'), currencyPayload(['code' => 'EUR']))
        ->assertRedirect()->assertSessionHasNoErrors();

    $currency = Currency::where('code', 'EUR')->firstOrFail();

    $this->actingAs($admin)->get(route('admin.currencies.edit', $currency))->assertOk();

    $this->actingAs($admin)->patch(route('admin.currencies.update', $currency), currencyPayload(['code' => 'EUR', 'name' => 'Euro Updated']))
        ->assertRedirect()->assertSessionHasNoErrors();

    expect($currency->refresh()->name)->toBe('Euro Updated');

    $this->actingAs($admin)->patch(route('admin.currencies.set-base', $currency))
        ->assertRedirect()->assertSessionHasNoErrors();

    expect($currency->refresh()->is_base)->toBeTrue()
        ->and(Currency::where('is_base', true)->count())->toBe(1);

    $unused = Currency::factory()->create(['code' => 'INR']);
    $this->actingAs($admin)->delete(route('admin.currencies.destroy', $unused))
        ->assertRedirect()->assertSessionHasNoErrors();

    expect(Currency::where('code', 'INR')->exists())->toBeFalse();
});

test('non-admin company users can view but cannot manage currencies', function () {
    $company = Company::factory()->create();
    $currency = Currency::factory()->create(['code' => 'USD']);
    $manager = currencyCompanyManager($company);

    // Mirrors PermissionSeeder: managers hold the view grant; the route
    // middleware enforces it before the role-based policy runs.
    $manager->roles()->first()->permissions()->syncWithoutDetaching(
        Permission::query()->firstOrCreate(['slug' => 'currencies.view'], ['name' => 'View Currencies', 'group' => 'currencies'])
    );

    $this->actingAs($manager)->get(route('admin.currencies.index'))->assertOk();
    $this->actingAs($manager)->get(route('admin.currencies.show', $currency))->assertOk();
    $this->actingAs($manager)->get(route('admin.currencies.create'))->assertForbidden();
    $this->actingAs($manager)->post(route('admin.currencies.store'), currencyPayload())->assertForbidden();
    $this->actingAs($manager)->patch(route('admin.currencies.update', $currency), currencyPayload())->assertForbidden();
    $this->actingAs($manager)->delete(route('admin.currencies.destroy', $currency))->assertForbidden();
});

test('currency pages render for authorized users', function () {
    $currency = Currency::factory()->base()->create(['code' => 'BDT']);
    $user = currencyPlatformUser();

    $this->actingAs($user)->get(route('admin.currencies.index'))
        ->assertOk()->assertInertia(fn ($page) => $page
        ->component('admin/currencies/index')
        ->has('summary'));

    $this->actingAs($user)->get(route('admin.currencies.create'))
        ->assertOk()->assertInertia(fn ($page) => $page
        ->component('admin/currencies/create'));

    $this->actingAs($user)->get(route('admin.currencies.show', $currency))
        ->assertOk()->assertInertia(fn ($page) => $page
        ->component('admin/currencies/show')
        ->where('currency.code', 'BDT'));

    $this->actingAs($user)->get(route('admin.currencies.edit', $currency))
        ->assertOk()->assertInertia(fn ($page) => $page
        ->component('admin/currencies/edit'));

    $company = Company::factory()->create();
    $companyAdmin = currencyCompanyAdmin($company);
    $this->actingAs($companyAdmin)->get(route('admin.currencies.create'))->assertOk();
    $this->actingAs($companyAdmin)->get(route('admin.currencies.edit', $currency))->assertOk();

    $managerCompany = Company::factory()->create();
    $manager = currencyCompanyManager($managerCompany);
    $this->actingAs($manager)->get(route('admin.currencies.create'))->assertForbidden();
    $this->actingAs($manager)->get(route('admin.currencies.edit', $currency))->assertForbidden();
});

test('currency list supports search, status and base filters', function () {
    Currency::factory()->base()->create(['code' => 'BDT', 'name' => 'Bangladeshi Taka']);
    Currency::factory()->inactive()->create(['code' => 'USD', 'name' => 'US Dollar']);

    $user = currencyPlatformUser();

    $this->actingAs($user)->get(route('admin.currencies.index', ['search' => 'taka']))
        ->assertOk()->assertInertia(fn ($page) => $page
        ->component('admin/currencies/index')
        ->where('currencies.total', 1)
        ->where('currencies.data.0.code', 'BDT'));

    $this->actingAs($user)->get(route('admin.currencies.index', ['status' => 'inactive']))
        ->assertOk()->assertInertia(fn ($page) => $page
        ->where('currencies.total', 1)
        ->where('currencies.data.0.code', 'USD'));

    $this->actingAs($user)->get(route('admin.currencies.index', ['base' => 'base']))
        ->assertOk()->assertInertia(fn ($page) => $page
        ->where('currencies.total', 1)
        ->where('summary.base', 'BDT'));
});
