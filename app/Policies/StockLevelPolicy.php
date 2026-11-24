<?php

namespace App\Policies;

use App\Models\StockLevel;
use App\Models\User;

class StockLevelPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->hasPermission('stock.view');
    }

    public function view(User $user, StockLevel $level): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $level->company_id) {
            return false;
        }

        return $user->hasPermission('stock.view');
    }
}
