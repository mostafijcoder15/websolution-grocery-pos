<?php

namespace App\Services;

use App\Models\DeadStockReport;
use App\Models\StockLevel;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;

class DeadStockService
{
    public const STATUSES = ['slow_moving', 'obsolete', 'expired', 'never_sold'];

    /**
     * Snapshot dead stock lines from live stock levels.
     *
     * Idempotent per day: re-running refreshes today's rows instead of
     * duplicating them. Only lines with stock on hand qualify. Classification
     * prefers the last sale; stock that never sold is flagged as never_sold
     * instead of inheriting a fake date from receipts. Transfers,
     * adjustments and receipts never count as sales activity.
     *
     * @return array{scanned: int, flagged: int}
     */
    public function generate(User $actor, int $slowDays = 30, int $obsoleteDays = 90): array
    {
        return DB::transaction(function () use ($actor, $slowDays, $obsoleteDays): array {
            $companyId = $actor->company_id;
            $today = today()->toDateString();

            $levels = StockLevel::query()
                ->with(['batch:id,expiry_date'])
                ->when($companyId !== null, fn ($query) => $query->where('stock_levels.company_id', $companyId))
                ->where('stock_levels.quantity', '>', 0)
                ->orderBy('stock_levels.id')
                ->get();

            $flagged = 0;

            foreach ($levels as $level) {
                $status = $this->classify($level, $slowDays, $obsoleteDays, $today);

                if ($status === null) {
                    continue;
                }

                $lastSold = $level->last_sold_at?->toDateString();

                DeadStockReport::query()->updateOrCreate(
                    [
                        'company_id' => $level->company_id,
                        'warehouse_id' => $level->warehouse_id,
                        'report_date' => $today,
                        'product_id' => $level->product_id,
                        'batch_id' => $level->batch_id,
                    ],
                    [
                        'branch_id' => $level->branch_id,
                        'last_sold_date' => $lastSold,
                        'days_since_sale' => $lastSold !== null ? (int) today()->diffInDays($lastSold, true) : null,
                        'current_stock' => $level->quantity,
                        'stock_value' => bcmul((string) ($level->quantity ?? 0), (string) ($level->avg_cost ?? 0), 2),
                        'status' => $status,
                    ]
                );

                $flagged++;
            }

            AuditLogger::record($actor, 'Dead Stock Report Generated', 'dead_stock_report', null, $companyId, $actor->branch_id, [], ['report_date' => $today, 'flagged' => $flagged]);

            return ['scanned' => $levels->count(), 'flagged' => $flagged];
        });
    }

    public function resolve(User $actor, DeadStockReport $report, string $actionTaken): DeadStockReport
    {
        return DB::transaction(function () use ($actor, $report, $actionTaken): DeadStockReport {
            $report->action_taken = $actionTaken;
            $report->resolved_by = $actor->id;
            $report->save();

            AuditLogger::record($actor, 'Dead Stock Resolved', 'dead_stock_report', $report->id, $report->company_id, $actor->branch_id, [], $report->only('action_taken'));

            return $report->refresh();
        });
    }

    private function classify(StockLevel $level, int $slowDays, int $obsoleteDays, string $today): ?string
    {
        if ($level->batch !== null && $level->batch->expiry_date !== null && $level->batch->expiry_date->toDateString() < $today) {
            return 'expired';
        }

        if ($level->last_sold_at === null) {
            return 'never_sold';
        }

        $days = (int) today()->diffInDays($level->last_sold_at->toDateString(), true);

        if ($days >= $obsoleteDays) {
            return 'obsolete';
        }

        if ($days >= $slowDays) {
            return 'slow_moving';
        }

        return null;
    }
}
