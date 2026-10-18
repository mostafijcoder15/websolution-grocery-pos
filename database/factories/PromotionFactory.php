<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Promotion;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Promotion> */
class PromotionFactory extends Factory
{
    protected $model = Promotion::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'branch_id' => null,
            'name' => ucfirst(fake()->unique()->words(fake()->numberBetween(1, 3), true)),
            'description' => fake()->sentence(),
            'type' => 'percentage',
            'value' => fake()->randomFloat(2, 1, 90),
            'buy_quantity' => null,
            'get_quantity' => null,
            'get_discount_percent' => null,
            'min_quantity' => null,
            'min_amount' => null,
            'start_date' => now()->toDateString(),
            'end_date' => now()->addDays(30)->toDateString(),
            'stackable' => false,
            'priority' => 0,
            'max_uses_total' => null,
            'max_uses_per_customer' => null,
            'current_uses' => 0,
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }

    public function bxgy(): static
    {
        return $this->state([
            'type' => 'bxgy',
            'value' => 0,
            'buy_quantity' => fake()->numberBetween(1, 5),
            'get_quantity' => fake()->numberBetween(1, 3),
        ]);
    }

    public function fixed(): static
    {
        return $this->state([
            'type' => 'fixed',
            'value' => fake()->randomFloat(2, 1, 100),
        ]);
    }
}
