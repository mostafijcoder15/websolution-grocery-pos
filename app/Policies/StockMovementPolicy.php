<?php

namespace App\Policies;

use App\Models\StockMovement;
use App\Models\User;

class StockMovementPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_movements.view');
    }

    public function view(User $user, StockMovement $movement): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $movement->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('stock_movements.view');
    }

    public function export(User $user): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('stock_movements.export');
    }
}
