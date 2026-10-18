<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class SaleItem extends Model
{
    use HasFactory;

    public const UPDATED_AT = null;

    protected $fillable = [
        'company_id',
        'sale_id',
        'product_id',
        'variant_id',
        'unit_id',
        'batch_id',
        'quantity',
        'weight',
        'tare_weight',
        'unit_price',
        'original_unit_price',
        'cost_price',
        'discount',
        'discount_type',
        'discount_id',
        'tax_rate',
        'tax_amount',
        'line_total',
        'promotion_id',
        'is_returned',
        'returned_quantity',
        'void_reason',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:3',
            'weight' => 'decimal:3',
            'tare_weight' => 'decimal:3',
            'unit_price' => 'decimal:2',
            'original_unit_price' => 'decimal:2',
            'cost_price' => 'decimal:2',
            'discount' => 'decimal:2',
            'tax_rate' => 'decimal:4',
            'tax_amount' => 'decimal:2',
            'line_total' => 'decimal:2',
            'is_returned' => 'boolean',
            'returned_quantity' => 'decimal:3',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function variant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'variant_id');
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    public function batch(): BelongsTo
    {
        return $this->belongsTo(Batch::class);
    }

    /**
     * Campaign discount (discounts module) or the discount a coupon redeemed.
     *
     * Named `appliedDiscount` because the `discount` DECIMAL column already
     * shadows a relation of the same name on this model.
     */
    public function appliedDiscount(): BelongsTo
    {
        return $this->belongsTo(Discount::class, 'discount_id');
    }

    public function promotion(): BelongsTo
    {
        return $this->belongsTo(Promotion::class);
    }

    public function returnItems(): HasMany
    {
        return $this->hasMany(SalesReturnItem::class, 'sale_item_id');
    }
}
