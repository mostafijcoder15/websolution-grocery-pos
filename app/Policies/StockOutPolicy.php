<?php

namespace App\Policies;

use App\Models\StockOut;
use App\Models\User;

class StockOutPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_out.view');
    }

    public function view(User $user, StockOut $stockOut): bool
    {
        return $this->canAccess($user, $stockOut, 'stock_out.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_out.create');
    }

    public function update(User $user, StockOut $stockOut): bool
    {
        return $this->canAccess($user, $stockOut, 'stock_out.create');
    }

    public function confirm(User $user, StockOut $stockOut): bool
    {
        return $this->canAccess($user, $stockOut, 'stock_out.confirm');
    }

    public function cancel(User $user, StockOut $stockOut): bool
    {
        return $this->canAccess($user, $stockOut, 'stock_out.cancel');
    }

    public function delete(User $user, StockOut $stockOut): bool
    {
        return $this->canAccess($user, $stockOut, 'stock_out.delete');
    }

    private function canAccess(User $user, StockOut $stockOut, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $stockOut->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
