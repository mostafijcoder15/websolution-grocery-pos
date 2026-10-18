<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\ExpenseCategory;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ExpenseCategoryService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): ExpenseCategory
    {
        return DB::transaction(function () use ($actor, $attributes): ExpenseCategory {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $category = new ExpenseCategory;
            $category->company_id = $companyId;
            $category->branch_id = $this->resolveBranchId($companyId, $attributes['branch_id'] ?? null);
            $category->name = (string) ($attributes['name'] ?? '');
            $category->type = (string) ($attributes['type'] ?? ExpenseCategory::TYPE_OPERATIONAL);
            $category->is_active = (bool) ($attributes['is_active'] ?? true);
            $category->save();

            AuditLogger::record($actor, 'Expense Category Created', 'expense_category', $category->id, $companyId, $actor->branch_id, [], $category->fresh()?->toArray() ?? []);

            return $category->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, ExpenseCategory $category, array $attributes): ExpenseCategory
    {
        return DB::transaction(function () use ($actor, $category, $attributes): ExpenseCategory {
            $old = $category->toArray();

            $category->branch_id = $this->resolveBranchId($category->company_id, $attributes['branch_id'] ?? null, $category->branch_id);
            $category->name = (string) ($attributes['name'] ?? $category->name);
            $category->type = (string) ($attributes['type'] ?? $category->type);

            if (array_key_exists('is_active', $attributes)) {
                $category->is_active = (bool) $attributes['is_active'];
            }

            $category->save();

            $changes = array_diff_assoc($category->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Expense Category Updated', 'expense_category', $category->id, $category->company_id, $actor->branch_id, $old, $changes);

            return $category->refresh();
        });
    }

    public function updateStatus(User $actor, ExpenseCategory $category, bool $active): ExpenseCategory
    {
        return DB::transaction(function () use ($actor, $category, $active): ExpenseCategory {
            $old = $category->only('is_active');
            $category->is_active = $active;
            $category->save();

            AuditLogger::record($actor, $active ? 'Expense Category Activated' : 'Expense Category Deactivated', 'expense_category', $category->id, $category->company_id, $actor->branch_id, $old, $category->only('is_active'));

            return $category->refresh();
        });
    }

    public function delete(User $actor, ExpenseCategory $category): void
    {
        DB::transaction(function () use ($actor, $category): void {
            if ($category->expenses()->withTrashed()->exists()) {
                throw ValidationException::withMessages([
                    'category' => 'This category cannot be deleted because it is referenced by existing expenses. Deactivate it instead to preserve history.',
                ]);
            }

            $old = $category->toArray();
            $categoryId = $category->id;
            $companyId = $category->company_id;

            $category->delete();

            AuditLogger::record($actor, 'Expense Category Deleted', 'expense_category', $categoryId, $companyId, $actor->branch_id, $old, []);
        });
    }

    private function resolveCompanyId(User $actor, mixed $companyId): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        if (is_numeric($companyId) && (int) $companyId > 0) {
            return (int) $companyId;
        }

        throw ValidationException::withMessages([
            'company_id' => 'A company must be selected.',
        ]);
    }

    private function resolveBranchId(int $companyId, mixed $branchId, ?int $keepId = null): ?int
    {
        if ($branchId === null || $branchId === '') {
            return null;
        }

        $branch = Branch::query()->whereKey((int) $branchId)->first();

        if ($branch === null || $branch->company_id !== $companyId) {
            throw ValidationException::withMessages([
                'branch_id' => 'The selected branch does not belong to this company.',
            ]);
        }

        if (! $branch->is_active && $branch->id !== $keepId) {
            throw ValidationException::withMessages([
                'branch_id' => 'The selected branch is inactive.',
            ]);
        }

        return $branch->id;
    }
}
