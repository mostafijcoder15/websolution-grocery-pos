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
use App\Support\MovementQuantity;

/**
 * `stock_movements.quantity` is a magnitude; the direction lives in
 * `movement_type`. Adjustments and stock takes carry a signed variance, and
 * their writers used to persist that sign on OUT rows, which inverted every
 * IN/OUT/net aggregate and violated `chk_stock_movements_quantity`.
 *
 * These tests pin the invariant across every writer that deals in signed
 * quantities.
 */
function ledgerSignAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product}
 */
function ledgerSignStock(Company $company, string $quantity = '20'): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'quantity' => $quantity,
        'reserved_quantity' => '0',
        'avg_cost' => '100',
    ]);

    return compact('branch', 'warehouse', 'product');
}

test('MovementQuantity normalizes sign while preserving scale', function () {
    expect(MovementQuantity::absolute('-3.500'))->toBe('3.500')
        ->and(MovementQuantity::absolute('3.500'))->toBe('3.500')
        ->and(MovementQuantity::absolute('0.000'))->toBe('0.000')
        ->and(MovementQuantity::direction('-3.500'))->toBe('OUT')
        ->and(MovementQuantity::direction('3.500'))->toBe('IN')
        ->and(MovementQuantity::direction('0.000'))->toBe('IN');
});

test('a decreasing stock take persists a positive OUT movement', function () {
    $company = Company::factory()->create();
    $admin = ledgerSignAdmin($company);
    $deps = ledgerSignStock($company, '20');

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), ['warehouse_id' => $deps['warehouse']->id])
        ->assertSessionHasNoErrors();
    $take = StockTake::first();

    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $take), [
        'items' => [['take_item_id' => $take->items()->first()->id, 'physical_quantity' => '12']],
    ])->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.submit', $take))->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.approve', $take))->assertSessionHasNoErrors();

    $movement = StockMovement::where('reference_type', 'stock_take')->where('reference_id', $take->id)->firstOrFail();

    expect($movement->movement_type)->toBe('OUT')
        ->and((string) $movement->quantity)->toBe('8.000')
        ->and(bccomp((string) $movement->quantity, '0', 3))->toBe(1)
        ->and((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('12.000');
});

test('an increasing stock take persists a positive IN movement', function () {
    $company = Company::factory()->create();
    $admin = ledgerSignAdmin($company);
    $deps = ledgerSignStock($company, '20');

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), ['warehouse_id' => $deps['warehouse']->id])
        ->assertSessionHasNoErrors();
    $take = StockTake::first();

    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $take), [
        'items' => [['take_item_id' => $take->items()->first()->id, 'physical_quantity' => '27']],
    ])->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.submit', $take))->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.approve', $take))->assertSessionHasNoErrors();

    $movement = StockMovement::where('reference_type', 'stock_take')->where('reference_id', $take->id)->firstOrFail();

    expect($movement->movement_type)->toBe('IN')
        ->and((string) $movement->quantity)->toBe('7.000')
        ->and((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('27.000');
});

test('a decreasing stock adjustment persists a positive OUT movement', function () {
    $company = Company::factory()->create();
    $admin = ledgerSignAdmin($company);
    $deps = ledgerSignStock($company, '20');

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), [
        'warehouse_id' => $deps['warehouse']->id,
        'type' => 'damaged',
        'reason' => 'Water damage in aisle 3',
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '-4']],
    ])->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('inventory.adjustments.approve', StockAdjustment::firstOrFail()))
        ->assertSessionHasNoErrors();

    $movement = StockMovement::where('reference_type', 'stock_adjustment')->firstOrFail();

    expect($movement->movement_type)->toBe('OUT')
        ->and((string) $movement->quantity)->toBe('4.000')
        ->and(bccomp((string) $movement->quantity, '0', 3))->toBe(1)
        ->and((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('16.000');
});

test('the whole movement ledger stays positive regardless of writer', function () {
    $company = Company::factory()->create();
    $admin = ledgerSignAdmin($company);
    $deps = ledgerSignStock($company, '20');

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), [
        'warehouse_id' => $deps['warehouse']->id,
        'type' => 'damaged',
        'reason' => 'Shrinkage',
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '-4']],
    ])->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('inventory.adjustments.approve', StockAdjustment::firstOrFail()))
        ->assertSessionHasNoErrors();

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), ['warehouse_id' => $deps['warehouse']->id])
        ->assertSessionHasNoErrors();
    $take = StockTake::first();
    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $take), [
        'items' => [['take_item_id' => $take->items()->first()->id, 'physical_quantity' => '10']],
    ])->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.submit', $take))->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.approve', $take))->assertSessionHasNoErrors();

    expect(StockMovement::where('quantity', '<=', 0)->count())->toBe(0);

    // The direction totals must add up: 4 out, 6 out, nothing in.
    $outQty = StockMovement::where('movement_type', 'OUT')->sum('quantity');
    expect((string) $outQty)->toBe('10.000');
});
