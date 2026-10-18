<?php

use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\Tax;
use App\Models\User;

function taxAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('company administrators can create and view percentage and fixed taxes', function () {
    $company = Company::factory()->create();
    $admin = taxAdmin($company);

    $this->actingAs($admin)->post(route('taxes.store'), [
        'name' => ' VAT ', 'code' => 'VAT15', 'rate' => '15.0000', 'type' => 'percentage', 'is_compound' => true, 'is_active' => true,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $tax = Tax::first();
    expect($tax->company_id)->toBe($company->id)->and($tax->name)->toBe('VAT')->and($tax->is_compound)->toBeTrue();

    $this->actingAs($admin)->get(route('taxes.show', $tax))->assertOk()->assertInertia(fn ($page) => $page->component('taxes/show')->where('tax.name', 'VAT'));
});

test('tax validation rejects unsupported types and excessive precision', function () {
    $company = Company::factory()->create();

    $this->actingAs(taxAdmin($company))->post(route('taxes.store'), [
        'name' => '', 'rate' => '12.12345', 'type' => 'invalid',
    ])->assertSessionHasErrors(['name', 'rate', 'type']);
});

test('tax listing is company scoped and supports search and filters', function () {
    $company = Company::factory()->create();
    $admin = taxAdmin($company);
    Tax::factory()->create(['company_id' => $company->id, 'name' => 'VAT', 'code' => 'VAT15']);
    Tax::factory()->fixed()->inactive()->create(['company_id' => $company->id, 'name' => 'Service Fee']);
    Tax::factory()->create(['company_id' => Company::factory()->create()->id, 'name' => 'Foreign VAT']);

    $this->actingAs($admin)->get(route('taxes.index', ['search' => 'VAT']))->assertInertia(fn ($page) => $page->where('taxes.total', 1)->where('summary.total', 2));
    $this->actingAs($admin)->get(route('taxes.index', ['type' => 'fixed', 'status' => 'inactive']))->assertInertia(fn ($page) => $page->where('taxes.total', 1));
});

test('tax assignment syncs products, rejects foreign products, and avoids duplicates', function () {
    $company = Company::factory()->create();
    $admin = taxAdmin($company);
    $tax = Tax::factory()->create(['company_id' => $company->id]);
    $products = Product::factory()->count(2)->create(['company_id' => $company->id]);
    $foreign = Product::factory()->create();

    $this->actingAs($admin)->put(route('taxes.assign', $tax), ['product_ids' => [$products[0]->id, $products[1]->id]])->assertRedirect()->assertSessionHasNoErrors();
    $this->actingAs($admin)->put(route('taxes.assign', $tax), ['product_ids' => [$products[0]->id, $products[0]->id]])->assertRedirect()->assertSessionHasNoErrors();
    expect($tax->products()->count())->toBe(1);

    $this->actingAs($admin)->put(route('taxes.assign', $tax), ['product_ids' => [$foreign->id]])->assertSessionHasErrors('product_ids.0');
});

test('company users cannot access another company tax', function () {
    $company = Company::factory()->create();
    $tax = Tax::factory()->create();

    $this->actingAs(taxAdmin($company))->get(route('taxes.show', $tax))->assertForbidden();
});
