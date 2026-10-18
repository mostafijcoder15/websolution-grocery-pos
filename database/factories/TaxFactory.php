<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Tax;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Tax> */
class TaxFactory extends Factory
{
    protected $model = Tax::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'name' => fake()->unique()->words(2, true),
            'code' => strtoupper(fake()->unique()->bothify('TAX-###')),
            'rate' => fake()->randomFloat(4, 0, 25),
            'type' => 'percentage',
            'is_compound' => false,
            'is_active' => true,
        ];
    }

    public function fixed(): static
    {
        return $this->state(['type' => 'fixed']);
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }
}
