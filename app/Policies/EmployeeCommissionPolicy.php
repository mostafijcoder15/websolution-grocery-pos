<?php

namespace App\Policies;

use App\Models\EmployeeCommission;
use App\Models\User;

class EmployeeCommissionPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('commissions.view');
    }

    public function view(User $user, EmployeeCommission $commission): bool
    {
        return $this->canAccess($user, $commission, 'commissions.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('commissions.create');
    }

    public function update(User $user, EmployeeCommission $commission): bool
    {
        return $this->canAccess($user, $commission, 'commissions.update');
    }

    public function delete(User $user, EmployeeCommission $commission): bool
    {
        return $this->canAccess($user, $commission, 'commissions.delete');
    }

    public function approve(User $user, EmployeeCommission $commission): bool
    {
        return $this->canAccess($user, $commission, 'commissions.approve');
    }

    public function pay(User $user, EmployeeCommission $commission): bool
    {
        return $this->canAccess($user, $commission, 'commissions.pay');
    }

    public function export(User $user): bool
    {
        if ($user->isPlatform() || $user->isCompanyAdmin()) {
            return true;
        }

        return $user->hasPermission('commissions.export') || $user->hasPermission('commissions.view');
    }

    private function canAccess(User $user, EmployeeCommission $commission, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $commission->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
