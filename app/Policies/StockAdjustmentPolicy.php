<?php

namespace App\Policies;

use App\Models\StockAdjustment;
use App\Models\User;

class StockAdjustmentPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_adjustments.view');
    }

    public function view(User $user, StockAdjustment $adjustment): bool
    {
        return $this->canAccess($user, $adjustment, 'stock_adjustments.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('stock_adjustments.create');
    }

    public function approve(User $user, StockAdjustment $adjustment): bool
    {
        return $this->canAccess($user, $adjustment, 'stock_adjustments.approve');
    }

    public function update(User $user, StockAdjustment $adjustment): bool
    {
        return $this->canAccess($user, $adjustment, 'stock_adjustments.create');
    }

    public function cancel(User $user, StockAdjustment $adjustment): bool
    {
        return $this->canAccess($user, $adjustment, 'stock_adjustments.cancel');
    }

    public function delete(User $user, StockAdjustment $adjustment): bool
    {
        return $this->canAccess($user, $adjustment, 'stock_adjustments.delete');
    }

    private function canAccess(User $user, StockAdjustment $adjustment, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $adjustment->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
