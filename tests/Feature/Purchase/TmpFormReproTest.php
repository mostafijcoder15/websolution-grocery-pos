<?php

use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\Role;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;

function purchaseAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function purchaseDeps(Company $company): array
{
    $category = Category::factory()->create(['company_id' => $company->id]);
    $unit = Unit::factory()->create(['company_id' => $company->id]);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $category->id, 'unit_id' => $unit->id, 'cost_price' => 300]);

    return [
        'branch' => $branch,
        'warehouse' => Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]),
        'supplier' => Supplier::factory()->create(['company_id' => $company->id]),
        'product' => $product,
        'unit' => $unit,
    ];
}

function purchasePayload(array $deps, array $overrides = []): array
{
    return array_merge([
        'branch_id' => $deps['branch']->id,
        'warehouse_id' => $deps['warehouse']->id,
        'supplier_id' => $deps['supplier']->id,
        'purchase_date' => today()->toDateString(),
        'items' => [
            ['product_id' => $deps['product']->id, 'unit_id' => $deps['unit']->id, 'quantity' => '10', 'unit_cost' => '350.25', 'tax_rate' => '5'],
        ],
    ], $overrides);
}

test('tmp repro form-shaped submit', function () {
    $company = Company::factory()->create();
    $admin = purchaseAdmin($company);
    $deps = purchaseDeps($company);

    $payload = [
        'branch_id' => (string) $deps['branch']->id,
        'warehouse_id' => (string) $deps['warehouse']->id,
        'supplier_id' => (string) $deps['supplier']->id,
        'purchase_no' => 'PIN-TMP-0001',
        'reference_no' => '',
        'purchase_date' => today()->toDateString(),
        'due_date' => '',
        'discount' => '',
        'tax' => '',
        'shipping_cost' => '',
        'other_charges' => '',
        'paid_amount' => '',
        'payment_method' => '',
        'note' => '',
        'items' => [
            ['product_id' => (string) $deps['product']->id, 'unit_id' => (string) $deps['unit']->id, 'quantity' => '2', 'unit_cost' => '100', 'discount' => '', 'tax_rate' => ''],
        ],
    ];

    $response = $this->actingAs($admin)->post(route('purchases.store'), $payload);
    dump($response->getSession()->get('errors')?->getBag('default')->toArray());
    expect(true)->toBeTrue();
});
