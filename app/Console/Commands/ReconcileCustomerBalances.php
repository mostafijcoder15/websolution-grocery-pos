<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;

/**
 * Audit cached customer balances against the receivable ledger.
 *
 * Invariant: customers.current_balance must equal the sum of that
 * customer's customer_ledger amounts (opening + sales − payments ±
 * adjustments). Any mismatch indicates an out-of-band write.
 *
 * Read-only by default; pass --fix to repair the cached balance from the
 * ledger (the ledger itself is never edited).
 */
class ReconcileCustomerBalances extends Command
{
    protected $signature = 'customers:reconcile-balances
        {--company= : Limit the audit to one company ID}
        {--fix : Repair cached balances from the ledger}
        {--limit=100 : Maximum mismatches reported}';

    protected $description = 'Audit cached customer balances against the receivable ledger chain';

    public function handle(): int
    {
        $companyId = $this->option('company') !== null ? (int) $this->option('company') : null;
        $fix = (bool) $this->option('fix');
        $limit = max(1, (int) $this->option('limit'));

        $mismatches = [];
        $checked = 0;

        DB::table('customers')
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->orderBy('id')
            ->chunkById(500, function ($customers) use (&$mismatches, &$checked, $limit): void {
                foreach ($customers as $customer) {
                    $checked++;

                    $expected = (string) DB::table('customer_ledger')
                        ->where('customer_id', $customer->id)
                        ->sum('amount');

                    if (bccomp($expected, (string) ($customer->current_balance ?? 0), 2) !== 0) {
                        if (count($mismatches) < $limit) {
                            $mismatches[] = [
                                'id' => $customer->id,
                                'name' => $customer->name,
                                'stored' => (string) ($customer->current_balance ?? 0),
                                'expected' => $expected,
                            ];
                        } else {
                            return;
                        }
                    }
                }
            });

        if ($mismatches === []) {
            $this->info("Customer balance reconciliation clean: {$checked} customer(s) checked.");

            return self::SUCCESS;
        }

        foreach ($mismatches as $row) {
            $this->line("Customer #{$row['id']} ({$row['name']}): stored {$row['stored']}, ledger {$row['expected']}");
        }

        if (! $fix) {
            $this->error(count($mismatches).' balance mismatch(es). Re-run with --fix to repair cached balances from the ledger.');

            return self::FAILURE;
        }

        foreach ($mismatches as $row) {
            DB::table('customers')->where('id', $row['id'])->update(['current_balance' => $row['expected']]);
        }

        $this->info('Repaired '.count($mismatches).' cached balance(s) from the ledger.');

        return self::FAILURE;
    }
}
