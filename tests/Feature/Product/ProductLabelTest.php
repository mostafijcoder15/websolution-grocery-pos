<?php

use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\Role;
use App\Models\Unit;
use App\Models\User;

function labelAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function labelProduct(Company $company, array $attributes = []): Product
{
    return Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => Category::factory()->create(['company_id' => $company->id])->id,
        'unit_id' => Unit::factory()->create(['company_id' => $company->id])->id,
        ...$attributes,
    ]);
}

test('guests are redirected from the label printer', function () {
    $this->get(route('products.print-labels'))->assertRedirect(route('login'));
    $this->get(route('products.print-labels.search'))->assertRedirect(route('login'));
});

test('permitted users see the label printer for their own company', function () {
    $company = Company::factory()->create(['name' => 'Fresh Mart Grocery']);
    $admin = labelAdmin($company);

    $this->actingAs($admin)->get(route('products.print-labels'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('products/print-labels')
            ->where('company.id', $company->id)
            ->where('company.name', 'Fresh Mart Grocery'));

    $this->actingAs(User::factory()->create(['company_id' => $company->id]))
        ->get(route('products.print-labels'))
        ->assertForbidden();
});

test('label search matches names, codes, skus and active barcodes', function () {
    $company = Company::factory()->create();
    $admin = labelAdmin($company);

    $rice = labelProduct($company, [
        'name' => 'Miniket Rice 5kg',
        'code' => 'RICE-5KG',
        'sku' => 'SKU-RICE-5',
        'price' => '450.5000',
    ]);
    ProductBarcode::query()->create([
        'product_id' => $rice->id,
        'code' => '8901234567890',
        'type' => 'primary',
        'is_primary' => true,
        'is_active' => true,
    ]);

    $sugar = labelProduct($company, ['name' => 'Sugar 1kg', 'code' => 'SUG-1KG']);
    ProductBarcode::query()->create([
        'product_id' => $sugar->id,
        'code' => '8909876543210',
        'type' => 'primary',
        'is_primary' => false,
        'is_active' => true,
    ]);

    $inactive = labelProduct($company, ['name' => 'Old Rice', 'code' => 'OLD-1', 'is_active' => false]);

    labelProduct(Company::factory()->create(), ['name' => 'Foreign Rice', 'code' => 'FOR-1']);

    $this->actingAs($admin)->getJson(route('products.print-labels.search', ['q' => 'Miniket']))
        ->assertOk()
        ->assertJsonPath('data.0.name', 'Miniket Rice 5kg')
        ->assertJsonPath('data.0.barcode', '8901234567890')
        ->assertJsonCount(1, 'data');

    $this->actingAs($admin)->getJson(route('products.print-labels.search', ['q' => '8909876543210']))
        ->assertOk()
        ->assertJsonPath('data.0.name', 'Sugar 1kg');

    $this->actingAs($admin)->getJson(route('products.print-labels.search', ['q' => 'SKU-RICE-5']))
        ->assertOk()
        ->assertJsonPath('data.0.name', 'Miniket Rice 5kg');

    $this->actingAs($admin)->getJson(route('products.print-labels.search', ['q' => 'Rice']))
        ->assertOk()
        ->assertJsonCount(1, 'data');

    expect($inactive->id)->not->toBeNull();
});

test('label search falls back to the product code when no barcode exists', function () {
    $company = Company::factory()->create();
    $admin = labelAdmin($company);

    labelProduct($company, ['name' => 'Plain Salt', 'code' => 'SALT-1']);

    $this->actingAs($admin)->getJson(route('products.print-labels.search', ['q' => 'Plain']))
        ->assertOk()
        ->assertJsonPath('data.0.barcode', 'SALT-1');
});
