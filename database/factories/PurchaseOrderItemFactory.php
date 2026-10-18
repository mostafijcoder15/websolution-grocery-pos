<?php

namespace Database\Factories;

use App\Models\Company;
use App\Models\Product;
use App\Models\PurchaseOrder;
use App\Models\PurchaseOrderItem;
use Illuminate\Database\Eloquent\Factories\Factory;

/** @extends Factory<PurchaseOrderItem> */
class PurchaseOrderItemFactory extends Factory
{
    protected $model = PurchaseOrderItem::class;

    /** @return array<string, mixed> */
    public function definition(): array
    {
        $quantity = (string) fake()->randomFloat(3, 1, 50);
        $unitCost = (string) fake()->randomFloat(4, 1, 500);

        return [
            'company_id' => Company::factory(),
            'purchase_order_id' => PurchaseOrder::factory(),
            'product_id' => Product::factory(),
            'quantity' => $quantity,
            'received_quantity' => 0,
            'unit_cost' => $unitCost,
            'line_total' => bcmul($quantity, $unitCost, 2),
        ];
    }
}
