<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\CustomerPaymentService;
use App\Services\PosService;
use App\Services\PurchaseService;
use App\Services\SalesReturnService;

/**
 * Payments report.
 *
 * The behaviours pinned here are the ones that make this report easy to get
 * wrong: stored-value redemption must not masquerade as cash received, and
 * supplier disbursements must come from the payable ledger rather than the
 * till register.
 */
function paymentsUser(Company $company, string $roleSlug, ?Branch $branch = null): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'is_active' => true,
    ]);

    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => $roleSlug]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['pos.view', 'pos.view_sales', 'pos.create_due', 'customers.pay', 'sales.view_reports', 'sales.payments_report', 'sales.payments_export'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'sales']),
        );
    }

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product}
 */
function paymentsStock(Company $company, Branch $branch): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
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
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '60',
    ]);

    return compact('branch', 'warehouse', 'product');
}

test('cash received is reported separately from stored value redemption', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = paymentsUser($company, 'admin', $branch);
    $stock = paymentsStock($company, $branch);

    app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $stock['warehouse']->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '500.00']],
        'idempotency_key' => uniqid('payments-'),
    ]);

    $this->actingAs($admin)->get('/reports/payments')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('reports/payments')
            ->where('summary.received', '500.00')
            ->where('summary.received_count', 1)
            // A redemption spends value received earlier; it is not new cash.
            ->where('summary.redemption', '0.00')
            ->where('summary.net_cash', '500.00')
            ->where('summary.supplier_paid', '0.00')
            ->has('bySource', 1)
            ->has('byMethod', 1)
            ->has('trend', 1)
            ->where('register.total', 1)
            ->where('canExport', true)
        );
});

test('supplier payments come from the payable ledger and never from the till register', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = paymentsUser($company, 'admin', $branch);
    $stock = paymentsStock($company, $branch);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);

    $purchase = app(PurchaseService::class)->create($admin, [
        'supplier_id' => $supplier->id,
        'warehouse_id' => $stock['warehouse']->id,
        'branch_id' => $branch->id,
        'purchase_date' => now()->toDateString(),
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '10', 'unit_cost' => '40']],
    ]);

    app(PurchaseService::class)->recordPayment($admin, $purchase, '250.00', 'bank');

    $this->actingAs($admin)->get('/reports/payments')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.received', '0.00')
            ->where('summary.supplier_paid', '250.00')
            ->where('summary.supplier_count', 1)
            ->where('supplierRegister.total', 1)
            // The till register must remain empty: supplier cash never lands there.
            ->where('register.total', 0)
        );

    // And it must be labelled with the ledger it actually came from.
    $sources = $this->actingAs($admin)->get('/reports/payments')
        ->viewData('page')['props']['bySource'];

    $supplierRow = collect($sources)->firstWhere('source', 'Supplier payment');

    expect($supplierRow)->not->toBeNull()
        ->and($supplierRow['origin'])->toBe('supplier_ledger')
        ->and($supplierRow['amount'])->toBe('250.00');
});

test('customer receipts and supplier payments are never summed into one figure', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = paymentsUser($company, 'admin', $branch);
    $stock = paymentsStock($company, $branch);

    app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $stock['warehouse']->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '500.00']],
        'idempotency_key' => uniqid('payments-'),
    ]);

    $purchase = app(PurchaseService::class)->create($admin, [
        'supplier_id' => Supplier::factory()->create(['company_id' => $company->id])->id,
        'warehouse_id' => $stock['warehouse']->id,
        'branch_id' => $branch->id,
        'purchase_date' => now()->toDateString(),
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '10', 'unit_cost' => '40']],
    ]);
    app(PurchaseService::class)->recordPayment($admin, $purchase, '250.00', 'bank');

    $props = $this->actingAs($admin)->get('/reports/payments')
        ->assertOk()
        ->viewData('page')['props'];

    $sources = collect($props['bySource'])->keyBy('source');

    // 500 in, 250 out, and nothing collapses them into a single 750.
    expect((float) $props['summary']['received'])->toBe(500.0)
        ->and((float) $props['summary']['supplier_paid'])->toBe(250.0)
        ->and((float) $sources['Customer receipt']['amount'])->toBe(500.0)
        ->and((float) $sources['Supplier payment']['amount'])->toBe(250.0)
        ->and((float) $props['summary']['net_cash'])->toBe(500.0);
});

test('a customer due collection is counted as a receipt', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = paymentsUser($company, 'admin', $branch);
    $stock = paymentsStock($company, $branch);

    $customer = Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Owed Customer '.uniqid(),
        'phone' => '019'.str_pad((string) random_int(10000000, 99999999), 8, '0'),
        'current_balance' => '0',
        'credit_limit' => '50000',
        'is_active' => true,
    ]);

    app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $stock['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '200.00']],
        'idempotency_key' => uniqid('payments-'),
    ]);

    app(CustomerPaymentService::class)->collect($admin, $customer, [
        'amount' => '300.00',
        'payment_method' => 'cash',
    ]);

    $this->actingAs($admin)->get('/reports/payments')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            // 200 tender + 300 collection = 500 received on the day.
            ->where('summary.received', '500.00')
            ->where('summary.received_count', 2)
        );
});

test('refunds are reported as money out and reduce net cash', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = paymentsUser($company, 'admin', $branch);
    $stock = paymentsStock($company, $branch);

    $sale = app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $stock['warehouse']->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '500.00']],
        'idempotency_key' => uniqid('payments-'),
    ]);

    app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $sale->items()->first()->id, 'quantity' => '2']],
        'refund_method' => 'cash',
        'reason' => 'Damaged item',
    ]);

    $this->actingAs($admin)->get('/reports/payments')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.received', '500.00')
            // 2 of 5 units back on a fully paid 500 sale refunds 200.
            ->where('summary.refunded', '200.00')
            ->where('summary.refund_count', 1)
            ->where('summary.net_cash', '300.00')
        );
});

test('a branch scoped manager cannot widen their view with a branch_id filter', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $admin = paymentsUser($company, 'admin', $ownBranch);
    $manager = paymentsUser($company, 'manager', $ownBranch);

    foreach ([[$ownBranch, '100.00'], [$otherBranch, '900.00']] as [$branch, $amount]) {
        $stock = paymentsStock($company, $branch);
        app(PosService::class)->checkout($admin, [
            'branch_id' => $branch->id,
            'warehouse_id' => $stock['warehouse']->id,
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '1']],
            'payments' => [['method' => 'cash', 'amount' => $amount]],
            'idempotency_key' => uniqid('payments-'),
        ]);
    }

    $this->actingAs($manager)->get('/reports/payments')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.received', '100.00'));

    $this->actingAs($manager)->get('/reports/payments?branch_id='.$otherBranch->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.received', '100.00')
            ->where('filters.branch_id', $ownBranch->id)
        );
});

test('a report never returns another company payments', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = paymentsUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $otherAdmin = paymentsUser($otherCompany, 'admin', Branch::factory()->create(['company_id' => $otherCompany->id]));

    foreach ([[$company, $admin, '100.00'], [$otherCompany, $otherAdmin, '900.00']] as [$tenant, $actor, $amount]) {
        $stock = paymentsStock($tenant, Branch::factory()->create(['company_id' => $tenant->id]));
        app(PosService::class)->checkout($actor, [
            'branch_id' => $stock['branch']->id,
            'warehouse_id' => $stock['warehouse']->id,
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '1']],
            'payments' => [['method' => 'cash', 'amount' => $amount]],
            'idempotency_key' => uniqid('payments-'),
        ]);
    }

    $this->actingAs($admin)->get('/reports/payments')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.received', '100.00'));
});

test('the report requires its own permission and honours the export permission', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = paymentsUser($company, 'admin', $branch);

    $viewer = User::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $viewerRole = Role::factory()->create(['company_id' => $company->id, 'slug' => 'viewer']);
    $viewer->roles()->attach($viewerRole, ['company_id' => $company->id]);
    foreach (['pos.view', 'pos.view_sales'] as $slug) {
        $viewerRole->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'sales']),
        );
    }

    $this->actingAs($viewer)->get('/reports/payments')->assertForbidden();
    $this->actingAs($viewer)->get('/reports/payments/export')->assertForbidden();

    $this->actingAs($admin)->get('/reports/payments/export')->assertOk();
});

test('invalid method, direction and inverted dates are rejected', function () {
    $company = Company::factory()->create();
    $admin = paymentsUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    $this->actingAs($admin)
        ->from('/reports/payments')
        ->get('/reports/payments?method=crypto&direction=sideways&from=2026-05-10&to=2026-05-01')
        ->assertSessionHasErrors(['method', 'direction', 'to']);
});

test('the export matches the register under identical filters', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = paymentsUser($company, 'admin', $branch);
    $stock = paymentsStock($company, $branch);

    foreach (['cash', 'card'] as $method) {
        app(PosService::class)->checkout($admin, [
            'branch_id' => $branch->id,
            'warehouse_id' => $stock['warehouse']->id,
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '2']],
            'payments' => [['method' => $method, 'amount' => '200.00']],
            'idempotency_key' => uniqid('payments-'),
        ]);
    }

    $report = $this->actingAs($admin)->get('/reports/payments?method=cash')->assertOk();
    $reported = $report->viewData('page')['props']['register']['total'];

    $csv = $this->actingAs($admin)->get('/reports/payments/export?method=cash')->assertOk();

    ob_start();
    $csv->baseResponse->sendContent();
    $rows = array_values(array_filter(explode("\n", trim((string) ob_get_clean()))));

    expect($reported)->toBe(1)
        ->and(count($rows))->toBe($reported + 1)
        ->and(str_contains($rows[0], 'Paid At'))->toBeTrue()
        ->and($rows[1])->toContain('cash')
        ->and($rows[1])->not->toContain('card');
});
