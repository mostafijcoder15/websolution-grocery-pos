<?php

use App\Models\Brand;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;

function brandAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('company administrators can create a brand with a logo', function () {
    Storage::fake('public');
    $company = Company::factory()->create();

    $this->actingAs(brandAdmin($company))->post(route('brands.store'), [
        'name' => '  Pran  Foods ',
        'logo' => UploadedFile::fake()->image('logo.png'),
        'is_active' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $brand = Brand::first();
    expect($brand->company_id)->toBe($company->id)
        ->and($brand->name)->toBe('Pran Foods')
        ->and($brand->logo)->not->toBeNull()
        ->and($brand->is_active)->toBeTrue();
    Storage::disk('public')->assertExists($brand->logo);
});

test('brand names are unique per company but reusable across companies', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $admin = brandAdmin($company);

    Brand::factory()->create(['company_id' => $company->id, 'name' => 'Fresh']);

    // Exact, case and whitespace variants collide within the same company.
    foreach (['Fresh', 'fresh', '  FRESH  '] as $name) {
        $this->actingAs($admin)->post(route('brands.store'), ['name' => $name])
            ->assertSessionHasErrors('name');
    }

    // Same name in another company is valid.
    $this->actingAs(brandAdmin($other))->post(route('brands.store'), ['name' => 'Fresh'])
        ->assertRedirect()->assertSessionHasNoErrors();

    expect(Brand::where('name', 'Fresh')->count())->toBe(2);
});

test('cross-company brand access and logo changes are rejected', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();
    $foreignBrand = Brand::factory()->create(['company_id' => $otherCompany->id]);
    $admin = brandAdmin($company);

    $this->actingAs($admin)->get(route('brands.show', $foreignBrand))->assertForbidden();
    $this->actingAs($admin)->get(route('brands.edit', $foreignBrand))->assertForbidden();
    $this->actingAs($admin)->patch(route('brands.update', $foreignBrand), ['name' => 'Hijacked'])
        ->assertForbidden();
    $this->actingAs($admin)->patch(route('brands.status', $foreignBrand))
        ->assertForbidden();
    $this->actingAs($admin)->delete(route('brands.destroy', $foreignBrand))
        ->assertForbidden();

    expect($foreignBrand->refresh()->name)->not->toBe('Hijacked');
});

test('brand logos can be replaced and removed with file cleanup', function () {
    Storage::fake('public');
    $company = Company::factory()->create();
    $admin = brandAdmin($company);

    $this->actingAs($admin)->post(route('brands.store'), [
        'name' => 'Nestle',
        'logo' => UploadedFile::fake()->image('old.jpg'),
    ])->assertRedirect()->assertSessionHasNoErrors();

    $brand = Brand::first();
    $oldLogo = $brand->logo;

    $this->actingAs($admin)->patch(route('brands.update', $brand), [
        'name' => 'Nestle',
        'logo' => UploadedFile::fake()->image('new.png'),
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($brand->refresh()->logo)->not->toBe($oldLogo);
    Storage::disk('public')->assertMissing($oldLogo);
    Storage::disk('public')->assertExists($brand->refresh()->logo);

    $currentLogo = $brand->refresh()->logo;

    $this->actingAs($admin)->patch(route('brands.update', $brand), [
        'name' => 'Nestle',
        'remove_logo' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect($brand->refresh()->logo)->toBeNull();
    Storage::disk('public')->assertMissing($currentLogo);
});

test('brands referenced by products cannot be deleted', function () {
    $company = Company::factory()->create();
    $admin = brandAdmin($company);

    $used = Brand::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    Product::factory()->create(['company_id' => $company->id, 'brand_id' => $used->id, 'unit_id' => $unit->id]);

    $this->actingAs($admin)->delete(route('brands.destroy', $used))
        ->assertSessionHasErrors('brand');
    expect(Brand::whereKey($used->id)->exists())->toBeTrue();

    $free = Brand::factory()->create(['company_id' => $company->id]);
    $this->actingAs($admin)->delete(route('brands.destroy', $free))
        ->assertRedirect(route('brands.index'));
    expect(Brand::whereKey($free->id)->exists())->toBeFalse();
});

test('brand status can be toggled and listing supports search, filter and sort', function () {
    $company = Company::factory()->create();
    $admin = brandAdmin($company);

    Brand::factory()->create(['company_id' => $company->id, 'name' => 'Alpha Foods', 'created_at' => now()->subHour()]);
    $inactive = Brand::factory()->inactive()->create(['company_id' => $company->id, 'name' => 'Beta Dairy', 'created_at' => now()]);
    Brand::factory()->create(['company_id' => Company::factory()->create()->id, 'name' => 'Foreign Brand']);

    $this->actingAs($admin)->patch(route('brands.status', $inactive), ['is_active' => true])
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($inactive->refresh()->is_active)->toBeTrue();

    $this->actingAs($admin)->get(route('brands.index', ['search' => 'alpha']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('brands/index')
            ->where('brands.total', 1)
            ->where('summary.total', 2));

    $this->actingAs($admin)->get(route('brands.index', ['status' => 'inactive']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('brands.total', 0));

    $this->actingAs($admin)->get(route('brands.index', ['sort' => 'created', 'direction' => 'desc']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('brands.data.0.name', 'Beta Dairy'));
});

test('brand details expose product usage and management flags', function () {
    $company = Company::factory()->create();
    $admin = brandAdmin($company);

    $brand = Brand::factory()->create(['company_id' => $company->id, 'name' => 'Pran']);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    Product::factory()->count(2)->create(['company_id' => $company->id, 'brand_id' => $brand->id, 'unit_id' => $unit->id]);

    $this->actingAs($admin)->get(route('brands.show', $brand))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('brands/show')
            ->where('brand.id', $brand->id)
            ->where('brand.products_count', 2)
            ->where('canUpdate', true)
            ->where('canDelete', true));
});
