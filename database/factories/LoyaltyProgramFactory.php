<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\LoyaltyProgram;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<LoyaltyProgram> */
class LoyaltyProgramFactory extends Factory
{
    protected $model = LoyaltyProgram::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'name' => ucfirst(fake()->unique()->words(2, true)).' Loyalty',
            // 1 point per ৳10 spent, and 100 points worth ৳1.
            'points_per_currency' => '0.1000',
            'redemption_rate' => '100.0000',
            'is_active' => true,
        ];
    }

    public function inactive(): static
    {
        return $this->state(['is_active' => false]);
    }
}
