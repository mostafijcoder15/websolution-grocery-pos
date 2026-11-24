<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\CustomerLedger;
use App\Models\Payment;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\SalesReturnItem;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\CustomerPaymentService;
use App\Services\PosService;
use App\Services\QuotationService;
use App\Services\SaleService;
use App\Services\SalesReturnService;

function salesCashier(Company $company, Branch $branch): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'is_active' => true,
    ]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier-'.uniqid()]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['sales.return'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'sales']),
        );
    }

    return $user;
}

function salesDraftReturn(User $admin, User $creator, array $deps): SalesReturn
{
    $sale = checkoutSale($admin, $deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '20']],
        'payments' => [['method' => 'cash', 'amount' => '2000.00']],
    ]);
    $item = $sale->items()->firstOrFail();

    return app(SalesReturnService::class)->create($creator, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '20']],
        'refund_method' => 'cash',
        'reason' => 'Bulk return',
    ]);
}

function salesAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function salesDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'price' => '100.00',
        'cost_price' => '60.00',
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'batch_id' => null,
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '60',
    ]);

    return compact('branch', 'warehouse', 'product', 'unit');
}

function salesCustomer(Company $company, Branch $branch): Customer
{
    return Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Sales Customer '.uniqid(),
        'phone' => '019'.str_pad((string) random_int(10000000, 99999999), 8, '0'),
        'current_balance' => '0',
        'credit_limit' => '50000',
        'is_active' => true,
    ]);
}

function checkoutSale(User $admin, array $deps, array $overrides = []): Sale
{
    return app(PosService::class)->checkout($admin, array_merge([
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '500.00']],
        'idempotency_key' => uniqid('test-sale-'),
    ], $overrides));
}

test('cancelling a cash sale restores stock and voids payments', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $sale = checkoutSale($admin, $deps);

    expect((string) StockLevel::first()->quantity)->toBe('95.000');

    $cancelled = app(SaleService::class)->cancel($admin, $sale, 'Customer walked away');

    expect($cancelled->status)->toBe('cancelled')
        ->and((string) StockLevel::first()->quantity)->toBe('100.000')
        ->and(StockMovement::where('reference_type', 'sale')->where('movement_type', 'IN')->count())->toBe(1)
        ->and(Payment::where('reference_no', $sale->sale_no)->where('direction', 'in')->where('status', 'cancelled')->count())->toBe(1)
        ->and(Payment::where('reference_no', $sale->sale_no)->where('direction', 'out')->where('status', 'completed')->count())->toBe(1);
});

test('cancelling a due sale reverses the customer ledger', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $customer = salesCustomer($company, $deps['branch']);

    $sale = checkoutSale($admin, $deps, [
        'customer_id' => $customer->id,
        'payments' => [['method' => 'cash', 'amount' => '200.00']],
    ]);

    expect((string) $sale->due_amount)->toBe('300.00')
        ->and((string) $customer->refresh()->current_balance)->toBe('300.00');

    app(SaleService::class)->cancel($admin, $sale->refresh(), 'Duplicate billing');

    expect((string) $customer->refresh()->current_balance)->toBe('0.00')
        ->and(CustomerLedger::where('customer_id', $customer->id)->where('type', 'adjustment')->count())->toBe(1);
});

test('cancelling a sale with later due collections is blocked', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $customer = salesCustomer($company, $deps['branch']);

    $sale = checkoutSale($admin, $deps, [
        'customer_id' => $customer->id,
        'payments' => [['method' => 'cash', 'amount' => '200.00']],
    ]);

    app(CustomerPaymentService::class)->collect($admin, $customer, [
        'amount' => '100.00',
        'payment_method' => 'cash',
    ]);

    expect(fn () => app(SaleService::class)->cancel($admin, $sale->refresh(), 'Too late'))
        ->toThrow(Exception::class);
});

test('partial return restores stock and splits cash vs due', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $customer = salesCustomer($company, $deps['branch']);

    // 5 x 100 = 500 total, 200 paid, 300 due.
    $sale = checkoutSale($admin, $deps, [
        'customer_id' => $customer->id,
        'payments' => [['method' => 'cash', 'amount' => '200.00']],
    ]);

    $item = $sale->items()->firstOrFail();

    $return = app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '2']],
        'refund_method' => 'cash',
        'reason' => 'Damaged on arrival',
    ]);

    // Refund 200: cash_out = 200*200/500 = 80, due_reduction = 120.
    expect((string) $return->refund_amount)->toBe('200.00')
        ->and((string) $return->due_reduction)->toBe('120.00')
        ->and($sale->refresh()->status)->toBe('completed')
        ->and((string) $item->refresh()->returned_quantity)->toBe('2.000')
        ->and((string) StockLevel::first()->quantity)->toBe('97.000')
        ->and((string) $sale->refresh()->due_amount)->toBe('180.00')
        ->and(Payment::where('reference_no', $return->return_no)->where('direction', 'out')->where('amount', '80.00')->count())->toBe(1);
});

test('full return marks the sale returned', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $sale = checkoutSale($admin, $deps);
    $item = $sale->items()->firstOrFail();

    app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '5']],
        'refund_method' => 'cash',
        'reason' => 'Customer changed mind',
    ]);

    expect($sale->refresh()->status)->toBe('returned')
        ->and((string) StockLevel::first()->quantity)->toBe('100.000');
});

test('returning more than sold is rejected', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $sale = checkoutSale($admin, $deps);
    $item = $sale->items()->firstOrFail();

    expect(fn () => app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '6']],
        'refund_method' => 'cash',
        'reason' => 'Too many',
    ]))->toThrow(Exception::class);

    // Partial return twice: second return cannot exceed the remainder.
    app(SalesReturnService::class)->create($admin, $sale->refresh(), [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '2']],
        'refund_method' => 'cash',
        'reason' => 'First batch',
    ]);

    expect(fn () => app(SalesReturnService::class)->create($admin, $sale->refresh(), [
        'items' => [['sale_item_id' => $item->refresh()->id, 'quantity' => '4']],
        'refund_method' => 'cash',
        'reason' => 'Second batch',
    ]))->toThrow(Exception::class);
});

test('cancelling a return reverses stock refund and due', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $customer = salesCustomer($company, $deps['branch']);

    $sale = checkoutSale($admin, $deps, [
        'customer_id' => $customer->id,
        'payments' => [['method' => 'cash', 'amount' => '200.00']],
    ]);
    $item = $sale->items()->firstOrFail();

    $return = app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '2']],
        'refund_method' => 'cash',
        'reason' => 'Damaged on arrival',
    ]);

    app(SalesReturnService::class)->cancel($admin, $return, 'Customer kept the goods');

    expect($return->refresh()->status)->toBe('cancelled')
        ->and((string) StockLevel::first()->quantity)->toBe('95.000')
        ->and((string) $sale->refresh()->due_amount)->toBe('300.00')
        ->and(Payment::where('reference_no', $return->return_no)->where('status', 'completed')->count())->toBe(0);
});

test('quotation converts into a real POS sale', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $customer = salesCustomer($company, $deps['branch']);

    $quotation = app(QuotationService::class)->create($admin, [
        'branch_id' => $deps['branch']->id,
        'customer_id' => $customer->id,
        'items' => [[
            'product_id' => $deps['product']->id,
            'quantity' => '3',
            'unit_price' => '100.00',
        ]],
    ]);

    expect($quotation->quote_no)->toStartWith('QT-')
        ->and((string) $quotation->total)->toBe('300.00');

    $sale = app(QuotationService::class)->convert($admin, $quotation, [
        'warehouse_id' => $deps['warehouse']->id,
        'payments' => [['method' => 'cash', 'amount' => '300.00']],
    ]);

    expect($sale->sale_no)->toStartWith('INV-')
        ->and($quotation->refresh()->status)->toBe('converted')
        ->and($quotation->refresh()->converted_sale_id)->toBe($sale->id)
        ->and((string) StockLevel::first()->quantity)->toBe('97.000');
});

test('expired quotation cannot be converted', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $quotation = app(QuotationService::class)->create($admin, [
        'branch_id' => $deps['branch']->id,
        'quote_date' => today()->subDays(10)->toDateString(),
        'valid_until' => today()->subDay()->toDateString(),
        'items' => [[
            'product_id' => $deps['product']->id,
            'quantity' => '1',
            'unit_price' => '100.00',
        ]],
    ]);

    expect(fn () => app(QuotationService::class)->convert($admin, $quotation, [
        'warehouse_id' => $deps['warehouse']->id,
        'payments' => [['method' => 'cash', 'amount' => '100.00']],
    ]))->toThrow(Exception::class);

    expect($quotation->refresh()->status)->toBe('expired');
});

test('sales are isolated per company', function () {
    $companyA = Company::factory()->create();
    $companyB = Company::factory()->create();
    $adminA = salesAdmin($companyA);
    $adminB = salesAdmin($companyB);
    $deps = salesDeps($companyA);
    $sale = checkoutSale($adminA, $deps);

    // Policy denies cross-company access.
    expect($adminB->can('view', $sale))->toBeFalse()
        ->and($adminB->can('cancel', $sale))->toBeFalse()
        ->and($adminB->can('return', $sale))->toBeFalse();

    $this->actingAs($adminB)->get(route('sales.show', $sale))->assertForbidden();
    $this->actingAs($adminB)->get(route('sales.index'))->assertOk();
});

test('sales listing and detail pages render', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $sale = checkoutSale($admin, $deps);

    $this->actingAs($admin)->get(route('sales.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->component('sales/index'));

    $this->actingAs($admin)->get(route('sales.show', $sale))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('sales/show')
            ->where('sale.sale_no', $sale->sale_no));

    $this->actingAs($admin)->get(route('sales-returns.index'))->assertOk();
    $this->actingAs($admin)->get(route('quotations.index'))->assertOk();
    $this->actingAs($admin)->get(route('reports.sales.index'))->assertOk();
});

test('sale cancellation via HTTP reverses everything', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $sale = checkoutSale($admin, $deps);

    $this->actingAs($admin)->patch(route('sales.cancel', $sale), [
        'reason' => 'Test cancellation',
    ])->assertRedirect();

    expect($sale->refresh()->status)->toBe('cancelled');
    expect(SalesReturn::count())->toBe(0);
});

test('damaged lines quarantine instead of restoring sellable stock', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $sale = checkoutSale($admin, $deps);
    $item = $sale->items()->firstOrFail();
    $movementsBefore = StockMovement::where('reference_type', 'sales_return')->count();

    $return = app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '2', 'condition' => 'damaged']],
        'refund_method' => 'cash',
        'reason' => 'Box crushed in transit',
    ]);

    $line = $return->items()->firstOrFail();

    expect($line->condition)->toBe('damaged')
        ->and($line->stock_action)->toBe('quarantine')
        ->and((string) StockLevel::first()->quantity)->toBe('95.000')
        ->and(StockMovement::where('reference_type', 'sales_return')->count())->toBe($movementsBefore)
        ->and((string) $item->refresh()->returned_quantity)->toBe('2.000');
});

test('expired batch cannot return as resalable', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $batch = Batch::query()->create([
        'company_id' => $company->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'batch_no' => 'EXP-001',
        'received_qty' => '50',
        'remaining_qty' => '50',
        'expiry_date' => today()->subDay()->toDateString(),
        'qc_status' => 'passed',
        'status' => 'active',
    ]);

    $sale = checkoutSale($admin, $deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
        'payments' => [['method' => 'cash', 'amount' => '200.00']],
    ]);
    $item = $sale->items()->firstOrFail();
    $item->batch_id = $batch->id;
    $item->save();

    expect(fn () => app(SalesReturnService::class)->create($admin, $sale->refresh(), [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '1', 'condition' => 'resalable']],
        'refund_method' => 'cash',
        'reason' => 'Expired goods',
    ]))->toThrow(Exception::class);

    $return = app(SalesReturnService::class)->create($admin, $sale->refresh(), [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '1', 'condition' => 'expired']],
        'refund_method' => 'cash',
        'reason' => 'Expired goods',
    ]);

    expect($return->items()->firstOrFail()->stock_action)->toBe('quarantine');
});

test('high-value return waits for manager approval', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    // Non-admin creator without the approve permission.
    $creator = User::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier-'.uniqid()]);
    $creator->roles()->attach($role, ['company_id' => $company->id]);

    $sale = checkoutSale($admin, $deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '20']],
        'payments' => [['method' => 'cash', 'amount' => '2000.00']],
    ]);
    $item = $sale->items()->firstOrFail();

    $return = app(SalesReturnService::class)->create($creator, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '20']],
        'refund_method' => 'cash',
        'reason' => 'Bulk return',
    ]);

    // Held as draft: no stock, payment or ledger effects yet.
    expect($return->status)->toBe('draft')
        ->and((string) StockLevel::first()->quantity)->toBe('80.000')
        ->and(Payment::where('reference_no', $return->return_no)->count())->toBe(0);

    app(SalesReturnService::class)->complete($admin, $return);

    expect($return->refresh()->status)->toBe('completed')
        ->and((string) StockLevel::first()->quantity)->toBe('100.000')
        ->and($sale->refresh()->status)->toBe('returned');
});

test('partial refund tracks paid vs remaining credit', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $sale = checkoutSale($admin, $deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '10']],
        'payments' => [['method' => 'cash', 'amount' => '1000.00']],
    ]);
    $item = $sale->items()->firstOrFail();

    $return = app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '10']],
        'refund_method' => 'cash',
        'refund_now' => '600.00',
        'reason' => 'Bulk return',
    ]);

    expect($return->return_no)->toStartWith('SR-')
        ->and((string) $return->refund_amount)->toBe('1000.00')
        ->and((string) $return->refunded_amount)->toBe('600.00')
        ->and($return->creditAmount())->toBe('400.00');

    expect(fn () => app(SalesReturnService::class)->recordRefund($admin, $return->refresh(), '500.00'))
        ->toThrow(Exception::class);

    app(SalesReturnService::class)->recordRefund($admin, $return->refresh(), '400.00');

    expect((string) $return->refresh()->refunded_amount)->toBe('1000.00')
        ->and($return->refresh()->creditAmount())->toBe('0.00');
});

test('no-refund return keeps value as shop credit', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $sale = checkoutSale($admin, $deps);
    $item = $sale->items()->firstOrFail();

    $return = app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '5']],
        'refund_method' => 'none',
        'reason' => 'Exchange to follow',
    ]);

    expect($return->refund_method)->toBe('none')
        ->and((string) $return->refunded_amount)->toBe('0.00')
        ->and(Payment::where('reference_no', $return->return_no)->count())->toBe(0)
        ->and($sale->refresh()->status)->toBe('returned');
});

test('return reason is required', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $sale = checkoutSale($admin, $deps);
    $item = $sale->items()->firstOrFail();

    expect(fn () => app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '1']],
        'refund_method' => 'cash',
    ]))->toThrow(Exception::class);
});

test('multiple returns accumulate without over-returning', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $sale = checkoutSale($admin, $deps, [
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '10']],
        'payments' => [['method' => 'cash', 'amount' => '1000.00']],
    ]);
    $item = $sale->items()->firstOrFail();

    $first = app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '2']],
        'refund_method' => 'cash',
        'reason' => 'First',
    ]);

    $second = app(SalesReturnService::class)->create($admin, $sale->refresh(), [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '3']],
        'refund_method' => 'cash',
        'reason' => 'Second',
    ]);

    expect($first->is_full)->toBeFalse()
        ->and($second->is_full)->toBeFalse()
        ->and($sale->refresh()->status)->toBe('completed')
        ->and((string) $item->refresh()->returned_quantity)->toBe('5.000');
});

test('return search report receipt and export pages render', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $sale = checkoutSale($admin, $deps);
    $item = $sale->items()->firstOrFail();

    $return = app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '1']],
        'refund_method' => 'cash',
        'reason' => 'Render check',
    ]);

    $this->actingAs($admin)->get(route('sales-returns.create', ['search' => $sale->sale_no]))->assertOk();
    $this->actingAs($admin)->get(route('sales-returns.show', $return))->assertOk();
    $this->actingAs($admin)->get(route('sales-returns.receipt', $return))->assertOk();
    $this->actingAs($admin)->get(route('sales-returns.report'))->assertOk();
    $this->actingAs($admin)->get(route('sales-returns.export'))->assertOk();
});

test('return create page exposes tax inclusive flag for frontend estimate', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $deps['product']->update(['tax_inclusive' => true]);
    $sale = checkoutSale($admin, $deps);

    $this->actingAs($admin)
        ->get(route('sales.returns.create', $sale))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('sales-returns/create')
            ->where('sale.items.0.product.tax_inclusive', true));
});

test('draft return can be edited via patch and stays a draft', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $cashier = salesCashier($company, $deps['branch']);

    $return = salesDraftReturn($admin, $cashier, $deps);
    $item = $return->sale->items()->firstOrFail();

    expect($return->status)->toBe('draft');

    $this->actingAs($cashier)
        ->patch(route('sales-returns.update', $return), [
            'items' => [['sale_item_id' => $item->id, 'quantity' => '10', 'condition' => 'damaged']],
            'refund_method' => 'cash',
            'reason' => 'Bulk return',
        ])
        ->assertRedirect(route('sales-returns.show', $return));

    $return->refresh();
    $line = $return->items()->firstOrFail();

    expect($return->status)->toBe('draft')
        ->and((string) $return->total)->toBe('1000.00')
        ->and($return->items()->count())->toBe(1)
        ->and((string) $line->quantity)->toBe('10.000')
        ->and($line->condition)->toBe('damaged')
        // Still a draft: no stock, payment or ledger effects applied.
        ->and((string) $item->refresh()->returned_quantity)->toBe('0.000')
        ->and(Payment::where('reference_no', $return->return_no)->count())->toBe(0);
});

test('draft edit page renders pre-filled for the draft', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $cashier = salesCashier($company, $deps['branch']);

    $return = salesDraftReturn($admin, $cashier, $deps);

    $this->actingAs($cashier)
        ->get(route('sales-returns.edit', $return))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('sales-returns/create')
            ->where('editingReturn.return_no', $return->return_no)
            ->where('editingReturn.items.0.quantity', '20.000'));
});

test('completed return cannot be edited or deleted', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);

    $sale = checkoutSale($admin, $deps);
    $item = $sale->items()->firstOrFail();

    $return = app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '2']],
        'refund_method' => 'cash',
        'reason' => 'Completed return',
    ]);

    expect($return->status)->toBe('completed');

    $this->actingAs($admin)
        ->get(route('sales-returns.edit', $return))
        ->assertForbidden();

    $this->actingAs($admin)
        ->patch(route('sales-returns.update', $return), [
            'items' => [['sale_item_id' => $item->id, 'quantity' => '1']],
            'refund_method' => 'cash',
            'reason' => 'Too late',
        ])
        ->assertForbidden();

    $this->actingAs($admin)
        ->delete(route('sales-returns.destroy', $return))
        ->assertForbidden();

    expect(SalesReturn::query()->whereKey($return->id)->exists())->toBeTrue();
});

test('draft return can be deleted and leaves no items behind', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $cashier = salesCashier($company, $deps['branch']);

    $return = salesDraftReturn($admin, $cashier, $deps);
    $returnId = $return->id;

    $this->actingAs($cashier)
        ->delete(route('sales-returns.destroy', $return))
        ->assertRedirect(route('sales-returns.index'));

    expect(SalesReturn::query()->whereKey($returnId)->exists())->toBeFalse()
        ->and(SalesReturn::withTrashed()->whereKey($returnId)->exists())->toBeTrue()
        ->and(SalesReturnItem::query()->where('sales_return_id', $returnId)->count())->toBe(0);
});

test('draft edit revalidates quantities against current returnable stock', function () {
    $company = Company::factory()->create();
    $admin = salesAdmin($company);
    $deps = salesDeps($company);
    $cashier = salesCashier($company, $deps['branch']);

    $return = salesDraftReturn($admin, $cashier, $deps);
    $item = $return->sale->items()->firstOrFail();

    expect(fn () => app(SalesReturnService::class)->updateDraft($cashier, $return->refresh(), [
        'items' => [['sale_item_id' => $item->id, 'quantity' => '21']],
        'refund_method' => 'cash',
        'reason' => 'Too many',
    ]))->toThrow(Exception::class);

    // Still a draft with the original quantities after the failed edit.
    expect((string) $return->refresh()->items()->firstOrFail()->quantity)->toBe('20.000');
});
