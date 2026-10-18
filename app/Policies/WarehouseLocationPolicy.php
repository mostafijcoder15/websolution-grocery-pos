<?php

namespace App\Policies;

use App\Models\User;
use App\Models\WarehouseLocation;

class WarehouseLocationPolicy
{
    public function view(User $user, WarehouseLocation $location): bool
    {
        return $user->company_id === null || ($user->company_id === $location->company_id && $this->hasManagementRole($user));
    }

    public function create(User $user): bool
    {
        return $user->company_id === null || $this->hasManagementRole($user);
    }

    public function update(User $user, WarehouseLocation $location): bool
    {
        return $this->view($user, $location);
    }

    private function hasManagementRole(User $user): bool
    {
        return $user->roles()->whereIn('slug', ['admin', 'manager'])->exists();
    }
}
