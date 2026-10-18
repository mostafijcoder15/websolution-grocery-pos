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

function takeAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function takeDeps(Company $company): array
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
        'quantity' => '20',
        'reserved_quantity' => '0',
        'avg_cost' => '100',
    ]);

    return compact('branch', 'warehouse', 'product', 'unit');
}

test('stock takes snapshot system quantities without touching stock', function () {
    $company = Company::factory()->create();
    $admin = takeAdmin($company);
    $deps = takeDeps($company);

    $this->actingAs($admin)
        ->post(route('inventory.stock-takes.store'), ['warehouse_id' => $deps['warehouse']->id])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $take = StockTake::first();
    expect($take->status)->toBe('in_progress')
        ->and($take->items()->count())->toBe(1);

    $line = $take->items()->first();
    expect((string) $line->system_quantity)->toBe('20.000')
        ->and($line->physical_quantity)->toBeNull();
    expect((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('20.000');

    // A second open take for the same warehouse is blocked.
    $this->actingAs($admin)
        ->post(route('inventory.stock-takes.store'), ['warehouse_id' => $deps['warehouse']->id])
        ->assertStatus(422);
});

test('counts record differences and submit requires every line counted', function () {
    $company = Company::factory()->create();
    $admin = takeAdmin($company);
    $deps = takeDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), ['warehouse_id' => $deps['warehouse']->id])->assertSessionHasNoErrors();
    $take = StockTake::first();
    $line = $take->items()->first();

    $this->actingAs($admin)->patch(route('inventory.stock-takes.submit', $take))->assertStatus(422);

    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $take), [
        'items' => [['take_item_id' => $line->id, 'physical_quantity' => '17']],
    ])->assertSessionHasNoErrors();

    expect((string) $line->refresh()->difference)->toBe('-3.000');

    $this->actingAs($admin)->patch(route('inventory.stock-takes.submit', $take))->assertSessionHasNoErrors();
    expect($take->refresh()->status)->toBe('pending_approval');

    // Counting closes once submitted.
    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $take), [
        'items' => [['take_item_id' => $line->id, 'physical_quantity' => '17']],
    ])->assertStatus(422);
});

test('approval applies variances with adjustment linkage and movements', function () {
    $company = Company::factory()->create();
    $admin = takeAdmin($company);
    $deps = takeDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), ['warehouse_id' => $deps['warehouse']->id])->assertSessionHasNoErrors();
    $take = StockTake::first();
    $line = $take->items()->first();

    $this->actingAs($admin)->post(route('inventory.stock-takes.count', $take), [
        'items' => [['take_item_id' => $line->id, 'physical_quantity' => '25']],
    ])->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.submit', $take))->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('inventory.stock-takes.approve', $take))->assertSessionHasNoErrors();

    expect($take->refresh()->status)->toBe('approved');
    expect((string) StockLevel::where('product_id', $deps['product']->id)->value('quantity'))->toBe('25.000');
    expect(StockMovement::where('reference_type', 'stock_take')->where('reference_id', $take->id)->count())->toBe(1);

    $adjustment = StockAdjustment::where('reference_type', 'stock_take')->where('reference_id', $take->id)->first();
    expect($adjustment)->not()->toBeNull()
        ->and($adjustment->status)->toBe('approved')
        ->and($adjustment->items()->count())->toBe(1);

    // Approved takes are immutable.
    $this->actingAs($admin)->patch(route('inventory.stock-takes.approve', $take))->assertStatus(422);
    $this->actingAs($admin)->delete(route('inventory.stock-takes.destroy', $take))->assertStatus(422);

    $this->actingAs($admin)->get(route('inventory.stock-takes.show', $take))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('inventory/stock-takes/show'));
});

test('unapproved takes can be deleted, listing is scoped', function () {
    $company = Company::factory()->create();
    $admin = takeAdmin($company);
    $deps = takeDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), ['warehouse_id' => $deps['warehouse']->id])->assertSessionHasNoErrors();
    $take = StockTake::first();
    $this->actingAs($admin)->delete(route('inventory.stock-takes.destroy', $take))->assertSessionHasNoErrors();
    expect($take->fresh())->toBeNull();

    $other = Company::factory()->create();
    $otherDeps = takeDeps($other);
    StockTake::query()->create([
        'company_id' => $other->id,
        'branch_id' => $otherDeps['branch']->id,
        'warehouse_id' => $otherDeps['warehouse']->id,
        'status' => 'in_progress',
        'started_by' => takeAdmin($other)->id,
    ]);

    $this->actingAs($admin)->get(route('inventory.stock-takes.index'))
        ->assertInertia(fn ($page) => $page->where('takes.total', 0)->component('inventory/stock-takes/index'));
});

test('cross-company access and missing permissions are blocked', function () {
    $company = Company::factory()->create();
    $admin = takeAdmin($company);
    $deps = takeDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-takes.store'), ['warehouse_id' => $deps['warehouse']->id])->assertSessionHasNoErrors();
    $take = StockTake::first();

    $outsider = takeAdmin(Company::factory()->create());
    $this->actingAs($outsider)->get(route('inventory.stock-takes.show', $take))->assertForbidden();
    $this->actingAs($outsider)->patch(route('inventory.stock-takes.approve', $take))->assertForbidden();

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.stock-takes.index'))->assertForbidden();
    $this->actingAs($user)->post(route('inventory.stock-takes.store'), ['warehouse_id' => 1])->assertForbidden();
});
