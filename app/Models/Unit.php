<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Unit extends Model
{
    use HasFactory;

    public const BASE_TYPES = ['quantity', 'packaging', 'weight', 'volume', 'length'];

    /**
     * Base types whose quantities are counted in whole numbers.
     *
     * @var list<string>
     */
    public const WHOLE_NUMBER_BASE_TYPES = ['quantity', 'packaging'];

    protected $fillable = [
        'company_id',
        'name',
        'short_code',
        'base_type',
        'decimal_places',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'decimal_places' => 'integer',
            'is_active' => 'boolean',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function products(): HasMany
    {
        return $this->hasMany(Product::class);
    }

    public function purchaseProducts(): HasMany
    {
        return $this->hasMany(Product::class, 'purchase_unit_id');
    }

    public function outgoingConversions(): HasMany
    {
        return $this->hasMany(UnitConversion::class, 'from_unit_id');
    }

    public function incomingConversions(): HasMany
    {
        return $this->hasMany(UnitConversion::class, 'to_unit_id');
    }

    /**
     * Reusable company isolation scope for consistent tenant filtering.
     */
    public function scopeForCompany(Builder $query, int $companyId): Builder
    {
        return $query->where($query->getModel()->getTable().'.company_id', $companyId);
    }

    public function scopeActive(Builder $query): Builder
    {
        return $query->where($query->getModel()->getTable().'.is_active', true);
    }
}
