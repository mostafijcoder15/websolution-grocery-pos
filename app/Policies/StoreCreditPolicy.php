<?php

namespace App\Policies;

use App\Models\Customer;
use App\Models\StoreCredit;
use App\Models\User;

class StoreCreditPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('store_credits.view');
    }

    public function view(User $user, StoreCredit $storeCredit): bool
    {
        return $this->canAccess($user, $storeCredit, 'store_credits.view');
    }

    /**
     * Customer-scoped wallet check. Accepts a Customer model, a
     * class-string (general capability probe) or nothing.
     */
    public function viewCustomer(User $user, mixed $customer = null): bool
    {
        if ($customer instanceof Customer) {
            if ($user->isPlatform()) {
                return true;
            }

            if ($user->company_id === null || $user->company_id !== $customer->company_id) {
                return false;
            }

            return $user->isCompanyAdmin() || $user->hasPermission('store_credits.view');
        }

        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('store_credits.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('store_credits.create');
    }

    public function adjust(User $user, StoreCredit $storeCredit): bool
    {
        return $this->canAccess($user, $storeCredit, 'store_credits.adjust');
    }

    public function use(User $user, StoreCredit $storeCredit): bool
    {
        return $this->canAccess($user, $storeCredit, 'store_credits.use');
    }

    public function refund(User $user, StoreCredit $storeCredit): bool
    {
        return $this->canAccess($user, $storeCredit, 'store_credits.refund');
    }

    public function delete(User $user, StoreCredit $storeCredit): bool
    {
        return $this->canAccess($user, $storeCredit, 'store_credits.delete');
    }

    private function canAccess(User $user, StoreCredit $storeCredit, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $storeCredit->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
