<?php

use App\Models\Company;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\Role;
use App\Models\User;

function groupAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('company administrators can manage customer groups with defaults', function () {
    $company = Company::factory()->create();
    $admin = groupAdmin($company);

    $this->actingAs($admin)->post(route('customers.groups.store'), [
        'name' => 'Wholesale',
        'discount_percent' => '10',
        'is_default' => true,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $group = CustomerGroup::first();
    expect($group->company_id)->toBe($company->id)
        ->and($group->discount_percent)->toBe('10.00')
        ->and($group->is_default)->toBeTrue();

    // A second default steals the flag.
    $this->actingAs($admin)->post(route('customers.groups.store'), [
        'name' => 'Retail',
        'is_default' => true,
    ])->assertSessionHasNoErrors();

    expect($group->refresh()->is_default)->toBeFalse();
    expect(CustomerGroup::where('name', 'Retail')->first()->is_default)->toBeTrue();

    // Duplicate names are rejected per company.
    $this->actingAs($admin)->post(route('customers.groups.store'), [
        'name' => 'wholesale',
    ])->assertSessionHasErrors(['name']);

    $this->actingAs($admin)->get(route('customers.groups.show', $group))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('customers/groups/show'));
});

test('groups with customers or default flag are protected', function () {
    $company = Company::factory()->create();
    $admin = groupAdmin($company);

    $this->actingAs($admin)->post(route('customers.groups.store'), [
        'name' => 'VIP',
        'is_default' => true,
    ])->assertSessionHasNoErrors();
    $group = CustomerGroup::first();

    Customer::query()->create(['company_id' => $company->id, 'group_id' => $group->id, 'name' => 'Karim']);

    $this->actingAs($admin)->delete(route('customers.groups.destroy', $group))->assertSessionHasErrors(['group']);
    $this->actingAs($admin)->patch(route('customers.groups.status', $group))->assertSessionHasErrors(['group']);

    // After reassigning customers and default, deletion works.
    $this->actingAs($admin)->post(route('customers.groups.store'), ['name' => 'General'])->assertSessionHasNoErrors();
    $general = CustomerGroup::where('name', 'General')->first();
    $this->actingAs($admin)->patch(route('customers.groups.update', $general), ['name' => 'General', 'is_default' => true])->assertSessionHasNoErrors();

    Customer::query()->whereKey(Customer::first()->id)->update(['group_id' => $general->id]);
    $this->actingAs($admin)->delete(route('customers.groups.destroy', $group->refresh()))->assertSessionHasNoErrors();
    expect($group->fresh())->toBeNull();
});

test('group listing is scoped with status filter and validation guards input', function () {
    $company = Company::factory()->create();
    $admin = groupAdmin($company);

    $this->actingAs($admin)->post(route('customers.groups.store'), ['name' => 'A', 'discount_percent' => '5'])->assertSessionHasErrors(['name']);
    $this->actingAs($admin)->post(route('customers.groups.store'), ['name' => 'Valid', 'discount_percent' => '150'])->assertSessionHasErrors(['discount_percent']);

    $this->actingAs($admin)->post(route('customers.groups.store'), ['name' => 'Active One'])->assertSessionHasNoErrors();
    $inactive = CustomerGroup::first();
    $this->actingAs($admin)->patch(route('customers.groups.status', $inactive))->assertSessionHasNoErrors();

    CustomerGroup::query()->create(['company_id' => Company::factory()->create()->id, 'name' => 'Foreign']);

    $this->actingAs($admin)->get(route('customers.groups.index', ['status' => 'inactive']))
        ->assertInertia(fn ($page) => $page->where('groups.total', 1)->component('customers/groups/index'));
});

test('cross-company access and missing permissions are blocked', function () {
    $company = Company::factory()->create();
    $admin = groupAdmin($company);

    $this->actingAs($admin)->post(route('customers.groups.store'), ['name' => 'Mine'])->assertSessionHasNoErrors();
    $group = CustomerGroup::first();

    $outsider = groupAdmin(Company::factory()->create());
    $this->actingAs($outsider)->get(route('customers.groups.show', $group))->assertForbidden();
    $this->actingAs($outsider)->patch(route('customers.groups.update', $group), ['name' => 'Hijack'])->assertForbidden();

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('customers.groups.index'))->assertForbidden();
    $this->actingAs($user)->post(route('customers.groups.store'), ['name' => 'Nope'])->assertForbidden();
});
