<?php

namespace App\Policies;

use App\Models\Promotion;
use App\Models\User;

class PromotionPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('promotions.view');
    }

    public function view(User $user, Promotion $promotion): bool
    {
        return $this->canAccess($user, $promotion, 'promotions.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('promotions.create');
    }

    public function update(User $user, Promotion $promotion): bool
    {
        return $this->canAccess($user, $promotion, 'promotions.update');
    }

    public function delete(User $user, Promotion $promotion): bool
    {
        return $this->canAccess($user, $promotion, 'promotions.delete');
    }

    public function manageStatus(User $user, Promotion $promotion): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $promotion->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('promotions.status') || $user->hasPermission('promotions.update');
    }

    private function canAccess(User $user, Promotion $promotion, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $promotion->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
