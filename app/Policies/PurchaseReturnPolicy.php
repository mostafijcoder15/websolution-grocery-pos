<?php

namespace App\Policies;

use App\Models\PurchaseReturn;
use App\Models\User;

class PurchaseReturnPolicy
{
    public function view(User $user, PurchaseReturn $return): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        return $user->company_id !== null
            && $user->company_id === $return->company_id
            && ($user->isCompanyAdmin() || $user->hasPermission('purchases.view') || $user->hasPermission('purchases.returns'));
    }

    public function cancel(User $user, PurchaseReturn $return): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        return $user->company_id !== null
            && $user->company_id === $return->company_id
            && ($user->isCompanyAdmin() || $user->hasPermission('purchases.returns'));
    }
}
