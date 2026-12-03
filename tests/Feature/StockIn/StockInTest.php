<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockIn;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function stockInAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function stockInDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id]);

    return compact('branch', 'warehouse', 'product');
}

function stockInPayload(array $deps, array $overrides = []): array
{
    return array_merge([
        'warehouse_id' => $deps['warehouse']->id,
        'source_type' => 'opening',
        'note' => 'Day one opening',
        'items' => [
            ['product_id' => $deps['product']->id, 'batch_no' => 'SIN-B1', 'quantity' => '10', 'unit_cost' => '50'],
        ],
    ], $overrides);
}

test('draft stock in does not touch stock until posted', function () {
    $company = Company::factory()->create();
    $admin = stockInAdmin($company);
    $deps = stockInDeps($company);

    $this->actingAs($admin)
        ->post(route('inventory.stock-in.store'), stockInPayload($deps))
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $entry = StockIn::first();
    expect($entry->status)->toBe('draft');
    expect(StockLevel::count())->toBe(0);
    expect(Batch::count())->toBe(0);

    $this->actingAs($admin)->get(route('inventory.stock-in.show', $entry))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('inventory/stock-in/show')
            ->where('entry.id', $entry->id)
            ->where('canPost', true));

    $this->actingAs($admin)->patch(route('inventory.stock-in.post', $entry))
        ->assertSessionHasNoErrors();

    expect($entry->refresh()->status)->toBe('posted');

    $batch = Batch::first();
    expect($batch->batch_no)->toBe('SIN-B1')
        ->and((string) $batch->remaining_qty)->toBe('10.000');

    $level = StockLevel::first();
    expect((string) $level->quantity)->toBe('10.000');

    $movement = StockMovement::first();
    expect($movement->movement_type)->toBe('IN')
        ->and($movement->reference_type)->toBe('stock_in')
        ->and($movement->reference_no)->toBe($entry->refresh()->stock_in_no);
    expect($entry->stock_in_no)->toMatch('/^SIN-\d{4}-\d{6}$/');
});

test('expiry date is optional for expirable products', function () {
    $company = Company::factory()->create();
    $admin = stockInAdmin($company);
    $deps = stockInDeps($company);
    $deps['product']->update(['has_expiry' => true]);

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps))->assertSessionHasNoErrors();
    $entry = StockIn::first();
    $this->actingAs($admin)->patch(route('inventory.stock-in.post', $entry))->assertSessionHasNoErrors();

    expect($entry->refresh()->status)->toBe('posted');
    expect(Batch::first()->expiry_date)->toBeNull();
});

test('posted entries cannot be reposted or deleted', function () {
    $company = Company::factory()->create();
    $admin = stockInAdmin($company);
    $deps = stockInDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps))->assertSessionHasNoErrors();
    $entry = StockIn::first();
    $this->actingAs($admin)->patch(route('inventory.stock-in.post', $entry))->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('inventory.stock-in.post', $entry))->assertStatus(422);
    $this->actingAs($admin)->delete(route('inventory.stock-in.destroy', $entry))->assertStatus(422);

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps, ['items' => [['product_id' => $deps['product']->id, 'batch_no' => 'SIN-B2', 'quantity' => '5']]]))->assertSessionHasNoErrors();
    $draft = StockIn::orderByDesc('id')->first();
    $this->actingAs($admin)->delete(route('inventory.stock-in.destroy', $draft))->assertSessionHasNoErrors();
    expect(StockIn::whereKey($draft->id)->exists())->toBeFalse();
});

test('stock in validates batches and company scope', function () {
    $company = Company::factory()->create();
    $admin = stockInAdmin($company);
    $deps = stockInDeps($company);

    // Duplicate batch in one entry.
    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps, [
        'items' => [
            ['product_id' => $deps['product']->id, 'batch_no' => 'DUP', 'quantity' => '5'],
            ['product_id' => $deps['product']->id, 'batch_no' => 'DUP', 'quantity' => '5'],
        ],
    ]))->assertSessionHasErrors('items.1.batch_no');

    // Zero quantity.
    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'batch_no' => 'Z', 'quantity' => '0']],
    ]))->assertSessionHasErrors('items.0.quantity');

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps))->assertSessionHasNoErrors();

    $this->actingAs($admin)->get(route('inventory.stock-in.index', ['status' => 'draft']))
        ->assertInertia(fn ($page) => $page->where('entries.total', 1));

    $outsider = Company::factory()->create();
    $outsiderAdmin = stockInAdmin($outsider);
    $entry = StockIn::first();
    expect($entry)->not->toBeNull();
    $this->actingAs($outsiderAdmin)->get(route('inventory.stock-in.show', $entry))->assertForbidden();

    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);
    $this->actingAs($user)->get(route('inventory.stock-in.index'))->assertForbidden();
    $this->actingAs($user)->post(route('inventory.stock-in.store'), ['warehouse_id' => 1])->assertForbidden();
});

test('numbers are sequential and totals include free quantity without value', function () {
    $company = Company::factory()->create();
    $admin = stockInAdmin($company);
    $deps = stockInDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps, [
        'items' => [[
            'product_id' => $deps['product']->id,
            'batch_no' => 'FREE-1',
            'quantity' => '10',
            'free_quantity' => '2',
            'unit_cost' => '100',
            'discount_amount' => '50',
            'tax_rate' => '10',
        ]],
    ]))->assertSessionHasNoErrors();

    $first = StockIn::orderByDesc('id')->first();

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'batch_no' => 'FREE-2', 'quantity' => '1']],
    ]))->assertSessionHasNoErrors();

    $second = StockIn::orderByDesc('id')->first();
    expect($second->stock_in_no)->not->toBe($first->stock_in_no);
    expect((int) substr((string) $second->stock_in_no, -6))->toBe((int) substr((string) $first->stock_in_no, -6) + 1);

    // Header totals: gross 10x100=1000, -50 discount +95 tax (10% of 950).
    expect((string) $first->refresh()->subtotal)->toBe('1000.00')
        ->and((string) $first->discount_amount)->toBe('50.00')
        ->and((string) $first->tax_amount)->toBe('95.00')
        ->and((string) $first->grand_total)->toBe('1045.00');
    expect((string) $first->items()->first()->line_total)->toBe('1045.00');

    $this->actingAs($admin)->patch(route('inventory.stock-in.post', $first))->assertSessionHasNoErrors();

    // Stock holds 12 (10 + 2 free) while value covers only paid qty.
    $batch = Batch::where('batch_no', 'FREE-1')->first();
    expect((string) $batch->remaining_qty)->toBe('12.000');
    expect(StockMovement::where('reference_type', 'stock_in')->where('movement_type', 'IN')->count())->toBe(1);
    expect((string) StockMovement::where('reference_type', 'stock_in')->first()->quantity)->toBe('12.000');

    $level = StockLevel::query()->where('batch_id', $batch->id)->firstOrFail();

    // 10 paid units at 100 = 1000 spread over 12 units. The 2 free units add
    // stock but carry no value, so the average must be 83.33, not 100.
    expect((string) $level->quantity)->toBe('12.000')
        ->and((string) $level->avg_cost)->toBe('83.33');
});

test('free units do not inflate the weighted average of an existing batch', function () {
    $company = Company::factory()->create();
    $admin = stockInAdmin($company);
    $deps = stockInDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps, [
        'items' => [[
            'product_id' => $deps['product']->id,
            'batch_no' => 'ACC-1',
            'quantity' => '10',
            'unit_cost' => '100',
        ]],
    ]))->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('inventory.stock-in.post', StockIn::orderByDesc('id')->first()))
        ->assertSessionHasNoErrors();

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps, [
        'items' => [[
            'product_id' => $deps['product']->id,
            'batch_no' => 'ACC-1',
            'quantity' => '10',
            'free_quantity' => '2',
            'unit_cost' => '100',
        ]],
    ]))->assertSessionHasNoErrors();

    $this->actingAs($admin)->patch(route('inventory.stock-in.post', StockIn::orderByDesc('id')->first()))
        ->assertSessionHasNoErrors();

    $batch = Batch::where('batch_no', 'ACC-1')->firstOrFail();

    expect((string) $batch->remaining_qty)->toBe('22.000');

    $level = StockLevel::query()->where('batch_id', $batch->id)->firstOrFail();

    // 10 x 100 + 10 x 100 = 2000 over 22 units = 90.91. The free units add
    // quantity only, so they must not pull the average towards the 100 rate.
    expect((string) $level->quantity)->toBe('22.000')
        ->and((string) $level->avg_cost)->toBe('90.91');
});

test('drafts can be edited but posted entries cannot', function () {
    $company = Company::factory()->create();
    $admin = stockInAdmin($company);
    $deps = stockInDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps))->assertSessionHasNoErrors();
    $entry = StockIn::first();

    $this->actingAs($admin)->get(route('inventory.stock-in.edit', $entry))->assertOk();

    $this->actingAs($admin)->patch(route('inventory.stock-in.update', $entry), stockInPayload($deps, [
        'note' => 'Updated note',
        'items' => [['product_id' => $deps['product']->id, 'batch_no' => 'EDIT-1', 'quantity' => '7']],
    ]))->assertSessionHasNoErrors();

    expect($entry->refresh()->note)->toBe('Updated note')
        ->and($entry->items()->count())->toBe(1)
        ->and($entry->items()->first()->batch_no)->toBe('EDIT-1');

    $this->actingAs($admin)->patch(route('inventory.stock-in.post', $entry))->assertSessionHasNoErrors();

    $this->actingAs($admin)->get(route('inventory.stock-in.edit', $entry))->assertStatus(422);
    $this->actingAs($admin)->patch(route('inventory.stock-in.update', $entry), stockInPayload($deps))->assertForbidden();
});

test('cancel reverses posted stock and guards consumed batches', function () {
    $company = Company::factory()->create();
    $admin = stockInAdmin($company);
    $deps = stockInDeps($company);

    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps))->assertSessionHasNoErrors();
    $entry = StockIn::first();
    $this->actingAs($admin)->patch(route('inventory.stock-in.post', $entry))->assertSessionHasNoErrors();

    // Cancelling a draft is rejected.
    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'batch_no' => 'C-2', 'quantity' => '3']],
    ]))->assertSessionHasNoErrors();
    $draft = StockIn::orderByDesc('id')->first();
    $this->actingAs($admin)->patch(route('inventory.stock-in.cancel', $draft), ['reason' => 'x'])->assertStatus(422);

    $this->actingAs($admin)->patch(route('inventory.stock-in.cancel', $entry), ['reason' => 'Duplicate entry'])
        ->assertSessionHasNoErrors();

    expect($entry->refresh()->status)->toBe('cancelled')
        ->and($entry->cancel_reason)->toBe('Duplicate entry')
        ->and($entry->cancelled_by)->toBe($admin->id);
    expect((string) StockLevel::first()->quantity)->toBe('0.000');
    expect((string) Batch::first()->remaining_qty)->toBe('0.000');
    expect(Batch::first()->status)->toBe('exhausted');
    expect(StockMovement::where('movement_type', 'OUT')->where('reference_type', 'stock_in')->count())->toBe(1);

    // Consumed stock blocks cancellation.
    $this->actingAs($admin)->post(route('inventory.stock-in.store'), stockInPayload($deps, [
        'items' => [['product_id' => $deps['product']->id, 'batch_no' => 'C-3', 'quantity' => '5']],
    ]))->assertSessionHasNoErrors();
    $third = StockIn::orderByDesc('id')->first();
    $this->actingAs($admin)->patch(route('inventory.stock-in.post', $third))->assertSessionHasNoErrors();

    StockLevel::query()->update(['quantity' => '1']);
    Batch::where('batch_no', 'C-3')->update(['remaining_qty' => '1']);

    $this->actingAs($admin)->patch(route('inventory.stock-in.cancel', $third), ['reason' => 'Too late'])
        ->assertSessionHasErrors('cancel');
});
