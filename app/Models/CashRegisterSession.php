<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasMany;

class CashRegisterSession extends Model
{
    use HasFactory;

    protected $fillable = [
        'company_id',
        'branch_id',
        'register_id',
        'opened_by',
        'opened_at',
        'opening_cash',
        'expected_cash',
        'actual_cash',
        'closing_cash',
        'difference',
        'total_card_sales',
        'total_mobile_sales',
        'total_bank_transfer',
        'total_credit_sales',
        'total_gift_card_redeemed',
        'cash_drop_total',
        'cash_replenishment',
        'total_sales_count',
        'total_returns_count',
        'total_returns_amount',
        'status',
        'closed_at',
        'closed_by',
        'note',
    ];

    protected function casts(): array
    {
        return [
            'opened_at' => 'datetime',
            'opening_cash' => 'decimal:2',
            'expected_cash' => 'decimal:2',
            'actual_cash' => 'decimal:2',
            'closing_cash' => 'decimal:2',
            'difference' => 'decimal:2',
            'total_card_sales' => 'decimal:2',
            'total_mobile_sales' => 'decimal:2',
            'total_bank_transfer' => 'decimal:2',
            'total_credit_sales' => 'decimal:2',
            'total_gift_card_redeemed' => 'decimal:2',
            'cash_drop_total' => 'decimal:2',
            'cash_replenishment' => 'decimal:2',
            'total_returns_amount' => 'decimal:2',
            'closed_at' => 'datetime',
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

    public function register(): BelongsTo
    {
        return $this->belongsTo(CashRegister::class, 'register_id');
    }

    public function openedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'opened_by');
    }

    public function closedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'closed_by');
    }

    public function sales(): HasMany
    {
        return $this->hasMany(Sale::class, 'register_session_id');
    }

    public function transactions(): HasMany
    {
        return $this->hasMany(RegisterTransaction::class, 'session_id');
    }

    public function expenses(): HasMany
    {
        return $this->hasMany(Expense::class, 'register_session_id');
    }

    /**
     * Reusable company isolation scope for consistent tenant filtering.
     */
    public function scopeForCompany(Builder $query, int $companyId): Builder
    {
        return $query->where($query->getModel()->getTable().'.company_id', $companyId);
    }

    public function scopeOpen(Builder $query): Builder
    {
        return $query->where($query->getModel()->getTable().'.status', 'open');
    }

    public function isOpen(): bool
    {
        return $this->status === 'open';
    }
}
