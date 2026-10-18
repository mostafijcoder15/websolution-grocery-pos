<?php

namespace App\Policies;

use App\Models\UnitConversion;
use App\Models\User;

class UnitConversionPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('unit_conversions.view');
    }

    public function view(User $user, UnitConversion $conversion): bool
    {
        return $this->canAccess($user, $conversion, 'unit_conversions.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('unit_conversions.create');
    }

    public function update(User $user, UnitConversion $conversion): bool
    {
        return $this->canAccess($user, $conversion, 'unit_conversions.update');
    }

    public function delete(User $user, UnitConversion $conversion): bool
    {
        return $this->canAccess($user, $conversion, 'unit_conversions.delete');
    }

    private function canAccess(User $user, UnitConversion $conversion, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $conversion->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
