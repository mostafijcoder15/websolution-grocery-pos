<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Permission;
use App\Models\Product;
use App\Models\Quotation;
use App\Models\Role;
use App\Models\StockLevel;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\QuotationService;

function quoteAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function quoteStaff(Company $company, Branch $branch, array $slugs): User
{
    $user = User::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'staff-'.uniqid()]);

    $ids = collect($slugs)->map(fn (string $slug) => Permission::query()->firstOrCreate(
        ['slug' => $slug],
        ['name' => $slug, 'group' => 'sales']
    )->id)->all();

    $role->permissions()->syncWithoutDetaching($ids);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user->refresh();
}

function quoteDeps(Company $company): array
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

function quoteCustomer(Company $company, Branch $branch): Customer
{
    return Customer::query()->create([
        'company_id' => $company->id,
        'branch_id' => $branch->id,
        'name' => 'Quote Customer '.uniqid(),
        'phone' => '019'.str_pad((string) random_int(10000000, 99999999), 8, '0'),
        'current_balance' => '0',
        'credit_limit' => '50000',
        'is_active' => true,
    ]);
}

function makeQuote(User $admin, array $deps, array $overrides = []): Quotation
{
    return app(QuotationService::class)->create($admin, array_merge([
        'branch_id' => $deps['branch']->id,
        'items' => [[
            'product_id' => $deps['product']->id,
            'quantity' => '3',
            'unit_price' => '100.00',
        ]],
    ], $overrides));
}

test('rejected status follows controlled transitions', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);
    $quote = makeQuote($admin, $deps);

    app(QuotationService::class)->transition($admin, $quote, 'sent');
    app(QuotationService::class)->transition($admin, $quote->refresh(), 'rejected');

    expect($quote->refresh()->status)->toBe('rejected');

    expect(fn () => app(QuotationService::class)->transition($admin, $quote->refresh(), 'accepted'))
        ->toThrow(Exception::class);
});

test('duplicate creates a fresh draft without history', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);
    $customer = quoteCustomer($company, $deps['branch']);

    $quote = makeQuote($admin, $deps, [
        'customer_id' => $customer->id,
        'note' => 'Original note',
        'terms' => 'Pay in 7 days',
        'other_charges' => '50.00',
    ]);
    app(QuotationService::class)->transition($admin, $quote, 'sent');

    $copy = app(QuotationService::class)->duplicate($admin, $quote->refresh());

    expect($copy->quote_no)->not->toBe($quote->quote_no)
        ->and($copy->status)->toBe('draft')
        ->and($copy->customer_id)->toBe($customer->id)
        ->and($copy->note)->toBe('Original note')
        ->and($copy->terms)->toBe('Pay in 7 days')
        ->and((string) $copy->other_charges)->toBe('50.00')
        ->and($copy->converted_sale_id)->toBeNull()
        ->and($copy->items()->count())->toBe(1);
});

test('expired quotation can be renewed', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);

    $quote = makeQuote($admin, $deps, [
        'quote_date' => today()->subDays(10)->toDateString(),
        'valid_until' => today()->subDay()->toDateString(),
    ]);
    app(QuotationService::class)->transition($admin, $quote, 'sent');

    $this->actingAs($admin)->get(route('quotations.index'))->assertOk();

    expect($quote->refresh()->status)->toBe('expired');

    app(QuotationService::class)->renew($admin, $quote->refresh(), today()->addWeek()->toDateString());

    expect($quote->refresh()->status)->toBe('sent')
        ->and($quote->refresh()->valid_until->toDateString())->toBe(today()->addWeek()->toDateString());
});

test('converted quotations are locked for editing', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);

    $quote = makeQuote($admin, $deps);

    app(QuotationService::class)->convert($admin, $quote, [
        'warehouse_id' => $deps['warehouse']->id,
        'payments' => [['method' => 'cash', 'amount' => '300.00']],
    ]);

    expect(fn () => app(QuotationService::class)->update($admin, $quote->refresh(), ['note' => 'late edit']))
        ->toThrow(Exception::class);

    expect(fn () => app(QuotationService::class)->convert($admin, $quote->refresh(), [
        'payments' => [['method' => 'cash', 'amount' => '300.00']],
    ]))->toThrow(Exception::class);
});

test('snapshots preserve history after product rename', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);

    $quote = makeQuote($admin, $deps);
    $item = $quote->items()->firstOrFail();

    expect($item->product_name)->toBe($deps['product']->name);

    $deps['product']->update(['name' => 'Renamed Product', 'sku' => 'NEW-SKU']);

    expect($item->refresh()->product_name)->not->toBe('Renamed Product');
});

test('discounts require discount permission', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);

    $staff = quoteStaff($company, $deps['branch'], ['sales.quotation', 'pos.view', 'pos.create']);

    expect(fn () => app(QuotationService::class)->create($staff, [
        'branch_id' => $deps['branch']->id,
        'items' => [[
            'product_id' => $deps['product']->id,
            'quantity' => '2',
            'unit_price' => '100.00',
            'discount' => '10.00',
        ]],
    ]))->toThrow(Exception::class);

    $quote = app(QuotationService::class)->create($admin, [
        'branch_id' => $deps['branch']->id,
        'items' => [[
            'product_id' => $deps['product']->id,
            'quantity' => '2',
            'unit_price' => '100.00',
            'discount' => '10',
            'discount_type' => 'percent',
        ]],
    ]);

    // 10% of 200 = 20 discount, total 180.
    expect((string) $quote->discount)->toBe('20.00')
        ->and((string) $quote->total)->toBe('180.00');
});

test('other charges join the grand total', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);

    $quote = makeQuote($admin, $deps, ['other_charges' => '25.50']);

    expect((string) $quote->total)->toBe('325.50');
});

test('conversion uses the quotation warehouse and links both ways', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);
    $customer = quoteCustomer($company, $deps['branch']);

    $quote = makeQuote($admin, $deps, [
        'customer_id' => $customer->id,
        'warehouse_id' => $deps['warehouse']->id,
    ]);

    $sale = app(QuotationService::class)->convert($admin, $quote, [
        'payments' => [['method' => 'cash', 'amount' => '300.00']],
    ]);

    expect((int) $sale->warehouse_id)->toBe((int) $deps['warehouse']->id)
        ->and($quote->refresh()->converted_sale_id)->toBe($sale->id);

    $this->actingAs($admin)->get(route('sales.show', $sale))
        ->assertOk()
        ->assertInertia(fn ($page) => $page->where('sourceQuotation.quote_no', $quote->quote_no));
});

test('pos lines preload the cart without touching stock', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);
    $customer = quoteCustomer($company, $deps['branch']);

    $quote = makeQuote($admin, $deps, ['customer_id' => $customer->id]);

    $payload = app(QuotationService::class)->posLines($admin, $quote);

    expect($payload['lines'])->toHaveCount(1)
        ->and($payload['customer']['id'])->toBe($customer->id)
        ->and($payload['lines'][0]['quantity'])->toBe('3.000')
        ->and((string) StockLevel::first()->quantity)->toBe('100.000');
});

test('quotation report and print pages render', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);
    makeQuote($admin, $deps);

    $this->actingAs($admin)->get(route('quotations.report'))->assertOk();
    $this->actingAs($admin)->get(route('quotations.edit', Quotation::firstOrFail()))->assertOk();
    $this->actingAs($admin)->get(route('quotations.print', Quotation::firstOrFail()))->assertOk();
});

test('mark-expired command expires past-due quotations', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);

    $quote = makeQuote($admin, $deps, [
        'quote_date' => today()->subDays(10)->toDateString(),
        'valid_until' => today()->subDay()->toDateString(),
    ]);
    app(QuotationService::class)->transition($admin, $quote, 'sent');

    $this->artisan('quotations:mark-expired')->assertSuccessful();

    expect($quote->refresh()->status)->toBe('expired');
});

test('customer page shows quotation history', function () {
    $company = Company::factory()->create();
    $admin = quoteAdmin($company);
    $deps = quoteDeps($company);
    $customer = quoteCustomer($company, $deps['branch']);

    makeQuote($admin, $deps, ['customer_id' => $customer->id]);

    $this->actingAs($admin)->get(route('customers.show', $customer))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('customers/show')
            ->has('quotations', 1));
});

test('cross-company quotation access is blocked', function () {
    $companyA = Company::factory()->create();
    $companyB = Company::factory()->create();
    $adminB = quoteAdmin($companyB);
    $deps = quoteDeps($companyA);
    $quote = makeQuote(quoteAdmin($companyA), $deps);

    expect($adminB->can('view', $quote))->toBeFalse();

    $this->actingAs($adminB)->get(route('quotations.show', $quote))->assertForbidden();
    $this->actingAs($adminB)->get(route('quotations.pos-lines', $quote))->assertForbidden();
});
