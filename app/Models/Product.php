<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\BelongsToMany;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

class Product extends Model
{
    use HasFactory, SoftDeletes;

    protected $fillable = [
        'company_id',
        'category_id',
        'brand_id',
        'manufacturer_id',
        'parent_product_id',
        'code',
        'sku',
        'name',
        'slug',
        'unit_id',
        'purchase_unit_id',
        'tax_id',
        'cost_price',
        'price',
        'wholesale_price',
        'discount_price',
        'discount_type',
        'mrp',
        'min_stock',
        'reorder_level',
        'track_batch',
        'has_expiry',
        'is_weighable',
        'tare_weight',
        'shelf_life_days',
        'min_selling_quantity',
        'max_discount_percent',
        'weight',
        'image',
        'gallery',
        'description',
        'barcode_format',
        'is_serialized',
        'tax_inclusive',
        'print_barcode_on_label',
        'min_age_required',
        'restricted_sale_hours',
        'storage_temp_min',
        'storage_temp_max',
        'origin_country',
        'organic_certified',
        'halal_certified',
        'contains_allergens',
        'nutrition_info',
        'seasonal',
        'season_start',
        'season_end',
        'is_active',
        'featured',
        'created_by',
        'updated_by',
    ];

    protected function casts(): array
    {
        return [
            'cost_price' => 'decimal:2',
            'price' => 'decimal:2',
            'wholesale_price' => 'decimal:2',
            'discount_price' => 'decimal:2',
            'mrp' => 'decimal:2',
            'min_stock' => 'decimal:3',
            'reorder_level' => 'decimal:3',
            'track_batch' => 'boolean',
            'has_expiry' => 'boolean',
            'is_weighable' => 'boolean',
            'tare_weight' => 'decimal:3',
            'min_selling_quantity' => 'decimal:3',
            'max_discount_percent' => 'decimal:2',
            'weight' => 'decimal:3',
            'gallery' => 'array',
            'is_serialized' => 'boolean',
            'tax_inclusive' => 'boolean',
            'print_barcode_on_label' => 'boolean',
            'storage_temp_min' => 'decimal:2',
            'storage_temp_max' => 'decimal:2',
            'organic_certified' => 'boolean',
            'halal_certified' => 'boolean',
            'contains_allergens' => 'array',
            'nutrition_info' => 'array',
            'seasonal' => 'boolean',
            'season_start' => 'date',
            'season_end' => 'date',
            'is_active' => 'boolean',
            'featured' => 'boolean',
        ];
    }

    public function company(): BelongsTo
    {
        return $this->belongsTo(Company::class);
    }

    public function category(): BelongsTo
    {
        return $this->belongsTo(Category::class);
    }

    public function brand(): BelongsTo
    {
        return $this->belongsTo(Brand::class);
    }

    public function manufacturer(): BelongsTo
    {
        return $this->belongsTo(Manufacturer::class);
    }

    public function parent(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'parent_product_id');
    }

    public function children(): HasMany
    {
        return $this->hasMany(Product::class, 'parent_product_id');
    }

    public function unit(): BelongsTo
    {
        return $this->belongsTo(Unit::class);
    }

    public function purchaseUnit(): BelongsTo
    {
        return $this->belongsTo(Unit::class, 'purchase_unit_id');
    }

    public function tax(): BelongsTo
    {
        return $this->belongsTo(Tax::class);
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class);
    }

    public function barcodes(): HasMany
    {
        return $this->hasMany(ProductBarcode::class);
    }

    public function primaryBarcode(): HasOne
    {
        return $this->hasOne(ProductBarcode::class)->where('is_primary', true)->where('is_active', true);
    }

    public function prices(): HasMany
    {
        return $this->hasMany(ProductPrice::class);
    }

    public function taxes(): BelongsToMany
    {
        return $this->belongsToMany(Tax::class, 'product_taxes');
    }

    public function stockLevels(): HasMany
    {
        return $this->hasMany(StockLevel::class);
    }

    public function saleItems(): HasMany
    {
        return $this->hasMany(SaleItem::class);
    }

    public function creator(): BelongsTo
    {
        return $this->belongsTo(User::class, 'created_by');
    }
}
