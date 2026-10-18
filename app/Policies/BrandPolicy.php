<?php

namespace App\Policies;

use App\Models\Brand;
use App\Models\User;

class BrandPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('brands.view');
    }

    public function view(User $user, Brand $brand): bool
    {
        return $this->canAccess($user, $brand, 'brands.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('brands.create');
    }

    public function update(User $user, Brand $brand): bool
    {
        return $this->canAccess($user, $brand, 'brands.update');
    }

    public function delete(User $user, Brand $brand): bool
    {
        return $this->canAccess($user, $brand, 'brands.delete');
    }

    public function manageStatus(User $user, Brand $brand): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $brand->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('brands.status') || $user->hasPermission('brands.update');
    }

    private function canAccess(User $user, Brand $brand, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $brand->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
