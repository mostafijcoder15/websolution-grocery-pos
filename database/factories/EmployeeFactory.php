<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Employee> */
class EmployeeFactory extends Factory
{
    protected $model = Employee::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'branch_id' => Branch::factory(),
            'user_id' => null,
            'employee_code' => strtoupper(fake()->unique()->bothify('EMP-####')),
            'designation' => fake()->jobTitle(),
            'department' => fake()->optional()->word(),
            'hire_date' => fake()->optional()->date(),
            'commission_rate' => fake()->randomFloat(2, 0, 10),
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }
}
