<?php

namespace App\Models;

use Database\Factories\CompanyFactory;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;

class Company extends Model
{
    use HasFactory;

    /** @use HasFactory<CompanyFactory> */
    protected $fillable = [
        'name',
        'slug',
        'legal_name',
        'tax_id',
        'email',
        'phone',
        'phone_2',
        'website',
        'address',
        'currency',
        'logo',
        'registration_number',
        'vat_number',
        'timezone',
        'date_format',
        'fiscal_year_start_month',
        'is_active',
    ];

    protected function casts(): array
    {
        return [
            'address' => 'array',
            'is_active' => 'boolean',
        ];
    }

    public function branches(): HasMany
    {
        return $this->hasMany(Branch::class);
    }

    public function warehouses(): HasMany
    {
        return $this->hasMany(Warehouse::class);
    }

    public function users(): HasMany
    {
        return $this->hasMany(User::class);
    }

    public function roles(): HasMany
    {
        return $this->hasMany(Role::class);
    }

    public function domains(): HasMany
    {
        return $this->hasMany(CompanyDomain::class);
    }

    public function primaryDomain(): HasMany
    {
        return $this->domains()->where('is_primary', true)->where('is_active', true);
    }
}
