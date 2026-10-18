<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Discount;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Discount> */
class DiscountFactory extends Factory
{
    protected $model = Discount::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'name' => ucfirst(fake()->unique()->words(fake()->numberBetween(1, 3), true)),
            'description' => fake()->sentence(),
            'discount_type' => 'percentage',
            'discount_value' => fake()->randomFloat(2, 5, 40),
            'applicable_on' => 'all',
            'min_purchase_amount' => 0,
            'max_discount_amount' => null,
            'valid_from' => now()->toDateString(),
            'valid_until' => now()->addDays(30)->toDateString(),
            'usage_count' => 0,
            'max_usage_count' => null,
            'is_active' => true,
            'created_by' => null,
        ];
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }

    public function fixed(): static
    {
        return $this->state([
            'discount_type' => 'fixed_amount',
            'discount_value' => fake()->randomFloat(2, 50, 500),
        ]);
    }

    public function forProducts(): static
    {
        return $this->state(['applicable_on' => 'products']);
    }

    public function used(): static
    {
        return $this->state(['usage_count' => fake()->numberBetween(1, 20)]);
    }
}
