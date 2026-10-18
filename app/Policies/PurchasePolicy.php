<?php

namespace App\Policies;

use App\Models\Purchase;
use App\Models\User;

class PurchasePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('purchases.view');
    }

    public function view(User $user, Purchase $purchase): bool
    {
        return $this->canAccess($user, $purchase, 'purchases.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('purchases.create');
    }

    public function update(User $user, Purchase $purchase): bool
    {
        return $this->canAccess($user, $purchase, 'purchases.update');
    }

    public function delete(User $user, Purchase $purchase): bool
    {
        return $this->canAccess($user, $purchase, 'purchases.delete');
    }

    public function pay(User $user, Purchase $purchase): bool
    {
        return $this->canAccess($user, $purchase, 'purchases.pay');
    }

    public function returns(User $user, Purchase $purchase): bool
    {
        return $this->canAccess($user, $purchase, 'purchases.returns');
    }

    /**
     * Row-level isolation is enforced by ReportScope in the report service;
     * this ability only gates whether the report may be opened at all.
     */
    public function viewReports(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('purchases.view_reports');
    }

    public function export(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('purchases.export');
    }

    private function canAccess(User $user, Purchase $purchase, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $purchase->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
