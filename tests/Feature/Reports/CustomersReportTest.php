<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\CustomerPaymentService;
use App\Services\PosService;
use App\Services\SalesReturnService;

/**
 * Customers report and the aging/statement pages it now sits alongside.
 */
function customersUser(Company $company, string $roleSlug, ?Branch $branch = null): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'is_active' => true,
    ]);

    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => $roleSlug]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['pos.view', 'pos.view_sales', 'pos.create_due', 'customers.view', 'customers.pay', 'customers.view_reports', 'customers.export'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'customers']),
        );
    }

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product}
 */
function customersStock(Company $company, Branch $branch): array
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

function customersMake(Company $company, Branch $branch): Customer
{
    return Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Report Customer '.uniqid(),
        'phone' => '019'.str_pad((string) random_int(10000000, 99999999), 8, '0'),
        'current_balance' => '0',
        'credit_limit' => '50000',
        'is_active' => true,
    ]);
}

test('the customers report reconciles revenue, collections, refunds and balances', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = customersUser($company, 'admin', $branch);
    $stock = customersStock($company, $branch);
    $customer = customersMake($company, $branch);

    app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $stock['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '200.00']],
        'idempotency_key' => uniqid('customers-'),
    ]);

    $this->actingAs($admin)->get('/reports/customers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('reports/customers')
            ->where('summary.buyers', 1)
            ->where('summary.orders', 1)
            ->where('summary.revenue', '500.00')
            ->where('summary.net_revenue', '500.00')
            ->where('summary.collected', '200.00')
            ->where('summary.receivable', '300.00')
            ->where('summary.returns_count', 0)
            ->has('byCustomer', 1)
            ->has('byPaymentMethod', 1)
            ->has('leaders.by_revenue', 1)
            ->where('register.total', 1)
            ->where('canExport', true)
        );
});

test('a refund reduces revenue and is never netted against collections', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = customersUser($company, 'admin', $branch);
    $stock = customersStock($company, $branch);
    $customer = customersMake($company, $branch);

    $sale = app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $stock['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '500.00']],
        'idempotency_key' => uniqid('customers-'),
    ]);

    app(SalesReturnService::class)->create($admin, $sale, [
        'items' => [['sale_item_id' => $sale->items()->first()->id, 'quantity' => '2']],
        'refund_method' => 'cash',
        'reason' => 'Damaged item',
    ]);

    $this->actingAs($admin)->get('/reports/customers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.revenue', '500.00')
            ->where('summary.returns_count', 1)
            ->where('summary.returns', '200.00')
            ->where('summary.net_revenue', '300.00')
            // The 200 cash refund is NOT counted as a collection.
            ->where('summary.collected', '500.00')
        );
});

test('outstanding balance is read from the ledger not from a single row', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = customersUser($company, 'admin', $branch);
    $stock = customersStock($company, $branch);
    $customer = customersMake($company, $branch);

    app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $stock['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '200.00']],
        'idempotency_key' => uniqid('customers-'),
    ]);

    app(CustomerPaymentService::class)->collect($admin, $customer, [
        'amount' => '100.00',
        'payment_method' => 'cash',
    ]);

    $this->actingAs($admin)->get('/reports/customers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            // 300 raised, 100 collected, 200 still outstanding.
            ->where('summary.receivable', '200.00')
            ->where('summary.collected', '300.00')
        );
});

test('the customer wise row shows the ledger balance alongside the cached one', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = customersUser($company, 'admin', $branch);
    $stock = customersStock($company, $branch);
    $customer = customersMake($company, $branch);

    app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $stock['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '200.00']],
        'idempotency_key' => uniqid('customers-'),
    ]);

    $row = $this->actingAs($admin)->get('/reports/customers')
        ->assertOk()
        ->viewData('page')['props']['byCustomer'][0];

    expect((float) $row['balance'])->toBe(300.0)
        ->and((float) $row['cached_balance'])->toBe(300.0)
        ->and((float) $row['due'])->toBe(300.0);
});

test('a branch scoped manager cannot widen their view with a branch_id filter', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $admin = customersUser($company, 'admin', $ownBranch);
    $manager = customersUser($company, 'manager', $ownBranch);

    foreach ([[$ownBranch, '100.00'], [$otherBranch, '900.00']] as [$branch, $amount]) {
        $stock = customersStock($company, $branch);
        $customer = customersMake($company, $branch);

        app(PosService::class)->checkout($admin, [
            'branch_id' => $branch->id,
            'warehouse_id' => $stock['warehouse']->id,
            'customer_id' => $customer->id,
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '1']],
            'payments' => [['method' => 'cash', 'amount' => $amount]],
            'idempotency_key' => uniqid('customers-'),
        ]);
    }

    $this->actingAs($manager)->get('/reports/customers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.revenue', '100.00'));

    $this->actingAs($manager)->get('/reports/customers?branch_id='.$otherBranch->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.revenue', '100.00')
            ->where('filters.branch_id', $ownBranch->id)
        );
});

test('a report never returns another company customers', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = customersUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $otherAdmin = customersUser($otherCompany, 'admin', Branch::factory()->create(['company_id' => $otherCompany->id]));

    foreach ([[$company, $admin, '100.00'], [$otherCompany, $otherAdmin, '900.00']] as [$tenant, $actor, $amount]) {
        $branch = Branch::factory()->create(['company_id' => $tenant->id]);
        $stock = customersStock($tenant, $branch);
        $customer = customersMake($tenant, $branch);

        app(PosService::class)->checkout($actor, [
            'branch_id' => $branch->id,
            'warehouse_id' => $stock['warehouse']->id,
            'customer_id' => $customer->id,
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '1']],
            'payments' => [['method' => 'cash', 'amount' => $amount]],
            'idempotency_key' => uniqid('customers-'),
        ]);
    }

    $this->actingAs($admin)->get('/reports/customers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.revenue', '100.00'));
});

test('the report requires its own permission', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = customersUser($company, 'admin', $branch);

    $viewer = User::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $viewerRole = Role::factory()->create(['company_id' => $company->id, 'slug' => 'viewer']);
    $viewer->roles()->attach($viewerRole, ['company_id' => $company->id]);
    foreach (['pos.view', 'pos.view_sales', 'customers.view'] as $slug) {
        $viewerRole->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'customers']),
        );
    }

    $this->actingAs($viewer)->get('/reports/customers')->assertForbidden();
    $this->actingAs($viewer)->get('/reports/customers/export')->assertForbidden();
    $this->actingAs($admin)->get('/reports/customers/export')->assertOk();
});

test('the aging totals reconcile with the rows they describe', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = customersUser($company, 'admin', $branch);
    $stock = customersStock($company, $branch);
    $customer = customersMake($company, $branch);

    app(PosService::class)->checkout($admin, [
        'branch_id' => $branch->id,
        'warehouse_id' => $stock['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '100.00']],
        'idempotency_key' => uniqid('customers-'),
    ]);

    $props = $this->actingAs($admin)->get('/customers/aging')
        ->assertOk()
        ->viewData('page')['props'];

    $rowSum = collect($props['rows']['data'])->sum('bucket_30');

    // The tiles are computed from the same population as the rows, so they
    // can never disagree.
    expect((float) $props['summary']['bucket30'])->toBe((float) $rowSum)
        ->and((float) $props['summary']['totalReceivable'])->toBe(400.0);
});

test('the statement closing balance does not change with the page number', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = customersUser($company, 'admin', $branch);
    $stock = customersStock($company, $branch);
    $customer = customersMake($company, $branch);

    for ($i = 0; $i < 3; $i++) {
        app(PosService::class)->checkout($admin, [
            'branch_id' => $branch->id,
            'warehouse_id' => $stock['warehouse']->id,
            'customer_id' => $customer->id,
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '1']],
            'payments' => [['method' => 'cash', 'amount' => '50.00']],
            'idempotency_key' => uniqid('customers-'),
        ]);
    }

    $first = $this->actingAs($admin)->get('/customers/'.$customer->id.'/statement')->assertOk();
    $second = $this->actingAs($admin)->get('/customers/'.$customer->id.'/statement'.'?page=2')->assertOk();

    $closing = $first->viewData('page')['props']['summary']['closing'];
    $closingOnPageTwo = $second->viewData('page')['props']['summary']['closing'];

    expect((float) $closing)->toBe(150.0)
        ->and((float) $closingOnPageTwo)->toBe((float) $closing);
});
