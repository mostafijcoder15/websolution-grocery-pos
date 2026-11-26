<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\StockTransfer;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function transferSpecAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function transferSpecDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $fromBranch = Branch::factory()->create(['company_id' => $company->id]);
    $toBranch = Branch::factory()->create(['company_id' => $company->id]);
    $from = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $fromBranch->id]);
    $to = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $toBranch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $fromBranch->id,
        'warehouse_id' => $from->id,
        'product_id' => $product->id,
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '25',
    ]);

    return compact('from', 'to', 'product', 'unit');
}

function transferSpecPayload(array $deps, array $overrides = []): array
{
    return array_merge([
        'from_warehouse_id' => $deps['from']->id,
        'to_warehouse_id' => $deps['to']->id,
        'transfer_date' => today()->toDateString(),
        'items' => [
            ['product_id' => $deps['product']->id, 'quantity' => '10'],
        ],
    ], $overrides);
}

test('transfer numbers are server-generated sequential per company year', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    // Frontend-supplied numbers are ignored.
    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps, [
        'transfer_no' => 'TRF-HACKED',
    ]))->assertSessionHasNoErrors();

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps))->assertSessionHasNoErrors();

    $first = StockTransfer::orderBy('id')->first();
    $second = StockTransfer::orderByDesc('id')->first();

    expect($first->transfer_no)->toMatch('/^TRF-\d{4}-\d{6}$/');
    expect($second->transfer_no)->not->toBe($first->transfer_no);
    expect($second->transfer_no)->not->toBe('TRF-HACKED');
    expect((int) substr((string) $second->transfer_no, -6))->toBe((int) substr((string) $first->transfer_no, -6) + 1);
});

test('stale drafts cannot dispatch beyond live source stock', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '60']],
    ]))->assertSessionHasNoErrors();
    $first = StockTransfer::orderByDesc('id')->first();

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '50']],
    ]))->assertSessionHasNoErrors();
    $second = StockTransfer::orderByDesc('id')->first();

    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $second))->assertSessionHasNoErrors();

    // Only 50 remains; the 60-unit draft must fail at dispatch, not go negative.
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $first))
        ->assertSessionHasErrors('items.0.quantity');

    expect($first->refresh()->status)->toBe('draft');
    expect((string) StockLevel::where('warehouse_id', $deps['from']->id)->value('quantity'))->toBe('50.000');

    // Double dispatch is rejected.
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $second))->assertStatus(422);
});

test('receiving records damaged separately and never stocks it', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '100']],
    ]))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $transfer))->assertSessionHasNoErrors();

    $lineId = $transfer->items()->first()->id;

    // Received + damaged beyond remaining is blocked.
    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), ['items' => [
        ['transfer_item_id' => $lineId, 'received_quantity' => '96', 'damaged_quantity' => '5'],
    ]])->assertSessionHasErrors('items.0.received_quantity');

    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), ['items' => [
        ['transfer_item_id' => $lineId, 'received_quantity' => '95', 'damaged_quantity' => '5'],
    ]])->assertSessionHasNoErrors();

    expect($transfer->refresh()->status)->toBe('received');

    $destQty = (string) StockLevel::where('warehouse_id', $deps['to']->id)->where('product_id', $deps['product']->id)->value('quantity');
    expect($destQty)->toBe('95.000');
    expect((string) $transfer->items()->first()->damaged_quantity)->toBe('5.000');

    $movement = StockMovement::where('reference_type', 'stock_transfer')->where('movement_type', 'IN')->first();
    expect($movement)->not->toBeNull()
        ->and((string) $movement->quantity)->toBe('95.000');

    // Completed transfers cannot receive again.
    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), ['items' => [
        ['transfer_item_id' => $lineId, 'received_quantity' => '1'],
    ]])->assertStatus(422);
});

test('partial receiving tracks remaining until completion', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '100']],
    ]))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $transfer))->assertSessionHasNoErrors();

    $lineId = $transfer->items()->first()->id;

    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), ['items' => [
        ['transfer_item_id' => $lineId, 'received_quantity' => '60'],
    ]])->assertSessionHasNoErrors();

    expect($transfer->refresh()->status)->toBe('partial');

    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), ['items' => [
        ['transfer_item_id' => $lineId, 'received_quantity' => '40'],
    ]])->assertSessionHasNoErrors();

    expect($transfer->refresh()->status)->toBe('received');
    expect((string) StockLevel::where('warehouse_id', $deps['to']->id)->where('product_id', $deps['product']->id)->value('quantity'))->toBe('100.000');
});

test('cancelling in-transit returns only unreceived stock with audit', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '100']],
    ]))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $transfer))->assertSessionHasNoErrors();

    $lineId = $transfer->items()->first()->id;
    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), ['items' => [
        ['transfer_item_id' => $lineId, 'received_quantity' => '30'],
    ]])->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('inventory.transfers.cancel', $transfer), ['reason' => 'Route closed'])
        ->assertSessionHasNoErrors();

    expect($transfer->refresh()->status)->toBe('cancelled')
        ->and($transfer->cancel_reason)->toBe('Route closed')
        ->and($transfer->cancelled_by)->toBe($admin->id)
        ->and($transfer->dispatched_by)->toBe($admin->id);

    // Source got back 70; destination keeps 30.
    expect((string) StockLevel::where('warehouse_id', $deps['from']->id)->where('product_id', $deps['product']->id)->value('quantity'))->toBe('70.000');
    expect((string) StockLevel::where('warehouse_id', $deps['to']->id)->where('product_id', $deps['product']->id)->value('quantity'))->toBe('30.000');

    $reversal = StockMovement::where('reference_type', 'stock_transfer')->where('movement_type', 'IN')->where('warehouse_id', $deps['from']->id)->first();
    expect($reversal)->not->toBeNull()
        ->and($reversal->reference_no)->toBe($transfer->refresh()->transfer_no.'-REV')
        ->and((string) $reversal->quantity)->toBe('70.000');

    // Received transfers cannot be cancelled.
    $this->actingAs($admin)->patch(route('inventory.transfers.cancel', $transfer))->assertStatus(422);
});

test('transfer lookups and filters respect company isolation', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();

    $other = Company::factory()->create();
    $otherAdmin = transferSpecAdmin($other);

    $this->actingAs($otherAdmin)->get(route('inventory.transfers.products.search', ['q' => $deps['product']->name]))->assertOk();
    $this->actingAs($otherAdmin)->get(route('inventory.transfers.batches', [
        'product_id' => $deps['product']->id, 'warehouse_id' => $deps['from']->id,
    ]))->assertNotFound();
    $this->actingAs($otherAdmin)->get(route('inventory.transfers.stock', [
        'product_id' => $deps['product']->id, 'warehouse_id' => $deps['from']->id,
    ]))->assertNotFound();
    $this->actingAs($otherAdmin)->patch(route('inventory.transfers.dispatch', $transfer))->assertForbidden();
    $this->actingAs($otherAdmin)->get(route('inventory.transfers.receive-page', $transfer))->assertForbidden();

    $this->actingAs($admin)->get(route('inventory.transfers.index', ['from_warehouse' => $deps['from']->id]))
        ->assertInertia(fn ($page) => $page->where('transfers.total', 1));
    $this->actingAs($admin)->get(route('inventory.transfers.index', ['to_warehouse' => $deps['from']->id]))
        ->assertInertia(fn ($page) => $page->where('transfers.total', 0));
    $this->actingAs($admin)->get(route('inventory.transfers.index', [
        'date_from' => today()->toDateString(), 'date_to' => today()->toDateString(),
    ]))->assertInertia(fn ($page) => $page->where('transfers.total', 1));
    $this->actingAs($admin)->get(route('inventory.transfers.index', ['product' => $deps['product']->id]))
        ->assertInertia(fn ($page) => $page->where('transfers.total', 1));
});

test('receive idempotency key applies stock exactly once', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '100']],
    ]))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $transfer))->assertSessionHasNoErrors();

    $lineId = $transfer->items()->first()->id;
    $payload = ['items' => [['transfer_item_id' => $lineId, 'received_quantity' => '40']]];

    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), $payload, ['X-Idempotency-Key' => 'recv-1'])
        ->assertSessionHasNoErrors();

    // A double click or network retry must not stock the same units twice.
    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), $payload, ['X-Idempotency-Key' => 'recv-1'])
        ->assertStatus(409);

    expect((string) StockLevel::where('warehouse_id', $deps['to']->id)->where('product_id', $deps['product']->id)->value('quantity'))->toBe('40.000')
        ->and((string) $transfer->items()->first()->received_quantity)->toBe('40.000')
        ->and($transfer->refresh()->status)->toBe('partial');
});

test('changing the source warehouse requires re-selecting the items', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();

    $otherSource = Warehouse::factory()->create([
        'company_id' => $company->id,
        'branch_id' => Branch::factory()->create(['company_id' => $company->id])->id,
    ]);

    $this->actingAs($admin)->patch(route('inventory.transfers.update', $transfer), [
        'from_warehouse_id' => $otherSource->id,
    ])->assertSessionHasErrors('items');

    expect($transfer->refresh()->from_warehouse_id)->toBe($deps['from']->id);

    // Re-sending the lines re-binds them to the new source warehouse.
    $this->actingAs($admin)->patch(route('inventory.transfers.update', $transfer), [
        'from_warehouse_id' => $otherSource->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '10']],
    ])->assertSessionHasNoErrors();

    expect($transfer->refresh()->from_warehouse_id)->toBe($otherSource->id);
});

test('destination average cost keeps the four-decimal source cost', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    StockLevel::query()->where('warehouse_id', $deps['from']->id)->update(['avg_cost' => '25.6789']);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $transfer))->assertSessionHasNoErrors();

    $lineId = $transfer->items()->first()->id;
    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), ['items' => [
        ['transfer_item_id' => $lineId, 'received_quantity' => '10'],
    ]])->assertSessionHasNoErrors();

    $destLevel = StockLevel::where('warehouse_id', $deps['to']->id)->where('product_id', $deps['product']->id)->first();

    expect((string) $transfer->items()->first()->unit_cost)->toBe('25.6789')
        ->and((string) $destLevel->getRawOriginal('avg_cost'))->toBe('25.6789');
});

test('dispatch is blocked when the destination warehouse is inactive', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();

    $deps['to']->update(['is_active' => false]);

    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $transfer))->assertStatus(422);

    expect($transfer->refresh()->status)->toBe('draft')
        ->and((string) StockLevel::where('warehouse_id', $deps['from']->id)->where('product_id', $deps['product']->id)->value('quantity'))->toBe('100.000');
});

test('editing a transfer keeps fields that were not submitted', function () {
    $company = Company::factory()->create();
    $admin = transferSpecAdmin($company);
    $deps = transferSpecDeps($company);

    $transferDate = today()->subDays(2)->toDateString();
    $expectedDate = today()->toDateString();

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferSpecPayload($deps, [
        'transfer_date' => $transferDate,
        'expected_receive_date' => $expectedDate,
        'note' => 'Original note',
    ]))->assertSessionHasNoErrors();

    $transfer = StockTransfer::first();

    $this->actingAs($admin)->patch(route('inventory.transfers.update', $transfer), [
        'note' => 'Updated note',
    ])->assertSessionHasNoErrors();

    $transfer->refresh();

    expect($transfer->note)->toBe('Updated note')
        ->and($transfer->transfer_date?->toDateString())->toBe($transferDate)
        ->and($transfer->expected_receive_date?->toDateString())->toBe($expectedDate);

    // Moving only the transfer date past the stored expected date is rejected.
    $this->actingAs($admin)->patch(route('inventory.transfers.update', $transfer), [
        'transfer_date' => today()->addDays(3)->toDateString(),
    ])->assertSessionHasErrors('expected_receive_date');

    expect($transfer->refresh()->transfer_date?->toDateString())->toBe($transferDate);
});
