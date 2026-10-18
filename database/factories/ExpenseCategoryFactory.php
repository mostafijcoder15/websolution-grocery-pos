<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\ExpenseCategory;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<ExpenseCategory> */
class ExpenseCategoryFactory extends Factory
{
    protected $model = ExpenseCategory::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'branch_id' => null,
            'name' => ucfirst(fake()->unique()->words(fake()->numberBetween(1, 3), true)),
            'type' => fake()->randomElement(ExpenseCategory::TYPES),
            'is_active' => true,
        ];
    }

    public function fixed(): static
    {
        return $this->state(['type' => ExpenseCategory::TYPE_FIXED]);
    }

    public function operational(): static
    {
        return $this->state(['type' => ExpenseCategory::TYPE_OPERATIONAL]);
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }
}
