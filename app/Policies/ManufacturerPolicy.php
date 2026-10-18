<?php

namespace App\Policies;

use App\Models\Manufacturer;
use App\Models\User;

class ManufacturerPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('manufacturers.view');
    }

    public function view(User $user, Manufacturer $manufacturer): bool
    {
        return $this->canAccess($user, $manufacturer, 'manufacturers.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('manufacturers.create');
    }

    public function update(User $user, Manufacturer $manufacturer): bool
    {
        return $this->canAccess($user, $manufacturer, 'manufacturers.update');
    }

    public function delete(User $user, Manufacturer $manufacturer): bool
    {
        return $this->canAccess($user, $manufacturer, 'manufacturers.delete');
    }

    public function manageStatus(User $user, Manufacturer $manufacturer): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $manufacturer->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('manufacturers.status') || $user->hasPermission('manufacturers.update');
    }

    private function canAccess(User $user, Manufacturer $manufacturer, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $manufacturer->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
