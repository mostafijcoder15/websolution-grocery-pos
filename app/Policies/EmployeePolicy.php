<?php

namespace App\Policies;

use App\Models\Employee;
use App\Models\User;

class EmployeePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('employees.view');
    }

    public function view(User $user, Employee $employee): bool
    {
        return $this->canAccess($user, $employee, 'employees.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('employees.create');
    }

    public function update(User $user, Employee $employee): bool
    {
        return $this->canAccess($user, $employee, 'employees.update');
    }

    public function delete(User $user, Employee $employee): bool
    {
        return $this->canAccess($user, $employee, 'employees.delete');
    }

    public function manageStatus(User $user, Employee $employee): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $employee->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('employees.update');
    }

    private function canAccess(User $user, Employee $employee, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $employee->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
