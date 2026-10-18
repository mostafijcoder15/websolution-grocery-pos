<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class ReceiptTemplate extends Model
{
    use HasFactory;

    protected $fillable = [
        'company_id',
        'branch_id',
        'name',
        'type',
        'header_text',
        'footer_text',
        'show_logo',
        'show_tax_breakdown',
        'custom_fields',
        'is_default',
    ];

    protected function casts(): array
    {
        return [
            'show_logo' => 'boolean',
            'show_tax_breakdown' => 'boolean',
            'custom_fields' => 'array',
            'is_default' => 'boolean',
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
}
