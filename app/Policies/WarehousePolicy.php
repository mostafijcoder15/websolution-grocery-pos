<?php

namespace App\Policies;

use App\Models\User;
use App\Models\Warehouse;

class WarehousePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->company_id === null || $this->hasManagementRole($user);
    }

    public function view(User $user, Warehouse $warehouse): bool
    {
        return $this->canManageCompany($user, $warehouse->company_id);
    }

    public function create(User $user): bool
    {
        return $user->company_id === null || $this->hasManagementRole($user);
    }

    public function update(User $user, Warehouse $warehouse): bool
    {
        return $this->canManageCompany($user, $warehouse->company_id);
    }

    public function manageStatus(User $user, Warehouse $warehouse): bool
    {
        return $this->update($user, $warehouse);
    }

    public function manageDefault(User $user, Warehouse $warehouse): bool
    {
        return $this->update($user, $warehouse);
    }

    private function canManageCompany(User $user, int $companyId): bool
    {
        return $user->company_id === null || ($user->company_id === $companyId && $this->hasManagementRole($user));
    }

    private function hasManagementRole(User $user): bool
    {
        return $user->roles()->whereIn('slug', ['admin', 'manager'])->exists();
    }
}
