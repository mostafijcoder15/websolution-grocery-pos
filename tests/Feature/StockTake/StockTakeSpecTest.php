<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockAdjustment;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\StockTake;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function takeSpecAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function takeSpecDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '40',
    ]);

    return compact('branch', 'warehouse', 'product', 'unit', 'category');
}

test('takes get sequential server numbers and category scope', function () {
    $company = Company::factory()->create();
    $admin = takeSpecAdmin($company);
    $deps = takeSpecDeps($company);

    $otherCategory = Category::factory()->create(['company_id' => $company->id]);
    $otherProduct = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $otherCategory->id,
        'unit_id' => $deps['unit']->id,
    ]);
    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $otherProduct->id,
        'quantity' => '7',
        'reserved_quantity' => '0',
        'avg_cost' => '10',
    ]);

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), [
        'warehouse_id' => $deps['warehouse']->id,
        'category_id' => $deps['category']->id,
        'take_date' => today()->toDateString(),
    ])->assertSessionHasNoErrors();

    $take = StockTake::first();
    expect($take->stock_take_no)->toMatch('/^STK-\d{4}-\d{6}$/');
    expect($take->items()->count())->toBe(1);
    expect($take->items()->first()->product_id)->toBe($deps['product']->id);
});

test('counts snapshot valuation and stale stock blocks approval', function () {
    $company = Company::factory()->create();
    $admin = takeSpecAdmin($company);
    $deps = takeSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), [
        'warehouse_id' => $deps['warehouse']->id,
    ])->assertSessionHasNoErrors();

    $take = StockTake::first();
    $line = $take->items()->first();

    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $take), [
        'items' => [['take_item_id' => $line->id, 'physical_quantity' => '95']],
    ])->assertSessionHasNoErrors();

    expect((string) $line->refresh()->unit_cost)->toBe('40.0000')
        ->and((string) $line->difference_value)->toBe('200.00');

    $this->actingAs($admin)->patch(route('inventory.stock-takes.submit', $take))->assertSessionHasNoErrors();

    // Another movement lands after the count: approval must refuse the stale line.
    StockLevel::query()->update(['quantity' => '80']);

    $this->actingAs($admin)->patch(route('inventory.stock-takes.approve', $take))
        ->assertSessionHasErrors('apply');

    expect($take->refresh()->status)->toBe('pending_approval');
    expect((string) StockLevel::first()->quantity)->toBe('80.000');
    expect(StockMovement::count())->toBe(0);

    // Recount against live stock: cancel the stale take first (open-take guard), recount fresh.
    $this->actingAs($admin)->patch(route('inventory.stock-takes.cancel', $take), ['reason' => 'stale'])
        ->assertSessionHasNoErrors();
    expect($take->refresh()->status)->toBe('cancelled');

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), [
        'warehouse_id' => $deps['warehouse']->id,
    ])->assertSessionHasNoErrors();

    $fresh = StockTake::orderByDesc('id')->first();
    $freshLine = $fresh->items()->first();
    expect((string) $freshLine->system_quantity)->toBe('80.000');

    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $fresh), [
        'items' => [['take_item_id' => $freshLine->id, 'physical_quantity' => '78']],
    ])->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.submit', $fresh))->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.approve', $fresh))->assertSessionHasNoErrors();

    expect((string) StockLevel::first()->quantity)->toBe('78.000');

    $adjustment = StockAdjustment::where('reference_type', 'stock_take')->where('reference_id', $fresh->id)->first();
    expect($adjustment)->not->toBeNull()
        ->and($adjustment->adjustment_no)->toMatch('/^ADJ-\d{4}-\d{6}$/')
        ->and((string) $adjustment->total_decrease_quantity)->toBe('2.000');

    $movement = StockMovement::where('reference_type', 'stock_take')->first();
    expect($movement->reference_no)->toBe($fresh->refresh()->stock_take_no);
});

test('all-matched takes approve without inventory entries', function () {
    $company = Company::factory()->create();
    $admin = takeSpecAdmin($company);
    $deps = takeSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), [
        'warehouse_id' => $deps['warehouse']->id,
    ])->assertSessionHasNoErrors();

    $take = StockTake::first();
    $line = $take->items()->first();

    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $take), [
        'items' => [['take_item_id' => $line->id, 'physical_quantity' => '100']],
    ])->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.submit', $take))->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.approve', $take))->assertSessionHasNoErrors();

    expect($take->refresh()->status)->toBe('approved');
    expect((string) StockLevel::first()->quantity)->toBe('100.000');
    expect(StockMovement::count())->toBe(0);
    expect(StockAdjustment::where('reference_id', $take->id)->first()->items()->count())->toBe(0);
});

test('cancel preserves history without touching stock', function () {
    $company = Company::factory()->create();
    $admin = takeSpecAdmin($company);
    $deps = takeSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), [
        'warehouse_id' => $deps['warehouse']->id,
    ])->assertSessionHasNoErrors();

    $take = StockTake::first();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.cancel', $take), ['reason' => 'Wrong scope'])
        ->assertSessionHasNoErrors();

    expect($take->refresh()->status)->toBe('cancelled')
        ->and($take->cancel_reason)->toBe('Wrong scope')
        ->and($take->cancelled_by)->toBe($admin->id);
    expect((string) StockLevel::first()->quantity)->toBe('100.000');
    expect(StockMovement::count())->toBe(0);

    // Cancelled takes accept no counts and cannot be approved.
    $line = $take->items()->first();
    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $take), [
        'items' => [['take_item_id' => $line->id, 'physical_quantity' => '5']],
    ])->assertStatus(422);
    $this->actingAs($admin)->patch(route('inventory.stock-takes.approve', $take))->assertStatus(422);

    // A new take can start once the stale one is cancelled.
    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), [
        'warehouse_id' => $deps['warehouse']->id,
    ])->assertSessionHasNoErrors();
});

test('take isolation covers cancel and scoped filters', function () {
    $company = Company::factory()->create();
    $admin = takeSpecAdmin($company);
    $deps = takeSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), [
        'warehouse_id' => $deps['warehouse']->id,
    ])->assertSessionHasNoErrors();
    $take = StockTake::first();

    $other = Company::factory()->create();
    $otherAdmin = takeSpecAdmin($other);

    $this->actingAs($otherAdmin)->patch(route('inventory.stock-takes.cancel', $take))->assertForbidden();
    $this->actingAs($otherAdmin)->get(route('inventory.stock-takes.show', $take))->assertForbidden();

    $this->actingAs($admin)->get(route('inventory.stock-takes.index', [
        'date_from' => today()->toDateString(), 'date_to' => today()->toDateString(),
    ]))->assertInertia(fn ($page) => $page->where('takes.total', 1));
});
