<?php

namespace App\Policies;

use App\Models\Tax;
use App\Models\User;

class TaxPolicy
{
    public function viewAny(User $user): bool
    {
        return $this->canGenerally($user, 'taxes.view');
    }

    public function view(User $user, Tax $tax): bool
    {
        return $this->canAccess($user, $tax, 'taxes.view');
    }

    public function create(User $user): bool
    {
        return $this->canGenerally($user, 'taxes.create');
    }

    public function update(User $user, Tax $tax): bool
    {
        return $this->canAccess($user, $tax, 'taxes.update');
    }

    public function delete(User $user, Tax $tax): bool
    {
        return $this->canAccess($user, $tax, 'taxes.delete');
    }

    public function assign(User $user, Tax $tax): bool
    {
        return $this->canAccess($user, $tax, 'taxes.assign');
    }

    public function manageStatus(User $user, Tax $tax): bool
    {
        return $this->canAccess($user, $tax, 'taxes.status') || $this->canAccess($user, $tax, 'taxes.update');
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }

    private function canAccess(User $user, Tax $tax, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        return $user->company_id !== null
            && $user->company_id === $tax->company_id
            && ($user->isCompanyAdmin() || $user->hasPermission($permission));
    }
}
