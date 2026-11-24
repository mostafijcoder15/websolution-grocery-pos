<?php

namespace App\Policies;

use App\Models\User;
use App\Models\Warehouse;

class WarehousePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->company_id === null || $user->hasPermission('warehouses.view');
    }

    public function view(User $user, Warehouse $warehouse): bool
    {
        return $this->canManageCompany($user, $warehouse->company_id, 'warehouses.view');
    }

    public function create(User $user): bool
    {
        return $user->company_id === null || $user->hasPermission('warehouses.create');
    }

    public function update(User $user, Warehouse $warehouse): bool
    {
        return $this->canManageCompany($user, $warehouse->company_id, 'warehouses.update');
    }

    public function manageStatus(User $user, Warehouse $warehouse): bool
    {
        return $this->update($user, $warehouse);
    }

    public function manageDefault(User $user, Warehouse $warehouse): bool
    {
        return $this->update($user, $warehouse);
    }

    private function canManageCompany(User $user, int $companyId, string $permission): bool
    {
        return $user->company_id === null
            || ($user->company_id === $companyId && $user->hasPermission($permission));
    }
}
