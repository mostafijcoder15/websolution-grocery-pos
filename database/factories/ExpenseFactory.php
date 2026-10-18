<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Expense> */
class ExpenseFactory extends Factory
{
    protected $model = Expense::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'branch_id' => Branch::factory(),
            'category_id' => ExpenseCategory::factory(),
            'payment_method' => fake()->randomElement(Expense::PAYMENT_METHODS),
            'amount' => fake()->randomFloat(2, 10, 50000),
            'expense_date' => fake()->dateTimeThisMonth()->format('Y-m-d'),
            'reference' => fake()->optional()->bothify('INV-####'),
            'receipt_image' => null,
            'recurring' => false,
            'register_session_id' => null,
            'status' => Expense::STATUS_DRAFT,
            'note' => fake()->optional()->sentence(),
            'created_by' => User::factory(),
        ];
    }

    public function approved(): static
    {
        return $this->state(['status' => Expense::STATUS_APPROVED]);
    }

    public function pending(): static
    {
        return $this->state(['status' => Expense::STATUS_PENDING]);
    }

    public function rejected(): static
    {
        return $this->state(['status' => Expense::STATUS_REJECTED]);
    }

    public function recurring(): static
    {
        return $this->state(['recurring' => true]);
    }
}
