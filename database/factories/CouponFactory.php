<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Coupon;
use App\Models\Discount;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Coupon> */
class CouponFactory extends Factory
{
    protected $model = Coupon::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'code' => strtoupper(fake()->unique()->bothify('PROMO-####????')),
            'discount_id' => Discount::factory(),
            'is_used' => false,
            'used_on' => null,
            'used_by_customer_id' => null,
        ];
    }

    public function used(): static
    {
        return $this->state([
            'is_used' => true,
            'used_on' => now(),
        ]);
    }
}
