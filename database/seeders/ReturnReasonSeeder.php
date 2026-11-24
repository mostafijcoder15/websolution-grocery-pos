<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\ReturnReason;
use Illuminate\Database\Seeder;

/**
 * Idempotent default catalog of return reasons for every existing company.
 * Safe to run repeatedly: existing reasons (matched by company_id + name)
 * are left untouched.
 */
class ReturnReasonSeeder extends Seeder
{
    public const DEFAULTS = [
        ['name' => 'Spoiled / not fresh', 'category' => 'quality'],
        ['name' => 'Expired product', 'category' => 'expiry'],
        ['name' => 'Damaged packaging', 'category' => 'damaged'],
        ['name' => 'Wrong item invoice', 'category' => 'wrong_item'],
        ['name' => 'Customer changed mind', 'category' => 'changed_mind'],
        ['name' => 'Allergy alert', 'category' => 'allergy'],
        ['name' => 'Other', 'category' => 'other'],
    ];

    public function run(): void
    {
        foreach (Company::query()->pluck('id') as $companyId) {
            foreach (self::DEFAULTS as $default) {
                ReturnReason::query()->firstOrCreate(
                    ['company_id' => $companyId, 'name' => $default['name']],
                    ['category' => $default['category'], 'is_active' => true],
                );
            }
        }
    }
}
