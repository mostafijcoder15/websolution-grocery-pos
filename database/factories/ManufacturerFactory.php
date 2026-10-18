<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Manufacturer;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Manufacturer> */
class ManufacturerFactory extends Factory
{
    protected $model = Manufacturer::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'name' => ucfirst(fake()->unique()->words(fake()->numberBetween(1, 3), true)),
            'contact_person' => fake()->optional()->name(),
            'phone' => fake()->optional()->phoneNumber(),
            'email' => fake()->optional()->safeEmail(),
            'city' => fake()->optional()->city(),
            'country' => fake()->optional()->country(),
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }
}
