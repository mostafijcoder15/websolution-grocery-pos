<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StoreCreditTransaction extends Model
{
    use HasFactory;

    public const UPDATED_AT = null;

    public const TYPE_ISSUE = 'issue';

    public const TYPE_CREDIT_ADDED = 'credit_added';

    public const TYPE_RETURN_CREDIT = 'return_credit';

    public const TYPE_ADJUSTMENT = 'adjustment';

    public const TYPE_REDEEM = 'redeem';

    public const TYPE_CREDIT_USED = 'credit_used';

    public const TYPE_REVERSAL = 'reversal';

    public const TYPE_EXPIRE = 'expire';

    public const TYPE_EXPIRY = 'expiry';

    /** @return array<int, string> */
    public static function types(): array
    {
        return [
            self::TYPE_ISSUE,
            self::TYPE_CREDIT_ADDED,
            self::TYPE_RETURN_CREDIT,
            self::TYPE_ADJUSTMENT,
            self::TYPE_REDEEM,
            self::TYPE_CREDIT_USED,
            self::TYPE_REVERSAL,
            self::TYPE_EXPIRE,
            self::TYPE_EXPIRY,
        ];
    }

    protected $fillable = [
        'company_id',
        'branch_id',
        'store_credit_id',
        'customer_id',
        'sale_id',
        'return_id',
        'type',
        'amount',
        'balance_before',
        'balance_after',
        'reference_number',
        'notes',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'amount' => 'decimal:2',
            'balance_before' => 'decimal:2',
            'balance_after' => 'decimal:2',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function branch(): BelongsTo
    {
        return $this->belongsTo(Branch::class);
    }

    public function storeCredit(): BelongsTo
    {
        return $this->belongsTo(StoreCredit::class);
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function salesReturn(): BelongsTo
    {
        return $this->belongsTo(SalesReturn::class, 'return_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @param  Builder<StoreCreditTransaction>  $query */
    public function scopeForCompany(Builder $query, ?int $companyId): Builder
    {
        if ($companyId === null) {
            return $query;
        }

        return $query->where($this->getTable().'.company_id', $companyId);
    }
}
