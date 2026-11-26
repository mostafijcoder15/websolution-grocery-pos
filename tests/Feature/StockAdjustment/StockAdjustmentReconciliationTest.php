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

function reconAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function reconDeps(Company $company, array $productOverrides = []): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(array_merge(
        ['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id],
        $productOverrides
    ));

    return compact('branch', 'warehouse', 'product', 'unit');
}

function reconLevel(Company $company, Branch $branch, Warehouse $warehouse, Product $product, string $qty, ?Batch $batch = null): void
{
    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'batch_id' => $batch?->id,
        'quantity' => $qty,
        'reserved_quantity' => '0',
        'avg_cost' => '100',
    ]);
}

function reconPayload(array $deps, array $overrides = []): array
{
    return array_merge([
        'warehouse_id' => $deps['warehouse']->id,
        'reference_type' => 'physical_count',
        'reason' => 'Monthly count',
        'items' => [
            ['product_id' => $deps['product']->id, 'physical_quantity' => '105'],
        ],
    ], $overrides);
}

test('physical count derives difference, type and server totals', function () {
    $company = Company::factory()->create();
    $admin = reconAdmin($company);
    $deps = reconDeps($company);
    reconLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '100');

    $this->actingAs($admin)
        ->post(route('inventory.adjustments.store'), reconPayload($deps))
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $adjustment = StockAdjustment::first();
    expect($adjustment->status)->toBe('draft');
    expect($adjustment->adjustment_no)->toMatch('/^ADJ-\d{4}-\d{6}$/');

    $item = $adjustment->items()->first();
    expect((string) $item->system_quantity)->toBe('100.000')
        ->and((string) $item->physical_quantity)->toBe('105.000')
        ->and((string) $item->quantity)->toBe('5.000')
        ->and($item->adjustment_type)->toBe('increase')
        ->and((string) $item->unit_cost)->toBe('100.0000')
        ->and((string) $item->line_value)->toBe('500.00');

    expect((string) $adjustment->refresh()->total_increase_quantity)->toBe('5.000')
        ->and((string) $adjustment->total_decrease_quantity)->toBe('0.000')
        ->and((string) $adjustment->total_adjustment_value)->toBe('500.00');

    // Draft touches nothing until confirmed.
    expect((string) StockLevel::first()->quantity)->toBe('100.000');
    expect(StockMovement::count())->toBe(0);

    $this->actingAs($admin)->patch(route('inventory.adjustments.confirm', $adjustment))
        ->assertSessionHasNoErrors();

    expect($adjustment->refresh()->status)->toBe('confirmed');
    expect((string) StockLevel::first()->quantity)->toBe('105.000');

    $movement = StockMovement::where('reference_type', 'stock_adjustment')->first();
    expect($movement->movement_type)->toBe('IN')
        ->and($movement->reference_no)->toBe($adjustment->refresh()->adjustment_no)
        ->and((string) $movement->quantity)->toBe('5.000');
});

test('decrease to zero physical stock works, zero difference is rejected', function () {
    $company = Company::factory()->create();
    $admin = reconAdmin($company);
    $deps = reconDeps($company);
    reconLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '5');

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '0']],
    ]))->assertSessionHasNoErrors();

    $adjustment = StockAdjustment::first();
    expect((string) $adjustment->items()->first()->quantity)->toBe('-5.000')
        ->and($adjustment->items()->first()->adjustment_type)->toBe('decrease');

    $this->actingAs($admin)->patch(route('inventory.adjustments.confirm', $adjustment))->assertSessionHasNoErrors();
    expect((string) StockLevel::first()->quantity)->toBe('0.000');
    expect(StockMovement::where('movement_type', 'OUT')->where('reference_type', 'stock_adjustment')->count())->toBe(1);

    // Matching physical quantity means nothing to adjust.
    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '0']],
    ]))->assertSessionHasErrors('items.0.physical_quantity');

    // Negative physical stock is never allowed.
    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '-1']],
    ]))->assertSessionHasErrors('items.0.physical_quantity');
});

test('stale system quantities block confirmation until refreshed', function () {
    $company = Company::factory()->create();
    $admin = reconAdmin($company);
    $deps = reconDeps($company);
    reconLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '100');

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '97']],
    ]))->assertSessionHasNoErrors();

    $adjustment = StockAdjustment::first();

    // Another transaction moves stock before confirmation.
    StockLevel::query()->update(['quantity' => '80']);

    $this->actingAs($admin)->patch(route('inventory.adjustments.confirm', $adjustment))
        ->assertSessionHasErrors('items.0.physical_quantity');

    expect($adjustment->refresh()->status)->toBe('draft');
    expect((string) StockLevel::first()->quantity)->toBe('80.000');
    expect(StockMovement::count())->toBe(0);

    // Saving the draft refreshes the snapshot; the recount is now 80 -> 77.
    $this->actingAs($admin)->patch(route('inventory.adjustments.update', $adjustment), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '77']],
    ]))->assertSessionHasNoErrors();

    expect((string) $adjustment->refresh()->items()->first()->system_quantity)->toBe('80.000')
        ->and((string) $adjustment->items()->first()->quantity)->toBe('-3.000');

    $this->actingAs($admin)->patch(route('inventory.adjustments.confirm', $adjustment))->assertSessionHasNoErrors();
    expect((string) StockLevel::first()->quantity)->toBe('77.000');
});

test('cancel of confirmed adjustment reverses with mirror movements', function () {
    $company = Company::factory()->create();
    $admin = reconAdmin($company);
    $deps = reconDeps($company);
    reconLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '100');

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '97']],
    ]))->assertSessionHasNoErrors();

    $adjustment = StockAdjustment::first();
    $this->actingAs($admin)->patch(route('inventory.adjustments.confirm', $adjustment))->assertSessionHasNoErrors();
    expect((string) StockLevel::first()->quantity)->toBe('97.000');

    // Draft cancellation touches nothing.
    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '90']],
    ]))->assertSessionHasNoErrors();
    $draft = StockAdjustment::orderByDesc('id')->first();
    $this->actingAs($admin)->patch(route('inventory.adjustments.cancel', $draft), ['reason' => 'mistake'])
        ->assertSessionHasNoErrors();
    expect($draft->refresh()->status)->toBe('cancelled');
    expect((string) StockLevel::first()->quantity)->toBe('97.000');

    $this->actingAs($admin)->patch(route('inventory.adjustments.cancel', $adjustment), ['reason' => 'Recount was wrong'])
        ->assertSessionHasNoErrors();

    expect($adjustment->refresh()->status)->toBe('cancelled')
        ->and($adjustment->cancel_reason)->toBe('Recount was wrong')
        ->and($adjustment->cancelled_by)->toBe($admin->id);
    expect((string) StockLevel::first()->quantity)->toBe('100.000');

    // Original OUT preserved; compensating IN recorded.
    expect(StockMovement::where('movement_type', 'OUT')->where('reference_type', 'stock_adjustment')->count())->toBe(1);
    $reversal = StockMovement::where('movement_type', 'IN')->where('reference_type', 'stock_adjustment')->orderByDesc('id')->first();
    expect($reversal->reference_no)->toBe($adjustment->refresh()->adjustment_no.'-REV')
        ->and((string) $reversal->quantity)->toBe('3.000');
});

test('batches reconcile per batch and track-batch products require one', function () {
    $company = Company::factory()->create();
    $admin = reconAdmin($company);
    $deps = reconDeps($company, ['track_batch' => true]);

    $batchA = Batch::query()->create([
        'company_id' => $company->id, 'product_id' => $deps['product']->id, 'warehouse_id' => $deps['warehouse']->id,
        'batch_no' => 'RC-A', 'received_qty' => '25', 'remaining_qty' => '25', 'unit_cost' => '100',
    ]);
    $batchB = Batch::query()->create([
        'company_id' => $company->id, 'product_id' => $deps['product']->id, 'warehouse_id' => $deps['warehouse']->id,
        'batch_no' => 'RC-B', 'received_qty' => '25', 'remaining_qty' => '25', 'unit_cost' => '100',
    ]);
    reconLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '25', $batchA);
    reconLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '25', $batchB);

    // Missing batch is rejected for batch-tracked products.
    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '20']],
    ]))->assertSessionHasErrors('items.0.batch_id');

    // Duplicate product+batch in one adjustment is rejected.
    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [
            ['product_id' => $deps['product']->id, 'batch_id' => $batchA->id, 'physical_quantity' => '20'],
            ['product_id' => $deps['product']->id, 'batch_id' => $batchA->id, 'physical_quantity' => '20'],
        ],
    ]))->assertSessionHasErrors('items.1.product_id');

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [
            ['product_id' => $deps['product']->id, 'batch_id' => $batchA->id, 'physical_quantity' => '23'],
            ['product_id' => $deps['product']->id, 'batch_id' => $batchB->id, 'physical_quantity' => '30'],
        ],
    ]))->assertSessionHasNoErrors();

    $adjustment = StockAdjustment::first();
    $this->actingAs($admin)->patch(route('inventory.adjustments.confirm', $adjustment))->assertSessionHasNoErrors();

    expect((string) $batchA->refresh()->remaining_qty)->toBe('23.000');
    expect((string) $batchB->refresh()->remaining_qty)->toBe('30.000');
    expect((string) $adjustment->refresh()->total_increase_quantity)->toBe('5.000')
        ->and((string) $adjustment->total_decrease_quantity)->toBe('2.000');
});

test('adjustment numbers are sequential and drafts remain editable', function () {
    $company = Company::factory()->create();
    $admin = reconAdmin($company);
    $deps = reconDeps($company);
    reconLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '100');

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps))->assertSessionHasNoErrors();

    $first = StockAdjustment::orderBy('id')->first();
    $second = StockAdjustment::orderByDesc('id')->first();
    expect($second->adjustment_no)->not->toBe($first->adjustment_no);
    expect((int) substr((string) $second->adjustment_no, -6))->toBe((int) substr((string) $first->adjustment_no, -6) + 1);

    $this->actingAs($admin)->get(route('inventory.adjustments.edit', $first))->assertOk();
    $this->actingAs($admin)->patch(route('inventory.adjustments.confirm', $first))->assertSessionHasNoErrors();
    $this->actingAs($admin)->get(route('inventory.adjustments.edit', $first))->assertStatus(422);
    $this->actingAs($admin)->delete(route('inventory.adjustments.destroy', $first))->assertStatus(422);
});

test('company isolation covers the new adjustment routes', function () {
    $company = Company::factory()->create();
    $admin = reconAdmin($company);
    $deps = reconDeps($company);
    reconLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '100');

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps))->assertSessionHasNoErrors();
    $adjustment = StockAdjustment::first();

    $other = Company::factory()->create();
    $otherAdmin = reconAdmin($other);

    $this->actingAs($otherAdmin)->get(route('inventory.adjustments.edit', $adjustment))->assertForbidden();
    $this->actingAs($otherAdmin)->patch(route('inventory.adjustments.update', $adjustment), reconPayload($deps))->assertForbidden();
    $this->actingAs($otherAdmin)->patch(route('inventory.adjustments.confirm', $adjustment))->assertForbidden();
    $this->actingAs($otherAdmin)->patch(route('inventory.adjustments.cancel', $adjustment))->assertForbidden();
    $this->actingAs($otherAdmin)->post(route('inventory.adjustments.store'), [
        'warehouse_id' => $deps['warehouse']->id,
        'reference_type' => 'manual',
        'reason' => 'x',
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '1']],
    ])->assertSessionHasErrors('warehouse_id');
});

test('confirmation blends the stored four-decimal average cost', function () {
    $company = Company::factory()->create();
    $admin = reconAdmin($company);
    $deps = reconDeps($company);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'quantity' => '10',
        'reserved_quantity' => '0',
        'avg_cost' => '10.1234',
    ]);

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '20']],
    ]))->assertSessionHasNoErrors();

    $adjustment = StockAdjustment::first();
    $line = $adjustment->items()->first();

    expect((string) $line->unit_cost)->toBe('10.1234')
        ->and((string) $line->line_value)->toBe('101.23');

    $this->actingAs($admin)->patch(route('inventory.adjustments.confirm', $adjustment))->assertSessionHasNoErrors();

    $level = StockLevel::first();

    // The two-decimal money cast would have blended 10.12 and drifted to 10.1217.
    expect((string) $level->quantity)->toBe('20.000')
        ->and((string) $level->getRawOriginal('avg_cost'))->toBe('10.1234');
});

test('cancelling an increase cannot consume reserved stock', function () {
    $company = Company::factory()->create();
    $admin = reconAdmin($company);
    $deps = reconDeps($company);
    reconLevel($company, $deps['branch'], $deps['warehouse'], $deps['product'], '10');

    $this->actingAs($admin)->post(route('inventory.adjustments.store'), reconPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'physical_quantity' => '20']],
    ]))->assertSessionHasNoErrors();

    $adjustment = StockAdjustment::first();
    $this->actingAs($admin)->patch(route('inventory.adjustments.confirm', $adjustment))->assertSessionHasNoErrors();

    // Open orders now reserve 11 of the 12 units still on hand.
    StockLevel::query()->update(['quantity' => '12', 'reserved_quantity' => '11']);

    $this->actingAs($admin)->patch(route('inventory.adjustments.cancel', $adjustment))->assertStatus(422);

    expect($adjustment->refresh()->status)->toBe('confirmed')
        ->and((string) StockLevel::first()->quantity)->toBe('12.000');
});
