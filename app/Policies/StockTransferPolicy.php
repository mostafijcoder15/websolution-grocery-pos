<?php

namespace App\Policies;

use App\Models\StockTransfer;
use App\Models\User;

class StockTransferPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_transfers.view');
    }

    public function view(User $user, StockTransfer $transfer): bool
    {
        return $this->canAccess($user, $transfer, 'stock_transfers.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_transfers.create');
    }

    public function update(User $user, StockTransfer $transfer): bool
    {
        return $this->canAccess($user, $transfer, 'stock_transfers.update');
    }

    public function dispatch(User $user, StockTransfer $transfer): bool
    {
        return $this->canAccess($user, $transfer, 'stock_transfers.dispatch');
    }

    public function receive(User $user, StockTransfer $transfer): bool
    {
        return $this->canAccess($user, $transfer, 'stock_transfers.receive');
    }

    public function cancel(User $user, StockTransfer $transfer): bool
    {
        return $this->canAccess($user, $transfer, 'stock_transfers.cancel');
    }

    public function delete(User $user, StockTransfer $transfer): bool
    {
        return $this->canAccess($user, $transfer, 'stock_transfers.delete');
    }

    private function canAccess(User $user, StockTransfer $transfer, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $transfer->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
