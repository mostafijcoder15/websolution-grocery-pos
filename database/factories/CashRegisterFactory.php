<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\Company;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<CashRegister> */
class CashRegisterFactory extends Factory
{
    protected $model = CashRegister::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'branch_id' => Branch::factory(),
            'name' => 'Counter '.fake()->numberBetween(1, 9),
            'code' => strtoupper(fake()->unique()->bothify('R##')),
            'location' => fake()->optional()->word(),
            'assigned_user_id' => null,
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }
}
