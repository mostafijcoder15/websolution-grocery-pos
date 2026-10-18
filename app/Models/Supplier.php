<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Supplier extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'company_id',
        'branch_id',
        'name',
        'contact_name',
        'email',
        'phone',
        'tax_id',
        'address',
        'opening_balance',
        'opening_balance_date',
        'current_balance',
        'credit_limit',
        'payment_terms_days',
        'lead_time_days',
        'minimum_order_amount',
        'quality_rating',
        'on_time_delivery_rate',
        'bank_name',
        'bank_account_number',
        'bank_routing_number',
        'payment_method_preference',
        'website',
        'notes',
        'is_active',
        'created_by',
    ];

    protected function casts(): array
    {
        return [
            'address' => 'array',
            'opening_balance' => 'decimal:2',
            'opening_balance_date' => 'date',
            'current_balance' => 'decimal:2',
            'credit_limit' => 'decimal:2',
            'minimum_order_amount' => 'decimal:2',
            'quality_rating' => 'decimal:2',
            'on_time_delivery_rate' => 'decimal:2',
            'is_active' => 'boolean',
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

    public function products(): HasMany
    {
        return $this->hasMany(SupplierProduct::class);
    }

    public function purchases(): HasMany
    {
        return $this->hasMany(Purchase::class);
    }

    public function ledgerEntries(): HasMany
    {
        return $this->hasMany(SupplierLedger::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }

    /**
     * Reusable company isolation scope for consistent tenant filtering.
     */
    public function scopeForCompany(Builder $query, int $companyId): Builder
    {
        return $query->where($query->getModel()->getTable().'.company_id', $companyId);
    }
}
