<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Batch extends Model
{
    use HasFactory;

    protected $fillable = [
        'company_id',
        'product_id',
        'warehouse_id',
        'supplier_id',
        'purchase_item_id',
        'batch_no',
        'manufacturing_date',
        'expiry_date',
        'best_before_date',
        'received_qty',
        'remaining_qty',
        'unit_cost',
        'storage_location',
        'qc_status',
        'qc_checked_by',
        'qc_checked_at',
        'status',
    ];

    protected function casts(): array
    {
        return [
            'manufacturing_date' => 'date',
            'expiry_date' => 'date',
            'best_before_date' => 'date',
            'received_qty' => 'decimal:3',
            'remaining_qty' => 'decimal:3',
            'unit_cost' => 'decimal:2',
            'qc_checked_at' => 'datetime',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function warehouse(): BelongsTo
    {
        return $this->belongsTo(Warehouse::class);
    }

    public function supplier(): BelongsTo
    {
        return $this->belongsTo(Supplier::class);
    }

    public function purchaseItem(): BelongsTo
    {
        return $this->belongsTo(PurchaseItem::class, 'purchase_item_id');
    }

    public function qcCheckedBy(): BelongsTo
    {
        return $this->belongsTo(User::class, 'qc_checked_by');
    }
}
