<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Supplier;
use App\Models\SupplierLedger;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PurchaseReceivingService;
use App\Services\PurchaseService;

/**
 * Suppliers report.
 *
 * The behaviour pinned here is the payable side: a positive ledger balance
 * is money we owe, a negative one is an advance, and the two must never be
 * summed into a single "payable" figure.
 */
function suppliersReportUser(Company $company, string $roleSlug, ?Branch $branch = null): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'is_active' => true,
    ]);

    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => $roleSlug]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['purchases.view', 'purchases.view_reports', 'purchases.export', 'suppliers.view', 'suppliers.view_reports', 'suppliers.export'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'suppliers']),
        );
    }

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product}
 */
function suppliersReportStock(Company $company, Branch $branch): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'cost_price' => '40.00',
    ]);

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'quantity' => '50',
        'reserved_quantity' => '0',
        'avg_cost' => '40',
    ]);

    return compact('branch', 'warehouse', 'product');
}

test('the suppliers report reconciles spend, payments and outstanding balances', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = suppliersReportUser($company, 'admin', $branch);
    $stock = suppliersReportStock($company, $branch);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);

    $purchase = app(PurchaseService::class)->create($admin, [
        'supplier_id' => $supplier->id,
        'warehouse_id' => $stock['warehouse']->id,
        'branch_id' => $branch->id,
        'purchase_date' => now()->toDateString(),
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '10', 'unit_cost' => '40']],
    ]);

    app(PurchaseService::class)->recordPayment($admin, $purchase, '250.00', 'bank');

    $this->actingAs($admin)->get('/reports/suppliers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('reports/suppliers')
            ->where('summary.suppliers', 1)
            ->where('summary.invoices', 1)
            ->where('summary.spend', '400.00')
            ->where('summary.paid', '250.00')
            ->where('summary.due', '150.00')
            ->where('summary.payable', '150.00')
            ->where('summary.advance', '0.00')
            ->where('summary.returns_count', 0)
            ->where('aging.total', '150.00')
            ->has('bySupplier', 1)
            ->has('byProduct', 1)
            ->has('trend', 1)
            ->where('register.total', 1)
            ->where('ledger.total', 2)
            ->where('canExport', true)
        );
});

test('a supplier we are in credit with shows as an advance and never inflates payable', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = suppliersReportUser($company, 'admin', $branch);

    // A negative ledger balance means we hold a credit with the supplier.
    // (Overpaying an invoice is blocked by PurchaseService, so a ledger
    // credit is the only legitimate route to a negative balance.)
    $supplier = Supplier::factory()->create([
        'company_id' => $company->id,
        'name' => 'Credit Supplier '.uniqid(),
        'current_balance' => '-200.00',
    ]);
    SupplierLedger::query()->create([
        'company_id' => $company->id,
        'supplier_id' => $supplier->id,
        'type' => 'adjustment',
        'amount' => '-200.00',
        'balance_before' => 0,
        'balance_after' => '-200.00',
        'note' => 'Credit balance',
        'created_by' => $admin->id,
    ]);

    $this->actingAs($admin)->get('/reports/suppliers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.payable', '0.00')
            ->where('summary.advance', '-200.00')
        );
});

test('purchase returns are netted into spend and reported as a memo', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = suppliersReportUser($company, 'admin', $branch);
    $stock = suppliersReportStock($company, $branch);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);

    $purchase = app(PurchaseService::class)->create($admin, [
        'supplier_id' => $supplier->id,
        'warehouse_id' => $stock['warehouse']->id,
        'branch_id' => $branch->id,
        'purchase_date' => now()->toDateString(),
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '10', 'unit_cost' => '40']],
    ]);

    app(PurchaseReceivingService::class)->create($admin, [
        'purchase_id' => $purchase->id,
        'received_date' => now()->toDateString(),
        'items' => [[
            'purchase_item_id' => $purchase->items()->first()->id,
            'received_quantity' => '10',
            'unit_cost' => '40',
            'batch_no' => 'B-001',
        ]],
    ]);

    app(PurchaseService::class)->createReturn($admin, $purchase->refresh(), [
        'reason' => 'Damaged in transit',
        'items' => [['purchase_item_id' => $purchase->items()->first()->id, 'quantity' => '2']],
    ]);

    $this->actingAs($admin)->get('/reports/suppliers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            // `purchases.total` is already net of the return, so spend is 320
            // and the return is a memo that must not be subtracted again.
            ->where('summary.spend', '320.00')
            ->where('summary.returns_count', 1)
            ->where('summary.returns', '80.00')
        );
});

test('payable ageing buckets by the agreed due date', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = suppliersReportUser($company, 'admin', $branch);
    $stock = suppliersReportStock($company, $branch);
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);

    // Bought 100 days ago, due 100 days ago -> over 90 bucket.
    app(PurchaseService::class)->create($admin, [
        'supplier_id' => $supplier->id,
        'warehouse_id' => $stock['warehouse']->id,
        'branch_id' => $branch->id,
        'purchase_date' => now()->subDays(100)->toDateString(),
        'due_date' => now()->subDays(100)->toDateString(),
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '10', 'unit_cost' => '40']],
    ]);

    // Bought today, due today -> 0-30 bucket.
    app(PurchaseService::class)->create($admin, [
        'supplier_id' => $supplier->id,
        'warehouse_id' => $stock['warehouse']->id,
        'branch_id' => $branch->id,
        'purchase_date' => now()->toDateString(),
        'due_date' => now()->toDateString(),
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '10', 'unit_cost' => '40']],
    ]);

    $this->actingAs($admin)->get('/reports/suppliers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('aging.bucket_30', '400.00')
            ->where('aging.bucket_over_90', '400.00')
            ->where('aging.total', '800.00')
        );
});

test('a branch scoped manager cannot widen their view with a branch_id filter', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $admin = suppliersReportUser($company, 'admin', $ownBranch);
    $manager = suppliersReportUser($company, 'manager', $ownBranch);

    foreach ([[$ownBranch, '10'], [$otherBranch, '90']] as [$branch, $qty]) {
        $stock = suppliersReportStock($company, $branch);
        app(PurchaseService::class)->create($admin, [
            'supplier_id' => Supplier::factory()->create(['company_id' => $company->id])->id,
            'warehouse_id' => $stock['warehouse']->id,
            'branch_id' => $branch->id,
            'purchase_date' => now()->toDateString(),
            'items' => [['product_id' => $stock['product']->id, 'quantity' => $qty, 'unit_cost' => '40']],
        ]);
    }

    $this->actingAs($manager)->get('/reports/suppliers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.spend', '400.00'));

    $this->actingAs($manager)->get('/reports/suppliers?branch_id='.$otherBranch->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.spend', '400.00')
            ->where('filters.branch_id', $ownBranch->id)
        );
});

test('a report never returns another company suppliers', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = suppliersReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $otherAdmin = suppliersReportUser($otherCompany, 'admin', Branch::factory()->create(['company_id' => $otherCompany->id]));

    foreach ([[$company, $admin, '10'], [$otherCompany, $otherAdmin, '90']] as [$tenant, $actor, $qty]) {
        $stock = suppliersReportStock($tenant, Branch::factory()->create(['company_id' => $tenant->id]));
        app(PurchaseService::class)->create($actor, [
            'supplier_id' => Supplier::factory()->create(['company_id' => $tenant->id])->id,
            'warehouse_id' => $stock['warehouse']->id,
            'branch_id' => $stock['branch']->id,
            'purchase_date' => now()->toDateString(),
            'items' => [['product_id' => $stock['product']->id, 'quantity' => $qty, 'unit_cost' => '40']],
        ]);
    }

    $this->actingAs($admin)->get('/reports/suppliers')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.spend', '400.00'));
});

test('the report requires its own permission and honours the export permission', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = suppliersReportUser($company, 'admin', $branch);

    $viewer = User::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $viewerRole = Role::factory()->create(['company_id' => $company->id, 'slug' => 'viewer']);
    $viewer->roles()->attach($viewerRole, ['company_id' => $company->id]);
    foreach (['purchases.view', 'suppliers.view'] as $slug) {
        $viewerRole->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'suppliers']),
        );
    }

    $this->actingAs($viewer)->get('/reports/suppliers')->assertForbidden();
    $this->actingAs($viewer)->get('/reports/suppliers/export')->assertForbidden();
    $this->actingAs($admin)->get('/reports/suppliers/export')->assertOk();
});

test('invalid ledger type and inverted dates are rejected', function () {
    $company = Company::factory()->create();
    $admin = suppliersReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    $this->actingAs($admin)
        ->from('/reports/suppliers')
        ->get('/reports/suppliers?type=teleport&from=2026-05-10&to=2026-05-01')
        ->assertSessionHasErrors(['type', 'to']);
});

test('the export matches the report under identical filters', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = suppliersReportUser($company, 'admin', $branch);
    $stock = suppliersReportStock($company, $branch);

    foreach (range(1, 3) as $index) {
        app(PurchaseService::class)->create($admin, [
            'supplier_id' => Supplier::factory()->create(['company_id' => $company->id])->id,
            'warehouse_id' => $stock['warehouse']->id,
            'branch_id' => $branch->id,
            'purchase_date' => now()->toDateString(),
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '2', 'unit_cost' => '10']],
        ]);
    }

    $report = $this->actingAs($admin)->get('/reports/suppliers')->assertOk();
    $reported = $report->viewData('page')['props']['register']['total'];

    $csv = $this->actingAs($admin)->get('/reports/suppliers/export')->assertOk();

    ob_start();
    $csv->baseResponse->sendContent();
    $rows = array_values(array_filter(explode("\n", trim((string) ob_get_clean()))));

    expect($reported)->toBe(3)
        ->and(count($rows))->toBe($reported + 1)
        ->and(str_contains($rows[0], 'Purchase No'))->toBeTrue();
});
