<?php

namespace App\Policies;

use App\Models\CashRegister;
use App\Models\User;

class CashRegisterPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('cash_registers.view');
    }

    public function view(User $user, CashRegister $register): bool
    {
        return $this->canAccess($user, $register, 'cash_registers.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('cash_registers.create');
    }

    public function update(User $user, CashRegister $register): bool
    {
        return $this->canAccess($user, $register, 'cash_registers.update');
    }

    public function delete(User $user, CashRegister $register): bool
    {
        return $this->canAccess($user, $register, 'cash_registers.delete');
    }

    public function manageStatus(User $user, CashRegister $register): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $register->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('cash_registers.update');
    }

    private function canAccess(User $user, CashRegister $register, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $register->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
