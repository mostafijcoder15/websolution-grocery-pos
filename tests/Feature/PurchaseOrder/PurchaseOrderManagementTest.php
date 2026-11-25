<?php

use App\Mail\PurchaseOrderSentMail;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use Illuminate\Support\Facades\Mail;

function poAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function poDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);

    return [
        'branch' => Branch::factory()->create(['company_id' => $company->id]),
        'supplier' => Supplier::factory()->create(['company_id' => $company->id]),
        'product' => Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id, 'cost_price' => 300]),
        'other' => Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id, 'cost_price' => 100]),
    ];
}

function poPayload(array $deps, array $overrides = []): array
{
    return array_merge([
        'branch_id' => $deps['branch']->id,
        'supplier_id' => $deps['supplier']->id,
        'order_date' => today()->toDateString(),
        'items' => [
            ['product_id' => $deps['product']->id, 'quantity' => '10', 'unit_cost' => '350.25'],
            ['product_id' => $deps['other']->id, 'quantity' => '5'],
        ],
    ], $overrides);
}

test('company administrators can create a purchase order with computed totals', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps, [
        'discount' => '100',
        'tax' => '50',
    ]))->assertRedirect()->assertSessionHasNoErrors();

    $order = PurchaseOrder::first();
    expect($order->company_id)->toBe($company->id)
        ->and($order->status)->toBe('draft')
        ->and($order->po_no)->toStartWith('PO-')
        ->and($order->subtotal)->toBe('4002.50') // 10*350.25 + 5*100 (cost_price fallback)
        ->and($order->total)->toBe('3952.50');
    expect($order->items()->count())->toBe(2);

    $this->actingAs($admin)->get(route('purchase-orders.show', $order))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-orders/show')
            ->where('order.po_no', $order->po_no)
            ->where('order.subtotal', '4002.50')
            ->where('order.total', '3952.50')
            ->has('order.items', 2)
            ->has('order.discount')
            ->has('order.tax'));
});

test('purchase order validation rejects bad input and foreign relations', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);
    $foreignProduct = Product::factory()->create();

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps, [
        'branch_id' => Branch::factory()->create()->id,
        'expected_date' => today()->subDay()->toDateString(),
        'items' => [],
    ]))->assertSessionHasErrors(['branch_id', 'expected_date', 'items']);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps, [
        'items' => [
            ['product_id' => $foreignProduct->id, 'quantity' => '1'],
            ['product_id' => $deps['product']->id, 'quantity' => '0'],
        ],
    ]))->assertSessionHasErrors(['items.0.product_id', 'items.1.quantity']);

    // Duplicate products are rejected.
    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps, [
        'items' => [
            ['product_id' => $deps['product']->id, 'quantity' => '1'],
            ['product_id' => $deps['product']->id, 'quantity' => '2'],
        ],
    ]))->assertSessionHasErrors(['items.1.product_id']);

    // Excessive discount is rejected.
    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps, [
        'discount' => '999999',
    ]))->assertSessionHasErrors(['discount']);
});

test('po numbers are unique per branch and auto-generated', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps, ['po_no' => 'PO-CUSTOM-1']))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps, ['po_no' => 'PO-CUSTOM-1']))->assertSessionHasErrors();

    // Same PO number in another branch is allowed.
    $otherBranch = Branch::factory()->create(['company_id' => $company->id]);
    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps, [
        'branch_id' => $otherBranch->id,
        'po_no' => 'PO-CUSTOM-1',
    ]))->assertSessionHasNoErrors();

    // Auto-generated numbers differ within the same branch.
    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $autos = PurchaseOrder::where('company_id', $company->id)
        ->where('branch_id', $deps['branch']->id)
        ->where('po_no', '<>', 'PO-CUSTOM-1')
        ->pluck('po_no');
    expect($autos->unique()->count())->toBe(2);
});

test('next po number preview returns a readonly suggestion per branch', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);

    $response = $this->actingAs($admin)->getJson(route('purchase-orders.next-number', ['branch_id' => $deps['branch']->id]));
    $response->assertOk()->assertJsonStructure(['po_no']);
    expect($response->json('po_no'))->toStartWith('PO-');

    $this->actingAs($admin)->getJson(route('purchase-orders.next-number', ['branch_id' => 999999]))->assertNotFound();
});

test('the new purchase order page exposes the branch choices for the form', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);

    $branch = Branch::factory()->create(['company_id' => $company->id, 'name' => 'Only Branch']);

    $this->actingAs($admin)->get(route('purchase-orders.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-orders/create')
            ->where('branchOptions', fn ($options) => collect($options)->count() === 1
                && collect($options)->first()['id'] === $branch->id
                && collect($options)->first()['name'] === 'Only Branch'
                && collect($options)->first()['is_main'] === false)
        );

    Branch::factory()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->get(route('purchase-orders.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-orders/create')
            ->where('branchOptions', fn ($options) => collect($options)->count() === 2)
        );
});

test('the new purchase order page lists the main branch first and flags it', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);

    $regular = Branch::factory()->create(['company_id' => $company->id, 'name' => 'Uptown Branch']);
    $main = Branch::factory()->main()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->get(route('purchase-orders.create'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-orders/create')
            ->where('branchOptions', fn ($options) => collect($options)->pluck('id')->all() === [$main->id, $regular->id]
                && collect($options)->first()['is_main'] === true)
        );
});

test('status flows draft to sent to confirmed to cancel with guards', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $order = PurchaseOrder::first();

    // Confirm before send is blocked.
    $this->actingAs($admin)->patch(route('purchase-orders.confirm', $order))->assertStatus(422);
    expect($order->refresh()->status)->toBe('draft');

    $this->actingAs($admin)->patch(route('purchase-orders.send', $order))->assertSessionHasNoErrors();
    expect($order->refresh()->status)->toBe('sent');

    // Sent orders cannot be edited or deleted.
    $this->actingAs($admin)->patch(route('purchase-orders.update', $order), ['note' => 'x'])->assertStatus(422);
    $this->actingAs($admin)->delete(route('purchase-orders.destroy', $order))->assertStatus(422);

    $this->actingAs($admin)->patch(route('purchase-orders.confirm', $order))->assertSessionHasNoErrors();
    $order->refresh();
    expect($order->status)->toBe('confirmed')->and($order->approved_by)->toBe($admin->id);

    // Double confirm is blocked.
    $this->actingAs($admin)->patch(route('purchase-orders.confirm', $order))->assertStatus(422);

    $this->actingAs($admin)->patch(route('purchase-orders.cancel', $order), ['note' => 'Supplier out of stock'])->assertSessionHasNoErrors();
    expect($order->refresh()->status)->toBe('cancelled');

    // Cancelled orders are terminal.
    $this->actingAs($admin)->patch(route('purchase-orders.send', $order))->assertStatus(422);
    $this->actingAs($admin)->patch(route('purchase-orders.cancel', $order))->assertStatus(422);
});

test('sending a purchase order emails the supplier when an address exists', function () {
    Mail::fake();

    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);
    $deps['supplier']->update(['email' => 'orders@supplier.test']);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $order = PurchaseOrder::first();

    $this->actingAs($admin)->patch(route('purchase-orders.send', $order))->assertSessionHasNoErrors();

    expect($order->refresh()->status)->toBe('sent');

    Mail::assertSent(PurchaseOrderSentMail::class, fn (PurchaseOrderSentMail $mail) => $mail->hasTo('orders@supplier.test')
        && $mail->order->is($order)
        && str_contains($mail->render(), $order->po_no));
});

test('sending a purchase order without a supplier email only changes the status', function () {
    Mail::fake();

    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);
    $deps['supplier']->update(['email' => null]);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $order = PurchaseOrder::first();

    $this->actingAs($admin)->patch(route('purchase-orders.send', $order))->assertSessionHasNoErrors();

    expect($order->refresh()->status)->toBe('sent');
    Mail::assertNothingSent();
});

test('draft orders can be edited and deleted', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $order = PurchaseOrder::first();

    $this->actingAs($admin)->patch(route('purchase-orders.update', $order), [
        'note' => 'Updated note',
        'items' => [['product_id' => $deps['product']->id, 'quantity' => '20', 'unit_cost' => '300']],
    ])->assertSessionHasNoErrors();

    $order->refresh();
    expect($order->note)->toBe('Updated note')
        ->and($order->items()->count())->toBe(1)
        ->and($order->subtotal)->toBe('6000.00');

    $this->actingAs($admin)->delete(route('purchase-orders.destroy', $order))->assertRedirect()->assertSessionHasNoErrors();
    expect($order->fresh()->trashed())->toBeTrue();
});

test('purchase order listing is company scoped and supports filters', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps, ['supplier_id' => Supplier::factory()->create(['company_id' => $company->id, 'name' => 'Dry Goods Co.'])->id]))->assertSessionHasNoErrors();
    PurchaseOrder::factory()->create(); // foreign company

    $first = PurchaseOrder::where('company_id', $company->id)->first();
    $this->actingAs($admin)->patch(route('purchase-orders.send', $first))->assertSessionHasNoErrors();

    $this->actingAs($admin)->get(route('purchase-orders.index', ['search' => substr($first->po_no, 0, 8)]))
        ->assertInertia(fn ($page) => $page->where('summary.total', 2));
    $this->actingAs($admin)->get(route('purchase-orders.index', ['status' => 'sent']))
        ->assertInertia(fn ($page) => $page->where('orders.total', 1));
    $this->actingAs($admin)->get(route('purchase-orders.index', ['supplier' => $deps['supplier']->id]))
        ->assertInertia(fn ($page) => $page->where('orders.total', 1));
});

test('purchase order register can be downloaded as a printable pdf', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();

    $first = PurchaseOrder::query()->oldest('id')->firstOrFail();
    $this->actingAs($admin)->patch(route('purchase-orders.send', $first))->assertSessionHasNoErrors();
    PurchaseOrder::factory()->create(); // foreign company

    $this->actingAs($admin)->get(route('purchase-orders.export'))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-orders/export')
            ->has('orders', 2)
            ->where('summary.total', 2)
            ->where('summary.totalValue', '8005.00')
            ->where('summary.truncated', false)
            ->where('filters.search', ''));

    // The file is built from the same filters as the list on screen.
    $this->actingAs($admin)->get(route('purchase-orders.export', ['status' => 'sent']))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-orders/export')
            ->has('orders', 1)
            ->where('orders.0.po_no', $first->po_no)
            ->where('summary.total', 1)
            ->where('filters.status', 'sent'));
});

test('company users cannot access another company order', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $order = PurchaseOrder::factory()->create();

    $this->actingAs($admin)->get(route('purchase-orders.show', $order))->assertForbidden();
    $this->actingAs($admin)->get(route('purchase-orders.print', $order))->assertForbidden();
    $this->actingAs($admin)->patch(route('purchase-orders.update', $order), ['note' => 'Hijack'])->assertForbidden();
    $this->actingAs($admin)->patch(route('purchase-orders.send', $order))->assertForbidden();
    $this->actingAs($admin)->delete(route('purchase-orders.destroy', $order))->assertForbidden();
});

test('users without purchase order permission are blocked', function () {
    $company = Company::factory()->create();
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'cashier']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    $this->actingAs($user)->get(route('purchase-orders.index'))->assertForbidden();
    $this->actingAs($user)->get(route('purchase-orders.export'))->assertForbidden();
    $this->actingAs($user)->post(route('purchase-orders.store'), ['branch_id' => 1])->assertForbidden();
});

test('the print page renders the purchase order document with signature details', function () {
    $company = Company::factory()->create(['name' => 'Acme Supply Co.']);
    $admin = poAdmin($company);
    $deps = poDeps($company);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $order = PurchaseOrder::first();

    $this->actingAs($admin)->get(route('purchase-orders.print', $order))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('purchase-orders/print')
            ->where('order.po_no', $order->po_no)
            ->where('order.company.name', 'Acme Supply Co.')
            ->where('order.creator.name', $admin->name)
            ->has('order.supplier')
            ->has('order.branch')
            ->has('order.items', 2)
            ->where('order.total', '4002.50'));
});

test('order export downloads a csv', function () {
    $company = Company::factory()->create();
    $admin = poAdmin($company);
    $deps = poDeps($company);

    $this->actingAs($admin)->post(route('purchase-orders.store'), poPayload($deps))->assertSessionHasNoErrors();
    $order = PurchaseOrder::first();

    $response = $this->actingAs($admin)->get(route('purchase-orders.download', $order));
    $response->assertOk()->assertHeader('content-type', 'text/csv; charset=UTF-8');
    expect($response->streamedContent())->toContain($order->po_no);
});
