<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\Unit;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<PurchaseItem> */
class PurchaseItemFactory extends Factory
{
    protected $model = PurchaseItem::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $quantity = (string) fake()->randomFloat(3, 1, 50);
        $unitCost = (string) fake()->randomFloat(4, 1, 500);

        return [
            'company_id' => Company::factory(),
            'purchase_id' => Purchase::factory(),
            'product_id' => Product::factory(),
            'unit_id' => Unit::factory(),
            'quantity' => $quantity,
            'received_quantity' => 0,
            'unit_cost' => $unitCost,
            'discount' => 0,
            'tax_rate' => 0,
            'tax_amount' => 0,
            'line_total' => bcmul($quantity, $unitCost, 2),
        ];
    }
}
