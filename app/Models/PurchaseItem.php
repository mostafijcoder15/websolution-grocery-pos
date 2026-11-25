<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class PurchaseItem extends Model
{
    use HasFactory;

    public const UPDATED_AT = null;

    protected $fillable = [
        'company_id',
        'purchase_id',
        'product_id',
        'variant_id',
        'unit_id',
        'batch_id',
        'quantity',
        'received_quantity',
        'unit_cost',
        'discount',
        'tax_rate',
        'tax_amount',
        'line_total',
        'expiry_date',
        'manufacturing_date',
    ];

    protected function casts(): array
    {
        return [
            'quantity' => 'decimal:3',
            'received_quantity' => 'decimal:3',
            'unit_cost' => 'decimal:2',
            'discount' => 'decimal:2',
            'tax_rate' => 'decimal:4',
            'tax_amount' => 'decimal:2',
            'line_total' => 'decimal:2',
            'expiry_date' => 'date',
            'manufacturing_date' => 'date',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function purchase(): BelongsTo
    {
        return $this->belongsTo(Purchase::class);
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

    public function returnItems(): HasMany
    {
        return $this->hasMany(PurchaseReturnItem::class, 'purchase_item_id');
    }

    /**
     * Return lines that still consume the received quantity. Cancelling a
     * return puts the goods back on the shelf, so those rows must stop
     * counting towards "already returned".
     */
    public function activeReturnItems(): HasMany
    {
        return $this->returnItems()
            ->whereHas('purchaseReturn', fn ($query) => $query->where('status', '!=', 'cancelled'));
    }
}
