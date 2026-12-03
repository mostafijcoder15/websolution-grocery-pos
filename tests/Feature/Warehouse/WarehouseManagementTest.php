<?php

use App\Models\Branch;
use App\Models\Company;
use App\Models\Role;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseLocation;

function warehouseAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

test('company administrators can create a warehouse with same-company branch and manager', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $manager = User::factory()->create(['company_id' => $company->id]);

    $this->actingAs(warehouseAdmin($company))->post(route('warehouses.store'), [
        'name' => '  Main   Warehouse ',
        'code' => ' main ',
        'type' => 'cold',
        'temperature_zone' => 'refrigerated',
        'branch_id' => $branch->id,
        'manager_id' => $manager->id,
        'is_default' => 1,
        'is_active' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $warehouse = Warehouse::first();
    expect($warehouse->name)->toBe('Main Warehouse')
        ->and($warehouse->code)->toBe('MAIN')
        ->and($warehouse->company_id)->toBe($company->id)
        ->and($warehouse->branch_id)->toBe($branch->id)
        ->and($warehouse->manager_id)->toBe($manager->id);
});

test('warehouses can be created without a temperature zone', function () {
    $company = Company::factory()->create();

    $this->actingAs(warehouseAdmin($company))->post(route('warehouses.store'), [
        'name' => 'Simple Warehouse',
        'code' => 'SIMPLE',
        'type' => 'store',
        'is_active' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(Warehouse::where('code', 'SIMPLE')->exists())->toBeTrue();
});

test('cross-company warehouse access and assignments are rejected', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();
    $otherBranch = Branch::factory()->create(['company_id' => $otherCompany->id]);
    $otherManager = User::factory()->create(['company_id' => $otherCompany->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $otherCompany->id]);
    $admin = warehouseAdmin($company);

    $this->actingAs($admin)->get(route('warehouses.show', $warehouse))->assertForbidden();
    $this->actingAs($admin)->post(route('warehouses.store'), [
        'name' => 'Invalid',
        'code' => 'INVALID',
        'type' => 'store',
        'temperature_zone' => 'ambient',
        'branch_id' => $otherBranch->id,
        'manager_id' => $otherManager->id,
    ])->assertSessionHasErrors(['branch_id', 'manager_id']);
});

test('warehouse codes and location codes are scoped and default changes unset the previous default', function () {
    $company = Company::factory()->create();
    $first = Warehouse::factory()->default()->create(['company_id' => $company->id, 'code' => 'MAIN']);
    $second = Warehouse::factory()->create(['company_id' => $company->id]);
    $admin = warehouseAdmin($company);

    $this->actingAs($admin)->post(route('warehouses.store'), ['name' => 'Duplicate', 'code' => 'MAIN', 'type' => 'store', 'temperature_zone' => 'ambient'])->assertSessionHasErrors('code');
    $this->actingAs($admin)->patch(route('warehouses.update', $second), ['name' => $second->name, 'code' => $second->code, 'type' => 'store', 'temperature_zone' => 'ambient', 'is_default' => 1, 'is_active' => 1])->assertRedirect()->assertSessionHasNoErrors();
    expect($first->refresh()->is_default)->toBeFalse()->and($second->refresh()->is_default)->toBeTrue();

    WarehouseLocation::create(['company_id' => $company->id, 'warehouse_id' => $second->id, 'location_code' => 'A-01', 'is_active' => true]);
    $this->actingAs($admin)->post(route('warehouses.locations.store', $second), ['location_code' => 'A-01'])->assertSessionHasErrors('location_code');
});

test('warehouse details display scoped summary information', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);

    $this->actingAs(warehouseAdmin($company))
        ->get(route('warehouses.show', $warehouse))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('warehouses/show')
            ->where('warehouse.id', $warehouse->id)
            ->where('warehouse.branch.code', $branch->code)
            ->where('inventory.products', 0)
            ->where('inventory.last_activity_at', null)
            ->where('canUpdate', true));
});

test('global locations list is scoped with filters and summary', function () {
    $company = Company::factory()->create();
    $first = Warehouse::factory()->create(['company_id' => $company->id]);
    $second = Warehouse::factory()->create(['company_id' => $company->id]);
    $admin = warehouseAdmin($company);

    WarehouseLocation::create(['company_id' => $company->id, 'warehouse_id' => $first->id, 'location_code' => 'A-01', 'zone' => 'Cold', 'is_active' => true]);
    WarehouseLocation::create(['company_id' => $company->id, 'warehouse_id' => $second->id, 'location_code' => 'B-01', 'zone' => 'Dry', 'is_active' => false]);

    $other = Company::factory()->create();
    $foreign = Warehouse::factory()->create(['company_id' => $other->id]);
    WarehouseLocation::create(['company_id' => $other->id, 'warehouse_id' => $foreign->id, 'location_code' => 'X-01', 'is_active' => true]);

    $this->actingAs($admin)->get(route('warehouses.locations.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('warehouses/locations/index')
            ->where('locations.total', 2)
            ->where('summary.total', 2)
            ->where('summary.active', 1)
            ->where('summary.inactive', 1));

    $this->actingAs($admin)->get(route('warehouses.locations.index', ['status' => 'inactive']))
        ->assertInertia(fn ($page) => $page->where('locations.total', 1));

    $this->actingAs($admin)->get(route('warehouses.locations.index', ['warehouse' => $first->id]))
        ->assertInertia(fn ($page) => $page->where('locations.total', 1));

    $this->actingAs($admin)->get(route('warehouses.locations.index', ['search' => 'Cold']))
        ->assertInertia(fn ($page) => $page->where('locations.total', 1));
});

test('warehouse locations derive company ownership from their warehouse', function () {
    $company = Company::factory()->create();
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id]);

    $this->actingAs(warehouseAdmin($company))->post(route('warehouses.locations.store', $warehouse), [
        'company_id' => Company::factory()->create()->id,
        'location_code' => 'A-01',
        'zone' => 'A',
        'is_active' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(WarehouseLocation::first()->company_id)->toBe($company->id);
});
