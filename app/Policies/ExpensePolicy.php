<?php

namespace App\Policies;

use App\Models\Expense;
use App\Models\User;

class ExpensePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('expenses.view');
    }

    public function view(User $user, Expense $expense): bool
    {
        return $this->canAccess($user, $expense, 'expenses.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('expenses.create');
    }

    public function update(User $user, Expense $expense): bool
    {
        return $this->canAccess($user, $expense, 'expenses.update');
    }

    public function delete(User $user, Expense $expense): bool
    {
        return $this->canAccess($user, $expense, 'expenses.delete');
    }

    public function submit(User $user, Expense $expense): bool
    {
        return $this->canAccess($user, $expense, 'expenses.submit');
    }

    public function approve(User $user, Expense $expense): bool
    {
        return $this->canAccess($user, $expense, 'expenses.approve');
    }

    public function viewReports(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('expenses.view_reports');
    }

    public function export(User $user): bool
    {
        if ($user->isPlatform() || $user->isCompanyAdmin()) {
            return true;
        }

        return $user->hasPermission('expenses.export') || $user->hasPermission('expenses.view');
    }

    private function canAccess(User $user, Expense $expense, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $expense->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
