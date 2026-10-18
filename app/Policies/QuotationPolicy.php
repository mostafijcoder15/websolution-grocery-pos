<?php

namespace App\Policies;

use App\Models\Quotation;
use App\Models\User;

class QuotationPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin()
            || $user->hasPermission('pos.view_sales') || $user->hasPermission('sales.quotation');
    }

    public function view(User $user, Quotation $quotation): bool
    {
        if (! $this->belongsToCompany($user, $quotation)) {
            return false;
        }

        return $this->viewAny($user);
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin()
            || $user->hasPermission('pos.create') || $user->hasPermission('sales.quotation');
    }

    public function update(User $user, Quotation $quotation): bool
    {
        if (! $this->belongsToCompany($user, $quotation)) {
            return false;
        }

        return $this->create($user);
    }

    public function transition(User $user, Quotation $quotation): bool
    {
        return $this->update($user, $quotation);
    }

    public function discount(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('pos.discount');
    }

    public function convert(User $user, Quotation $quotation): bool
    {
        if (! $this->belongsToCompany($user, $quotation)) {
            return false;
        }

        return $user->isPlatform() || $user->isCompanyAdmin()
            || $user->hasPermission('sales.quotation_convert');
    }

    private function belongsToCompany(User $user, Quotation $quotation): bool
    {
        return $user->isPlatform() || $user->company_id === $quotation->company_id;
    }
}
