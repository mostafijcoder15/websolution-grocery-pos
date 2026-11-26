<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\StockOut;
use App\Models\Unit;
use App\Models\UnitConversion;
use App\Models\User;
use App\Models\Warehouse;

function stockOutAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function stockOutDeps(Company $company, array $productOverrides = []): array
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

function seedStock(Company $company, Branch $branch, Warehouse $warehouse, Product $product, string $qty = '100', ?string $batchNo = null): ?Batch
{
    $batch = null;

    if ($batchNo !== null) {
        $batch = Batch::query()->create([
            'company_id' => $company->id,
            'product_id' => $product->id,
            'warehouse_id' => $warehouse->id,
            'batch_no' => $batchNo,
            'received_qty' => $qty,
            'remaining_qty' => $qty,
            'unit_cost' => '50',
        ]);
    }

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'batch_id' => $batch?->id,
        'quantity' => $qty,
        'reserved_quantity' => '0',
        'avg_cost' => '50',
    ]);

    return $batch;
}

function stockOutPayload(array $deps, array $overrides = []): array
{
    return array_merge([
        'warehouse_id' => $deps['warehouse']->id,
        'reason_type' => 'damage',
        'notes' => 'Damaged in handling',
        'items' => [
            ['product_id' => $deps['product']->id, 'quantity' => '10'],
        ],
    ], $overrides);
}

test('draft stock out does not touch stock until confirmed', function () {
    $company = Company::factory()->create();
    $admin = stockOutAdmin($company);
    $deps = stockOutDeps($company);
    seedStock($company, $deps['branch'], $deps['warehouse'], $deps['product']);

    $this->actingAs($admin)
        ->post(route('inventory.stock-out.store'), stockOutPayload($deps))
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $entry = StockOut::first();
    expect($entry->status)->toBe('draft');
    expect($entry->stock_out_no)->toMatch('/^STO-\d{4}-\d{6}$/');
    expect((string) StockLevel::first()->quantity)->toBe('100.000');
    expect(StockMovement::count())->toBe(0);

    $this->actingAs($admin)->get(route('inventory.stock-out.show', $entry))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/stock-out/show')
            ->where('entry.id', $entry->id)
            ->where('canConfirm', true));

    $this->actingAs($admin)->patch(route('inventory.stock-out.confirm', $entry))
        ->assertSessionHasNoErrors();

    expect($entry->refresh()->status)->toBe('confirmed');
    expect((string) StockLevel::first()->quantity)->toBe('90.000');

    $movement = StockMovement::first();
    expect($movement->movement_type)->toBe('OUT')
        ->and($movement->reference_type)->toBe('stock_out')
        ->and($movement->reference_no)->toBe($entry->refresh()->stock_out_no);
    expect((string) $movement->quantity)->toBe('10.000');

    // Server-side totals: 10 x 50 avg cost.
    expect((string) $entry->refresh()->total_quantity)->toBe('10.000')
        ->and((string) $entry->total_value)->toBe('500.00');
});

test('batch-tracked issue deducts the selected batch', function () {
    $company = Company::factory()->create();
    $admin = stockOutAdmin($company);
    $deps = stockOutDeps($company, ['track_batch' => true]);
    $batch = seedStock($company, $deps['branch'], $deps['warehouse'], $deps['product'], '40', 'B-FEFO-1');

    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps, [
        'reason_type' => 'expired',
        'items' => [['product_id' => $deps['product']->id, 'batch_id' => $batch->id, 'quantity' => '15']],
    ]))->assertSessionHasNoErrors();

    $entry = StockOut::first();
    $this->actingAs($admin)->patch(route('inventory.stock-out.confirm', $entry))->assertSessionHasNoErrors();

    expect((string) $batch->refresh()->remaining_qty)->toBe('25.000');
    expect((string) StockLevel::where('batch_id', $batch->id)->first()->quantity)->toBe('25.000');
    expect($entry->refresh()->items()->first()->batch_id)->toBe($batch->id);
});

test('stock out cannot exceed available stock', function () {
    $company = Company::factory()->create();
    $admin = stockOutAdmin($company);
    $deps = stockOutDeps($company);
    seedStock($company, $deps['branch'], $deps['warehouse'], $deps['product'], '10');

    // Draft-time guard.
    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '11']],
    ]))->assertSessionHasErrors('items.0.quantity');

    // Confirm-time guard: stock consumed after the draft was created.
    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '8']],
    ]))->assertSessionHasNoErrors();

    $entry = StockOut::first();
    StockLevel::query()->update(['quantity' => '5']);

    $this->actingAs($admin)->patch(route('inventory.stock-out.confirm', $entry))
        ->assertSessionHasErrors('items');

    expect($entry->refresh()->status)->toBe('draft');
    expect((string) StockLevel::first()->quantity)->toBe('5.000');
});

test('confirmed entries cannot be edited, reconfirmed or deleted', function () {
    $company = Company::factory()->create();
    $admin = stockOutAdmin($company);
    $deps = stockOutDeps($company);
    seedStock($company, $deps['branch'], $deps['warehouse'], $deps['product']);

    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps))->assertSessionHasNoErrors();
    $entry = StockOut::first();
    $this->actingAs($admin)->patch(route('inventory.stock-out.confirm', $entry))->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('inventory.stock-out.confirm', $entry))->assertStatus(422);
    $this->actingAs($admin)->delete(route('inventory.stock-out.destroy', $entry))->assertStatus(422);
    $this->actingAs($admin)->get(route('inventory.stock-out.edit', $entry))->assertStatus(422);
    $this->actingAs($admin)->patch(route('inventory.stock-out.update', $entry), stockOutPayload($deps))->assertForbidden();

    // Drafts can be edited and deleted.
    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '3']],
    ]))->assertSessionHasNoErrors();
    $draft = StockOut::orderByDesc('id')->first();

    $this->actingAs($admin)->patch(route('inventory.stock-out.update', $draft), stockOutPayload($deps, [
        'notes' => 'Updated note',
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '4']],
    ]))->assertSessionHasNoErrors();

    expect($draft->refresh()->notes)->toBe('Updated note')
        ->and((string) $draft->total_quantity)->toBe('4.000');

    $this->actingAs($admin)->delete(route('inventory.stock-out.destroy', $draft))->assertSessionHasNoErrors();
    expect(StockOut::whereKey($draft->id)->exists())->toBeFalse();
});

test('cancel of confirmed stock out restores stock with reversal', function () {
    $company = Company::factory()->create();
    $admin = stockOutAdmin($company);
    $deps = stockOutDeps($company);
    $batch = seedStock($company, $deps['branch'], $deps['warehouse'], $deps['product'], '30', 'B-REV-1');

    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'batch_id' => $batch->id, 'quantity' => '12']],
    ]))->assertSessionHasNoErrors();

    $entry = StockOut::first();
    $this->actingAs($admin)->patch(route('inventory.stock-out.confirm', $entry))->assertSessionHasNoErrors();
    expect((string) StockLevel::where('batch_id', $batch->id)->first()->quantity)->toBe('18.000');

    // Cancelling a draft is allowed without touching stock.
    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'batch_id' => $batch->id, 'quantity' => '2']],
    ]))->assertSessionHasNoErrors();
    $draft = StockOut::orderByDesc('id')->first();
    $this->actingAs($admin)->patch(route('inventory.stock-out.cancel', $draft), ['reason' => 'mistake'])
        ->assertSessionHasNoErrors();
    expect($draft->refresh()->status)->toBe('cancelled');
    expect((string) StockLevel::where('batch_id', $batch->id)->first()->quantity)->toBe('18.000');

    $this->actingAs($admin)->patch(route('inventory.stock-out.cancel', $entry), ['reason' => 'Wrong batch'])
        ->assertSessionHasNoErrors();

    expect($entry->refresh()->status)->toBe('cancelled')
        ->and($entry->cancel_reason)->toBe('Wrong batch')
        ->and($entry->cancelled_by)->toBe($admin->id);
    expect((string) StockLevel::where('batch_id', $batch->id)->first()->quantity)->toBe('30.000');
    expect((string) $batch->refresh()->remaining_qty)->toBe('30.000');

    // Original OUT movement is preserved; reversal is a compensating IN.
    expect(StockMovement::where('movement_type', 'OUT')->where('reference_type', 'stock_out')->count())->toBe(1);
    $reversal = StockMovement::where('movement_type', 'IN')->where('reference_type', 'stock_out')->first();
    expect($reversal)->not->toBeNull()
        ->and($reversal->reference_no)->toBe($entry->refresh()->stock_out_no.'-REV');
});

test('numbers are sequential per company year', function () {
    $company = Company::factory()->create();
    $admin = stockOutAdmin($company);
    $deps = stockOutDeps($company);
    seedStock($company, $deps['branch'], $deps['warehouse'], $deps['product']);

    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps))->assertSessionHasNoErrors();

    $first = StockOut::orderBy('id')->first();
    $second = StockOut::orderByDesc('id')->first();

    expect($second->stock_out_no)->not->toBe($first->stock_out_no);
    expect((int) substr((string) $second->stock_out_no, -6))->toBe((int) substr((string) $first->stock_out_no, -6) + 1);
});

test('company isolation and permissions are enforced', function () {
    $company = Company::factory()->create();
    $admin = stockOutAdmin($company);
    $deps = stockOutDeps($company);
    seedStock($company, $deps['branch'], $deps['warehouse'], $deps['product']);

    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps))->assertSessionHasNoErrors();
    $entry = StockOut::first();

    $other = Company::factory()->create();
    $otherAdmin = stockOutAdmin($other);

    // Other company cannot see or use this company's records.
    $this->actingAs($otherAdmin)->get(route('inventory.stock-out.show', $entry))->assertForbidden();
    $this->actingAs($otherAdmin)->get(route('inventory.stock-out.index'))->assertOk()
        ->assertInertia(fn ($page) => $page->where('entries.total', 0));
    $this->actingAs($otherAdmin)->post(route('inventory.stock-out.store'), [
        'warehouse_id' => $deps['warehouse']->id,
        'reason_type' => 'damage',
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
    ])->assertSessionHasErrors('warehouse_id');

    // Unauthorized role cannot access the module.
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.stock-out.index'))->assertForbidden();
    $this->actingAs($user)->post(route('inventory.stock-out.store'), ['warehouse_id' => 1])->assertForbidden();
    $this->actingAs($user)->patch(route('inventory.stock-out.confirm', $entry))->assertForbidden();
    $this->actingAs($user)->patch(route('inventory.stock-out.cancel', $entry))->assertForbidden();
});

test('stock out converts a larger unit into base units before deducting', function () {
    $company = Company::factory()->create();
    $admin = stockOutAdmin($company);
    $deps = stockOutDeps($company);
    $box = Unit::factory()->quantity()->create(['company_id' => $company->id]);

    UnitConversion::factory()->create([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'from_unit_id' => $box->id,
        'to_unit_id' => $deps['unit']->id,
        'factor' => '12',
    ]);

    seedStock($company, $deps['branch'], $deps['warehouse'], $deps['product'], '100');

    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps, [
        'items' => [[
            'product_id' => $deps['product']->id,
            'unit_id' => $box->id,
            'quantity' => '2',
        ]],
    ]))->assertSessionHasNoErrors();

    $entry = StockOut::firstOrFail();
    $item = $entry->items()->firstOrFail();

    // 2 boxes x 12 = 24 base units, and the line is labelled with the base unit.
    expect((string) $item->quantity)->toBe('24.000')
        ->and((int) $item->unit_id)->toBe((int) $deps['unit']->id)
        ->and((string) $entry->refresh()->total_quantity)->toBe('24.000')
        ->and((string) StockLevel::first()->quantity)->toBe('100.000');

    $this->actingAs($admin)->patch(route('inventory.stock-out.confirm', $entry))
        ->assertSessionHasNoErrors();

    expect((string) StockLevel::first()->quantity)->toBe('76.000')
        ->and((string) StockMovement::firstOrFail()->quantity)->toBe('24.000');
});

test('stock out rejects a unit without a conversion rule', function () {
    $company = Company::factory()->create();
    $admin = stockOutAdmin($company);
    $deps = stockOutDeps($company);
    $box = Unit::factory()->quantity()->create(['company_id' => $company->id]);

    seedStock($company, $deps['branch'], $deps['warehouse'], $deps['product'], '100');

    $this->actingAs($admin)->post(route('inventory.stock-out.store'), stockOutPayload($deps, [
        'items' => [[
            'product_id' => $deps['product']->id,
            'unit_id' => $box->id,
            'quantity' => '1',
        ]],
    ]))->assertSessionHasErrors('items.0.unit_id');

    expect(StockOut::count())->toBe(0);
});
