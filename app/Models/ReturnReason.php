<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class ReturnReason extends Model
{
    use HasFactory;

    public const CATEGORIES = ['quality', 'expiry', 'wrong_item', 'changed_mind', 'damaged', 'allergy', 'other'];

    public const CATEGORY_LABELS = [
        'quality' => 'Quality',
        'expiry' => 'Expiry',
        'wrong_item' => 'Wrong item',
        'changed_mind' => 'Changed mind',
        'damaged' => 'Damaged',
        'allergy' => 'Allergy',
        'other' => 'Other',
    ];

    protected $fillable = [
        'company_id',
        'name',
        'category',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'is_active' => 'boolean',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    /** @return HasMany<SalesReturn, $this> */
    public function salesReturns(): HasMany
    {
        return $this->hasMany(SalesReturn::class, 'return_reason_id');
    }

    /** @param Builder<ReturnReason> $query */
    public function scopeForCompany(Builder $query, int $companyId): Builder
    {
        return $query->where('company_id', $companyId);
    }

    /** @param Builder<ReturnReason> $query */
    public function scopeActive(Builder $query): Builder
    {
        return $query->where('is_active', true);
    }
}
