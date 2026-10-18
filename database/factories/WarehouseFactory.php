<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Warehouse;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Warehouse> */
class WarehouseFactory extends Factory
{
    protected $model = Warehouse::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return ['company_id' => Company::factory(), 'name' => fake()->company().' Warehouse', 'code' => strtoupper(fake()->unique()->bothify('WH-####')), 'type' => 'store', 'temperature_zone' => 'ambient', 'is_default' => false, 'is_active' => true];
    }

    public function default(): static
    {
        return $this->state(['is_default' => true]);
    }
}
