<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\SupplierLedger;
use App\Models\SupplierProduct;
use App\Models\Unit;
use App\Models\User;

function supplierAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function supplierProductFor(Company $company): Product
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);

    return Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);
}

test('company administrators can create a supplier with branch and address', function () {
    $company = Company::factory()->create();
    $admin = supplierAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->post(route('suppliers.store'), [
        'name' => '  Fresh Foods Ltd. ',
        'contact_name' => 'Karim Uddin',
        'phone' => '01711-000000',
        'email' => 'ORDERS@supplier.com',
        'branch_id' => $branch->id,
        'address_line' => 'House 12, Kawran Bazar',
        'address_city' => 'Dhaka',
        'address_country' => 'Bangladesh',
        'is_active' => true,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $supplier = Supplier::first();
    expect($supplier->company_id)->toBe($company->id)
        ->and($supplier->name)->toBe('Fresh Foods Ltd.')
        ->and($supplier->email)->toBe('orders@supplier.com')
        ->and($supplier->branch_id)->toBe($branch->id)
        ->and($supplier->address)->toMatchArray(['line' => 'House 12, Kawran Bazar', 'city' => 'Dhaka', 'country' => 'Bangladesh'])
        ->and($supplier->current_balance)->toBe('0.00');

    expect(SupplierLedger::query()->count())->toBe(0);

    $this->actingAs($admin)->get(route('suppliers.show', $supplier))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('suppliers/show')->where('supplier.name', 'Fresh Foods Ltd.'));
});

test('supplier validation rejects bad input, duplicate names and foreign branches', function () {
    $company = Company::factory()->create();
    $admin = supplierAdmin($company);
    Supplier::factory()->create(['company_id' => $company->id, 'name' => 'Fresh Foods Ltd.']);
    $foreignBranch = Branch::factory()->create();

    $this->actingAs($admin)->post(route('suppliers.store'), [
        'name' => 'x',
        'phone' => '123',
        'email' => 'not-an-email',
        'branch_id' => $foreignBranch->id,
    ])->assertSessionHasErrors(['name', 'phone', 'email', 'branch_id']);

    $this->actingAs($admin)->post(route('suppliers.store'), [
        'name' => 'Fresh Foods Ltd.',
    ])->assertSessionHasErrors(['name']);
});

test('balances stay server-owned and ignore commercial input on update', function () {
    $company = Company::factory()->create();
    $admin = supplierAdmin($company);
    $supplier = Supplier::factory()->create(['company_id' => $company->id, 'name' => 'Fresh Foods Ltd.']);

    $this->actingAs($admin)->patch(route('suppliers.update', $supplier), [
        'name' => 'Fresh Foods Ltd.',
        'contact_name' => 'New Contact',
        'opening_balance' => '99999',
        'current_balance' => '99999',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $supplier->refresh();
    expect($supplier->contact_name)->toBe('New Contact')
        ->and($supplier->current_balance)->toBe('0.00');
    expect(SupplierLedger::query()->count())->toBe(0);
});

test('suppliers with linked products cannot be deleted, others can', function () {
    $company = Company::factory()->create();
    $admin = supplierAdmin($company);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);
    $product = supplierProductFor($company);

    $this->actingAs($admin)->post(route('suppliers.products.store', $supplier), [
        'product_id' => $product->id,
        'unit_cost' => '350.25',
        'is_preferred' => true,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $link = SupplierProduct::first();
    expect($link->is_preferred)->toBeTrue();

    $this->actingAs($admin)->delete(route('suppliers.destroy', $supplier))->assertSessionHasErrors('supplier');
    expect($supplier->fresh())->not->toBeNull();

    $this->actingAs($admin)->delete(route('suppliers.products.destroy', [$supplier, $link]))->assertSessionHasNoErrors();

    $this->actingAs($admin)->delete(route('suppliers.destroy', $supplier))->assertRedirect()->assertSessionHasNoErrors();
    expect($supplier->fresh()->trashed())->toBeTrue();
});

test('supplier product links enforce uniqueness, company scope and single preferred', function () {
    $company = Company::factory()->create();
    $admin = supplierAdmin($company);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);
    $product = supplierProductFor($company);
    $other = supplierProductFor($company);
    $foreignProduct = supplierProductFor(Company::factory()->create());

    $this->actingAs($admin)->post(route('suppliers.products.store', $supplier), [
        'product_id' => $foreignProduct->id,
        'unit_cost' => '10',
    ])->assertSessionHasErrors(['product_id']);

    $this->actingAs($admin)->post(route('suppliers.products.store', $supplier), [
        'product_id' => $product->id,
        'unit_cost' => '350.25',
        'is_preferred' => true,
    ])->assertSessionHasNoErrors();

    // Same product twice → rejected.
    $this->actingAs($admin)->post(route('suppliers.products.store', $supplier), [
        'product_id' => $product->id,
        'unit_cost' => '360',
    ])->assertSessionHasErrors(['product_id']);

    // Second preferred link demotes the first.
    $this->actingAs($admin)->post(route('suppliers.products.store', $supplier), [
        'product_id' => $other->id,
        'unit_cost' => '100',
        'is_preferred' => true,
    ])->assertSessionHasNoErrors();

    expect($supplier->products()->where('is_preferred', true)->pluck('product_id')->all())->toBe([$other->id]);

    // Explicit preferred switch also works.
    $first = $supplier->products()->where('product_id', $product->id)->first();
    $this->actingAs($admin)->patch(route('suppliers.products.preferred', [$supplier, $first]))->assertSessionHasNoErrors();
    expect($supplier->products()->where('is_preferred', true)->pluck('product_id')->all())->toBe([$product->id]);
});

test('supplier listing is company scoped and supports search and filters', function () {
    $company = Company::factory()->create();
    $admin = supplierAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    Supplier::factory()->create(['company_id' => $company->id, 'name' => 'Fresh Foods Ltd.', 'branch_id' => $branch->id, 'current_balance' => 1500]);
    Supplier::factory()->inactive()->create(['company_id' => $company->id, 'name' => 'Dry Goods Co.']);
    Supplier::factory()->create(); // foreign company

    $this->actingAs($admin)->get(route('suppliers.index', ['search' => 'Fresh']))
        ->assertInertia(fn ($page) => $page->where('suppliers.total', 1)->where('summary.total', 2)->where('summary.payable', '1500.00'));
    $this->actingAs($admin)->get(route('suppliers.index', ['status' => 'inactive']))
        ->assertInertia(fn ($page) => $page->where('suppliers.total', 1));
    $this->actingAs($admin)->get(route('suppliers.index', ['branch' => $branch->id]))
        ->assertInertia(fn ($page) => $page->where('suppliers.total', 1));
});

test('supplier register can be downloaded as a printable pdf', function () {
    $company = Company::factory()->create();
    $admin = supplierAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $fresh = Supplier::factory()->create(['company_id' => $company->id, 'name' => 'Fresh Foods Ltd.', 'branch_id' => $branch->id, 'current_balance' => 1500]);
    Supplier::factory()->inactive()->create(['company_id' => $company->id, 'name' => 'Dry Goods Co.']);
    Supplier::factory()->create(); // foreign company

    $this->actingAs($admin)->get(route('suppliers.export'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('suppliers/export')
            ->has('suppliers', 2)
            ->where('summary.total', 2)
            ->where('summary.payable', '1500.00')
            ->where('summary.truncated', false)
            ->where('filters.search', ''));

    // The file is built from the same filters as the list on screen.
    $this->actingAs($admin)->get(route('suppliers.export', ['status' => 'active']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('suppliers/export')
            ->has('suppliers', 1)
            ->where('suppliers.0.name', $fresh->name)
            ->where('summary.total', 1)
            ->where('filters.status', 'active'));
});

test('supplier register export follows the list view permission', function () {
    $company = Company::factory()->create();
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'supplier-viewer']);
    $role->permissions()->attach(
        Permission::query()->firstOrCreate(
            ['slug' => 'suppliers.view'],
            ['name' => 'View Suppliers', 'group' => 'suppliers'],
        ),
    );
    $viewer = User::factory()->create(['company_id' => $company->id]);
    $viewer->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($viewer)->get(route('suppliers.index'))->assertOk();
    $this->actingAs($viewer)->get(route('suppliers.export'))->assertOk();

    $blocked = User::factory()->create(['company_id' => $company->id]);
    $this->actingAs($blocked)->get(route('suppliers.index'))->assertForbidden();
    $this->actingAs($blocked)->get(route('suppliers.export'))->assertForbidden();
});

test('company users cannot access another company supplier', function () {
    $company = Company::factory()->create();
    $admin = supplierAdmin($company);
    $supplier = Supplier::factory()->create();
    $link = SupplierProduct::factory()->create(['supplier_id' => $supplier->id]);

    $this->actingAs($admin)->get(route('suppliers.show', $supplier))->assertForbidden();
    $this->actingAs($admin)->patch(route('suppliers.update', $supplier), ['name' => 'Hijack'])->assertForbidden();
    $this->actingAs($admin)->delete(route('suppliers.destroy', $supplier))->assertForbidden();
    $this->actingAs($admin)->post(route('suppliers.products.store', $supplier), ['product_id' => 1])->assertForbidden();
    $this->actingAs($admin)->delete(route('suppliers.products.destroy', [$supplier, $link]))->assertForbidden();
});

test('users without supplier permission are blocked by route middleware', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('suppliers.index'))->assertForbidden();
    $this->actingAs($user)->post(route('suppliers.store'), ['name' => 'Nope'])->assertForbidden();
});

test('json supplier create returns the new supplier for inline purchase order use', function () {
    $company = Company::factory()->create();
    $admin = supplierAdmin($company);

    $this->actingAs($admin)->postJson(route('suppliers.store'), [
        'name' => 'Quick Supplier',
        'phone' => '01711-111111',
    ])->assertCreated()
        ->assertJsonPath('supplier.name', 'Quick Supplier')
        ->assertJsonPath('supplier.phone', '01711-111111');

    expect(Supplier::where('name', 'Quick Supplier')->where('company_id', $company->id)->exists())->toBeTrue();
});
