<?php

use App\Models\Branch;
use App\Models\Company;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\CustomerLedger;
use App\Models\Role;
use App\Models\User;

function customerAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function customerPayload(array $overrides = []): array
{
    return array_merge([
        'name' => 'Karim Uddin',
        'phone' => '01712345678',
        'email' => 'karim@example.com',
        'credit_limit' => '5000',
    ], $overrides);
}

test('company administrators can create customers with groups, addresses and opening ledger', function () {
    $company = Company::factory()->create();
    $admin = customerAdmin($company);
    $group = CustomerGroup::query()->create(['company_id' => $company->id, 'name' => 'Wholesale', 'discount_percent' => 10, 'is_default' => true]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->post(route('customers.store'), customerPayload([
        'branch_id' => $branch->id,
        'group_id' => $group->id,
        'opening_balance' => '1500',
        'opening_balance_date' => today()->toDateString(),
        'addresses' => [
            ['label' => 'home', 'address_line1' => 'House 1, Road 2', 'city' => 'Dhaka', 'is_default' => true],
            ['label' => 'office', 'address_line1' => 'Gulshan Avenue', 'city' => 'Dhaka'],
        ],
    ]))->assertRedirect()->assertSessionHasNoErrors();

    $customer = Customer::first();
    expect($customer->company_id)->toBe($company->id)
        ->and($customer->group_id)->toBe($group->id)
        ->and($customer->current_balance)->toBe('1500.00');
    expect($customer->addresses()->count())->toBe(2);
    expect($customer->addresses()->where('is_default', true)->count())->toBe(1);

    $entry = CustomerLedger::where('customer_id', $customer->id)->first();
    expect($entry->type)->toBe('opening')
        ->and($entry->balance_after)->toBe('1500.00');

    $this->actingAs($admin)->get(route('customers.show', $customer))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('customers/show'));
});

test('customers without a group join the default group', function () {
    $company = Company::factory()->create();
    $admin = customerAdmin($company);
    $default = CustomerGroup::query()->create(['company_id' => $company->id, 'name' => 'General', 'is_default' => true]);

    $this->actingAs($admin)->post(route('customers.store'), customerPayload())->assertSessionHasNoErrors();

    expect(Customer::first()->group_id)->toBe($default->id);
});

test('customer validation guards input and foreign relations', function () {
    $company = Company::factory()->create();
    $admin = customerAdmin($company);

    $this->actingAs($admin)->post(route('customers.store'), customerPayload(['name' => 'A']))->assertSessionHasErrors(['name']);
    $this->actingAs($admin)->post(route('customers.store'), customerPayload(['phone' => '123']))->assertSessionHasErrors(['phone']);
    $this->actingAs($admin)->post(route('customers.store'), customerPayload(['email' => 'not-an-email']))->assertSessionHasErrors(['email']);
    $this->actingAs($admin)->post(route('customers.store'), customerPayload(['group_id' => 999999]))->assertSessionHasErrors(['group_id']);
    $this->actingAs($admin)->post(route('customers.store'), customerPayload([
        'addresses' => [['label' => 'home', 'address_line1' => '']],
    ]))->assertSessionHasErrors(['addresses.0.address_line1']);
});

test('customers with dues cannot be deleted but can be deactivated', function () {
    $company = Company::factory()->create();
    $admin = customerAdmin($company);

    $this->actingAs($admin)->post(route('customers.store'), customerPayload(['opening_balance' => '200']))->assertSessionHasNoErrors();
    $customer = Customer::first();

    $this->actingAs($admin)->delete(route('customers.destroy', $customer))->assertSessionHasErrors(['customer']);

    $this->actingAs($admin)->patch(route('customers.status', $customer))->assertSessionHasNoErrors();
    expect($customer->refresh()->is_active)->toBeFalse();

    $this->actingAs($admin)->patch(route('customers.update', $customer), ['name' => 'Karim Updated'])->assertSessionHasNoErrors();
    expect($customer->refresh()->name)->toBe('Karim Updated');
});

test('customer listing is scoped with filters', function () {
    $company = Company::factory()->create();
    $admin = customerAdmin($company);
    $group = CustomerGroup::query()->create(['company_id' => $company->id, 'name' => 'VIP']);

    $this->actingAs($admin)->post(route('customers.store'), customerPayload(['group_id' => $group->id]))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('customers.store'), customerPayload(['name' => 'Rahim', 'opening_balance' => '100']))->assertSessionHasNoErrors();
    Customer::query()->create(['company_id' => Company::factory()->create()->id, 'name' => 'Foreign']);

    $this->actingAs($admin)->get(route('customers.index', ['status' => 'due']))
        ->assertInertia(fn ($page) => $page->where('customers.total', 1)->where('summary.withDue', 1));
    $this->actingAs($admin)->get(route('customers.index', ['group' => $group->id]))
        ->assertInertia(fn ($page) => $page->where('customers.total', 1));
    $this->actingAs($admin)->get(route('customers.index', ['search' => 'Rahim']))
        ->assertInertia(fn ($page) => $page->where('customers.total', 1));
});

test('cross-company access and missing permissions are blocked', function () {
    $company = Company::factory()->create();
    $admin = customerAdmin($company);

    $this->actingAs($admin)->post(route('customers.store'), customerPayload())->assertSessionHasNoErrors();
    $customer = Customer::first();

    $outsider = customerAdmin(Company::factory()->create());
    $this->actingAs($outsider)->get(route('customers.show', $customer))->assertForbidden();
    $this->actingAs($outsider)->patch(route('customers.update', $customer), ['name' => 'Hijack'])->assertForbidden();

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('customers.index'))->assertForbidden();
    $this->actingAs($user)->post(route('customers.store'), ['name' => 'Nope'])->assertForbidden();
});
