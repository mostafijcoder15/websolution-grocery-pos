<?php

namespace Database\Factories;

use App\Models\Warehouse;
use App\Models\WarehouseLocation;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<WarehouseLocation> */
class WarehouseLocationFactory extends Factory
{
    protected $model = WarehouseLocation::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $warehouse = Warehouse::factory()->create();

        return ['company_id' => $warehouse->company_id, 'warehouse_id' => $warehouse->id, 'location_code' => strtoupper(fake()->bothify('A-##')), 'is_active' => true];
    }
}
