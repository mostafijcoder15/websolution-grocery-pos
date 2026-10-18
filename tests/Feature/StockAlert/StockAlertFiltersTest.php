<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\StockInService;
use App\Services\StockOutService;

function alertFilterAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function alertFilterProduct(Company $company, Branch $branch, Warehouse $warehouse, array $overrides = []): Product
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);

    return Product::factory()->create(array_merge([
        'company_id' => $company->id,
        'category_id' => $category->id,
        'unit_id' => $unit->id,
        'reorder_level' => '10',
        'min_stock' => '5',
    ], $overrides));
}

function alertFilterLevel(Company $company, Branch $branch, Warehouse $warehouse, Product $product, string $qty): void
{
    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'quantity' => $qty,
        'reserved_quantity' => '0',
        'avg_cost' => '20',
    ]);
}

test('alerts filter by branch, category and brand', function () {
    $company = Company::factory()->create();
    $admin = alertFilterAdmin($company);

    $branchA = Branch::factory()->create(['company_id' => $company->id]);
    $branchB = Branch::factory()->create(['company_id' => $company->id]);
    $warehouseA = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branchA->id]);
    $warehouseB = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branchB->id]);

    $category = Category::factory()->create(['company_id' => $company->id]);
    $brand = Brand::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);

    $branded = Product::factory()->create([
        'company_id' => $company->id, 'category_id' => $category->id, 'brand_id' => $brand->id,
        'unit_id' => $unit->id, 'reorder_level' => '10',
    ]);
    $plain = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => Category::factory()->create(['company_id' => $company->id])->id,
        'unit_id' => $unit->id, 'reorder_level' => '10',
    ]);

    alertFilterLevel($company, $branchA, $warehouseA, $branded, '2');
    alertFilterLevel($company, $branchB, $warehouseB, $plain, '3');

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['branch' => $branchA->id]))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 1));

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['category' => $category->id]))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 1));

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['brand' => $brand->id]))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 1));

    // Warehouse isolation: A stock is never displayed as B stock.
    $this->actingAs($admin)->get(route('inventory.alerts.index', ['warehouse' => $warehouseB->id]))
        ->assertInertia(fn ($page) => $page
            ->where('alerts.total', 1)
            ->where('alerts.data.0.warehouse_id', $warehouseB->id));
});

test('alerts search by sku and barcode', function () {
    $company = Company::factory()->create();
    $admin = alertFilterAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);

    $product = alertFilterProduct($company, $branch, $warehouse, ['sku' => 'RICE-005']);
    ProductBarcode::query()->create(['product_id' => $product->id, 'code' => '8901234567890', 'type' => 'primary', 'is_primary' => true, 'is_active' => true]);
    alertFilterLevel($company, $branch, $warehouse, $product, '1');

    $other = alertFilterProduct($company, $branch, $warehouse);
    alertFilterLevel($company, $branch, $warehouse, $other, '2');

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['search' => 'RICE-005']))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 1));

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['search' => '8901234567890']))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 1));
});

test('summary honors the table filters', function () {
    $company = Company::factory()->create();
    $admin = alertFilterAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouseA = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $warehouseB = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);

    $productA = alertFilterProduct($company, $branch, $warehouseA);
    $productB = alertFilterProduct($company, $branch, $warehouseB);
    alertFilterLevel($company, $branch, $warehouseA, $productA, '0');
    alertFilterLevel($company, $branch, $warehouseB, $productB, '4');

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['warehouse' => $warehouseA->id]))
        ->assertInertia(fn ($page) => $page
            ->where('alerts.total', 1)
            ->where('summary.total', 1)
            ->where('summary.out_of_stock', 1)
            ->where('summary.low_stock', 0));

    // The type filter narrows rows but leaves the scoped summary intact.
    $this->actingAs($admin)->get(route('inventory.alerts.index'))
        ->assertInertia(fn ($page) => $page
            ->where('alerts.total', 2)
            ->where('summary.total', 2)
            ->where('summary.out_of_stock', 1)
            ->where('summary.low_stock', 1));
});

test('alerts sort by stock and name', function () {
    $company = Company::factory()->create();
    $admin = alertFilterAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);

    $zero = alertFilterProduct($company, $branch, $warehouse, ['name' => 'Zebra Beans']);
    $low = alertFilterProduct($company, $branch, $warehouse, ['name' => 'Apple Rice']);
    alertFilterLevel($company, $branch, $warehouse, $zero, '0');
    alertFilterLevel($company, $branch, $warehouse, $low, '4');

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['sort' => 'stock_asc']))
        ->assertInertia(fn ($page) => $page
            ->where('alerts.data.0.type', 'out_of_stock')
            ->where('alerts.data.1.type', 'low_stock'));

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['sort' => 'name']))
        ->assertInertia(fn ($page) => $page
            ->where('alerts.data.0.product_name', 'Apple Rice')
            ->where('alerts.data.1.product_name', 'Zebra Beans'));
});

test('foreign filter ids match nothing and foreign alerts stay hidden', function () {
    $company = Company::factory()->create();
    $admin = alertFilterAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = alertFilterProduct($company, $branch, $warehouse);
    alertFilterLevel($company, $branch, $warehouse, $product, '1');

    $other = Company::factory()->create();
    $otherBranch = Branch::factory()->create(['company_id' => $other->id]);
    $otherWarehouse = Warehouse::factory()->create(['company_id' => $other->id, 'branch_id' => $otherBranch->id]);

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['warehouse' => $otherWarehouse->id]))
        ->assertInertia(fn ($page) => $page
            ->where('alerts.total', 0)
            ->where('summary.total', 0));

    $this->actingAs($admin)->get(route('inventory.alerts.index', ['branch' => $otherBranch->id]))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 0));
});

test('stock in and stock out move products in and out of alerts', function () {
    $company = Company::factory()->create();
    $admin = alertFilterAdmin($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = alertFilterProduct($company, $branch, $warehouse);

    $stockIn = app(StockInService::class)->create($admin, [
        'warehouse_id' => $warehouse->id,
        'source_type' => 'opening',
        'items' => [['product_id' => $product->id, 'batch_no' => 'AL-FLOW', 'quantity' => '20', 'unit_cost' => '10']],
    ]);
    app(StockInService::class)->post($admin, $stockIn);

    $this->actingAs($admin)->get(route('inventory.alerts.index'))
        ->assertInertia(fn ($page) => $page->where('alerts.total', 0));

    $batchId = Batch::where('batch_no', 'AL-FLOW')->firstOrFail()->id;

    $stockOut = app(StockOutService::class)->create($admin, [
        'warehouse_id' => $warehouse->id,
        'reason_type' => 'damage',
        'items' => [['product_id' => $product->id, 'batch_id' => $batchId, 'quantity' => '16']],
    ]);
    app(StockOutService::class)->confirm($admin, $stockOut);

    $this->actingAs($admin)->get(route('inventory.alerts.index'))
        ->assertInertia(fn ($page) => $page
            ->where('alerts.total', 1)
            ->where('alerts.data.0.type', 'low_stock'));

    $second = app(StockOutService::class)->create($admin, [
        'warehouse_id' => $warehouse->id,
        'reason_type' => 'damage',
        'items' => [['product_id' => $product->id, 'batch_id' => $batchId, 'quantity' => '4']],
    ]);
    app(StockOutService::class)->confirm($admin, $second);

    $this->actingAs($admin)->get(route('inventory.alerts.index'))
        ->assertInertia(fn ($page) => $page
            ->where('alerts.total', 1)
            ->where('alerts.data.0.type', 'out_of_stock'));

    expect(Batch::where('batch_no', 'AL-FLOW')->first()->remaining_qty)->not->toBeNull();
});
