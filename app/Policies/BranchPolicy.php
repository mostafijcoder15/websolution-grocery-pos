<?php

namespace App\Policies;

use App\Models\Branch;
use App\Models\User;

class BranchPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->company_id === null || $this->hasManagementRole($user);
    }

    public function view(User $user, Branch $branch): bool
    {
        return $this->canManageCompany($user, $branch->company_id);
    }

    public function create(User $user): bool
    {
        return $user->company_id === null || $this->hasManagementRole($user);
    }

    public function update(User $user, Branch $branch): bool
    {
        return $this->canManageCompany($user, $branch->company_id);
    }

    public function delete(User $user, Branch $branch): bool
    {
        return false;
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
