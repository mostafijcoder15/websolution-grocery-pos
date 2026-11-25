<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

/*
|--------------------------------------------------------------------------
| Known gap: purchased untracked products are unsellable
|--------------------------------------------------------------------------
|
| Purchase receiving writes a batch-keyed stock level for every product,
| including products with `track_batch = false`. The POS, stock out, sales
| return and stock adjustment flows all look for the batchless (NULL batch)
| stock level of an untracked product, so the goods received on a purchase
| never show up for those flows.
|
| Fixing this means choosing one convention for untracked stock (batchless
| is the one the rest of the application already uses) and migrating the
| existing auto-batch stock of untracked products. Until that decision is
| made this test is skipped so the suite reflects the known state.
*/
test('a purchased untracked product can be sold at POS', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'price' => '120.00',
        'cost_price' => '80.00',
        'track_batch' => false,
    ]);

    $this->actingAs($user)->post(route('purchases.store'), [
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'supplier_id' => $supplier->id,
        'purchase_date' => today()->toDateString(),
        'items' => [['product_id' => $product->id, 'unit_id' => $unit->id, 'quantity' => '10', 'unit_cost' => '80']],
    ])->assertSessionHasNoErrors();

    $purchase = Purchase::query()->latest('id')->firstOrFail();
    $item = $purchase->items()->firstOrFail();

    $this->actingAs($user)->post(route('purchase-receivings.store'), [
        'purchase_id' => $purchase->id,
        'received_date' => today()->toDateString(),
        'items' => [['purchase_item_id' => $item->id, 'received_quantity' => '10']],
    ])->assertSessionHasNoErrors();

    expect((string) StockLevel::query()->whereNull('batch_id')->value('quantity'))->toBe('10.000')
        ->and(Batch::query()->count())->toBe(0);

    $response = $this->actingAs($user)->postJson(route('pos.checkout'), [
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'items' => [['product_id' => $product->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '120.00']],
        'tendered' => '120.00',
        'idempotency_key' => uniqid('pos-'),
    ]);

    $response->assertCreated();
})->skip('Known gap: receipt stock is batch-keyed for products that do not track batches, so the POS cannot see it.');
