<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class GiftCardTransaction extends Model
{
    use HasFactory;

    public const UPDATED_AT = null;

    public const TYPE_ISSUE = 'issue';

    public const TYPE_TOPUP = 'topup';

    public const TYPE_RECHARGE = 'recharge';

    public const TYPE_REDEEM = 'redeem';

    public const TYPE_REDEMPTION = 'redemption';

    public const TYPE_REFUND = 'refund';

    public const TYPE_ADJUSTMENT = 'adjustment';

    public const TYPE_EXPIRY = 'expiry';

    public const TYPE_EXPIRY_ADJUSTMENT = 'expiry_adjustment';

    /** @return array<int, string> */
    public static function types(): array
    {
        return [
            self::TYPE_ISSUE,
            self::TYPE_TOPUP,
            self::TYPE_RECHARGE,
            self::TYPE_REDEEM,
            self::TYPE_REDEMPTION,
            self::TYPE_REFUND,
            self::TYPE_ADJUSTMENT,
            self::TYPE_EXPIRY,
            self::TYPE_EXPIRY_ADJUSTMENT,
        ];
    }

    protected $fillable = [
        'company_id',
        'branch_id',
        'gift_card_id',
        'sale_id',
        'type',
        'amount',
        'balance_before',
        'balance_after',
        'reference_note',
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

    public function giftCard(): BelongsTo
    {
        return $this->belongsTo(GiftCard::class);
    }

    public function sale(): BelongsTo
    {
        return $this->belongsTo(Sale::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /** @param  Builder<GiftCardTransaction>  $query */
    public function scopeForCompany(Builder $query, ?int $companyId): Builder
    {
        if ($companyId === null) {
            return $query;
        }

        return $query->where($this->getTable().'.company_id', $companyId);
    }
}
