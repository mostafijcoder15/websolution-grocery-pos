<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

class Customer extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'company_id',
        'branch_id',
        'group_id',
        'name',
        'phone',
        'email',
        'address',
        'loyalty_points',
        'credit_limit',
        'current_balance',
        'store_credit_balance',
        'total_spent',
        'total_visits',
        'last_visit_at',
        'opening_balance',
        'opening_balance_date',
        'date_of_birth',
        'gender',
        'tax_number',
        'vip_tier',
        'preferred_branch_id',
        'preferred_payment_method',
        'credit_terms_days',
        'referral_code',
        'referred_by_customer_id',
        'notes',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'address' => 'array',
            'credit_limit' => 'decimal:2',
            'current_balance' => 'decimal:2',
            'store_credit_balance' => 'decimal:2',
            'total_spent' => 'decimal:2',
            'last_visit_at' => 'datetime',
            'opening_balance' => 'decimal:2',
            'opening_balance_date' => 'date',
            'date_of_birth' => 'date',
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

    public function group(): BelongsTo
    {
        return $this->belongsTo(CustomerGroup::class, 'group_id');
    }

    public function preferredBranch(): BelongsTo
    {
        return $this->belongsTo(Branch::class, 'preferred_branch_id');
    }

    public function referredBy(): BelongsTo
    {
        return $this->belongsTo(Customer::class, 'referred_by_customer_id');
    }

    public function referrals(): HasMany
    {
        return $this->hasMany(Customer::class, 'referred_by_customer_id');
    }

    public function addresses(): HasMany
    {
        return $this->hasMany(CustomerAddress::class);
    }

    public function sales(): HasMany
    {
        return $this->hasMany(Sale::class);
    }

    public function quotations(): HasMany
    {
        return $this->hasMany(Quotation::class);
    }

    public function ledgerEntries(): HasMany
    {
        return $this->hasMany(CustomerLedger::class);
    }

    public function feedback(): HasMany
    {
        return $this->hasMany(CustomerFeedback::class);
    }

    public function giftCards(): HasMany
    {
        return $this->hasMany(GiftCard::class, 'issued_to_customer_id');
    }

    public function storeCredits(): HasMany
    {
        return $this->hasMany(StoreCredit::class);
    }

    public function loyaltyTransactions(): HasMany
    {
        return $this->hasMany(LoyaltyTransaction::class);
    }

    public function storeCreditTransactions(): HasMany
    {
        return $this->hasMany(StoreCreditTransaction::class);
    }
}
