<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\User;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<CashRegisterSession> */
class CashRegisterSessionFactory extends Factory
{
    protected $model = CashRegisterSession::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'branch_id' => Branch::factory(),
            'register_id' => CashRegister::factory(),
            'opened_by' => User::factory(),
            'opened_at' => now(),
            'opening_cash' => fake()->randomFloat(2, 0, 50000),
            'status' => 'open',
        ];
    }

    public function closed(): static
    {
        return $this->state(fn (): array => [
            'status' => 'closed',
            'closed_at' => now(),
            'expected_cash' => '0.00',
            'actual_cash' => '0.00',
            'closing_cash' => '0.00',
            'difference' => '0.00',
        ]);
    }
}
