<?php

namespace Database\Seeders;

use App\Models\Currency;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;

class CurrencySeeder extends Seeder
{
    public function run(): void
    {
        DB::transaction(function (): void {
            Currency::query()->update(['is_base' => false]);

            Currency::query()->updateOrCreate(
                ['code' => 'BDT'],
                [
                    'name' => 'Bangladeshi Taka',
                    'symbol' => '৳',
                    'decimal_places' => 2,
                    'is_base' => true,
                    'is_active' => true,
                ],
            );

            Currency::query()->updateOrCreate(
                ['code' => 'USD'],
                [
                    'name' => 'United States Dollar',
                    'symbol' => '$',
                    'decimal_places' => 2,
                    'is_base' => false,
                    'is_active' => true,
                ],
            );
        });
    }
}
