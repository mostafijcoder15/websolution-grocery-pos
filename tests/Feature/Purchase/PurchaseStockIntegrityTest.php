<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseReturn;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PurchaseService;
use Tests\TestCase;

function stockAuditAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

/** @return array{branch: Branch, warehouse: Warehouse, supplier: Supplier, product: Product, unit: Unit} */
function stockAuditDeps(Company $company, array $productAttributes = []): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'cost_price' => 300,
        ...$productAttributes,
    ]);

    return [
        'branch' => $branch,
        'warehouse' => Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]),
        'supplier' => Supplier::factory()->create(['company_id' => $company->id]),
        'product' => $product,
        'unit' => $unit,
    ];
}

/** @param array<string, mixed> $deps */
function stockAuditPurchase(TestCase $test, User $admin, array $deps, array $overrides = []): Purchase
{
    // Saved without receiving so the tests can exercise the receiving flow.
    app(PurchaseService::class)->create($admin, array_merge([
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
        'purchase_date' => today()->toDateString(),
        'items' => [[
            'product_id' => $deps['product']->id,
            'unit_id' => $deps['unit']->id,
            'quantity' => '10',
            'unit_cost' => '100',
        ]],
    ], $overrides));

    return Purchase::query()->latest('id')->firstOrFail();
}

function stockAuditReceive(TestCase $test, User $admin, Purchase $purchase, string $quantity, string $batchNo = 'AUD-B1', ?string $unitCost = null, array $overrides = []): void
{
    $item = $purchase->items()->firstOrFail();

    $line = [
        'purchase_item_id' => $item->id,
        'received_quantity' => $quantity,
        'batch_no' => $batchNo,
    ];

    if ($unitCost !== null) {
        $line['unit_cost'] = $unitCost;
    }

    $test->actingAs($admin)->post(route('purchase-receivings.store'), array_merge([
        'purchase_id' => $purchase->id,
        'received_date' => today()->toDateString(),
        'items' => [$line],
    ], $overrides))->assertSessionHasNoErrors();
}

test('receiving a purchase puts quantity, batch and an IN movement on the shelf', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10');

    $level = StockLevel::query()->where('product_id', $deps['product']->id)->firstOrFail();
    $batch = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();
    $movement = StockMovement::query()->where('reference_type', 'purchase_receiving')->firstOrFail();

    expect((string) $level->quantity)->toBe('10.000')
        ->and((string) $level->avg_cost)->toBe('100.00')
        ->and((string) $batch->remaining_qty)->toBe('10.000')
        ->and((string) $batch->received_qty)->toBe('10.000')
        ->and($batch->id)->toBe($level->batch_id)
        ->and($movement->movement_type)->toBe('IN')
        ->and((string) $movement->quantity)->toBe('10.000')
        ->and((string) $movement->balance_after)->toBe('10.000');
});

test('split receiving into one batch accumulates stock and a weighted average cost', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $purchase = stockAuditPurchase($this, $admin, $deps);

    stockAuditReceive($this, $admin, $purchase, '6');
    stockAuditReceive($this, $admin, $purchase, '4', 'AUD-B1', '120');

    $level = StockLevel::query()->where('product_id', $deps['product']->id)->firstOrFail();
    $batch = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();
    $lastMovement = StockMovement::query()->where('reference_type', 'purchase_receiving')->latest('id')->firstOrFail();

    expect((string) $level->quantity)->toBe('10.000')
        ->and((string) $level->avg_cost)->toBe('108.00') // (6*100 + 4*120) / 10
        ->and((string) $batch->remaining_qty)->toBe('10.000')
        ->and((string) $batch->received_qty)->toBe('10.000')
        ->and(StockMovement::query()->where('reference_type', 'purchase_receiving')->count())->toBe(2)
        ->and((string) $lastMovement->balance_after)->toBe('10.000');
});

test('over receiving is rejected and leaves stock untouched', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10');

    $item = $purchase->items()->firstOrFail();
    $this->actingAs($admin)->post(route('purchase-receivings.store'), [
        'purchase_id' => $purchase->id,
        'received_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'received_quantity' => '1', 'batch_no' => 'AUD-B1']],
    ])->assertSessionHasErrors();

    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('10.000')
        ->and((string) $item->refresh()->received_quantity)->toBe('10.000');
});

test('a purchase return takes the returned quantity out of stock and the batch', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10');

    $item = $purchase->items()->firstOrFail();
    $batch = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '3']],
    ])->assertSessionHasNoErrors();

    $return = PurchaseReturn::query()->latest('id')->firstOrFail();
    $movement = StockMovement::query()->where('reference_type', 'purchase_return')->where('reference_id', $return->id)->firstOrFail();

    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('7.000')
        ->and((string) $batch->refresh()->remaining_qty)->toBe('7.000')
        ->and($movement->movement_type)->toBe('OUT')
        ->and((string) $movement->quantity)->toBe('3.000')
        ->and((string) $movement->balance_after)->toBe('7.000');
});

test('cumulative returns cannot exceed what was received', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10');

    $item = $purchase->items()->firstOrFail();
    $batch = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();

    foreach (['4', '4'] as $quantity) {
        $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
            'return_date' => today()->toDateString(),
            'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => $quantity]],
        ])->assertSessionHasNoErrors();
    }

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '3']],
    ])->assertSessionHasErrors();

    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('2.000');
});

test('a purchase item can only be returned once per return document', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10');

    $item = $purchase->items()->firstOrFail();
    $batch = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [
            ['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '2'],
            ['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '2'],
        ],
    ])->assertSessionHasErrors();

    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('10.000');
});

test('cancelling a return restores stock and the quantity can be returned again', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10');

    $item = $purchase->items()->firstOrFail();
    $batch = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '2']],
    ])->assertSessionHasNoErrors();

    $return = PurchaseReturn::query()->latest('id')->firstOrFail();
    $this->actingAs($admin)->patch(route('purchase-returns.cancel', $return))->assertSessionHasNoErrors();

    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('10.000')
        ->and((string) $batch->refresh()->remaining_qty)->toBe('10.000');

    // The form must stop reporting the reversed quantity as returned.
    $this->actingAs($admin)->get(route('purchases.returns.create', $purchase))
        ->assertInertia(fn ($page) => $page->has('purchase.items.0.return_items', 0));

    // The cancelled return released the quantity, so all ten are returnable.
    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '10']],
    ])->assertSessionHasNoErrors();

    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('0.000')
        ->and((string) $batch->refresh()->remaining_qty)->toBe('0.000');
});

test('a return larger than the stock on hand is rejected', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10');

    // Simulate the goods having left through another channel.
    StockLevel::query()->where('product_id', $deps['product']->id)->update(['quantity' => '1']);

    $item = $purchase->items()->firstOrFail();
    $batch = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '2']],
    ])->assertSessionHasErrors(['items.0.quantity']);

    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('1.000');
});

test('returns of a product that does not track batches work without a batch id', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company, ['track_batch' => false]);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10');

    $item = $purchase->items()->firstOrFail();

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'quantity' => '2']],
    ])->assertSessionHasNoErrors();

    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('8.000');
});

test('an untracked return spreads over the batches that hold the stock', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company, ['track_batch' => false]);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '6', 'AUD-B1');
    stockAuditReceive($this, $admin, $purchase, '4', 'AUD-B2');

    $item = $purchase->items()->firstOrFail();

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'quantity' => '7']],
    ])->assertSessionHasNoErrors();

    $return = PurchaseReturn::query()->latest('id')->firstOrFail();
    $first = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();
    $second = Batch::query()->where('batch_no', 'AUD-B2')->firstOrFail();

    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->sum('quantity'))->toBe('3.000')
        ->and((string) $first->refresh()->remaining_qty)->toBe('0.000')
        ->and((string) $second->refresh()->remaining_qty)->toBe('3.000')
        ->and((string) $return->items()->sum('quantity'))->toBe('7.000')
        ->and((string) $return->total)->toBe((string) bcadd(bcmul('7', '100', 2), '0', 2));
});

test('goods received into a different warehouse can still be returned', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $other = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10', 'AUD-B1', null, ['warehouse_id' => $other->id]);

    // The return screen offers stock held in the other warehouse.
    $this->actingAs($admin)->get(route('purchases.returns.create', $purchase))
        ->assertInertia(fn ($page) => $page
            ->has('batchOptions', 1)
            ->where('batchOptions.0.warehouse', $other->name));

    $item = $purchase->items()->firstOrFail();
    $batch = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '4']],
    ])->assertSessionHasNoErrors();

    $return = PurchaseReturn::query()->latest('id')->firstOrFail();

    expect($return->warehouse_id)->toBe($other->id)
        ->and((string) StockLevel::query()->where('warehouse_id', $other->id)->where('product_id', $deps['product']->id)->value('quantity'))->toBe('6.000')
        ->and((string) $batch->refresh()->remaining_qty)->toBe('6.000');
});

test('stock levels agree with the movement ledger across purchase, return and cancellation', function () {
    $company = Company::factory()->create();
    $admin = stockAuditAdmin($company);
    $deps = stockAuditDeps($company);

    $purchase = stockAuditPurchase($this, $admin, $deps);
    stockAuditReceive($this, $admin, $purchase, '10');

    $item = $purchase->items()->firstOrFail();
    $batch = Batch::query()->where('batch_no', 'AUD-B1')->firstOrFail();

    $this->actingAs($admin)->post(route('purchases.returns.store', $purchase), [
        'return_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'batch_id' => $batch->id, 'quantity' => '4']],
    ])->assertSessionHasNoErrors();

    $return = PurchaseReturn::query()->latest('id')->firstOrFail();
    $this->actingAs($admin)->patch(route('purchase-returns.cancel', $return))->assertSessionHasNoErrors();

    $in = (string) StockMovement::query()->where('movement_type', 'IN')->sum('quantity');
    $out = (string) StockMovement::query()->where('movement_type', 'OUT')->sum('quantity');
    $onHand = (string) StockLevel::query()->where('product_id', $deps['product']->id)->sum('quantity');

    expect(bcsub($in, $out, 3))->toBe($onHand)
        ->and($onHand)->toBe('10.000')
        ->and((string) $batch->refresh()->remaining_qty)->toBe('10.000');
});
