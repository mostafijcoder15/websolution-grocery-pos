<?php

use App\Models\Company;
use App\Models\Manufacturer;
use App\Models\Product;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;

function manufacturerAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('company administrators can create a manufacturer with contact and address details', function () {
    $company = Company::factory()->create();

    $this->actingAs(manufacturerAdmin($company))->post(route('manufacturers.store'), [
        'name' => '  ABC  Manufacturing ',
        'contact_person' => 'John Doe',
        'phone' => '01712345678',
        'email' => 'INFO@abcmfg.com',
        'website' => 'abcmfg.com',
        'address' => 'Plot 7, Industrial Area',
        'city' => 'Gazipur',
        'postal_code' => '1700',
        'country' => 'Bangladesh',
        'is_active' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $manufacturer = Manufacturer::first();
    expect($manufacturer->company_id)->toBe($company->id)
        ->and($manufacturer->name)->toBe('ABC Manufacturing')
        ->and($manufacturer->contact_person)->toBe('John Doe')
        ->and($manufacturer->email)->toBe('info@abcmfg.com')
        ->and($manufacturer->website)->toBe('https://abcmfg.com')
        ->and($manufacturer->city)->toBe('Gazipur')
        ->and($manufacturer->is_active)->toBeTrue();
});

test('manufacturer names are unique per company but reusable across companies', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $admin = manufacturerAdmin($company);

    Manufacturer::factory()->create(['company_id' => $company->id, 'name' => 'ABC Manufacturing']);

    foreach (['ABC Manufacturing', 'abc manufacturing', '  ABC   Manufacturing  '] as $name) {
        $this->actingAs($admin)->post(route('manufacturers.store'), ['name' => $name])
            ->assertSessionHasErrors('name');
    }

    $this->actingAs(manufacturerAdmin($other))->post(route('manufacturers.store'), ['name' => 'ABC Manufacturing'])
        ->assertRedirect()->assertSessionHasNoErrors();

    expect(Manufacturer::where('name', 'ABC Manufacturing')->count())->toBe(2);
});

test('manufacturer contact fields are validated', function () {
    $company = Company::factory()->create();
    $admin = manufacturerAdmin($company);

    $this->actingAs($admin)->post(route('manufacturers.store'), [
        'name' => 'Invalid Contact',
        'phone' => '12',
        'email' => 'not-an-email',
        'website' => 'not a url at all ___',
    ])->assertSessionHasErrors(['phone', 'email', 'website']);
});

test('cross-company manufacturer access is rejected', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();
    $foreign = Manufacturer::factory()->create(['company_id' => $otherCompany->id]);
    $admin = manufacturerAdmin($company);

    $this->actingAs($admin)->get(route('manufacturers.show', $foreign))->assertForbidden();
    $this->actingAs($admin)->get(route('manufacturers.edit', $foreign))->assertForbidden();
    $this->actingAs($admin)->patch(route('manufacturers.update', $foreign), ['name' => 'Hijacked'])
        ->assertForbidden();
    $this->actingAs($admin)->patch(route('manufacturers.status', $foreign))
        ->assertForbidden();
    $this->actingAs($admin)->delete(route('manufacturers.destroy', $foreign))
        ->assertForbidden();

    expect($foreign->refresh()->name)->not->toBe('Hijacked');
});

test('manufacturers referenced by products cannot be deleted', function () {
    $company = Company::factory()->create();
    $admin = manufacturerAdmin($company);

    $used = Manufacturer::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    Product::factory()->create(['company_id' => $company->id, 'manufacturer_id' => $used->id, 'unit_id' => $unit->id]);

    $this->actingAs($admin)->delete(route('manufacturers.destroy', $used))
        ->assertSessionHasErrors('manufacturer');
    expect(Manufacturer::whereKey($used->id)->exists())->toBeTrue();

    $free = Manufacturer::factory()->create(['company_id' => $company->id]);
    $this->actingAs($admin)->delete(route('manufacturers.destroy', $free))
        ->assertRedirect(route('manufacturers.index'));
    expect(Manufacturer::whereKey($free->id)->exists())->toBeFalse();
});

test('manufacturer status can be toggled and listing supports search, filter and sort', function () {
    $company = Company::factory()->create();
    $admin = manufacturerAdmin($company);

    Manufacturer::factory()->create(['company_id' => $company->id, 'name' => 'Alpha Foods Ltd', 'city' => 'Dhaka', 'created_at' => now()->subHour()]);
    $inactive = Manufacturer::factory()->inactive()->create(['company_id' => $company->id, 'name' => 'Beta Dairy Co', 'contact_person' => 'Jane Smith', 'created_at' => now()]);
    Manufacturer::factory()->create(['company_id' => Company::factory()->create()->id, 'name' => 'Foreign Corp']);

    $this->actingAs($admin)->patch(route('manufacturers.status', $inactive), ['is_active' => true])
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($inactive->refresh()->is_active)->toBeTrue();

    $this->actingAs($admin)->get(route('manufacturers.index', ['search' => 'jane']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('manufacturers/index')
            ->where('manufacturers.total', 1)
            ->where('summary.total', 2));

    $this->actingAs($admin)->get(route('manufacturers.index', ['search' => 'dhaka']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('manufacturers.total', 1));

    $this->actingAs($admin)->get(route('manufacturers.index', ['status' => 'inactive']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('manufacturers.total', 0));

    $this->actingAs($admin)->get(route('manufacturers.index', ['sort' => 'created', 'direction' => 'desc']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('manufacturers.data.0.name', 'Beta Dairy Co'));
});

test('manufacturer details expose contact, address and management flags', function () {
    $company = Company::factory()->create();
    $admin = manufacturerAdmin($company);

    $manufacturer = Manufacturer::factory()->create([
        'company_id' => $company->id,
        'name' => 'ABC Manufacturing',
        'phone' => '01712345678',
        'city' => 'Gazipur',
    ]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    Product::factory()->create(['company_id' => $company->id, 'manufacturer_id' => $manufacturer->id, 'unit_id' => $unit->id]);

    $this->actingAs($admin)->get(route('manufacturers.show', $manufacturer))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('manufacturers/show')
            ->where('manufacturer.id', $manufacturer->id)
            ->where('manufacturer.phone', '01712345678')
            ->where('manufacturer.products_count', 1)
            ->where('canUpdate', true)
            ->where('canDelete', true));
});
