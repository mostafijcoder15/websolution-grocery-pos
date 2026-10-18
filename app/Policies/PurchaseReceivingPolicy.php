<?php

namespace App\Policies;

use App\Models\PurchaseReceiving;
use App\Models\User;

class PurchaseReceivingPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('purchases.view') || $user->hasPermission('purchases.receive');
    }

    public function view(User $user, PurchaseReceiving $receiving): bool
    {
        return $this->canAccess($user, $receiving, 'purchases.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('purchases.receive');
    }

    public function complete(User $user, PurchaseReceiving $receiving): bool
    {
        return $this->canAccess($user, $receiving, 'purchases.receive');
    }

    private function canAccess(User $user, PurchaseReceiving $receiving, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $receiving->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission) || $user->hasPermission('purchases.receive');
    }
}
