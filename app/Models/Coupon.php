<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Coupon extends Model
{
    use HasFactory;

    /** The coupons table only carries created_at. */
    public const UPDATED_AT = null;

    protected $fillable = [
        'code',
        'discount_id',
        'company_id',
        'is_used',
        'used_on',
        'used_by_customer_id',
        'used_sale_id',
    ];

    protected function casts(): array
    {
        return [
            'is_used' => 'boolean',
            'used_on' => 'datetime',
        ];
    }

    public function discount(): BelongsTo
    {
        return $this->belongsTo(Discount::class);
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function usedByCustomer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'used_by_customer_id');
    }

    /** The sale that consumed this coupon, when it has been redeemed. */
    public function usedSale(): BelongsTo
    {
        return $this->belongsTo(Sale::class, 'used_sale_id');
    }
}
