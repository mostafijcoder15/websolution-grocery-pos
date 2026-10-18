<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class StoreCredit extends Model
{
    use HasFactory;

    public const STATUS_ACTIVE = 'active';

    public const STATUS_USED = 'used';

    public const STATUS_EXPIRED = 'expired';

    public const STATUS_BLOCKED = 'blocked';

    /** @return array<int, string> */
    public static function statuses(): array
    {
        return [
            self::STATUS_ACTIVE,
            self::STATUS_USED,
            self::STATUS_EXPIRED,
            self::STATUS_BLOCKED,
        ];
    }

    protected $fillable = [
        'company_id',
        'branch_id',
        'customer_id',
        'code',
        'initial_amount',
        'current_amount',
        'currency',
        'status',
        'reason',
        'issued_by',
        'issued_at',
        'expires_at',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'initial_amount' => 'decimal:2',
            'current_amount' => 'decimal:2',
            'issued_at' => 'datetime',
            'expires_at' => 'datetime',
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

    public function issuedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'issued_by');
    }

    public function updater(): BelongsTo
    {
        return $this->belongsTo(User::class, 'updated_by');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(StoreCreditTransaction::class);
    }

    /** @param  Builder<StoreCredit>  $query */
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
}
