<?php

use App\Models\Company;
use App\Models\CompanyDomain;
use App\Models\Currency;
use App\Models\Role;
use App\Models\User;
use Database\Seeders\CurrencySeeder;

function platformUser(): User
{
    return User::factory()->create(['company_id' => null]);
}

function companyAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('platform administrators can view and create companies', function () {
    $this->seed(CurrencySeeder::class);
    $user = platformUser();

    $this->actingAs($user)->get(route('admin.company.index'))->assertOk();

    $response = $this->actingAs($user)->post(route('admin.company.store'), [
        'name' => 'Dhaka Fresh Mart',
        'currency' => 'USD',
        'timezone' => 'Asia/Dhaka',
        'date_format' => 'YYYY-MM-DD',
        'fiscal_year_start_month' => 1,
    ]);

    $response->assertRedirect();
    expect(Company::where('slug', 'dhaka-fresh-mart')->exists())->toBeTrue();
});

test('company administrators cannot create companies or view another company', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();
    $user = companyAdmin($company);

    $this->actingAs($user)->get(route('admin.company.show', $otherCompany))->assertForbidden();
    $this->actingAs($user)->post(route('admin.company.store'), [
        'name' => 'Not Allowed',
        'currency' => 'USD',
        'timezone' => 'UTC',
        'date_format' => 'YYYY-MM-DD',
        'fiscal_year_start_month' => 1,
    ])->assertForbidden();
});

test('domains are normalized and only one primary domain is retained', function () {
    $company = Company::factory()->create();
    $user = platformUser();

    $this->actingAs($user)->post(route('admin.company.domains.store', $company), [
        'domain' => 'https://WWW.Example.COM/path',
        'is_primary' => true,
    ])->assertSessionHasNoErrors();

    $first = CompanyDomain::first();
    expect($first->domain)->toBe('www.example.com')->and($first->is_primary)->toBeTrue();

    $this->actingAs($user)->post(route('admin.company.domains.store', $company), [
        'domain' => 'pos.example.com',
        'is_primary' => true,
    ])->assertSessionHasNoErrors();

    expect($first->refresh()->is_primary)->toBeFalse()
        ->and(CompanyDomain::where('company_id', $company->id)->where('is_primary', true)->count())->toBe(1);
});

test('duplicate domains and invalid company settings are rejected', function () {
    $company = Company::factory()->create();
    CompanyDomain::create(['company_id' => $company->id, 'domain' => 'example.com']);

    $this->actingAs(platformUser())->post(route('admin.company.domains.store', $company), [
        'domain' => 'example.com',
    ])->assertSessionHasErrors('domain');

    $this->actingAs(platformUser())->post(route('admin.company.store'), [
        'name' => 'Invalid Company',
        'currency' => 'USD',
        'timezone' => 'UTC',
        'date_format' => 'invalid',
        'fiscal_year_start_month' => 13,
    ])->assertSessionHasErrors(['date_format', 'fiscal_year_start_month']);
});

test('platform administrators can update the company name and code', function () {
    $this->seed(CurrencySeeder::class);
    $company = Company::factory()->create();
    $other = Company::factory()->create();

    $payload = [
        'name' => 'ABC Grocery Limited',
        'slug' => 'abc-grocery',
        'currency' => 'USD',
        'timezone' => 'Asia/Dhaka',
        'date_format' => 'YYYY-MM-DD',
        'fiscal_year_start_month' => 1,
    ];

    $this->actingAs(platformUser())
        ->patch(route('admin.company.update', $company), $payload)
        ->assertRedirect()->assertSessionHasNoErrors();

    expect($company->refresh()->slug)->toBe('abc-grocery')
        ->and($company->refresh()->name)->toBe('ABC Grocery Limited');

    $this->actingAs(platformUser())
        ->patch(route('admin.company.update', $company), [
            ...$payload,
            'slug' => $other->slug,
        ])
        ->assertSessionHasErrors('slug');

    expect($company->refresh()->slug)->toBe('abc-grocery');
});

test('company creation presents the base currency first', function () {
    Currency::create(['code' => 'USD', 'name' => 'United States Dollar', 'symbol' => '$', 'decimal_places' => 2, 'is_base' => false, 'is_active' => true]);
    Currency::create(['code' => 'BDT', 'name' => 'Bangladeshi Taka', 'symbol' => '৳', 'decimal_places' => 2, 'is_base' => true, 'is_active' => true]);

    $this->actingAs(platformUser())
        ->get(route('admin.company.create'))
        ->assertInertia(fn ($page) => $page
            ->component('admin/companies/create')
            ->where('currencies.0.code', 'BDT')
            ->where('currencies.0.is_base', true));
});
