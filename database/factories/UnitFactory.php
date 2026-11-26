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
        $baseType = fake()->randomElement(Unit::BASE_TYPES);

        return [
            'company_id' => Company::factory(),
            'name' => fake()->unique()->words(fake()->numberBetween(1, 2), true),
            'short_code' => strtoupper(fake()->unique()->lexify('??')),
            'base_type' => $baseType,
            'decimal_places' => in_array($baseType, Unit::WHOLE_NUMBER_BASE_TYPES, true) ? 0 : fake()->numberBetween(0, 3),
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }

    public function quantity(): static
    {
        return $this->state(['base_type' => 'quantity', 'decimal_places' => 0]);
    }

    public function packaging(): static
    {
        return $this->state(['base_type' => 'packaging', 'decimal_places' => 0]);
    }

    public function weight(): static
    {
        return $this->state(['base_type' => 'weight', 'decimal_places' => 3]);
    }

    public function volume(): static
    {
        return $this->state(['base_type' => 'volume', 'decimal_places' => 3]);
    }

    public function length(): static
    {
        return $this->state(['base_type' => 'length', 'decimal_places' => 2]);
    }
}
