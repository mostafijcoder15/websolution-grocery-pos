<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Purchase;
use App\Models\PurchaseReturn;
use App\Models\Supplier;
use App\Models\Warehouse;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<PurchaseReturn> */
class PurchaseReturnFactory extends Factory
{
    protected $model = PurchaseReturn::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'branch_id' => Branch::factory(),
            'warehouse_id' => Warehouse::factory(),
            'supplier_id' => Supplier::factory(),
            'purchase_id' => Purchase::factory(),
            'return_no' => 'PRT-'.strtoupper(fake()->unique()->bothify('####-??')),
            'return_date' => today()->toDateString(),
            'subtotal' => 0,
            'tax' => 0,
            'total' => 0,
            'refund_amount' => 0,
            'status' => 'completed',
        ];
    }
}
