<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeCommission;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<EmployeeCommission> */
class EmployeeCommissionFactory extends Factory
{
    protected $model = EmployeeCommission::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $saleAmount = fake()->randomFloat(2, 100, 20000);
        $rate = fake()->randomFloat(2, 1, 10);

        return [
            'company_id' => Company::factory(),
            'branch_id' => Branch::factory(),
            'employee_id' => Employee::factory(),
            'sale_id' => null,
            'commission_type' => EmployeeCommission::TYPE_PERCENTAGE,
            'sale_amount' => $saleAmount,
            'commission_rate' => $rate,
            'commission_amount' => bcmul((string) $saleAmount, bcdiv((string) $rate, '100', 6), 2),
            'status' => EmployeeCommission::STATUS_PENDING,
            'period_start' => null,
            'period_end' => null,
            'approved_by' => null,
            'paid_at' => null,
        ];
    }

    public function fixed(): static
    {
        return $this->state(fn (): array => [
            'commission_type' => EmployeeCommission::TYPE_FIXED,
            'sale_amount' => 0,
            'commission_rate' => 0,
            'commission_amount' => fake()->randomFloat(2, 50, 2000),
        ]);
    }

    public function approved(): static
    {
        return $this->state(['status' => EmployeeCommission::STATUS_APPROVED]);
    }

    public function paid(): static
    {
        return $this->state([
            'status' => EmployeeCommission::STATUS_PAID,
            'paid_at' => now(),
        ]);
    }
}
