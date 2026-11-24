<?php

namespace App\Policies;

use App\Models\User;
use App\Models\WarehouseLocation;

class WarehouseLocationPolicy
{
    public function view(User $user, WarehouseLocation $location): bool
    {
        return $user->company_id === null
            || ($user->company_id === $location->company_id && $user->hasPermission('warehouses.view'));
    }

    public function create(User $user): bool
    {
        return $user->company_id === null || $user->hasPermission('warehouses.create');
    }

    public function update(User $user, WarehouseLocation $location): bool
    {
        return $this->view($user, $location);
    }
}
