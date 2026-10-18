<?php

namespace App\Policies;

use App\Models\StockTake;
use App\Models\User;

class StockTakePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_takes.view');
    }

    public function view(User $user, StockTake $take): bool
    {
        return $this->canAccess($user, $take, 'stock_takes.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_takes.create');
    }

    public function count(User $user, StockTake $take): bool
    {
        return $this->canAccess($user, $take, 'stock_takes.count');
    }

    public function approve(User $user, StockTake $take): bool
    {
        return $this->canAccess($user, $take, 'stock_takes.approve');
    }

    public function cancel(User $user, StockTake $take): bool
    {
        return $this->canAccess($user, $take, 'stock_takes.cancel');
    }

    public function delete(User $user, StockTake $take): bool
    {
        return $this->canAccess($user, $take, 'stock_takes.delete');
    }

    private function canAccess(User $user, StockTake $take, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $take->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
