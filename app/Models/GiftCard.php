<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class GiftCard extends Model
{
    use HasFactory;

    public const STATUS_ACTIVE = 'active';

    public const STATUS_INACTIVE = 'inactive';

    public const STATUS_USED = 'used';

    public const STATUS_REDEEMED = 'redeemed';

    public const STATUS_EXPIRED = 'expired';

    public const STATUS_BLOCKED = 'blocked';

    /** @return array<int, string> */
    public static function statuses(): array
    {
        return [
            self::STATUS_ACTIVE,
            self::STATUS_INACTIVE,
            self::STATUS_USED,
            self::STATUS_REDEEMED,
            self::STATUS_EXPIRED,
            self::STATUS_BLOCKED,
        ];
    }

    protected $fillable = [
        'company_id',
        'branch_id',
        'customer_id',
        'card_number',
        'gift_card_code',
        'pin_hash',
        'initial_value',
        'current_balance',
        'currency',
        'issued_to_customer_id',
        'issued_by_user_id',
        'status',
        'notes',
        'issued_at',
        'expires_at',
        'redeemed_at',
        'created_by',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'initial_value' => 'decimal:2',
            'current_balance' => 'decimal:2',
            'issued_at' => 'datetime',
            'expires_at' => 'datetime',
            'redeemed_at' => 'datetime',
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

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function issuedToCustomer(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'issued_to_customer_id');
    }

    public function issuedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'issued_by_user_id');
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(GiftCardTransaction::class);
    }

    /** @param  Builder<GiftCard>  $query */
    public function scopeForCompany(Builder $query, ?int $companyId): Builder
    {
        if ($companyId === null) {
            return $query;
        }

        return $query->where($this->getTable().'.company_id', $companyId);
    }

    public function isExpired(): bool
    {
        return $this->expires_at !== null && $this->expires_at->isPast();
    }

    public function isBlocked(): bool
    {
        return $this->status === self::STATUS_BLOCKED;
    }

    public function isRedeemable(): bool
    {
        return in_array($this->status, [self::STATUS_ACTIVE, self::STATUS_USED], true)
            && ! $this->isExpired()
            && bccomp((string) $this->current_balance, '0', 2) === 1;
    }

    /**
     * Effective status derives expiry instead of trusting a stored flag.
     */
    public function effectiveStatus(): string
    {
        if ($this->status === self::STATUS_BLOCKED) {
            return self::STATUS_BLOCKED;
        }

        if ($this->isExpired()) {
            return self::STATUS_EXPIRED;
        }

        if (in_array($this->status, [self::STATUS_USED, self::STATUS_REDEEMED], true)
            || bccomp((string) $this->current_balance, '0', 2) !== 1) {
            return self::STATUS_REDEEMED;
        }

        if ($this->status === self::STATUS_INACTIVE) {
            return self::STATUS_INACTIVE;
        }

        return self::STATUS_ACTIVE;
    }
}
