<?php

namespace App\Policies;

use App\Models\Currency;
use App\Models\User;

class CurrencyPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->company_id === null || $user->hasPermission('currencies.view');
    }

    public function view(User $user, Currency $currency): bool
    {
        return $user->company_id === null || $user->hasPermission('currencies.view');
    }

    public function create(User $user): bool
    {
        return $user->company_id === null || $user->hasPermission('currencies.create');
    }

    public function update(User $user, Currency $currency): bool
    {
        return $user->company_id === null || $user->hasPermission('currencies.update');
    }

    public function delete(User $user, Currency $currency): bool
    {
        return $user->company_id === null || $user->hasPermission('currencies.delete');
    }
}
