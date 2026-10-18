<?php

namespace App\Policies;

use App\Models\PurchaseOrder;
use App\Models\User;

class PurchaseOrderPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('purchase_orders.view');
    }

    public function view(User $user, PurchaseOrder $order): bool
    {
        return $this->canAccess($user, $order, 'purchase_orders.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('purchase_orders.create');
    }

    public function update(User $user, PurchaseOrder $order): bool
    {
        return $this->canAccess($user, $order, 'purchase_orders.update');
    }

    public function delete(User $user, PurchaseOrder $order): bool
    {
        return $this->canAccess($user, $order, 'purchase_orders.delete');
    }

    public function transition(User $user, PurchaseOrder $order): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $order->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('purchase_orders.status');
    }

    private function canAccess(User $user, PurchaseOrder $order, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $order->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
