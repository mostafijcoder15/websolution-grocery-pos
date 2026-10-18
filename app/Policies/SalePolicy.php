<?php

namespace App\Policies;

use App\Models\Sale;
use App\Models\User;

class SalePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin()
            || $user->hasPermission('pos.view') || $user->hasPermission('pos.view_sales');
    }

    public function view(User $user, Sale $sale): bool
    {
        if (! $this->belongsToCompany($user, $sale)) {
            return false;
        }

        return $user->isPlatform() || $user->isCompanyAdmin()
            || $user->hasPermission('pos.view') || $user->hasPermission('pos.view_sales');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('pos.create');
    }

    public function hold(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin()
            || $user->hasPermission('pos.hold_sale') || $user->hasPermission('pos.create');
    }

    public function discount(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('pos.discount');
    }

    public function changePrice(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('pos.change_price');
    }

    public function createDue(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('pos.create_due');
    }

    public function cancel(User $user, Sale $sale): bool
    {
        if (! $this->belongsToCompany($user, $sale)) {
            return false;
        }

        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('pos.cancel_sale') || $user->hasPermission('sales.cancel');
    }

    public function collectPayment(User $user, Sale $sale): bool
    {
        if (! $this->belongsToCompany($user, $sale)) {
            return false;
        }

        return $user->isPlatform() || $user->isCompanyAdmin()
            || $user->hasPermission('customers.pay') || $user->hasPermission('sales.payment');
    }

    public function return(User $user, Sale $sale): bool
    {
        if (! $this->belongsToCompany($user, $sale)) {
            return false;
        }

        return $user->isPlatform() || $user->isCompanyAdmin()
            || $user->hasPermission('pos.refund') || $user->hasPermission('sales.return');
    }

    public function export(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin()
            || $user->hasPermission('pos.view_sales') || $user->hasPermission('sales.export');
    }

    private function belongsToCompany(User $user, Sale $sale): bool
    {
        return $user->isPlatform() || $user->company_id === $sale->company_id;
    }
}
