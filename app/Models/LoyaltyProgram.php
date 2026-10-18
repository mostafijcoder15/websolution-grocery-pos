<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasManyThrough;

class LoyaltyProgram extends Model
{
    use HasFactory;

    protected $fillable = [
        'company_id',
        'name',
        'points_per_currency',
        'redemption_rate',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'points_per_currency' => 'decimal:4',
            'redemption_rate' => 'decimal:4',
            'is_active' => 'boolean',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(LoyaltyTransaction::class, 'program_id');
    }

    /** Members who have ever taken part in this program. */
    public function members(): HasManyThrough
    {
        return $this->hasManyThrough(Customer::class, LoyaltyTransaction::class, 'program_id', 'id', 'id', 'customer_id');
    }
}
