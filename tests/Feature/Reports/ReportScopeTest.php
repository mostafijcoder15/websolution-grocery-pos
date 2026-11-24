<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PosService;

/**
 * Report tenancy rules live in App\Support\ReportScope. These tests pin the
 * behaviour so no report can reintroduce the bypass: a branch-scoped user
 * must never widen their view by submitting an arbitrary `branch_id`.
 */
function reportUser(Company $company, string $roleSlug, ?Branch $branch = null): User
{
    $user = User::factory()->create([
        'company_id' => $company->id,
        'branch_id' => $branch?->id,
        'is_active' => true,
    ]);

    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => $roleSlug]);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    foreach (['pos.view', 'pos.view_sales', 'sales.view_reports'] as $slug) {
        $role->permissions()->syncWithoutDetaching(
            Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'sales']),
        );
    }

    return $user;
}

/**
 * @return array{branch: Branch, warehouse: Warehouse, product: Product}
 */
function reportStock(Company $company, Branch $branch): array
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
        'batch_id' => null,
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '60',
    ]);

    return compact('branch', 'warehouse', 'product');
}

function reportCheckout(User $actor, array $stock): void
{
    app(PosService::class)->checkout($actor, [
        'branch_id' => $stock['branch']->id,
        'warehouse_id' => $stock['warehouse']->id,
        'items' => [['product_id' => $stock['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '500.00']],
        'idempotency_key' => uniqid('report-scope-'),
    ]);
}

test('a branch scoped manager cannot widen their view with a branch_id filter', function () {
    $company = Company::factory()->create();
    $ownBranch = Branch::factory()->create(['company_id' => $company->id]);
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);

    $admin = reportUser($company, 'admin', $ownBranch);
    $manager = reportUser($company, 'manager', $ownBranch);

    reportCheckout($admin, reportStock($company, $ownBranch));
    reportCheckout($admin, reportStock($company, $otherBranch));

    $this->actingAs($manager)->get('/reports/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.orders', 1)->where('summary.net_sales', '500.00'));

    $this->actingAs($manager)->get('/reports/sales?branch_id='.$otherBranch->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.orders', 1)
            ->where('filters.branch_id', $ownBranch->id)
        );
});

test('a branch scoped manager is only offered their own branch', function () {
    $company = Company::factory()->create();
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $manager = reportUser($company, 'manager', $branch);

    Branch::factory()->create(['company_id' => $company->id]);

    $this->actingAs($manager)->get('/reports/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->has('branches', 1)
            ->where('branches.0.id', $branch->id)
        );
});

test('a company admin may filter across branches of their own company', function () {
    $company = Company::factory()->create();
    $admin = reportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    $first = reportStock($company, Branch::factory()->create(['company_id' => $company->id]));
    $second = reportStock($company, Branch::factory()->create(['company_id' => $company->id]));

    reportCheckout($admin, $first);
    reportCheckout($admin, $second);

    $this->actingAs($admin)->get('/reports/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.orders', 2)
            ->where('summary.net_sales', '1000.00')
        );

    $this->actingAs($admin)->get('/reports/sales?branch_id='.$second['branch']->id)
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.orders', 1));
});

test('a branch belonging to another company is rejected', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = reportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $foreignBranch = Branch::factory()->create(['company_id' => $otherCompany->id]);

    $this->actingAs($admin)->get('/reports/sales?branch_id='.$foreignBranch->id)
        ->assertStatus(422);
});

test('a report never returns another company sales', function () {
    $company = Company::factory()->create();
    $otherCompany = Company::factory()->create();

    $admin = reportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));
    $otherAdmin = reportUser($otherCompany, 'admin', Branch::factory()->create(['company_id' => $otherCompany->id]));

    reportCheckout($admin, reportStock($company, Branch::factory()->create(['company_id' => $company->id])));
    reportCheckout($otherAdmin, reportStock($otherCompany, Branch::factory()->create(['company_id' => $otherCompany->id])));

    $this->actingAs($admin)->get('/reports/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('summary.orders', 1));
});

test('unknown channel, payment status and grain are rejected instead of silently coerced', function () {
    $company = Company::factory()->create();
    $admin = reportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    $this->actingAs($admin)
        ->from('/reports/sales')
        ->get('/reports/sales?channel=drive-by&payment_status=injected&grain=century')
        ->assertRedirect('/reports/sales')
        ->assertSessionHasErrors(['channel', 'payment_status', 'grain']);
});

test('valid channel, payment status and grain are honoured', function () {
    $company = Company::factory()->create();
    $admin = reportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    $this->actingAs($admin)->get('/reports/sales?channel=pos&payment_status=paid&grain=month')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('filters.channel', 'pos')
            ->where('filters.payment_status', 'paid')
            ->where('filters.grain', 'month')
        );
});

test('an inverted date range is rejected', function () {
    $company = Company::factory()->create();
    $admin = reportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    $this->actingAs($admin)
        ->from('/reports/sales')
        ->get('/reports/sales?from=2026-05-10&to=2026-05-01')
        ->assertSessionHasErrors('to');

    $this->actingAs($admin)
        ->get('/reports/sales?from=not-a-date')
        ->assertSessionHasErrors('from');
});

test('the sales report aggregates net sales, tax and payment methods from the database', function () {
    $company = Company::factory()->create();
    $admin = reportUser($company, 'admin', Branch::factory()->create(['company_id' => $company->id]));

    reportCheckout($admin, reportStock($company, Branch::factory()->create(['company_id' => $company->id])));

    $this->actingAs($admin)->get('/reports/sales')
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->where('summary.orders', 1)
            ->where('summary.gross_sales', '500.00')
            ->where('summary.net_sales', '500.00')
            ->where('summary.paid', '500.00')
            ->where('summary.due', '0.00')
            ->where('summary.net_revenue', '500.00')
            ->where('byPaymentMethod.0.method', 'cash')
            ->where('byPaymentMethod.0.amount', '500.00')
            ->where('byPaymentMethod.0.payments', 1)
            ->has('byProduct', 1)
            ->has('byCategory', 1)
            ->has('byBranch', 1)
            ->has('trend', 1)
        );
});
