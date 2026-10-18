<?php

namespace App\Policies;

use App\Models\Discount;
use App\Models\User;

class DiscountPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('discounts.view');
    }

    public function view(User $user, Discount $discount): bool
    {
        return $this->canAccess($user, $discount, 'discounts.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('discounts.create');
    }

    public function update(User $user, Discount $discount): bool
    {
        return $this->canAccess($user, $discount, 'discounts.update');
    }

    public function delete(User $user, Discount $discount): bool
    {
        return $this->canAccess($user, $discount, 'discounts.delete');
    }

    public function assign(User $user, Discount $discount): bool
    {
        return $this->canAccess($user, $discount, 'discounts.assign')
            || $this->canAccess($user, $discount, 'discounts.update');
    }

    public function manageStatus(User $user, Discount $discount): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $discount->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('discounts.status') || $user->hasPermission('discounts.update');
    }

    private function canAccess(User $user, Discount $discount, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $discount->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
