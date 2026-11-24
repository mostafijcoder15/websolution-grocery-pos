<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PurchaseReceivingService;
use App\Services\PurchaseService;

/**
 * The purchases report is the template for the remaining eleven: one
 * validated filter request feeding one scope shared by the screen and the
 * CSV export, with tenancy resolved through App\Support\ReportScope.
 */
function purchasesReportUser(Company $company, string $roleSlug, ?Branch $branch = null): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'is_active' => true,
    ]);

    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => $roleSlug]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['purchases.view', 'purchases.view_reports', 'purchases.export'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'purchases']),
        );
    }

    return $user;
}

function purchasesReportStock(Company $company, Branch $branch): array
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

    return compact('branch', 'warehouse', 'product', 'category', 'unit');
}

test('the purchases report aggregates invoices, suppliers, products and returns', function () {
    $company = Company::factory()->create();
    $admin = purchasesReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $stock = purchasesReportStock($company, Branch::factory()->create(['company_id' => $company->id]));

    $purchase = app(PurchaseService::class)->create($admin, [
        'supplier_id' => Supplier::factory()->create(['company_id' => $company->id])->id,
        'warehouse_id' => $stock['warehouse']->id,
        'branch_id' => $stock['branch']->id,
        'purchase_date' => now()->toDateString(),
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '10', 'unit_cost' => '40']],
    ]);

    app(PurchaseService::class)->recordPayment($admin, $purchase, '300.00', 'cash');

    $this->actingAs($admin)->get('/reports/purchases')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('reports/purchases')
            ->where('summary.invoices', 1)
            ->where('summary.total', '400.00')
            ->where('summary.paid', '300.00')
            ->where('summary.due', '100.00')
            ->where('summary.returns_count', 0)
            ->has('bySupplier', 1)
            ->has('byProduct', 1)
            ->has('byCategory', 1)
            ->has('byBranch', 1)
            ->has('trend', 1)
            ->where('invoices.total', 1)
            ->where('canExport', true)
        );
});

test('purchase returns are reported separately and netted into net spend', function () {
    $company = Company::factory()->create();
    $admin = purchasesReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $stock = purchasesReportStock($company, Branch::factory()->create(['company_id' => $company->id]));
    $supplier = Supplier::factory()->create(['company_id' => $company->id]);

    $purchase = app(PurchaseService::class)->create($admin, [
        'supplier_id' => $supplier->id,
        'warehouse_id' => $stock['warehouse']->id,
        'branch_id' => $stock['branch']->id,
        'purchase_date' => now()->toDateString(),
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '10', 'unit_cost' => '40']],
    ]);

    app(PurchaseService::class)->recordPayment($admin, $purchase, '300.00', 'cash');

    // Only received goods can leave the warehouse again.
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

    $this->actingAs($admin)->get('/reports/purchases')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            // `purchases.total` is already net of the return, so the ledger
            // drops 400 -> 320 and returns are a memo, never subtracted again.
            ->where('summary.total', '320.00')
            ->where('summary.returns_count', 1)
            ->where('summary.returns_amount', '80.00')
            ->has('returns.by_supplier', 1)
        );
});

test('the export matches the report under identical filters', function () {
    $company = Company::factory()->create();
    $admin = purchasesReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $stock = purchasesReportStock($company, Branch::factory()->create(['company_id' => $company->id]));

    foreach (range(1, 3) as $index) {
        $purchase = app(PurchaseService::class)->create($admin, [
            'supplier_id' => Supplier::factory()->create(['company_id' => $company->id])->id,
            'warehouse_id' => $stock['warehouse']->id,
            'branch_id' => $stock['branch']->id,
            'purchase_date' => now()->toDateString(),
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '2', 'unit_cost' => '10']],
        ]);

        app(PurchaseService::class)->recordPayment($admin, $purchase, '20.00', 'cash');
    }

    $report = $this->actingAs($admin)->get('/reports/purchases')->assertOk();
    $reported = $report->viewData('page')['props']['invoices']['total'];

    $csv = $this->actingAs($admin)->get('/reports/purchases/export')->assertOk();

    ob_start();
    $csv->baseResponse->sendContent();
    $rows = array_values(array_filter(explode("\n", trim((string) ob_get_clean()))));

    expect($reported)->toBe(3)
        // Header + exactly the invoices the screen showed.
        ->and(count($rows))->toBe($reported + 1)
        ->and(str_contains($rows[0], 'Purchase No'))->toBeTrue()
        ->and(str_contains($rows[0], 'Supplier'))->toBeTrue()
        ->and(str_contains($rows[1], '20.00'))->toBeTrue();
});

test('a branch scoped manager cannot widen their view with a branch_id filter', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $admin = purchasesReportUser($company, 'admin', $ownBranch);
    $manager = purchasesReportUser($company, 'manager', $ownBranch);

    foreach ([$ownBranch, $otherBranch] as $branch) {
        $stock = purchasesReportStock($company, $branch);
        app(PurchaseService::class)->create($admin, [
            'supplier_id' => Supplier::factory()->create(['company_id' => $company->id])->id,
            'warehouse_id' => $stock['warehouse']->id,
            'branch_id' => $branch->id,
            'purchase_date' => now()->toDateString(),
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '1', 'unit_cost' => '10']],
        ]);
    }

    $this->actingAs($manager)->get('/reports/purchases')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.invoices', 1));

    $this->actingAs($manager)->get('/reports/purchases?branch_id='.$otherBranch->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.invoices', 1)
            ->where('filters.branch_id', $ownBranch->id)
        );
});

test('a branch belonging to another company is rejected', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = purchasesReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $foreignBranch = Branch::factory()->create(['company_id' => $otherCompany->id]);

    $this->actingAs($admin)->get('/reports/purchases?branch_id='.$foreignBranch->id)
        ->assertStatus(422);
});

test('a report never returns another company purchases', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = purchasesReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $otherAdmin = purchasesReportUser($otherCompany, 'admin', Branch::factory()->create(['company_id' => $otherCompany->id]));

    foreach ([[$company, $admin], [$otherCompany, $otherAdmin]] as [$tenant, $actor]) {
        $stock = purchasesReportStock($tenant, Branch::factory()->create(['company_id' => $tenant->id]));
        app(PurchaseService::class)->create($actor, [
            'supplier_id' => Supplier::factory()->create(['company_id' => $tenant->id])->id,
            'warehouse_id' => $stock['warehouse']->id,
            'branch_id' => $stock['branch']->id,
            'purchase_date' => now()->toDateString(),
            'items' => [['product_id' => $stock['product']->id, 'quantity' => '1', 'unit_cost' => '10']],
        ]);
    }

    $this->actingAs($admin)->get('/reports/purchases')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.invoices', 1));
});

test('the report requires the view_reports permission and honours the export permission', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $admin = purchasesReportUser($company, 'admin', $branch);

    $viewer = User::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $viewerRole = Role::factory()->create(['company_id' => $company->id, 'slug' => 'viewer']);
    $viewer->roles()->attach($viewerRole, ['company_id' => $company->id]);
    $viewerRole->permissions()->syncWithoutDetaching(
        Permission::query()->firstOrCreate(['slug' => 'purchases.view'], ['name' => 'purchases.view', 'group' => 'purchases']),
    );

    $this->actingAs($viewer)->get('/reports/purchases')->assertForbidden();
    $this->actingAs($viewer)->get('/reports/purchases/export')->assertForbidden();

    $this->actingAs($admin)->get('/reports/purchases/export')->assertOk();
});

test('invalid filter values are rejected rather than coerced', function () {
    $company = Company::factory()->create();
    $admin = purchasesReportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    $this->actingAs($admin)
        ->from('/reports/purchases')
        ->get('/reports/purchases?grain=fortnight&from=2026-05-10&to=2026-05-01')
        ->assertSessionHasErrors(['grain', 'to']);
});
