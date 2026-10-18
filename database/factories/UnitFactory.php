<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Unit;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Unit> */
class UnitFactory extends Factory
{
    protected $model = Unit::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $baseType = fake()->randomElement(['discrete', 'weight', 'volume']);

        return [
            'company_id' => Company::factory(),
            'name' => fake()->unique()->words(fake()->numberBetween(1, 2), true),
            'short_code' => strtoupper(fake()->unique()->lexify('??')),
            'base_type' => $baseType,
            'decimal_places' => $baseType === 'discrete' ? 0 : fake()->numberBetween(0, 3),
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }

    public function discrete(): static
    {
        return $this->state(['base_type' => 'discrete', 'decimal_places' => 0]);
    }

    public function weight(): static
    {
        return $this->state(['base_type' => 'weight', 'decimal_places' => 3]);
    }
}
