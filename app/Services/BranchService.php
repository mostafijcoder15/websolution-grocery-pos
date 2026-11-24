<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\ValidationException;

class BranchService
{
    /** @param array<string, mixed> $attributes */
    public function create(array $attributes): Branch
    {
        return DB::transaction(fn (): Branch => $this->save(new Branch, $attributes));
    }

    /** @param array<string, mixed> $attributes */
    public function update(Branch $branch, array $attributes): Branch
    {
        return DB::transaction(fn (): Branch => $this->save($branch, $attributes));
    }

    /**
     * Delete a branch. Only ever called for platform super-admins (the
     * policy enforces that). A branch is refused when it is the company's
     * main branch, its last branch, or still referenced by any business
     * data — an orphaned stock history or ledger is worse than a
     * deactivated branch.
     */
    public function delete(User $actor, Branch $branch): void
    {
        DB::transaction(function () use ($actor, $branch): void {
            $locked = Branch::query()->whereKey($branch->id)->lockForUpdate()->firstOrFail();

            if ($locked->is_main) {
                throw ValidationException::withMessages(['branch' => 'The main branch cannot be deleted.']);
            }

            $branchCount = Branch::query()->where('company_id', $locked->company_id)->count();

            if ($branchCount <= 1) {
                throw ValidationException::withMessages(['branch' => 'A company must keep at least one branch.']);
            }

            $blockers = $this->deletionBlockers($locked);

            if ($blockers !== []) {
                throw ValidationException::withMessages(['branch' => 'This branch has related records ('.implode(', ', $blockers).') and cannot be deleted. Deactivate it instead.']);
            }

            try {
                $locked->delete();
            } catch (QueryException $exception) {
                if ($exception->getCode() === '23000') {
                    throw ValidationException::withMessages(['branch' => 'This branch has related records and cannot be deleted. Deactivate it instead.']);
                }

                throw $exception;
            }

            AuditLogger::record($actor, 'Branch Deleted', 'branch', $locked->id, $locked->company_id, null, [
                'name' => $locked->name,
                'code' => $locked->code,
            ], []);
        });
    }

    /**
     * Tables with a branch_id foreign key that must stay intact for the
     * branch to be removable. Checked dynamically so a schema that lacks
     * one of them never breaks the delete path.
     *
     * @return array<int, string>
     */
    private function deletionBlockers(Branch $branch): array
    {
        $labels = [
            'users' => 'users',
            'employees' => 'employees',
            'warehouses' => 'warehouses',
            'sales' => 'sales',
            'sales_returns' => 'sales returns',
            'purchases' => 'purchases',
            'purchase_orders' => 'purchase orders',
            'quotations' => 'quotations',
            'expenses' => 'expenses',
            'cash_registers' => 'cash registers',
            'stock_levels' => 'stock levels',
            'stock_movements' => 'stock movements',
            'stock_adjustments' => 'stock adjustments',
            'audit_logs' => 'audit log entries',
            'stock_ins' => 'stock ins',
            'stock_outs' => 'stock outs',
            'payments' => 'payments',
            'pre_orders' => 'pre-orders',
            'home_deliveries' => 'home deliveries',
        ];

        $found = [];

        foreach ($labels as $table => $label) {
            if (! Schema::hasTable($table) || ! Schema::hasColumn($table, 'branch_id')) {
                continue;
            }

            $count = DB::table($table)->where('branch_id', $branch->id)->count();

            if ($count > 0) {
                $found[] = "{$count} {$label}";
            }
        }

        return $found;
    }

    /** @param array<string, mixed> $attributes */
    private function save(Branch $branch, array $attributes): Branch
    {
        $isMain = (bool) ($attributes['is_main'] ?? ($branch->exists ? $branch->is_main : false));
        $isActive = (bool) ($attributes['is_active'] ?? ($branch->exists ? $branch->is_active : true));

        if ($isMain && ! $isActive) {
            throw ValidationException::withMessages(['is_active' => 'A main branch must be active.']);
        }

        if ($branch->exists && $branch->is_main && ! $isActive && ! $isMain) {
            $hasReplacement = Branch::query()
                ->where('company_id', $branch->company_id)
                ->where('id', '<>', $branch->id)
                ->where('is_main', true)
                ->where('is_active', true)
                ->exists();

            if (! $hasReplacement) {
                throw ValidationException::withMessages(['is_active' => 'Assign another active main branch before deactivating this branch.']);
            }
        }

        $attributes['is_main'] = $isMain;
        $attributes['is_active'] = $isActive;
        $branch->fill($attributes);

        if ($isMain) {
            Branch::query()->where('company_id', $branch->company_id)->where('id', '<>', $branch->id)->update(['is_main' => false]);
        }

        $branch->save();

        return $branch->refresh();
    }
}
