<?php

namespace App\Policies;

use App\Models\Branch;
use App\Models\User;

class BranchPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->company_id === null || $user->hasPermission('branches.view');
    }

    public function view(User $user, Branch $branch): bool
    {
        return $this->canManageCompany($user, $branch->company_id, 'branches.view');
    }

    /**
     * Only the platform super-admin (the software IT firm, company_id
     * === null) may add branches. Company admins cannot — the platform
     * provisions companies and their branches.
     */
    public function create(User $user): bool
    {
        return $user->isPlatform();
    }

    public function update(User $user, Branch $branch): bool
    {
        return $this->canManageCompany($user, $branch->company_id, 'branches.update');
    }

    /**
     * Only the platform super-admin (company_id === null) may delete a
     * branch, and only an otherwise-empty one — see BranchService::delete.
     */
    public function delete(User $user, Branch $branch): bool
    {
        return $user->isPlatform();
    }

    private function canManageCompany(User $user, int $companyId, string $permission): bool
    {
        return $user->company_id === null
            || ($user->company_id === $companyId && $user->hasPermission($permission));
    }
}
