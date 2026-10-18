<?php

namespace App\Policies;

use App\Models\Unit;
use App\Models\User;

class UnitPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('units.view');
    }

    public function view(User $user, Unit $unit): bool
    {
        return $this->canAccess($user, $unit, 'units.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('units.create');
    }

    public function update(User $user, Unit $unit): bool
    {
        return $this->canAccess($user, $unit, 'units.update');
    }

    public function delete(User $user, Unit $unit): bool
    {
        return $this->canAccess($user, $unit, 'units.delete');
    }

    public function manageStatus(User $user, Unit $unit): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $unit->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('units.status') || $user->hasPermission('units.update');
    }

    private function canAccess(User $user, Unit $unit, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $unit->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
