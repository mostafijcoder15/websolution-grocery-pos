<?php

namespace App\Policies;

use App\Models\Currency;
use App\Models\User;

class CurrencyPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->company_id === null || $this->hasManagementRole($user);
    }

    public function view(User $user, Currency $currency): bool
    {
        return $user->company_id === null || $this->hasManagementRole($user);
    }

    public function create(User $user): bool
    {
        return $user->company_id === null || $this->isCompanyAdmin($user);
    }

    public function update(User $user, Currency $currency): bool
    {
        return $user->company_id === null || $this->isCompanyAdmin($user);
    }

    public function delete(User $user, Currency $currency): bool
    {
        return $user->company_id === null || $this->isCompanyAdmin($user);
    }

    private function hasManagementRole(User $user): bool
    {
        return $user->roles()->whereIn('slug', ['admin', 'manager'])->exists();
    }

    private function isCompanyAdmin(User $user): bool
    {
        return $user->company_id !== null && $user->roles()->where('slug', 'admin')->exists();
    }
}
