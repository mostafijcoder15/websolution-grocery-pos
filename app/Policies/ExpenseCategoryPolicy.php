<?php

namespace App\Policies;

use App\Models\ExpenseCategory;
use App\Models\User;

class ExpenseCategoryPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('expense_categories.view');
    }

    public function view(User $user, ExpenseCategory $category): bool
    {
        return $this->canAccess($user, $category, 'expense_categories.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('expense_categories.create');
    }

    public function update(User $user, ExpenseCategory $category): bool
    {
        return $this->canAccess($user, $category, 'expense_categories.update');
    }

    public function delete(User $user, ExpenseCategory $category): bool
    {
        return $this->canAccess($user, $category, 'expense_categories.delete');
    }

    public function manageStatus(User $user, ExpenseCategory $category): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $category->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('expense_categories.update');
    }

    private function canAccess(User $user, ExpenseCategory $category, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $category->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
