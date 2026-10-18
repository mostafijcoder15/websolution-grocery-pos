<?php

namespace App\Policies;

use App\Models\CustomerGroup;
use App\Models\User;

class CustomerGroupPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('customer_groups.view');
    }

    public function view(User $user, CustomerGroup $group): bool
    {
        return $this->canAccess($user, $group, 'customer_groups.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('customer_groups.create');
    }

    public function update(User $user, CustomerGroup $group): bool
    {
        return $this->canAccess($user, $group, 'customer_groups.update');
    }

    public function delete(User $user, CustomerGroup $group): bool
    {
        return $this->canAccess($user, $group, 'customer_groups.delete');
    }

    public function manageStatus(User $user, CustomerGroup $group): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $group->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('customer_groups.status') || $user->hasPermission('customer_groups.update');
    }

    private function canAccess(User $user, CustomerGroup $group, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $group->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
