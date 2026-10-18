<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Unit;
use App\Models\UnitConversion;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<UnitConversion> */
class UnitConversionFactory extends Factory
{
    protected $model = UnitConversion::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $company = Company::factory()->create();
        $from = Unit::factory()->discrete()->create(['company_id' => $company->id]);
        $to = Unit::factory()->discrete()->create(['company_id' => $company->id]);

        return [
            'company_id' => $company->id,
            'product_id' => null,
            'from_unit_id' => $from->id,
            'to_unit_id' => $to->id,
            'factor' => fake()->randomFloat(4, 1, 1000),
        ];
    }
}
