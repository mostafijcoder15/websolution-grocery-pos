<?php

namespace Database\Factories;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Purchase;
use App\Models\Supplier;
use App\Models\Warehouse;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<Purchase> */
class PurchaseFactory extends Factory
{
    protected $model = Purchase::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        return [
            'company_id' => Company::factory(),
            'branch_id' => Branch::factory(),
            'warehouse_id' => Warehouse::factory(),
            'supplier_id' => Supplier::factory(),
            'purchase_no' => 'PIN-'.strtoupper(fake()->unique()->bothify('####-??')),
            'purchase_date' => today()->toDateString(),
            'subtotal' => 0,
            'discount' => 0,
            'tax' => 0,
            'shipping_cost' => 0,
            'other_charges' => 0,
            'total' => 0,
            'paid_amount' => 0,
            'due_amount' => 0,
        ];
    }
}
