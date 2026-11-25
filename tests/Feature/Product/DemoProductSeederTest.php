<?php

use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\StockLevel;
use App\Models\Tax;
use App\Models\Unit;
use App\Models\User;
use Database\Seeders\DemoProductSeeder;

function demoCatalogCompany(): Company
{
    $company = Company::factory()->create(['name' => 'Fresh Mart Grocery']);
    Branch::factory()->main()->create(['company_id' => $company->id]);
    Branch::factory()->create(['company_id' => $company->id]);
    User::factory()->create(['company_id' => $company->id]);

    return $company;
}

function isValidEan13(string $code): bool
{
    if (preg_match('/^\d{13}$/', $code) !== 1) {
        return false;
    }

    $sum = 0;

    foreach (str_split(substr($code, 0, 12)) as $index => $digit) {
        $sum += $index % 2 === 0 ? (int) $digit : (int) $digit * 3;
    }

    return (10 - ($sum % 10)) % 10 === (int) $code[12];
}

test('demo product seeder seeds a grocery catalogue for Fresh Mart Grocery', function () {
    $company = demoCatalogCompany();

    $this->seed(DemoProductSeeder::class);

    expect(Unit::query()->where('company_id', $company->id)->count())->toBe(9)
        ->and(Category::query()->where('company_id', $company->id)->count())->toBe(10)
        ->and(Brand::query()->where('company_id', $company->id)->count())->toBe(11)
        ->and(Tax::query()->where('company_id', $company->id)->count())->toBe(3)
        ->and(Product::query()->where('company_id', $company->id)->count())->toBe(42);

    $product = Product::query()
        ->where('company_id', $company->id)
        ->where('code', 'FM-FV-001')
        ->firstOrFail();

    expect($product->name)->toBe('Fresh Banana (Sagor)')
        ->and($product->slug)->toBe('fresh-banana-sagor')
        ->and($product->is_weighable)->toBeTrue()
        ->and($product->has_expiry)->toBeTrue()
        ->and((float) $product->price)->toBe(60.0)
        ->and($product->taxes()->count())->toBe(1);

    $barcode = ProductBarcode::query()->where('product_id', $product->id)->sole();

    expect(isValidEan13($barcode->code))->toBeTrue()
        ->and($barcode->is_primary)->toBeTrue();

    expect(StockLevel::query()->where('product_id', $product->id)->count())->toBe(2)
        ->and((float) StockLevel::query()->where('product_id', $product->id)->sum('quantity'))->toBe(196.0);
});

test('demo product seeder is idempotent and keeps existing stock', function () {
    $company = demoCatalogCompany();

    $this->seed(DemoProductSeeder::class);

    $product = Product::query()->where('company_id', $company->id)->where('code', 'FM-DE-001')->firstOrFail();
    $stockLevel = StockLevel::query()->where('product_id', $product->id)->orderBy('id')->firstOrFail();
    $stockLevel->update(['quantity' => 999]);

    $this->seed(DemoProductSeeder::class);

    expect(Product::query()->where('company_id', $company->id)->count())->toBe(42)
        ->and(ProductBarcode::query()->whereIn('product_id', Product::query()->where('company_id', $company->id)->select('id'))->count())->toBe(42)
        ->and(StockLevel::query()->where('product_id', $product->id)->count())->toBe(2)
        ->and((float) StockLevel::query()->whereKey($stockLevel->id)->value('quantity'))->toBe(999.0);
});
