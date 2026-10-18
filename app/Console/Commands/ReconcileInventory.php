<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Read-only integrity audit for inventory data.
 *
 * Compares stored balances against their movement history and reports
 * discrepancies without changing anything. Any mismatch indicates a bug
 * or an out-of-band write and must be corrected through a controlled
 * inventory transaction, never by editing this command to write.
 */
class ReconcileInventory extends Command
{
    protected $signature = 'inventory:reconcile
        {--company= : Limit the audit to one company ID}
        {--limit=100 : Maximum mismatches reported per check}';

    protected $description = 'Audit stock levels, batches, transfers and supplier ledger chains for inconsistencies';

    public function handle(): int
    {
        $companyId = $this->option('company') !== null ? (int) $this->option('company') : null;
        $limit = max(1, (int) $this->option('limit'));
        $failures = 0;

        $failures += $this->checkLevels($companyId, $limit);
        $failures += $this->checkBatches($companyId, $limit);
        $failures += $this->checkTransfers($companyId, $limit);
        $failures += $this->checkSupplierLedger($companyId, $limit);

        if ($failures === 0) {
            $this->info('Inventory reconciliation clean: no discrepancies found.');

            return self::SUCCESS;
        }

        $this->error("Inventory reconciliation found {$failures} discrepancie(s). Investigate before correcting through controlled transactions.");

        return self::FAILURE;
    }

    private function scopeCompany(object $query, ?int $companyId, string $table): object
    {
        return $companyId !== null ? $query->where("{$table}.company_id", $companyId) : $query;
    }

    /** Stored level quantity must equal IN minus OUT movements. */
    private function checkLevels(?int $companyId, int $limit): int
    {
        $mismatches = [];
        $checked = 0;

        $sums = DB::table('stock_movements')
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->selectRaw('warehouse_id, product_id, batch_id')
            ->selectRaw("SUM(CASE WHEN movement_type = 'IN' THEN quantity ELSE 0 END) AS in_qty")
            ->selectRaw("SUM(CASE WHEN movement_type = 'OUT' THEN quantity ELSE 0 END) AS out_qty")
            ->groupBy('warehouse_id', 'product_id', 'batch_id')
            ->get()
            ->keyBy(fn ($row) => "{$row->warehouse_id}:{$row->product_id}:".($row->batch_id ?? '0'));

        DB::table('stock_levels')
            ->when($companyId !== null, fn ($query) => $query->where('stock_levels.company_id', $companyId))
            ->orderBy('stock_levels.id')
            ->chunk(2000, function ($levels) use (&$mismatches, &$checked, $limit, $sums): void {
                foreach ($levels as $level) {
                    if (count($mismatches) >= $limit) {
                        return;
                    }

                    $checked++;
                    $sum = $sums->get("{$level->warehouse_id}:{$level->product_id}:".($level->batch_id ?? '0'));
                    $expected = $sum === null ? '0.000' : bcsub((string) $sum->in_qty, (string) $sum->out_qty, 3);

                    if (bccomp((string) ($level->quantity ?? 0), $expected, 3) !== 0) {
                        $mismatches[] = [
                            "L{$level->id}",
                            "C{$level->company_id}/W{$level->warehouse_id}/P{$level->product_id}".($level->batch_id ? "/B{$level->batch_id}" : ''),
                            $level->quantity,
                            $expected,
                        ];
                    }
                }
            });

        $this->report('Levels vs movements', $checked, $mismatches, ['Level', 'Position', 'Stored', 'IN-OUT']);

        return count($mismatches);
    }

    /** Batch remaining must equal its batch-scoped level quantities. */
    private function checkBatches(?int $companyId, int $limit): int
    {
        $mismatches = [];
        $checked = 0;

        DB::table('batches')
            ->when($companyId !== null, fn ($query) => $query->where('batches.company_id', $companyId))
            ->orderBy('batches.id')
            ->chunk(2000, function ($batches) use (&$mismatches, &$checked, $limit): void {
                foreach ($batches as $batch) {
                    if (count($mismatches) >= $limit) {
                        return;
                    }

                    $checked++;

                    $levelQty = (string) DB::table('stock_levels')
                        ->where('company_id', $batch->company_id)
                        ->where('warehouse_id', $batch->warehouse_id)
                        ->where('product_id', $batch->product_id)
                        ->where('batch_id', $batch->id)
                        ->sum('quantity');

                    if (bccomp((string) ($batch->remaining_qty ?? 0), $levelQty, 3) !== 0) {
                        $mismatches[] = ["B{$batch->id} {$batch->batch_no}", $batch->remaining_qty, $levelQty];
                    }
                }
            });

        $this->report('Batches vs levels', $checked, $mismatches, ['Batch', 'Remaining', 'Levels sum']);

        return count($mismatches);
    }

    /** Transfer lines must never be over-received; received status needs zero remaining. */
    private function checkTransfers(?int $companyId, int $limit): int
    {
        $mismatches = [];

        $lines = DB::table('stock_transfer_items')
            ->join('stock_transfers', 'stock_transfers.id', '=', 'stock_transfer_items.stock_transfer_id')
            ->when($companyId !== null, fn ($query) => $query->where('stock_transfers.company_id', $companyId))
            ->whereRaw('stock_transfer_items.received_quantity + stock_transfer_items.damaged_quantity > stock_transfer_items.quantity')
            ->limit($limit)
            ->get(['stock_transfer_items.id', 'stock_transfer_items.quantity', 'stock_transfer_items.received_quantity', 'stock_transfer_items.damaged_quantity']);

        foreach ($lines as $line) {
            $mismatches[] = ["TI{$line->id}", $line->quantity, ((float) $line->received_quantity + (float) $line->damaged_quantity)];
        }

        $this->report('Transfer over-receipts', $lines->count(), $mismatches, ['Line', 'Dispatched', 'Received+Damaged']);

        $badStatus = DB::table('stock_transfers')
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->where('status', 'received')
            ->whereExists(function ($query): void {
                $query->select(DB::raw(1))->from('stock_transfer_items')
                    ->whereColumn('stock_transfer_items.stock_transfer_id', 'stock_transfers.id')
                    ->whereRaw('stock_transfer_items.received_quantity + stock_transfer_items.damaged_quantity < stock_transfer_items.quantity');
            })
            ->limit($limit)
            ->pluck('id');

        foreach ($badStatus as $id) {
            $mismatches[] = ["T{$id}", 'received', 'open lines remain'];
        }

        return count($mismatches);
    }

    /** Supplier ledger running balances must chain without gaps. */
    private function checkSupplierLedger(?int $companyId, int $limit): int
    {
        $mismatches = [];
        $suppliers = DB::table('suppliers')
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->orderBy('id')
            ->pluck('id');

        foreach ($suppliers as $supplierId) {
            if (count($mismatches) >= $limit) {
                break;
            }

            $entries = DB::table('supplier_ledger')
                ->where('supplier_id', $supplierId)
                ->orderBy('id')
                ->get(['id', 'amount', 'balance_before', 'balance_after']);

            $running = null;

            foreach ($entries as $entry) {
                if ($running !== null && bccomp((string) $entry->balance_before, $running, 2) !== 0) {
                    $mismatches[] = ["SL{$entry->id}", $entry->balance_before, $running];
                    break;
                }

                $expected = bcadd((string) $entry->balance_before, (string) $entry->amount, 2);

                if (bccomp((string) $entry->balance_after, $expected, 2) !== 0) {
                    $mismatches[] = ["SL{$entry->id}", $entry->balance_after, $expected];
                    break;
                }

                $running = (string) $entry->balance_after;
            }

            if ($running !== null) {
                $current = (string) DB::table('suppliers')->where('id', $supplierId)->value('current_balance');

                if (bccomp($current, $running, 2) !== 0) {
                    $mismatches[] = ["S{$supplierId}", $current, $running];
                }
            }
        }

        $this->report('Supplier ledger chains', $suppliers->count(), $mismatches, ['Row', 'Stored', 'Expected']);

        return count($mismatches);
    }

    private function report(string $check, int $checked, array $mismatches, array $headers): void
    {
        if ($mismatches === []) {
            $this->info("  [OK] {$check} ({$checked} checked)");

            return;
        }

        $this->warn("  [MISMATCH] {$check} ({$checked} checked)");

        $this->table($headers, array_slice($mismatches, 0, 20));
    }
}
