<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;

class ExchangeRate extends Model
{
    use HasFactory;

    public const UPDATED_AT = null;

    protected $fillable = [
        'from_currency',
        'to_currency',
        'rate',
        'effective_from',
        'effective_to',
        'source',
    ];

    protected function casts(): array
    {
        return [
            'rate' => 'decimal:6',
            'effective_from' => 'datetime',
            'effective_to' => 'datetime',
        ];
    }
}
