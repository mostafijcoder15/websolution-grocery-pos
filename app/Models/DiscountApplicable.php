<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\MorphTo;

class DiscountApplicable extends Model
{
    use HasFactory;

    public const UPDATED_AT = null;

    protected $fillable = [
        'discount_id',
        'applicable_id',
        'applicable_type',
    ];

    public function discount(): BelongsTo
    {
        return $this->belongsTo(Discount::class);
    }

    public function applicable(): MorphTo
    {
        return $this->morphTo();
    }
}
