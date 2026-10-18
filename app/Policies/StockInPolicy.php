<?php

namespace App\Policies;

use App\Models\StockIn;
use App\Models\User;

class StockInPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_in.view');
    }

    public function view(User $user, StockIn $stockIn): bool
    {
        return $this->canAccess($user, $stockIn, 'stock_in.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_in.create');
    }

    public function post(User $user, StockIn $stockIn): bool
    {
        return $this->canAccess($user, $stockIn, 'stock_in.post');
    }

    public function update(User $user, StockIn $stockIn): bool
    {
        return $this->canAccess($user, $stockIn, 'stock_in.create');
    }

    public function delete(User $user, StockIn $stockIn): bool
    {
        return $this->canAccess($user, $stockIn, 'stock_in.delete');
    }

    public function cancel(User $user, StockIn $stockIn): bool
    {
        return $this->canAccess($user, $stockIn, 'stock_in.cancel');
    }

    private function canAccess(User $user, StockIn $stockIn, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $stockIn->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
