<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockAdjustment;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function adjustmentAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function adjustmentDeps(Company $company): array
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
        'reserved_quantity' => '2',
        'avg_cost' => '100',
    ]);

    return compact('branch', 'warehouse', 'product', 'unit');
}

function adjustmentPayload(array $deps, array $overrides = []): array
{
    return array_merge([
        'warehouse_id' => $deps['warehouse']->id,
        'reference_type' => 'manual',
        'reason' => 'Cycle count correction',
        'items' => [
            ['product_id' => $deps['product']->id, 'quantity' => '5', 'unit_cost' => '110'],
        ],
    ], $overrides);
}

test('draft adjustments do not touch stock until approved', function () {
    $company = Company::factory()->create();
    $admin = adjustmentAdmin($company);
    $deps = adjustmentDeps($company);

    $this->actingAs($admin)
        ->post(route('inventory.adjustments.store'), adjustmentPayload($deps))
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $adjustment = StockAdjustment::first();
    expect($adjustment->status)->toBe('draft');

    $level = StockLevel::where('product_id', $deps['product']->id)->first();
    expect((string) $level->quantity)->toBe('20.000');
    expect(StockMovement::count())->toBe(0);

    $this->actingAs($admin)
        ->patch(route('inventory.adjustments.approve', $adjustment))
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    expect($adjustment->refresh()->status)->toBe('approved');
    expect((string) $level->refresh()->quantity)->toBe('25.000');
    expect(StockMovement::where('reference_type', 'stock_adjustment')->where('reference_id', $adjustment->id)->count())->toBe(1);

    $this->actingAs($admin)->get(route('inventory.adjustments.show', $adjustment))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('inventory/adjustments/show'));
});

test('damage decreases reduce batch and level quantities', function () {
    $company = Company::factory()->create();
    $admin = adjustmentAdmin($company);
    $deps = adjustmentDeps($company);

    $batch = Batch::query()->create([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'batch_no' => 'DMG-001',
        'received_qty' => '10',
        'remaining_qty' => '10',
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'batch_id' => $batch->id,
        'quantity' => '10',
        'reserved_quantity' => '0',
        'avg_cost' => '100',
    ]);

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), adjustmentPayload($deps, [
        'reference_type' => 'damaged',
        'reason' => 'Broken in handling',
        'items' => [['product_id' => $deps['product']->id, 'batch_id' => $batch->id, 'quantity' => '-4']],
    ]))->assertSessionHasNoErrors();

    $adjustment = StockAdjustment::first();
    $this->actingAs($admin)->patch(route('inventory.adjustments.approve', $adjustment))->assertSessionHasNoErrors();

    expect((string) $batch->refresh()->remaining_qty)->toBe('6.000');

    $batchLevel = StockLevel::where('product_id', $deps['product']->id)->where('batch_id', $batch->id)->first();
    expect((string) $batchLevel->quantity)->toBe('6.000');
    expect(StockMovement::where('movement_type', 'OUT')->where('reference_id', $adjustment->id)->count())->toBe(1);
});

test('decreases beyond available stock are rejected', function () {
    $company = Company::factory()->create();
    $admin = adjustmentAdmin($company);
    $deps = adjustmentDeps($company);

    // Available is 20 - 2 reserved = 18.
    $this->actingAs($admin)->post(route('inventory.adjustments.store'), adjustmentPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '-19']],
    ]))->assertSessionHasErrors(['items.0.quantity']);

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), adjustmentPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '0']],
    ]))->assertSessionHasErrors(['items.0.quantity']);

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), adjustmentPayload($deps, [
        'reason' => '',
    ]))->assertSessionHasErrors(['reason']);
});

test('approved adjustments cannot be re-approved or deleted, drafts can', function () {
    $company = Company::factory()->create();
    $admin = adjustmentAdmin($company);
    $deps = adjustmentDeps($company);

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), adjustmentPayload($deps))->assertSessionHasNoErrors();
    $adjustment = StockAdjustment::first();
    $this->actingAs($admin)->patch(route('inventory.adjustments.approve', $adjustment))->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('inventory.adjustments.approve', $adjustment))->assertStatus(422);
    $this->actingAs($admin)->delete(route('inventory.adjustments.destroy', $adjustment))->assertStatus(422);

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), adjustmentPayload($deps))->assertSessionHasNoErrors();
    $draft = StockAdjustment::where('id', '<>', $adjustment->id)->first();
    $this->actingAs($admin)->delete(route('inventory.adjustments.destroy', $draft))->assertSessionHasNoErrors();
    expect($draft->fresh())->toBeNull();
});

test('adjustment listing is scoped with type and status filters', function () {
    $company = Company::factory()->create();
    $admin = adjustmentAdmin($company);
    $deps = adjustmentDeps($company);

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), adjustmentPayload($deps))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('inventory.adjustments.store'), adjustmentPayload($deps, [
        'reference_type' => 'expired',
        'reason' => 'Expired write-off',
    ]))->assertSessionHasNoErrors();

    $other = Company::factory()->create();
    $otherDeps = adjustmentDeps($other);
    StockAdjustment::query()->create([
        'company_id' => $other->id,
        'branch_id' => $otherDeps['branch']->id,
        'warehouse_id' => $otherDeps['warehouse']->id,
        'reference_type' => 'manual',
        'reason' => 'Foreign',
        'status' => 'draft',
    ]);

    $this->actingAs($admin)->get(route('inventory.adjustments.index', ['type' => 'expired']))
        ->assertInertia(fn ($page) => $page->where('adjustments.total', 1)->component('inventory/adjustments/index'));
    $this->actingAs($admin)->get(route('inventory.adjustments.index', ['status' => 'draft']))
        ->assertInertia(fn ($page) => $page->where('adjustments.total', 2));
});

test('cross-company access and missing permissions are blocked', function () {
    $company = Company::factory()->create();
    $admin = adjustmentAdmin($company);
    $other = Company::factory()->create();
    $otherDeps = adjustmentDeps($other);
    $foreign = StockAdjustment::query()->create([
        'company_id' => $other->id,
        'branch_id' => $otherDeps['branch']->id,
        'warehouse_id' => $otherDeps['warehouse']->id,
        'reference_type' => 'manual',
        'reason' => 'Foreign',
        'status' => 'draft',
    ]);

    $this->actingAs($admin)->get(route('inventory.adjustments.show', $foreign))->assertForbidden();
    $this->actingAs($admin)->patch(route('inventory.adjustments.approve', $foreign))->assertForbidden();

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.adjustments.index'))->assertForbidden();
    $this->actingAs($user)->post(route('inventory.adjustments.store'), ['warehouse_id' => 1])->assertForbidden();
});
