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

function transferAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function transferDeps(Company $company): array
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
        'quantity' => '30',
        'reserved_quantity' => '0',
        'avg_cost' => '50',
    ]);

    return compact('from', 'to', 'product', 'unit');
}

function transferPayload(array $deps, array $overrides = []): array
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

function sourceQty(array $deps): string
{
    return (string) StockLevel::where('warehouse_id', $deps['from']->id)->where('product_id', $deps['product']->id)->value('quantity');
}

function destQty(array $deps): string
{
    return (string) (StockLevel::where('warehouse_id', $deps['to']->id)->where('product_id', $deps['product']->id)->value('quantity') ?? 0);
}

test('draft transfers generate numbers and touch no stock', function () {
    $company = Company::factory()->create();
    $admin = transferAdmin($company);
    $deps = transferDeps($company);

    $this->actingAs($admin)
        ->post(route('inventory.transfers.store'), transferPayload($deps))
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $transfer = StockTransfer::first();
    expect($transfer->transfer_no)->toStartWith('TRF-')
        ->and($transfer->status)->toBe('draft');
    expect(sourceQty($deps))->toBe('30.000');
    expect(StockMovement::count())->toBe(0);

    // Same-warehouse transfers are rejected.
    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferPayload($deps, [
        'to_warehouse_id' => $deps['from']->id,
    ]))->assertSessionHasErrors(['from_warehouse_id']);
});

test('drafts can be edited, dispatched only with available stock', function () {
    $company = Company::factory()->create();
    $admin = transferAdmin($company);
    $deps = transferDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferPayload($deps))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();

    $this->actingAs($admin)->patch(route('inventory.transfers.update', $transfer), [
        'note' => 'Urgent restock',
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '12']],
    ])->assertSessionHasNoErrors();
    expect($transfer->refresh()->note)->toBe('Urgent restock');

    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $transfer))->assertSessionHasNoErrors();
    expect($transfer->refresh()->status)->toBe('in_transit');
    expect(sourceQty($deps))->toBe('18.000');
    expect(StockMovement::where('movement_type', 'OUT')->where('reference_id', $transfer->id)->count())->toBe(1);

    // Dispatched transfers can no longer be edited.
    $this->actingAs($admin)->patch(route('inventory.transfers.update', $transfer), ['note' => 'Blocked'])->assertStatus(422);

    // A request beyond availability cannot dispatch.
    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '99']],
    ]))->assertSessionHasNoErrors();
    $second = StockTransfer::where('id', '<>', $transfer->id)->first();
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $second))->assertSessionHasErrors();
});

test('partial then full receiving moves destination stock and status', function () {
    $company = Company::factory()->create();
    $admin = transferAdmin($company);
    $deps = transferDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferPayload($deps))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $transfer))->assertSessionHasNoErrors();
    $line = $transfer->items()->first();

    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), [
        'items' => [['transfer_item_id' => $line->id, 'received_quantity' => '4']],
    ])->assertSessionHasNoErrors();

    expect($transfer->refresh()->status)->toBe('partial');
    expect(destQty($deps))->toBe('4.000');

    // Over-receiving is rejected.
    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), [
        'items' => [['transfer_item_id' => $line->id, 'received_quantity' => '99']],
    ])->assertSessionHasErrors(['items.0.received_quantity']);

    $this->actingAs($admin)->post(route('inventory.transfers.receive', $transfer), [
        'items' => [['transfer_item_id' => $line->id, 'received_quantity' => '6']],
    ])->assertSessionHasNoErrors();

    expect($transfer->refresh()->status)->toBe('received');
    expect(destQty($deps))->toBe('10.000');
    expect(StockMovement::where('movement_type', 'IN')->where('reference_id', $transfer->id)->count())->toBe(2);

    $this->actingAs($admin)->get(route('inventory.transfers.show', $transfer))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('inventory/transfers/show'));
});

test('drafts cancel cleanly, in-transit cancels return source stock', function () {
    $company = Company::factory()->create();
    $admin = transferAdmin($company);
    $deps = transferDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferPayload($deps))->assertSessionHasNoErrors();
    $draft = StockTransfer::first();
    $this->actingAs($admin)->patch(route('inventory.transfers.cancel', $draft))->assertSessionHasNoErrors();
    expect($draft->refresh()->status)->toBe('cancelled');
    expect(sourceQty($deps))->toBe('30.000');

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferPayload($deps))->assertSessionHasNoErrors();
    $moving = StockTransfer::where('id', '<>', $draft->id)->first();
    $this->actingAs($admin)->patch(route('inventory.transfers.dispatch', $moving))->assertSessionHasNoErrors();
    expect(sourceQty($deps))->toBe('20.000');

    $this->actingAs($admin)->patch(route('inventory.transfers.cancel', $moving))->assertSessionHasNoErrors();
    expect($moving->refresh()->status)->toBe('cancelled');
    expect(sourceQty($deps))->toBe('30.000');

    // Drafts delete; dispatched ones do not.
    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferPayload($deps))->assertSessionHasNoErrors();
    $fresh = StockTransfer::whereNotIn('id', [$draft->id, $moving->id])->first();
    $this->actingAs($admin)->delete(route('inventory.transfers.destroy', $fresh))->assertSessionHasNoErrors();
    expect($fresh->fresh())->toBeNull();
    $this->actingAs($admin)->delete(route('inventory.transfers.destroy', $moving))->assertStatus(422);
});

test('transfer listing is scoped with status filter', function () {
    $company = Company::factory()->create();
    $admin = transferAdmin($company);
    $deps = transferDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferPayload($deps))->assertSessionHasNoErrors();

    $other = Company::factory()->create();
    $otherDeps = transferDeps($other);
    StockTransfer::query()->create([
        'company_id' => $other->id,
        'transfer_no' => 'TRF-FOREIGN',
        'from_branch_id' => $otherDeps['from']->branch_id,
        'from_warehouse_id' => $otherDeps['from']->id,
        'to_branch_id' => $otherDeps['to']->branch_id,
        'to_warehouse_id' => $otherDeps['to']->id,
        'transfer_date' => today()->toDateString(),
        'status' => 'draft',
    ]);

    $this->actingAs($admin)->get(route('inventory.transfers.index', ['status' => 'draft']))
        ->assertInertia(fn ($page) => $page->where('transfers.total', 1)->component('inventory/transfers/index'));
});

test('cross-company access and missing permissions are blocked', function () {
    $company = Company::factory()->create();
    $admin = transferAdmin($company);
    $deps = transferDeps($company);

    $this->actingAs($admin)->post(route('inventory.transfers.store'), transferPayload($deps))->assertSessionHasNoErrors();
    $transfer = StockTransfer::first();

    $outsider = transferAdmin(Company::factory()->create());
    $this->actingAs($outsider)->get(route('inventory.transfers.show', $transfer))->assertForbidden();
    $this->actingAs($outsider)->patch(route('inventory.transfers.dispatch', $transfer))->assertForbidden();

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('inventory.transfers.index'))->assertForbidden();
    $this->actingAs($user)->post(route('inventory.transfers.store'), ['from_warehouse_id' => 1])->assertForbidden();
});
