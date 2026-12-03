<?php

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\CustomerLedger;
use App\Models\Manufacturer;
use App\Models\Payment;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Role;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\StockLevel;
use App\Models\StockMovement;
use App\Models\Tax;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use Illuminate\Support\Facades\DB;
use Tests\TestCase;

function posAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function posDeps(Company $company, array $productOverrides = []): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $product = Product::factory()->create(array_merge(
        ['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id, 'price' => '120.00', 'cost_price' => '80.00'],
        $productOverrides
    ));

    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'warehouse_id' => $warehouse->id,
        'product_id' => $product->id,
        'batch_id' => null,
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '80',
    ]);

    return compact('branch', 'warehouse', 'product', 'unit');
}

function posCustomer(Company $company, Branch $branch, string $balance = '0', string $limit = '5000'): Customer
{
    return Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'POS Customer '.uniqid(),
        'phone' => '019'.str_pad((string) random_int(10000000, 99999999), 8, '0'),
        'current_balance' => $balance,
        'credit_limit' => $limit,
        'is_active' => true,
    ]);
}

test('POS screen loads with scoped context', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $this->actingAs($admin)->get(route('pos.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('pos/index')
            ->where('context.branch_id', $deps['branch']->id)
            ->where('permissions.canCreateDue', true));
});

test('cash sale deducts stock and creates movement + payment', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $response = $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
        'payments' => [['method' => 'cash', 'amount' => '240.00']],
        'tendered' => '300.00',
        'idempotency_key' => uniqid('pos-'),
    ]);

    $response->assertCreated();
    $sale = Sale::firstOrFail();

    expect($sale->sale_no)->toMatch('/^INV-\d{4}-\d{6}$/')
        ->and((string) $sale->total)->toBe('240.00')
        ->and((string) $sale->paid_amount)->toBe('240.00')
        ->and((string) $sale->change_amount)->toBe('60.00')
        ->and($sale->payment_status)->toBe('paid')
        ->and((string) StockLevel::first()->quantity)->toBe('98.000');

    expect(StockMovement::where('reference_type', 'sale')->count())->toBe(1);
    expect(Payment::where('payment_method', 'cash')->count())->toBe(1);
    expect($sale->items()->count())->toBe(1);
});

test('frontend totals are not trusted — server reprices', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    // A cashier without pos.change_price cannot sneak in a 1-taka price.
    $cashier = User::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier-'.uniqid()]);
    $cashier->roles()->attach($role, ['company_id' => $company->id]);
    $perm = Permission::query()->firstOrCreate(
        ['slug' => 'pos.create'],
        ['name' => 'Complete POS Sales', 'group' => 'pos']
    );
    DB::table('role_permissions')->insert(['role_id' => $role->id, 'permission_id' => $perm->id]);

    $this->actingAs($cashier)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1', 'unit_price' => '1.00']],
        'payments' => [['method' => 'cash', 'amount' => '1.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertStatus(422);

    expect(Sale::count())->toBe(0);
    expect((string) StockLevel::first()->quantity)->toBe('100.000');

    // An admin MAY override the price — and the override is honored exactly.
    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1', 'unit_price' => '100.00']],
        'payments' => [['method' => 'cash', 'amount' => '100.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    expect((string) Sale::firstOrFail()->total)->toBe('100.00');
});

test('insufficient stock is rejected and rolls back', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '500']],
        'payments' => [['method' => 'cash', 'amount' => '60000.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertStatus(422);

    expect(Sale::count())->toBe(0);
    expect(Payment::count())->toBe(0);
    expect((string) StockLevel::first()->quantity)->toBe('100.000');
});

test('split payment and due sale post to customer ledger', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);
    $customer = posCustomer($company, $deps['branch']);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
        'payments' => [
            ['method' => 'cash', 'amount' => '100.00'],
            ['method' => 'mobile', 'amount' => '40.00', 'wallet_provider' => 'bKash'],
        ],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    $sale = Sale::firstOrFail();
    expect((string) $sale->total)->toBe('240.00')
        ->and((string) $sale->paid_amount)->toBe('140.00')
        ->and((string) $sale->due_amount)->toBe('100.00')
        ->and($sale->payment_status)->toBe('partial');

    expect(Payment::count())->toBe(2);
    expect($customer->refresh()->current_balance)->toBe('100.00');
    expect(CustomerLedger::where('customer_id', $customer->id)->where('type', 'sale')->count())->toBe(1);
});

test('duplicate checkout with same idempotency key creates one sale', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);
    $key = uniqid('pos-');

    $payload = [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '120.00']],
        'idempotency_key' => $key,
    ];

    $this->actingAs($admin)->postJson(route('pos.checkout'), $payload)->assertCreated();
    $this->actingAs($admin)->postJson(route('pos.checkout'), $payload)->assertCreated();

    expect(Sale::count())->toBe(1);
    expect((string) StockLevel::first()->quantity)->toBe('99.000');
});

test('cross-company branch access is rejected', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);
    $otherBranch = Branch::factory()->create(['company_id' => $other->id]);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $otherBranch->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '120.00']],
    ])->assertStatus(422);

    expect(Sale::count())->toBe(0);
});

test('hold and resume keeps stock untouched until checkout', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $hold = $this->actingAs($admin)->postJson(route('pos.hold'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '3']],
        'hold_reason' => 'Customer at ATM',
    ])->assertCreated();

    expect(Sale::where('status', 'hold')->count())->toBe(1);
    expect((string) StockLevel::first()->quantity)->toBe('100.000');

    $this->actingAs($admin)->getJson(route('pos.held', ['branch_id' => $deps['branch']->id, 'warehouse_id' => $deps['warehouse']->id]))
        ->assertOk();

    $heldId = $hold->json('data.id');
    $this->actingAs($admin)->getJson(route('pos.held.resume', $heldId))->assertOk();
});

test('batch-tracked product allocates FEFO and deducts batch stock', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company, ['track_batch' => true]);

    $batch = Batch::query()->create([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'batch_no' => 'B-'.uniqid(),
        'received_qty' => '100',
        'remaining_qty' => '100',
        'unit_cost' => '80',
    ]);
    StockLevel::query()->where('product_id', $deps['product']->id)->delete();
    StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'batch_id' => $batch->id,
        'quantity' => '100',
        'reserved_quantity' => '0',
        'avg_cost' => '80',
    ]);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '600.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    expect((string) $batch->refresh()->remaining_qty)->toBe('95.000');
    expect(Sale::firstOrFail()->items()->whereNotNull('batch_id')->count())->toBe(1);
});

test('untracked product whose stock only sits under a batch is still sellable from the till', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company, ['track_batch' => false]);

    // Stock arrived as batch stock (e.g. opening stock creates a batch even
    // for products that are not sold by batch), so no plain stock row exists.
    $batch = Batch::query()->create([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'batch_no' => 'B-'.uniqid(),
        'received_qty' => '10',
        'remaining_qty' => '10',
        'unit_cost' => '80',
    ]);
    StockLevel::query()->where('product_id', $deps['product']->id)->delete();
    $level = StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'batch_id' => $batch->id,
        'quantity' => '10',
        'reserved_quantity' => '0',
        'avg_cost' => '80',
    ]);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
        'payments' => [['method' => 'card', 'amount' => '240.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated()->assertJsonPath('data.total', '240.00');

    expect((string) $level->refresh()->quantity)->toBe('8.000')
        ->and((string) $batch->refresh()->remaining_qty)->toBe('10.000')
        ->and(SaleItem::query()->firstOrFail()->batch_id)->toBeNull();
});

test('untracked product sells from plain stock even when batch stock exists', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company, ['track_batch' => false]);

    $batch = Batch::query()->create([
        'company_id' => $company->id,
        'product_id' => $deps['product']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'batch_no' => 'B-'.uniqid(),
        'received_qty' => '50',
        'remaining_qty' => '50',
        'unit_cost' => '80',
    ]);
    $batchLevel = StockLevel::query()->create([
        'company_id' => $company->id,
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'product_id' => $deps['product']->id,
        'batch_id' => $batch->id,
        'quantity' => '50',
        'reserved_quantity' => '0',
        'avg_cost' => '80',
    ]);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
        'payments' => [['method' => 'cash', 'amount' => '240.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    expect((string) StockLevel::query()->whereNull('batch_id')->where('product_id', $deps['product']->id)->value('quantity'))->toBe('98.000')
        ->and((string) $batchLevel->refresh()->quantity)->toBe('50.000');
});

test('short stock is reported before any stock row is touched', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $response = $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '101']],
        'payments' => [['method' => 'card', 'amount' => '12120.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertStatus(422);

    $response->assertJsonValidationErrors('items');

    $errors = (array) $response->json('errors.items');

    expect(implode(' ', array_map('strval', $errors)))->toContain('Insufficient stock');

    expect((string) StockLevel::first()->quantity)->toBe('100.000')
        ->and(Sale::count())->toBe(0);
});

test('POS can quick-create a customer without leaving the till', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $response = $this->actingAs($admin)->postJson(route('pos.customers.store'), [
        'name' => 'Till Customer',
        'phone' => '01711111111',
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
    ])->assertCreated();

    expect($response->json('data.name'))->toBe('Till Customer')
        ->and(Customer::where('company_id', $company->id)->count())->toBe(1);

    // Validation: name too short.
    $this->actingAs($admin)->postJson(route('pos.customers.store'), [
        'name' => 'A',
        'branch_id' => $deps['branch']->id,
    ])->assertStatus(422);

    // Cross-company branch rejected.
    $otherBranch = Branch::factory()->create(['company_id' => Company::factory()->create()->id]);
    $this->actingAs($admin)->postJson(route('pos.customers.store'), [
        'name' => 'Intruder',
        'branch_id' => $otherBranch->id,
    ])->assertStatus(422);
});

test('wholesale price list applies catalog wholesale rates', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company, ['price' => '120.00', 'wholesale_price' => '90.00']);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'price_list' => 'wholesale',
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
        'payments' => [['method' => 'cash', 'amount' => '180.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    expect((string) Sale::firstOrFail()->total)->toBe('180.00');

    // Cashiers without price permission cannot use the wholesale list.
    $cashier = User::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier-'.uniqid()]);
    $cashier->roles()->attach($role, ['company_id' => $company->id]);
    $perm = Permission::query()->firstOrCreate(['slug' => 'pos.create'], ['name' => 'Complete POS Sales', 'group' => 'pos']);
    DB::table('role_permissions')->insert(['role_id' => $role->id, 'permission_id' => $perm->id]);

    $this->actingAs($cashier)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'price_list' => 'wholesale',
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '90.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertStatus(422);
});

test('percentage order discount is calculated server-side', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
        'order_discount' => '10',
        'order_discount_type' => 'percent',
        'payments' => [['method' => 'cash', 'amount' => '216.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    $sale = Sale::firstOrFail();
    expect((string) $sale->total)->toBe('216.00')
        ->and((string) $sale->total_discount)->toBe('24.00');
});

test('recent sales and receipt endpoints respect company isolation', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '120.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    $sale = Sale::firstOrFail();

    $this->actingAs($admin)
        ->getJson(route('pos.recent', ['branch_id' => $deps['branch']->id, 'warehouse_id' => $deps['warehouse']->id]))
        ->assertOk()
        ->assertJsonCount(1, 'data');

    // Receipt needs reprint permission: admins pass.
    $this->actingAs($admin)->getJson(route('pos.receipt', $sale))
        ->assertOk()
        ->assertJsonPath('data.sale_no', $sale->sale_no)
        ->assertJsonPath('data.payments.0.method', 'cash')
        ->assertJsonPath('data.payments.0.label', 'Cash')
        ->assertJsonPath('data.payments.0.amount', '120.00')
        ->assertJsonStructure(['data' => ['company' => ['id', 'name'], 'branch' => ['id', 'name']]]);

    // Outsiders cannot see the receipt.
    $outsider = posAdmin(Company::factory()->create());
    $this->actingAs($outsider)->getJson(route('pos.receipt', $sale))->assertForbidden();
});

test('product search matches manufacturer names', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $manufacturer = Manufacturer::query()->create([
        'company_id' => $company->id,
        'name' => 'AcmeFoods'.uniqid(),
    ]);
    $deps['product']->update(['manufacturer_id' => $manufacturer->id]);

    $this->actingAs($admin)
        ->getJson(route('pos.products.search', ['q' => $manufacturer->name, 'branch_id' => $deps['branch']->id, 'warehouse_id' => $deps['warehouse']->id]))
        ->assertOk()
        ->assertJsonCount(1, 'data');
});

test('product search payload exposes catalog regulars for discount badges', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company, ['price' => '200.00', 'discount_price' => '150.00']);

    $ctx = ['branch_id' => $deps['branch']->id, 'warehouse_id' => $deps['warehouse']->id];

    // Resolved price follows the promo; regulars let the grid badge the -25%.
    $this->actingAs($admin)
        ->getJson(route('pos.products.search', array_merge($ctx, ['q' => $deps['product']->name])))
        ->assertOk()
        ->assertJsonPath('data.0.price', '150.00')
        ->assertJsonPath('data.0.regular_price', '200.00')
        ->assertJsonPath('data.0.regular_wholesale_price', $deps['product']->fresh()->wholesale_price);
});

test('product grid loads without a query and filters by category', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $otherCategory = Category::factory()->create(['company_id' => $company->id]);
    $otherProduct = Product::factory()->create([
        'company_id' => $company->id,
        'category_id' => $otherCategory->id,
        'unit_id' => $deps['unit']->id,
        'price' => '50.00',
        'cost_price' => '30.00',
    ]);

    $ctx = ['branch_id' => $deps['branch']->id, 'warehouse_id' => $deps['warehouse']->id];

    // Empty query powers the right-side grid initial load.
    $response = $this->actingAs($admin)
        ->getJson(route('pos.products.search', $ctx))
        ->assertOk()
        ->assertJsonCount(2, 'data');

    // Grid payload carries both products regardless of name ordering.
    $ids = collect($response->json('data'))->pluck('id')->all();
    expect($ids)->toContain($deps['product']->id, $otherProduct->id);

    // Category filter narrows the grid to that category only.
    $this->actingAs($admin)
        ->getJson(route('pos.products.search', array_merge($ctx, ['category_id' => $otherCategory->id])))
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonPath('data.0.id', $otherProduct->id);

    // Text filter still applies on top of the category.
    $this->actingAs($admin)
        ->getJson(route('pos.products.search', array_merge($ctx, ['category_id' => $otherCategory->id, 'q' => $deps['product']->name])))
        ->assertOk()
        ->assertJsonCount(0, 'data');
});

test('product categories endpoint feeds the grid filter', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    posDeps($company);

    $this->actingAs($admin)
        ->getJson(route('pos.products.categories'))
        ->assertOk()
        ->assertJsonCount(1, 'data')
        ->assertJsonStructure(['data' => [['id', 'name']]]);

    $this->actingAs($admin)->get(route('pos.index'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->has('categoryOptions'));
});

test('POS page HTML carries a CSRF token for raw fetch calls', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    posDeps($company);

    // The POS submits checkout/hold/customer-create via raw fetch(), which
    // cannot use Inertia's automatic XSRF handling. Without this meta tag
    // every payment confirm fails with a 419 CSRF mismatch.
    $this->actingAs($admin)->get(route('pos.index'))
        ->assertOk()
        ->assertSee('name="csrf-token"', false);
});

function posTaxedDeps(Company $company, array $taxOverrides = [], array $productOverrides = []): array
{
    $deps = posDeps($company, $productOverrides);
    $inclusive = (bool) ($taxOverrides['tax_inclusive'] ?? false);
    unset($taxOverrides['tax_inclusive']);
    $tax = Tax::factory()->create(array_merge(
        ['company_id' => $company->id, 'rate' => '15.0000', 'type' => 'percentage', 'is_compound' => false, 'is_active' => true],
        $taxOverrides
    ));
    $deps['product']->update(['tax_id' => $tax->id, 'tax_inclusive' => $inclusive]);

    return [$deps, $tax];
}

function posQuote(TestCase $test, User $user, array $deps, array $overrides = []): array
{
    $response = $test->actingAs($user)->postJson(route('pos.quote'), array_merge([
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
    ], $overrides));

    $response->assertOk();

    return $response->json('data');
}

test('exclusive VAT is quoted and collected — checkout no longer underpays', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    [$deps] = posTaxedDeps($company);

    // 2 × 120 = 240 gross, 15% exclusive → 36 tax, 276 payable.
    $quote = posQuote($this, $admin, $deps);
    expect($quote['totals']['subtotal'])->toBe('240.00')
        ->and($quote['totals']['total_tax'])->toBe('36.00')
        ->and($quote['totals']['grand_total'])->toBe('276.00');

    // Paying the old ex-tax 240 must fail; paying 276 succeeds.
    $payload = fn (string $amount, string $key) => [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2']],
        'payments' => [['method' => 'cash', 'amount' => $amount]],
        'idempotency_key' => $key,
    ];

    $this->actingAs($admin)->postJson(route('pos.checkout'), $payload('240.00', uniqid('pos-')))->assertStatus(422);

    $this->actingAs($admin)->postJson(route('pos.checkout'), $payload('276.00', uniqid('pos-')))->assertCreated();

    $sale = Sale::firstOrFail();
    expect((string) $sale->total)->toBe('276.00')
        ->and((string) $sale->items()->first()->tax_amount)->toBe('36.00');
});

test('inclusive VAT stays inside the shelf price and is reported separately', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    [$deps] = posTaxedDeps($company, ['tax_inclusive' => true]);

    $quote = posQuote($this, $admin, $deps);
    expect($quote['totals']['grand_total'])->toBe('240.00')
        ->and($quote['totals']['total_tax'])->toBe('31.30');
});

test('exclusive VAT rounds to the nearest cent instead of truncating', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    [$deps] = posTaxedDeps($company, ['rate' => '5.0000'], ['price' => '33.33']);

    // 3 × 33.33 = 99.99 gross, 5% exclusive → 4.9995 tax, rounds to 5.00.
    $response = $this->actingAs($admin)->postJson(route('pos.quote'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '3']],
    ]);

    $response->assertOk();
    expect($response->json('data.totals.total_tax'))->toBe('5.00')
        ->and($response->json('data.totals.grand_total'))->toBe('104.99');
});

test('manual line tax replaces the product tax for a user who can change prices', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    [$deps] = posTaxedDeps($company, ['rate' => '15.0000'], ['price' => '100.00']);

    $quote = posQuote($this, $admin, $deps, ['items' => [['product_id' => $deps['product']->id, 'quantity' => '1', 'tax_rate' => '5']]]);

    expect($quote['totals']['total_tax'])->toBe('5.00');
});

test('manual line tax requires change-price permission unless it matches the product rate', function () {
    $company = Company::factory()->create();
    $deps = posDeps($company, ['price' => '100.00']);
    $tax = Tax::factory()->create(['company_id' => $company->id, 'rate' => '15.0000', 'type' => 'percentage', 'is_compound' => false, 'is_active' => true]);
    $deps['product']->update(['tax_id' => $tax->id, 'tax_inclusive' => false]);

    $cashier = User::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier-'.uniqid()]);
    $cashier->roles()->attach($role, ['company_id' => $company->id]);
    $perm = Permission::query()->firstOrCreate(
        ['slug' => 'pos.create'],
        ['name' => 'Complete POS Sales', 'group' => 'pos']
    );
    DB::table('role_permissions')->insert(['role_id' => $role->id, 'permission_id' => $perm->id]);

    $payload = [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1', 'tax_rate' => '5']],
    ];

    $this->actingAs($cashier)->postJson(route('pos.quote'), $payload)->assertStatus(422);

    $payload['items'][0]['tax_rate'] = '15';
    $this->actingAs($cashier)->postJson(route('pos.quote'), $payload)
        ->assertOk()
        ->assertJsonPath('data.totals.total_tax', '15.00');
});

test('compound taxes stack on (net + prior tax) and fixed taxes scale by qty', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $t1 = Tax::factory()->create(['company_id' => $company->id, 'rate' => '10.0000', 'type' => 'percentage', 'is_compound' => false, 'is_active' => true]);
    $t2 = Tax::factory()->create(['company_id' => $company->id, 'rate' => '5.0000', 'type' => 'percentage', 'is_compound' => true, 'is_active' => true]);
    $deps['product']->update(['tax_id' => $t1->id, 'tax_inclusive' => false]);
    $deps['product']->taxes()->sync([$t1->id, $t2->id]);

    // 1 × 120: t1 = 12.00, t2 = 5% of 132 = 6.60 → 18.60.
    $quote = posQuote($this, $admin, $deps, ['items' => [['product_id' => $deps['product']->id, 'quantity' => '1']]]);
    expect($quote['totals']['total_tax'])->toBe('18.60');

    $fixed = Tax::factory()->create(['company_id' => $company->id, 'rate' => '2.0000', 'type' => 'fixed', 'is_active' => true]);
    $deps['product']->update(['tax_id' => $fixed->id]);
    $deps['product']->taxes()->sync([$fixed->id]);

    // 2 × 120 with ৳2/unit fixed → 4.00 (percentages detached).
    $quote = posQuote($this, $admin, $deps);
    expect($quote['totals']['total_tax'])->toBe('4.00');
});

test('order discount reduces the taxable base with consistent line sums', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    [$deps] = posTaxedDeps($company, ['rate' => '10.0000']);

    // 2 × 120 = 240, 10% order → net 216, tax 21.60, total 237.60.
    $quote = posQuote($this, $admin, $deps, ['order_discount' => '10', 'order_discount_type' => 'percent']);
    expect($quote['totals']['subtotal'])->toBe('240.00')
        ->and($quote['totals']['total_discount'])->toBe('24.00')
        ->and($quote['totals']['total_tax'])->toBe('21.60')
        ->and($quote['totals']['grand_total'])->toBe('237.60');

    $line = $quote['lines'][0];
    expect($line['line_tax'])->toBe('21.60')
        ->and($line['line_total'])->toBe('237.60');
});

test('fixed item discount honors max percent via effective rate', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company, ['max_discount_percent' => '10.00']);

    // A non-admin cashier with discount rights (but no unlimited override).
    $cashier = User::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier-'.uniqid()]);
    $cashier->roles()->attach($role, ['company_id' => $company->id]);
    foreach (['pos.create', 'pos.discount'] as $slug) {
        $perm = Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'pos']);
        DB::table('role_permissions')->insert(['role_id' => $role->id, 'permission_id' => $perm->id]);
    }

    $payload = fn (string $value, string $key) => [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1', 'discount_type' => 'fixed', 'discount_value' => $value]],
        'payments' => [['method' => 'cash', 'amount' => '120.00']],
        'idempotency_key' => $key,
    ];

    // ৳30 on ৳120 = 25% effective → exceeds 10% cap.
    $this->actingAs($cashier)->postJson(route('pos.checkout'), $payload('30', uniqid('pos-')))->assertStatus(422);
    expect(Sale::count())->toBe(0);

    // ৳10 on ৳120 = 8.33% → within cap: 120 − 10 = 110 payable.
    $this->actingAs($cashier)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1', 'discount_type' => 'fixed', 'discount_value' => '10']],
        'payments' => [['method' => 'cash', 'amount' => '110.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    expect((string) Sale::firstOrFail()->total_discount)->toBe('10.00');
});

test('customer group discount auto-applies without cashier discount permission', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $group = CustomerGroup::query()->create([
        'company_id' => $company->id,
        'name' => 'Staff 5%',
        'discount_percent' => '5.00',
        'is_active' => true,
    ]);
    $customer = posCustomer($company, $deps['branch']);
    $customer->update(['group_id' => $group->id]);

    // Cashier with pos.create only: manual discounts rejected…
    $cashier = User::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier-'.uniqid()]);
    $cashier->roles()->attach($role, ['company_id' => $company->id]);
    $perm = Permission::query()->firstOrCreate(['slug' => 'pos.create'], ['name' => 'Complete POS Sales', 'group' => 'pos']);
    DB::table('role_permissions')->insert(['role_id' => $role->id, 'permission_id' => $perm->id]);

    $this->actingAs($cashier)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1', 'discount_type' => 'percent', 'discount_value' => '5']],
        'payments' => [['method' => 'cash', 'amount' => '114.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertStatus(422);

    // …but the 5% group policy applies automatically: 120 − 6 = 114.
    $quote = posQuote($this, $cashier, $deps, [
        'customer_id' => $customer->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
    ]);
    expect($quote['totals']['total_discount'])->toBe('6.00')
        ->and($quote['totals']['grand_total'])->toBe('114.00')
        ->and($quote['group_discount_percent'])->toBe('5.00');

    $this->actingAs($cashier)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '114.00']],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    $item = Sale::firstOrFail()->items()->first();
    expect($item->discount_type)->toBe('group')
        ->and((string) $item->discount)->toBe('6.00');
});

test('quote totals exactly match the completed sale', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    [$deps] = posTaxedDeps($company);

    $items = [['product_id' => $deps['product']->id, 'quantity' => '2', 'discount_type' => 'percent', 'discount_value' => '5']];
    $quote = posQuote($this, $admin, $deps, [
        'items' => $items,
        'order_discount' => '10',
        'order_discount_type' => 'fixed',
    ]);

    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => $items,
        'order_discount' => '10',
        'order_discount_type' => 'fixed',
        'payments' => [['method' => 'cash', 'amount' => $quote['totals']['grand_total']]],
        'idempotency_key' => uniqid('pos-'),
    ])->assertCreated();

    $sale = Sale::firstOrFail();
    expect((string) $sale->subtotal)->toBe($quote['totals']['subtotal'])
        ->and((string) $sale->total_discount)->toBe($quote['totals']['total_discount'])
        ->and((string) $sale->total_tax)->toBe($quote['totals']['total_tax'])
        ->and((string) $sale->total)->toBe($quote['totals']['grand_total']);
});

test('holding a discounted cart requires discount permission', function () {
    $company = Company::factory()->create();
    $deps = posDeps($company);

    $cashier = User::factory()->create(['company_id' => $company->id, 'branch_id' => $deps['branch']->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier-'.uniqid()]);
    $cashier->roles()->attach($role, ['company_id' => $company->id]);
    foreach (['pos.create', 'pos.hold_sale'] as $slug) {
        $perm = Permission::query()->firstOrCreate(['slug' => $slug], ['name' => $slug, 'group' => 'pos']);
        DB::table('role_permissions')->insert(['role_id' => $role->id, 'permission_id' => $perm->id]);
    }

    $this->actingAs($cashier)->postJson(route('pos.hold'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'order_discount' => '10',
        'order_discount_type' => 'fixed',
    ])->assertStatus(422);

    expect(Sale::where('status', 'hold')->count())->toBe(0);
});

test('zero-total carts cannot be held', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $this->actingAs($admin)->postJson(route('pos.hold'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1', 'discount_type' => 'percent', 'discount_value' => '100']],
    ])->assertStatus(422);

    expect(Sale::where('status', 'hold')->count())->toBe(0);
});

test('resume exposes discounts and customer; checkout consumes the hold atomically', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);
    $customer = posCustomer($company, $deps['branch']);

    $hold = $this->actingAs($admin)->postJson(route('pos.hold'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2', 'discount_type' => 'fixed', 'discount_value' => '20']],
        'order_discount' => '10',
        'order_discount_type' => 'fixed',
    ])->assertCreated()->json('data.id');

    // Resume payload carries everything the till needs to rebuild the cart
    // (the order share is folded into the line discount at hold time).
    $resume = $this->actingAs($admin)->getJson(route('pos.held.resume', $hold))->assertOk()->json('data');
    expect($resume['customer']['id'])->toBe($customer->id)
        ->and((string) $resume['items'][0]['discount'])->toBe('30.00')
        ->and((string) $resume['total_discount'])->toBe('30.00');

    // Stock untouched while held.
    expect((string) StockLevel::first()->quantity)->toBe('100.000');

    // Checkout with hold_id completes the sale AND retires the hold.
    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'customer_id' => $customer->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '2', 'discount_type' => 'fixed', 'discount_value' => '20']],
        'order_discount' => '10',
        'order_discount_type' => 'fixed',
        'payments' => [['method' => 'cash', 'amount' => '210.00']],
        'idempotency_key' => uniqid('pos-'),
        'hold_id' => $hold,
    ])->assertCreated();

    expect(Sale::where('status', 'completed')->count())->toBe(1)
        ->and(Sale::whereKey($hold)->first()->status)->toBe('cancelled')
        ->and(Sale::whereKey($hold)->first()->items()->count())->toBe(0)
        ->and((string) StockLevel::first()->quantity)->toBe('98.000');

    // Reusing the consumed hold fails without creating another sale.
    $this->actingAs($admin)->postJson(route('pos.checkout'), [
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
        'payments' => [['method' => 'cash', 'amount' => '120.00']],
        'idempotency_key' => uniqid('pos-'),
        'hold_id' => $hold,
    ])->assertStatus(422);

    expect(Sale::where('status', 'completed')->count())->toBe(1);
});

test('foreign or missing holds are rejected at checkout', function () {
    $company = Company::factory()->create();
    $admin = posAdmin($company);
    $deps = posDeps($company);

    $otherCompany = Company::factory()->create();
    $otherAdmin = posAdmin($otherCompany);
    $otherDeps = posDeps($otherCompany);
    $foreignHold = $this->actingAs($otherAdmin)->postJson(route('pos.hold'), [
        'branch_id' => $otherDeps['branch']->id,
        'warehouse_id' => $otherDeps['warehouse']->id,
        'items' => [['product_id' => $otherDeps['product']->id, 'quantity' => '1']],
    ])->assertCreated()->json('data.id');

    foreach ([$foreignHold, 999999] as $badHold) {
        $this->actingAs($admin)->postJson(route('pos.checkout'), [
            'branch_id' => $deps['branch']->id,
            'warehouse_id' => $deps['warehouse']->id,
            'items' => [['product_id' => $deps['product']->id, 'quantity' => '1']],
            'payments' => [['method' => 'cash', 'amount' => '120.00']],
            'idempotency_key' => uniqid('pos-'),
            'hold_id' => $badHold,
        ])->assertStatus(422);
    }

    expect(Sale::where('company_id', $company->id)->where('status', 'completed')->count())->toBe(0);
});
