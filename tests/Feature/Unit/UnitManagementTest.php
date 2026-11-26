<?php

use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\Unit;
use App\Models\UnitConversion;
use App\Models\User;
use App\Services\UnitConversionService;

function unitAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function quantityPair(Company $company): array
{
    $from = Unit::factory()->quantity()->create(['company_id' => $company->id, 'name' => 'Box', 'short_code' => 'BOX']);
    $to = Unit::factory()->quantity()->create(['company_id' => $company->id, 'name' => 'Piece', 'short_code' => 'PCS']);

    return [$from, $to];
}

test('company administrators can create a unit with base type and precision', function () {
    $company = Company::factory()->create();

    $this->actingAs(unitAdmin($company))->post(route('units.store'), [
        'name' => '  Kilogram ',
        'short_code' => 'kg',
        'base_type' => 'weight',
        'decimal_places' => 3,
        'is_active' => 1,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $unit = Unit::first();
    expect($unit->company_id)->toBe($company->id)
        ->and($unit->name)->toBe('Kilogram')
        ->and($unit->short_code)->toBe('kg')
        ->and($unit->base_type)->toBe('weight')
        ->and($unit->decimal_places)->toBe(3)
        ->and($unit->is_active)->toBeTrue();
});

test('units support quantity, packaging, weight, volume and length base types', function () {
    $company = Company::factory()->create();
    $admin = unitAdmin($company);

    $units = [
        'quantity' => ['Piece', 'pcs'],
        'packaging' => ['Packet', 'packet'],
        'weight' => ['Kilogram', 'kg'],
        'volume' => ['Liter', 'l'],
        'length' => ['Meter', 'm'],
    ];

    foreach ($units as $baseType => [$name, $shortCode]) {
        $this->actingAs($admin)->post(route('units.store'), [
            'name' => $name,
            'short_code' => $shortCode,
            'base_type' => $baseType,
            'decimal_places' => 0,
        ])->assertRedirect()->assertSessionHasNoErrors();
    }

    expect(Unit::query()->orderBy('id')->pluck('base_type')->all())
        ->toBe(array_keys($units));
});

test('unit names and short codes are unique per company', function () {
    $company = Company::factory()->create();
    $admin = unitAdmin($company);

    Unit::factory()->create(['company_id' => $company->id, 'name' => 'Piece', 'short_code' => 'PCS']);

    $this->actingAs($admin)->post(route('units.store'), [
        'name' => 'piece', 'base_type' => 'quantity', 'decimal_places' => 0,
    ])->assertSessionHasErrors('name');

    $this->actingAs($admin)->post(route('units.store'), [
        'name' => 'Pack', 'short_code' => 'pcs', 'base_type' => 'quantity', 'decimal_places' => 0,
    ])->assertSessionHasErrors('short_code');

    $this->actingAs($admin)->post(route('units.store'), [
        'name' => 'Bad Type', 'base_type' => 'mass', 'decimal_places' => 0,
    ])->assertSessionHasErrors('base_type');

    $this->actingAs($admin)->post(route('units.store'), [
        'name' => 'Bad Precision', 'base_type' => 'quantity', 'decimal_places' => -1,
    ])->assertSessionHasErrors('decimal_places');
});

test('cross-company unit access is rejected', function () {
    $company = Company::factory()->create();
    $foreign = Unit::factory()->create(['company_id' => Company::factory()->create()->id]);
    $admin = unitAdmin($company);

    $this->actingAs($admin)->get(route('units.show', $foreign))->assertForbidden();
    $this->actingAs($admin)->get(route('units.edit', $foreign))->assertForbidden();
    $this->actingAs($admin)->patch(route('units.update', $foreign), ['name' => 'Hijacked', 'short_code' => null])
        ->assertForbidden();
    $this->actingAs($admin)->delete(route('units.destroy', $foreign))->assertForbidden();

    expect($foreign->refresh()->name)->not->toBe('Hijacked');
});

test('units used by products or conversions cannot be deleted', function () {
    $company = Company::factory()->create();
    $admin = unitAdmin($company);
    [$from, $to] = quantityPair($company);

    $unit = Unit::factory()->create(['company_id' => $company->id]);
    Product::factory()->create(['company_id' => $company->id, 'unit_id' => $unit->id]);

    $this->actingAs($admin)->delete(route('units.destroy', $unit))
        ->assertSessionHasErrors('unit');

    UnitConversion::factory()->create(['company_id' => $company->id, 'from_unit_id' => $from->id, 'to_unit_id' => $to->id]);

    $this->actingAs($admin)->delete(route('units.destroy', $from))
        ->assertSessionHasErrors('unit');
    expect(Unit::whereKey($from->id)->exists())->toBeTrue();

    $free = Unit::factory()->quantity()->create(['company_id' => $company->id]);
    $this->actingAs($admin)->delete(route('units.destroy', $free))
        ->assertRedirect(route('units.index'));
    expect(Unit::whereKey($free->id)->exists())->toBeFalse();
});

test('unit status can be toggled and listing supports search, filter and sort', function () {
    $company = Company::factory()->create();
    $admin = unitAdmin($company);

    Unit::factory()->weight()->create(['company_id' => $company->id, 'name' => 'Kilogram', 'short_code' => 'KG', 'created_at' => now()->subHour()]);
    $inactive = Unit::factory()->packaging()->inactive()->create(['company_id' => $company->id, 'name' => 'Pack', 'short_code' => 'PACK', 'created_at' => now()]);
    Unit::factory()->create(['company_id' => Company::factory()->create()->id, 'name' => 'Foreign', 'short_code' => 'FRN']);

    $this->actingAs($admin)->patch(route('units.status', $inactive), ['is_active' => true])
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($inactive->refresh()->is_active)->toBeTrue();

    $this->actingAs($admin)->get(route('units.index', ['search' => 'kilo']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('units/index')
            ->where('units.total', 1)
            ->where('summary.total', 2)
            ->where('summary.weight', 1)
            ->where('summary.packaging', 1));

    $this->actingAs($admin)->get(route('units.index', ['base_type' => 'packaging']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('units.total', 1));

    $this->actingAs($admin)->get(route('units.index', ['sort' => 'created', 'direction' => 'desc']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('units.data.0.name', 'Pack'));
});

test('company-wide conversions can be created with compatibility and duplicate guards', function () {
    $company = Company::factory()->create();
    $admin = unitAdmin($company);
    [$from, $to] = quantityPair($company);
    $weight = Unit::factory()->weight()->create(['company_id' => $company->id, 'name' => 'Kilogram', 'short_code' => 'KG2']);

    $this->actingAs($admin)->post(route('unit-conversions.store'), [
        'from_unit_id' => $from->id, 'to_unit_id' => $to->id, 'factor' => 12,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $conversion = UnitConversion::first();
    expect($conversion->company_id)->toBe($company->id)
        ->and($conversion->product_id)->toBeNull()
        ->and((float) $conversion->factor)->toBe(12.0);

    // Duplicate pair rejected.
    $this->actingAs($admin)->post(route('unit-conversions.store'), [
        'from_unit_id' => $from->id, 'to_unit_id' => $to->id, 'factor' => 10,
    ])->assertSessionHasErrors('from_unit_id');

    // Same unit rejected.
    $this->actingAs($admin)->post(route('unit-conversions.store'), [
        'from_unit_id' => $from->id, 'to_unit_id' => $from->id, 'factor' => 1,
    ])->assertSessionHasErrors('to_unit_id');

    // Non-positive factor rejected.
    $this->actingAs($admin)->post(route('unit-conversions.store'), [
        'from_unit_id' => $from->id, 'to_unit_id' => $to->id, 'factor' => 0,
    ])->assertSessionHasErrors('factor');

    // Cross base-type rejected.
    $this->actingAs($admin)->post(route('unit-conversions.store'), [
        'from_unit_id' => $weight->id, 'to_unit_id' => $to->id, 'factor' => 2,
    ])->assertSessionHasErrors('to_unit_id');
});

test('product-specific conversions are company scoped and win over company rules', function () {
    $company = Company::factory()->create();
    $admin = unitAdmin($company);
    [$from, $to] = quantityPair($company);
    $product = Product::factory()->create(['company_id' => $company->id]);
    $foreignProduct = Product::factory()->create();

    UnitConversion::factory()->create(['company_id' => $company->id, 'from_unit_id' => $from->id, 'to_unit_id' => $to->id, 'factor' => 12]);

    // Foreign product rejected.
    $this->actingAs($admin)->post(route('unit-conversions.store'), [
        'from_unit_id' => $from->id, 'to_unit_id' => $to->id, 'factor' => 24, 'product_id' => $foreignProduct->id,
    ])->assertSessionHasErrors('product_id');

    $this->actingAs($admin)->post(route('unit-conversions.store'), [
        'from_unit_id' => $from->id, 'to_unit_id' => $to->id, 'factor' => 24, 'product_id' => $product->id,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $service = app(UnitConversionService::class);

    expect($service->resolve($company->id, $product->id, $from->id, $to->id)?->factor)->toBe('24.0000')
        ->and($service->resolve($company->id, null, $from->id, $to->id)?->factor)->toBe('12.0000')
        ->and($service->convert($company->id, $product->id, $from->id, $to->id, 5))->toBe('120')
        ->and($service->convert($company->id, null, $from->id, $to->id, 5))->toBe('60');
});

test('cross-company conversion access and references are rejected', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $admin = unitAdmin($company);
    [$from, $to] = quantityPair($company);
    [$foreignFrom] = quantityPair($other);
    $conversion = UnitConversion::factory()->create(['company_id' => $other->id]);

    $this->actingAs($admin)->get(route('unit-conversions.edit', $conversion))->assertForbidden();
    $this->actingAs($admin)->delete(route('unit-conversions.destroy', $conversion))->assertForbidden();

    $this->actingAs($admin)->post(route('unit-conversions.store'), [
        'from_unit_id' => $foreignFrom->id, 'to_unit_id' => $to->id, 'factor' => 5,
    ])->assertSessionHasErrors('from_unit_id');
});
