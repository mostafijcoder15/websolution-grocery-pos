<?php

use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\ProductVariant;
use App\Models\Role;
use App\Models\StockIn;
use App\Models\Tax;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\ProductService;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

function productAdmin(Company $company): User
{
    $user = User::factory()->create(['company_id' => $company->id]);
    $role = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin']);
    $user->roles()->attach($role, ['company_id' => $company->id]);

    return $user;
}

function productDeps(Company $company): array
{
    return [
        'category' => Category::factory()->create(['company_id' => $company->id]),
        'unit' => Unit::factory()->create(['company_id' => $company->id]),
        'tax' => Tax::factory()->create(['company_id' => $company->id]),
    ];
}

test('company administrators can create a product with pricing, taxes and food attributes', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $extraTax = Tax::factory()->fixed()->create(['company_id' => $company->id]);

    $this->actingAs($admin)->post(route('products.store'), [
        'name' => '  Miniket Rice  5kg ',
        'sku' => 'RICE-5KG',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'tax_id' => $deps['tax']->id,
        'tax_ids' => [$deps['tax']->id, $extraTax->id],
        'cost_price' => '300.0000',
        'price' => '450.5000',
        'wholesale_price' => '420.0000',
        'discount_price' => '430.0000',
        'max_discount_percent' => '10',
        'min_stock' => '5',
        'reorder_level' => '10',
        'track_batch' => true,
        'has_expiry' => true,
        'shelf_life_days' => 180,
        'is_weighable' => false,
        'organic_certified' => true,
        'halal_certified' => true,
        'contains_allergens' => ['gluten'],
        'nutrition_info' => ['Energy' => '350 kcal'],
        'is_active' => true,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $product = Product::first();
    expect($product->company_id)->toBe($company->id)
        ->and($product->name)->toBe('Miniket Rice 5kg')
        ->and($product->slug)->toBe('miniket-rice-5kg')
        ->and($product->tax_id)->toBe($deps['tax']->id)
        ->and($product->track_batch)->toBeFalse()
        ->and($product->has_expiry)->toBeFalse()
        ->and($product->shelf_life_days)->toBeNull()
        ->and($product->is_weighable)->toBeFalse();
    expect($product->taxes()->pluck('taxes.id')->sort()->values()->all())
        ->toBe(collect([$deps['tax']->id, $extraTax->id])->sort()->values()->all());

    $this->actingAs($admin)->get(route('products.show', $product))
        ->assertOk()
        ->assertInertia(fn ($page) => $page
            ->component('products/show')
            ->where('product.code', 'IT020001')
            ->where('product.name', 'Miniket Rice 5kg')
            ->where('product.sku', 'RICE-5KG')
            ->where('product.category.name', $deps['category']->name)
            ->where('product.unit.name', $deps['unit']->name)
            ->where('product.tax.name', $deps['tax']->name));
});

test('json product create returns the new product for inline purchase use', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);

    $this->actingAs($admin)->postJson(route('products.store'), [
        'name' => 'Quick Rice',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'cost_price' => '250.00',
    ])->assertCreated()
        ->assertJsonPath('product.name', 'Quick Rice')
        ->assertJsonPath('product.code', 'IT020001')
        ->assertJsonPath('product.unit_id', $deps['unit']->id);

    expect(Product::where('code', 'IT020001')->where('company_id', $company->id)->exists())->toBeTrue();
});

test('product create saves discount type and MRP and records opening stock in the warehouse', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'is_active' => true]);

    $this->actingAs($admin)->post(route('products.store'), [
        'name' => 'Opening Rice',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'cost_price' => '100.00',
        'price' => '120.00',
        'discount_type' => 'percentage',
        'discount_price' => '108.00',
        'mrp' => '150.00',
        'warehouse_id' => $warehouse->id,
        'opening_stock' => '5',
    ])->assertRedirect();

    $product = Product::where('name', 'Opening Rice')->firstOrFail();

    expect($product->discount_type)->toBe('percentage')
        ->and((float) $product->mrp)->toBe(150.0);
    expect(StockIn::where('warehouse_id', $warehouse->id)->where('source_type', 'opening')->where('status', 'posted')->exists())->toBeTrue();
});

test('product validation rejects bad input, discount abuse and foreign relations', function () {
    $company = Company::factory()->create();
    $deps = productDeps($company);
    $foreignCategory = Category::factory()->create();

    $this->actingAs(productAdmin($company))->post(route('products.store'), [
        'name' => 'x',
        'slug' => str_repeat('a', 300),
        'category_id' => $foreignCategory->id,
        'unit_id' => $deps['unit']->id,
        'price' => '100',
        'discount_price' => '100',
    ])->assertSessionHasErrors(['name', 'slug', 'category_id', 'discount_price']);
});

test('product codes are generated per company and ignore a submitted code', function () {
    $company = Company::factory()->create();
    $other = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $otherDeps = productDeps($other);

    $this->actingAs($admin)->post(route('products.store'), [
        'name' => 'First Product',
        'code' => 'CUSTOM-1',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
    ])->assertRedirect()->assertSessionHasNoErrors();

    $this->actingAs($admin)->post(route('products.store'), [
        'name' => 'Second Product',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
    ])->assertRedirect();

    $this->actingAs(productAdmin($other))->post(route('products.store'), [
        'name' => 'Other Company Product',
        'category_id' => $otherDeps['category']->id,
        'unit_id' => $otherDeps['unit']->id,
    ])->assertRedirect();

    expect(Product::where('company_id', $company->id)->orderBy('id')->pluck('code')->all())->toBe(['IT020001', 'IT020002'])
        ->and(Product::where('company_id', $other->id)->value('code'))->toBe('IT020001');

    $this->actingAs($admin)->get(route('products.create'))
        ->assertInertia(fn ($page) => $page->where('nextCode', 'IT020003'));
});

test('next product code continues after the highest existing code of the company', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);

    Product::factory()->create(['company_id' => $company->id, 'code' => 'PRD-001', 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);
    Product::factory()->create(['company_id' => $company->id, 'code' => 'IT020009', 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);
    Product::factory()->create(['code' => 'IT020050']);

    $this->actingAs($admin)->post(route('products.store'), [
        'name' => 'Next Product',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
    ])->assertRedirect();

    expect(Product::where('company_id', $company->id)->where('name', 'Next Product')->value('code'))->toBe('IT020010');
});

test('product listing is company scoped and supports search and filters', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $brand = Brand::factory()->create(['company_id' => $company->id]);

    Product::factory()->create(['company_id' => $company->id, 'name' => 'Miniket Rice', 'code' => 'RICE-1', 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id, 'brand_id' => $brand->id]);
    Product::factory()->create(['company_id' => $company->id, 'name' => 'Sugar', 'code' => 'SUG-1', 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id, 'is_active' => false]);
    Product::factory()->create(['name' => 'Foreign Rice', 'code' => 'RICE-9']);

    $this->actingAs($admin)->get(route('products.index', ['search' => 'Rice']))
        ->assertInertia(fn ($page) => $page->where('products.total', 1)->where('summary.total', 2));
    $this->actingAs($admin)->get(route('products.index', ['status' => 'inactive']))
        ->assertInertia(fn ($page) => $page->where('products.total', 1));
    $this->actingAs($admin)->get(route('products.index', ['brand' => $brand->id]))
        ->assertInertia(fn ($page) => $page->where('products.total', 1));
});

test('products with sales history cannot be archived, others archive and restore', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $branch = Branch::factory()->create(['company_id' => $company->id]);
    $warehouse = Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id]);

    $sold = Product::factory()->create(['company_id' => $company->id, 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);
    $registerId = DB::table('cash_registers')->insertGetId([
        'company_id' => $company->id, 'branch_id' => $branch->id,
        'name' => 'Main', 'code' => 'REG-1',
    ]);
    $sessionId = DB::table('cash_register_sessions')->insertGetId([
        'company_id' => $company->id, 'branch_id' => $branch->id,
        'register_id' => $registerId, 'opened_by' => $admin->id, 'status' => 'open',
    ]);
    $saleId = DB::table('sales')->insertGetId([
        'company_id' => $company->id, 'branch_id' => $branch->id, 'warehouse_id' => $warehouse->id,
        'register_session_id' => $sessionId, 'cashier_id' => $admin->id,
        'sale_no' => 'S-1', 'sale_date' => now()->toDateString(),
    ]);
    DB::table('sale_items')->insert([
        'company_id' => $company->id, 'sale_id' => $saleId, 'product_id' => $sold->id,
        'unit_id' => $deps['unit']->id, 'quantity' => 1,
    ]);

    $this->actingAs($admin)->delete(route('products.destroy', $sold))
        ->assertSessionHasErrors('product');
    expect($sold->fresh()->trashed())->toBeFalse();

    $archivable = Product::factory()->create(['company_id' => $company->id, 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);
    $this->actingAs($admin)->delete(route('products.destroy', $archivable))
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($archivable->fresh()->trashed())->toBeTrue();

    $this->actingAs($admin)->get(route('products.index', ['trashed' => 'archived']))
        ->assertInertia(fn ($page) => $page->where('products.total', 1)->where('summary.archived', 1));

    $this->actingAs($admin)->patch(route('products.restore', $archivable->id))
        ->assertRedirect()->assertSessionHasNoErrors();
    expect($archivable->fresh()->trashed())->toBeFalse();
});

test('codes of archived products are never handed out again', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $payload = ['category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id];

    $this->actingAs($admin)->post(route('products.store'), ['name' => 'Rice A'] + $payload);
    $this->actingAs($admin)->post(route('products.store'), ['name' => 'Rice B'] + $payload);

    $latest = Product::where('company_id', $company->id)->where('code', 'IT020002')->firstOrFail();
    $this->actingAs($admin)->delete(route('products.destroy', $latest))->assertSessionHasNoErrors();

    $this->actingAs($admin)->post(route('products.store'), ['name' => 'Rice C'] + $payload);

    expect(Product::withTrashed()->where('company_id', $company->id)->orderBy('id')->pluck('code')->all())
        ->toBe(['IT020001', 'IT020002', 'IT020003']);
});

test('restoring a product whose sku was reused is rejected', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);

    $product = Product::factory()->create(['company_id' => $company->id, 'sku' => 'SKU-REUSE', 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);
    $this->actingAs($admin)->delete(route('products.destroy', $product))->assertSessionHasNoErrors();

    // Trashed SKUs are reusable by active products (uq_products_company_sku_active).
    $this->actingAs($admin)->post(route('products.store'), [
        'name' => 'SKU Reuse Product',
        'code' => 'PRD-SKU-2',
        'sku' => 'SKU-REUSE',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
    ])->assertRedirect()->assertSessionHasNoErrors();

    // Restoring the archived row would violate the unique index, so it is blocked.
    $this->actingAs($admin)->patch(route('products.restore', $product->id))->assertSessionHasErrors('product');
    expect($product->fresh()->trashed())->toBeTrue();
});

test('company users cannot access another company product', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $product = Product::factory()->create();

    $this->actingAs($admin)->get(route('products.show', $product))->assertForbidden();
    $this->actingAs($admin)->patch(route('products.update', $product), ['name' => 'Hijack'])->assertForbidden();
    $this->actingAs($admin)->delete(route('products.destroy', $product))->assertForbidden();
});

test('company administrators can update a product and its taxes', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $extraTax = Tax::factory()->create(['company_id' => $company->id]);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);

    $this->actingAs($admin)->patch(route('products.update', $product), [
        'name' => 'Updated Name',
        'code' => $product->code,
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'price' => '500',
        'tax_id' => $extraTax->id,
        'tax_ids' => [$extraTax->id, $extraTax->id],
    ])->assertRedirect()->assertSessionHasNoErrors();

    $product->refresh();
    expect($product->name)->toBe('Updated Name')
        ->and($product->tax_id)->toBe($extraTax->id);
    // Duplicates are deduped and the primary tax is always in the pivot.
    expect($product->taxes()->pluck('taxes.id')->all())->toBe([$extraTax->id]);

    // Removing all taxes clears the pivot when no primary is set.
    $this->actingAs($admin)->patch(route('products.update', $product), [
        'name' => 'Updated Name',
        'code' => $product->code,
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'tax_id' => null,
        'tax_ids' => [],
    ])->assertSessionHasNoErrors();
    expect($product->refresh()->taxes()->count())->toBe(0);
});

test('wholesale price above selling price is rejected', function () {
    $company = Company::factory()->create();
    $deps = productDeps($company);

    $this->actingAs(productAdmin($company))->post(route('products.store'), [
        'name' => 'Bad Wholesale',
        'code' => 'PRD-W',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'price' => '100',
        'wholesale_price' => '120',
    ])->assertSessionHasErrors(['wholesale_price']);
});

test('cross-company taxes are rejected', function () {
    $company = Company::factory()->create();
    $deps = productDeps($company);
    $foreignTax = Tax::factory()->create();

    $this->actingAs(productAdmin($company))->post(route('products.store'), [
        'name' => 'Foreign Tax Product',
        'code' => 'PRD-FT',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'tax_id' => $foreignTax->id,
        'tax_ids' => [$foreignTax->id],
    ])->assertSessionHasErrors(['tax_id', 'tax_ids.0']);
});

test('variants enforce per-product suffix uniqueness and build full SKUs', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $product = Product::factory()->create(['company_id' => $company->id, 'sku' => 'MILK-001', 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);

    $this->actingAs($admin)->post(route('products.variants.store', $product), [
        'name' => '1 Litre', 'sku_suffix' => '1L', 'selling_price' => '120',
    ])->assertRedirect()->assertSessionHasNoErrors();

    $variant = ProductVariant::first();
    expect($variant->product_id)->toBe($product->id);

    // Same suffix on the same product → rejected.
    $this->actingAs($admin)->post(route('products.variants.store', $product), [
        'name' => 'Duplicate', 'sku_suffix' => '1L',
    ])->assertSessionHasErrors(['sku_suffix']);

    // Same suffix on another product → allowed.
    $other = Product::factory()->create(['company_id' => $company->id, 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);
    $this->actingAs($admin)->post(route('products.variants.store', $other), [
        'name' => 'Other', 'sku_suffix' => '1L',
    ])->assertSessionHasNoErrors();

    // Full SKU follows the product convention.
    $service = app(ProductService::class);
    expect($service->variantSku($product->refresh(), $variant))->toBe('MILK-001-1L');
});

test('barcodes enforce global active uniqueness and single primary', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);
    $other = Product::factory()->create(['company_id' => $company->id, 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id]);

    $this->actingAs($admin)->post(route('products.barcodes.store', $product), [
        'code' => '890100000001', 'type' => 'primary',
    ])->assertRedirect()->assertSessionHasNoErrors();

    // Same active code on another product → rejected with a friendly error.
    $this->actingAs($admin)->post(route('products.barcodes.store', $other), [
        'code' => '890100000001', 'type' => 'supplier',
    ])->assertSessionHasErrors(['code']);

    // Second barcode marked primary replaces the first.
    $this->actingAs($admin)->post(route('products.barcodes.store', $product), [
        'code' => '890100000002', 'type' => 'supplier', 'is_primary' => true,
    ])->assertSessionHasNoErrors();
    expect($product->barcodes()->where('is_primary', true)->pluck('code')->all())->toBe(['890100000002']);

    // Deleting the primary promotes the oldest remaining active sibling.
    $primary = $product->barcodes()->where('code', '890100000002')->first();
    $this->actingAs($admin)->delete(route('products.barcodes.destroy', [$product, $primary]))->assertSessionHasNoErrors();
    expect($product->barcodes()->where('is_primary', true)->pluck('code')->all())->toBe(['890100000001']);
    expect(ProductBarcode::where('code', '890100000002')->exists())->toBeFalse();
});

test('product images and gallery upload, validate and remove cleanly', function () {
    Storage::fake('public');
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);

    $this->actingAs($admin)->post(route('products.store'), [
        'name' => 'Imaged Product',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'image' => UploadedFile::fake()->image('main.jpg'),
        'gallery' => [UploadedFile::fake()->image('g1.jpg'), UploadedFile::fake()->image('g2.jpg')],
    ])->assertRedirect()->assertSessionHasNoErrors();

    $product = Product::where('name', 'Imaged Product')->first();
    expect($product->image)->not->toBeNull();
    Storage::disk('public')->assertExists($product->image);
    expect($product->gallery)->toHaveCount(2);

    // Invalid image rejected.
    $this->actingAs($admin)->patch(route('products.update', $product), [
        'name' => 'Imaged Product',
        'code' => 'PRD-IMG',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'image' => UploadedFile::fake()->create('evil.txt', 10, 'text/plain'),
    ])->assertSessionHasErrors(['image']);

    // Remove primary image and one gallery item.
    $removedGallery = [$product->gallery[0]];
    $this->actingAs($admin)->patch(route('products.update', $product), [
        'name' => 'Imaged Product',
        'code' => 'PRD-IMG',
        'category_id' => $deps['category']->id,
        'unit_id' => $deps['unit']->id,
        'remove_image' => true,
        'remove_gallery' => $removedGallery,
    ])->assertSessionHasNoErrors();

    $product->refresh();
    expect($product->image)->toBeNull();
    expect($product->gallery)->toHaveCount(1);
    Storage::disk('public')->assertMissing($removedGallery[0]);
});

test('restore never changes the is_active state', function () {
    $company = Company::factory()->create();
    $admin = productAdmin($company);
    $deps = productDeps($company);
    $product = Product::factory()->create(['company_id' => $company->id, 'category_id' => $deps['category']->id, 'unit_id' => $deps['unit']->id, 'is_active' => false]);

    $this->actingAs($admin)->delete(route('products.destroy', $product))->assertSessionHasNoErrors();
    $this->actingAs($admin)->patch(route('products.restore', $product->id))->assertSessionHasNoErrors();

    expect($product->fresh()->trashed())->toBeFalse()
        ->and($product->fresh()->is_active)->toBeFalse();
});
