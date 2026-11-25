<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use App\Models\PurchaseReceiving;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Supplier;
use App\Models\SupplierLedger;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function flowAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, supplier: Supplier, product: Product, other: Product}
 */
function flowDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);

    return [
        'branch' => $branch,
        'warehouse' => Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]),
        'supplier' => Supplier::factory()->create(['company_id' => $company->id]),
        'product' => Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id, 'has_expiry' => false]),
        'other' => Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id, 'has_expiry' => false]),
    ];
}

/** @return array{order: PurchaseOrder, first: PurchaseOrderItem, second: PurchaseOrderItem} */
function flowOrder(Company $company, array $deps, string $status = 'sent'): array
{
    $order = PurchaseOrder::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'supplier_id' => $deps['supplier']->id,
        'status' => $status,
    ]);

    $first = $order->items()->create([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'quantity' => '10',
        'received_quantity' => '0',
        'unit_cost' => '100',
        'line_total' => '1000',
    ]);

    $second = $order->items()->create([
        'company_id' => $company->id,
        'product_id' => $deps['other']->id,
        'quantity' => '5',
        'received_quantity' => '0',
        'unit_cost' => '40',
        'line_total' => '200',
    ]);

    $order->update(['subtotal' => '1200', 'total' => '1200']);

    return compact('order', 'first', 'second');
}

test('confirming an order opens goods receiving with the order lines prefilled', function () {
    $company = Company::factory()->create();
    $admin = flowAdmin($company);
    $deps = flowDeps($company);
    ['order' => $order] = flowOrder($company, $deps);

    $this->actingAs($admin)
        ->patch(route('purchase-orders.confirm', $order))
        ->assertRedirect(route('purchase-receivings.create', ['purchase_order_id' => $order->id]));

    $this->actingAs($admin)
        ->get(route('purchase-receivings.create', ['purchase_order_id' => $order->id]))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-receivings/create')
            ->where('preselectedOrder.po_no', $order->po_no)
            ->where('preselectedOrder.total', '1200.00')
            ->has('preselectedOrder.items', 2)
            ->where('preselectedOrder.items.0.quantity', '10.000')
            ->where('paymentMethods', fn ($methods) => collect($methods)->contains('cash')));
});

test('receiving an order creates the purchase, payment and stock in one step', function () {
    $company = Company::factory()->create();
    $admin = flowAdmin($company);
    $deps = flowDeps($company);
    ['order' => $order, 'first' => $first, 'second' => $second] = flowOrder($company, $deps, 'confirmed');

    $this->actingAs($admin)
        ->post(route('purchase-receivings.store'), [
            'purchase_order_id' => $order->id,
            'warehouse_id' => $deps['warehouse']->id,
            'received_date' => today()->toDateString(),
            'paid_amount' => '1200.00',
            'payment_method' => 'cash',
            'payment_note' => 'Paid on delivery',
            'items' => [
                ['purchase_order_item_id' => $first->id, 'received_quantity' => '10'],
                ['purchase_order_item_id' => $second->id, 'received_quantity' => '5'],
            ],
        ])
        ->assertSessionHasNoErrors()
        ->assertRedirect();

    $purchase = Purchase::first();
    expect($purchase)->not()->toBeNull()
        ->and($purchase->purchase_order_id)->toBe($order->id)
        ->and($purchase->warehouse_id)->toBe($deps['warehouse']->id)
        ->and($purchase->total)->toBe('1200.00')
        ->and($purchase->paid_amount)->toBe('1200.00')
        ->and($purchase->due_amount)->toBe('0.00');

    expect($order->refresh()->status)->toBe('received')
        ->and((string) $order->items()->whereKey($first->id)->value('received_quantity'))->toBe('10.000');

    $level = StockLevel::query()
        ->where('warehouse_id', $deps['warehouse']->id)
        ->where('product_id', $deps['product']->id)
        ->first();

    expect($level)->not()->toBeNull()
        ->and((string) $level->quantity)->toBe('10.000');

    expect(Batch::query()->where('batch_no', 'like', 'AUTO-%')->count())->toBe(2);
    expect(SupplierLedger::query()
        ->where('reference_type', 'purchase')
        ->where('reference_id', $purchase->id)
        ->where('type', 'payment')
        ->exists())->toBeTrue();
    expect(PurchaseReceiving::first()->status)->toBe('completed');
});

test('partially receiving with pay later keeps the order open and the balance due', function () {
    $company = Company::factory()->create();
    $admin = flowAdmin($company);
    $deps = flowDeps($company);
    ['order' => $order, 'first' => $first] = flowOrder($company, $deps, 'confirmed');

    $this->actingAs($admin)
        ->post(route('purchase-receivings.store'), [
            'purchase_order_id' => $order->id,
            'warehouse_id' => $deps['warehouse']->id,
            'received_date' => today()->toDateString(),
            'paid_amount' => '0',
            'items' => [
                ['purchase_order_item_id' => $first->id, 'received_quantity' => '4'],
            ],
        ])
        ->assertSessionHasNoErrors();

    $purchase = Purchase::first();
    expect($order->refresh()->status)->toBe('partially_received')
        ->and($purchase->paid_amount)->toBe('0.00')
        ->and($purchase->due_amount)->toBe('1200.00');

    $level = StockLevel::query()->where('product_id', $deps['product']->id)->first();
    expect((string) $level->quantity)->toBe('4.000');
    expect(PurchaseReceiving::first()->status)->toBe('in_progress');
});

test('receiving the same order twice is rejected without duplicating stock', function () {
    $company = Company::factory()->create();
    $admin = flowAdmin($company);
    $deps = flowDeps($company);
    ['order' => $order, 'first' => $first] = flowOrder($company, $deps, 'confirmed');

    $payload = [
        'purchase_order_id' => $order->id,
        'warehouse_id' => $deps['warehouse']->id,
        'received_date' => today()->toDateString(),
        'items' => [
            ['purchase_order_item_id' => $first->id, 'received_quantity' => '10'],
        ],
    ];

    $this->actingAs($admin)->post(route('purchase-receivings.store'), $payload)->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('purchase-receivings.store'), $payload)->assertSessionHasErrors('purchase_order_id');

    expect(Purchase::count())->toBe(1);
    expect((string) StockLevel::query()->where('product_id', $deps['product']->id)->value('quantity'))->toBe('10.000');
});

test('an order with a purchase cannot be cancelled from the order screen', function () {
    $company = Company::factory()->create();
    $admin = flowAdmin($company);
    $deps = flowDeps($company);
    ['order' => $order] = flowOrder($company, $deps, 'confirmed');

    Purchase::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
        'purchase_order_id' => $order->id,
    ]);

    $this->actingAs($admin)
        ->patch(route('purchase-orders.cancel', $order))
        ->assertSessionHasErrors('order');

    expect($order->refresh()->status)->toBe('confirmed');
});
