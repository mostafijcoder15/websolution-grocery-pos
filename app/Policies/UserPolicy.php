<?php

namespace App\Policies;

use App\Models\User;

class UserPolicy
{
    /**
     * Platform users (no company) are system-level administrators.
     * Company admins manage their own company; branch managers have
     * read access plus limited status control inside their own branch.
     */
    public function viewAny(User $user): bool
    {
        return $this->isPlatform($user) || $user->hasPermission('users.view');
    }

    public function view(User $user, User $target): bool
    {
        if ($this->isPlatform($user)) {
            return true;
        }

        if ($user->id === $target->id) {
            return true;
        }

        if (! $this->isSameCompany($user, $target)) {
            return false;
        }

        if ($user->hasPermission('users.view')) {
            return true;
        }

        return $this->isBranchManager($user) && $this->isSameBranch($user, $target);
    }

    public function create(User $user): bool
    {
        return $this->isPlatform($user) || $user->hasPermission('users.create');
    }

    public function update(User $user, User $target): bool
    {
        if ($this->isPlatform($user)) {
            return true;
        }

        if (! $this->isSameCompany($user, $target)) {
            return false;
        }

        if ($user->hasPermission('users.update')) {
            return true;
        }

        // Branch managers may update basic profile fields of users in
        // their own branch, but never administrators and never access
        // assignment (role/company/branch) — enforced separately.
        return $this->isBranchManager($user)
            && $this->isSameBranch($user, $target)
            && ! $this->isCompanyAdmin($target);
    }

    /**
     * Changing role, company or branch assignment. Restricted to
     * platform admins and company admins acting inside their company.
     */
    public function assignAccess(User $user, User $target): bool
    {
        if ($this->isPlatform($user)) {
            return true;
        }

        return $this->isSameCompany($user, $target) && $user->hasPermission('roles.assign_users');
    }

    public function toggleStatus(User $user, User $target): bool
    {
        return $this->update($user, $target);
    }

    /**
     * Password resets set a brand-new credential without asking for the
     * current one, so a non-admin grantee may never reset an active
     * administrator's account. The gate and the middleware both honor the
     * granular `users.reset_password` grant for staff accounts.
     */
    public function resetPassword(User $user, User $target): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if (! $this->isSameCompany($user, $target)) {
            return false;
        }

        if ($target->isCompanyAdmin() && ! $user->hasPermission('users.update')) {
            return false;
        }

        return $user->hasPermission('users.reset_password');
    }

    public function delete(User $user, User $target): bool
    {
        if ($user->id === $target->id) {
            return false;
        }

        if ($this->isPlatform($user)) {
            return true;
        }

        return $this->isPlatform($user) || ($this->isSameCompany($user, $target) && $user->hasPermission('users.delete'));
    }

    public function restore(User $user, User $target): bool
    {
        if ($this->isPlatform($user)) {
            return true;
        }

        return $this->isSameCompany($user, $target) && $user->hasPermission('users.delete');
    }

    public function isPlatform(User $user): bool
    {
        return $user->company_id === null;
    }

    private function isSameCompany(User $user, User $target): bool
    {
        return $user->company_id !== null && $user->company_id === $target->company_id;
    }

    private function isSameBranch(User $user, User $target): bool
    {
        return $user->branch_id !== null && $user->branch_id === $target->branch_id;
    }

    private function isCompanyAdmin(User $user): bool
    {
        return $user->roles()->where('slug', 'admin')->exists();
    }

    private function isBranchManager(User $user): bool
    {
        return $user->roles()->where('slug', 'manager')->exists();
    }
}
