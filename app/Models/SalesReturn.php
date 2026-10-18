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
        'subtotal',
        'tax',
        'total',
        'refund_amount',
        'due_reduction',
        'refunded_amount',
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
            'tax' => 'decimal:2',
            'total' => 'decimal:2',
            'refund_amount' => 'decimal:2',
            'due_reduction' => 'decimal:2',
            'refunded_amount' => 'decimal:2',
            'is_full' => 'boolean',
        ];
    }

    /**
     * Money still held as shop credit: refund minus the due share minus
     * what has already been paid out. Never stored, always derived.
     */
    public function creditAmount(): string
    {
        return bcsub(bcsub((string) ($this->refund_amount ?? 0), (string) ($this->due_reduction ?? 0), 2), (string) ($this->refunded_amount ?? 0), 2);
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
