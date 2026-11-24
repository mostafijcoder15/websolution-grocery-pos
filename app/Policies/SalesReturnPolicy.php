<?php

namespace App\Policies;

use App\Models\SalesReturn;
use App\Models\User;

class SalesReturnPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform()
            || $user->hasPermission('pos.view_sales') || $user->hasPermission('sales.return');
    }

    public function view(User $user, SalesReturn $salesReturn): bool
    {
        if (! $this->belongsToCompany($user, $salesReturn)) {
            return false;
        }

        return $user->isPlatform()
            || $user->hasPermission('pos.view_sales') || $user->hasPermission('sales.return');
    }

    public function update(User $user, SalesReturn $salesReturn): bool
    {
        if (! $this->belongsToCompany($user, $salesReturn)) {
            return false;
        }

        return $salesReturn->status === 'draft'
            && ($user->isPlatform()
                || $user->hasPermission('sales.return'));
    }

    public function delete(User $user, SalesReturn $salesReturn): bool
    {
        if (! $this->belongsToCompany($user, $salesReturn)) {
            return false;
        }

        return $salesReturn->status === 'draft'
            && ($user->isPlatform()
                || $user->hasPermission('sales.return'));
    }

    public function cancel(User $user, SalesReturn $salesReturn): bool
    {
        if (! $this->belongsToCompany($user, $salesReturn)) {
            return false;
        }

        return $user->isPlatform()
            || $user->hasPermission('pos.refund') || $user->hasPermission('sales.refund');
    }

    public function refund(User $user, SalesReturn $salesReturn): bool
    {
        if (! $this->belongsToCompany($user, $salesReturn)) {
            return false;
        }

        return $user->isPlatform()
            || $user->hasPermission('pos.refund') || $user->hasPermission('sales.refund');
    }

    public function approve(User $user, SalesReturn $salesReturn): bool
    {
        if (! $this->belongsToCompany($user, $salesReturn)) {
            return false;
        }

        return $user->isPlatform()
            || $user->hasPermission('sales.approve_return');
    }

    private function belongsToCompany(User $user, SalesReturn $salesReturn): bool
    {
        return $user->isPlatform() || $user->company_id === $salesReturn->company_id;
    }
}
