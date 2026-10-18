<?php

namespace App\Policies;

use App\Models\Coupon;
use App\Models\User;

class CouponPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('coupons.view');
    }

    public function view(User $user, Coupon $coupon): bool
    {
        return $this->canAccess($user, $coupon, 'coupons.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('coupons.create');
    }

    public function update(User $user, Coupon $coupon): bool
    {
        return $this->canAccess($user, $coupon, 'coupons.update');
    }

    public function delete(User $user, Coupon $coupon): bool
    {
        return $this->canAccess($user, $coupon, 'coupons.delete');
    }

    private function canAccess(User $user, Coupon $coupon, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $coupon->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
