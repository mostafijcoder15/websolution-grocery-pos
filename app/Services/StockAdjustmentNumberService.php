<?php

namespace App\Services;

use Illuminate\Support\Facades\DB;

class StockAdjustmentNumberService
{
    /**
     * Next company-scoped sequence, e.g. ADJ-2026-000001.
     *
     * Row-level lock inside the caller's transaction keeps numbering
     * sequential and safe under concurrent requests.
     */
    public function next(int $companyId): string
    {
        $year = (int) today()->format('Y');

        $sequence = DB::table('stock_adjustment_sequences')
            ->where('company_id', $companyId)
            ->where('year', $year)
            ->lockForUpdate()
            ->first();

        if ($sequence === null) {
            DB::table('stock_adjustment_sequences')->insert([
                'company_id' => $companyId,
                'year' => $year,
                'last_no' => 1,
                'created_at' => now(),
                'updated_at' => now(),
            ]);

            $next = 1;
        } else {
            $next = ((int) $sequence->last_no) + 1;

            DB::table('stock_adjustment_sequences')
                ->where('company_id', $companyId)
                ->where('year', $year)
                ->update(['last_no' => $next, 'updated_at' => now()]);
        }

        return sprintf('ADJ-%d-%06d', $year, $next);
    }
}
