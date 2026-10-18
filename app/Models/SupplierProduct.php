<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class SupplierProduct extends Model
{
    use HasFactory;

    protected $fillable = [
        'company_id',
        'supplier_id',
        'product_id',
        'supplier_product_code',
        'supplier_product_name',
        'pack_size',
        'pack_unit_id',
        'unit_cost',
        'lead_time_days',
        'min_order_qty',
        'is_preferred',
        'last_supplied_at',
    ];

    protected function casts(): array
    {
        return [
            'pack_size' => 'decimal:3',
            'unit_cost' => 'decimal:2',
            'min_order_qty' => 'decimal:3',
            'is_preferred' => 'boolean',
            'last_supplied_at' => 'date',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function packUnit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'pack_unit_id');
    }
}
