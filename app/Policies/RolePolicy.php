<?php

namespace App\Policies;

use App\Models\Role;
use App\Models\User;

class RolePolicy
{
    /**
     * Role management follows the existing slug-based convention
     * (platform super-admins and company admins) and additionally honors
     * granular permission grants, so access can later be delegated
     * without widening the admin role.
     */
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('roles.view');
    }

    public function view(User $user, Role $role): bool
    {
        return $this->canManage($user, $role, 'roles.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('roles.create');
    }

    public function update(User $user, Role $role): bool
    {
        return $this->canManage($user, $role, 'roles.update');
    }

    public function delete(User $user, Role $role): bool
    {
        return $this->canManage($user, $role, 'roles.delete');
    }

    public function assignUsers(User $user, Role $role): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        return $user->company_id === $role->company_id
            && ($user->isCompanyAdmin() || $user->hasPermission('roles.assign_users'));
    }

    private function canManage(User $user, Role $role, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $role->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
