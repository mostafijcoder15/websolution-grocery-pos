<?php

namespace Database\Factories;

use App\Models\Product;
use App\Models\ProductPrice;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<ProductPrice> */
class ProductPriceFactory extends Factory
{
    protected $model = ProductPrice::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'product_id' => Product::factory(),
            'price_type' => 'retail',
            'branch_id' => null,
            'effective_from' => today()->toDateString(),
            'effective_to' => null,
            'price' => fake()->randomFloat(4, 1, 500),
            'status' => 'approved',
        ];
    }

    public function pending(): static
    {
        return $this->state(fn (): array => ['status' => 'pending_approval', 'approved_by' => null, 'approved_at' => null]);
    }

    public function wholesale(): static
    {
        return $this->state(fn (): array => ['price_type' => 'wholesale']);
    }
}
