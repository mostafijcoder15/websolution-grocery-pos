<?php

namespace App\Policies;

use App\Models\ProductPrice;
use App\Models\User;

class ProductPricePolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('product_prices.view');
    }

    public function view(User $user, ProductPrice $price): bool
    {
        return $this->canAccess($user, $price, 'product_prices.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('product_prices.create');
    }

    public function update(User $user, ProductPrice $price): bool
    {
        return $this->canAccess($user, $price, 'product_prices.update');
    }

    public function delete(User $user, ProductPrice $price): bool
    {
        return $this->canAccess($user, $price, 'product_prices.delete');
    }

    public function approve(User $user, ProductPrice $price): bool
    {
        return $this->canAccess($user, $price, 'product_prices.approve');
    }

    private function canAccess(User $user, ProductPrice $price, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        $companyId = $price->product?->company_id;

        if ($user->company_id === null || $companyId === null || $user->company_id !== $companyId) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
