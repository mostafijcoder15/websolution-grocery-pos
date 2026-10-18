<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Product;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<SupplierProduct> */
class SupplierProductFactory extends Factory
{
    protected $model = SupplierProduct::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'supplier_id' => Supplier::factory(),
            'product_id' => Product::factory(),
            'unit_cost' => fake()->randomFloat(4, 1, 500),
            'is_preferred' => false,
        ];
    }
}
