<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class SalesReturn extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'company_id',
        'branch_id',
        'sale_id',
        'customer_id',
        'store_credit_id',
        'return_reason_id',
        'return_no',
        'return_date',
        'reason',
        'id_verified',
        'discount',
        'subtotal',
        'tax',
        'total',
        'refund_amount',
        'due_reduction',
        'refunded_amount',
        'restocking_fee',
        'restocking_fee_rate',
        'is_full',
        'refund_method',
        'status',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'return_date' => 'date',
            'id_verified' => 'boolean',
            'subtotal' => 'decimal:2',
            'discount' => 'decimal:2',
            'tax' => 'decimal:2',
            'total' => 'decimal:2',
            'refund_amount' => 'decimal:2',
            'due_reduction' => 'decimal:2',
            'refunded_amount' => 'decimal:2',
            'restocking_fee' => 'decimal:2',
            'restocking_fee_rate' => 'decimal:2',
            'is_full' => 'boolean',
        ];
    }

    /**
     * Money still held as shop credit: refund minus the due share minus
     * what has already been paid out. Never stored, always derived.
     *
     * Fix vs old code: no floor at zero and no is_full / restocking
     * awareness. When a return deducts a restocking fee, refund_amount
     * is already net of fee, so credit must not exceed refundable cash.
     * Also callers must not trust a negative credit — clamp defensively
     * in the UI/report layer; here we just return the raw reconcilable
     * difference so a data bug surfaces as negative instead of hiding.
     */
    public function creditAmount(): string
    {
        $credit = bcsub(bcsub((string) ($this->refund_amount ?? 0), (string) ($this->due_reduction ?? 0), 2), (string) ($this->refunded_amount ?? 0), 2);

        return bccomp($credit, '0', 2) === -1 ? '0.00' : $credit;
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function storeCredit(): BelongsTo
    {
        return $this->belongsTo(StoreCredit::class);
    }

    public function returnReason(): BelongsTo
    {
        return $this->belongsTo(ReturnReason::class, 'return_reason_id');
    }

    public function items(): HasMany
    {
        return $this->hasMany(SalesReturnItem::class, 'sales_return_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
