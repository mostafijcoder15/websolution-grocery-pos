<?php

namespace App\Policies;

use App\Models\Customer;
use App\Models\User;

class CustomerPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('customers.view');
    }

    public function view(User $user, Customer $customer): bool
    {
        return $this->canAccess($user, $customer, 'customers.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('customers.create');
    }

    public function update(User $user, Customer $customer): bool
    {
        return $this->canAccess($user, $customer, 'customers.update');
    }

    public function delete(User $user, Customer $customer): bool
    {
        return $this->canAccess($user, $customer, 'customers.delete');
    }

    public function manageStatus(User $user, Customer $customer): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $customer->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('customers.status') || $user->hasPermission('customers.update');
    }

    /**
     * Collecting a due payment. Distinct from `view`: a user allowed to see
     * a customer is not automatically allowed to take their money.
     */
    public function pay(User $user, Customer $customer): bool
    {
        return $this->canAccess($user, $customer, 'customers.pay');
    }

    /**
     * Customer wallet visibility (gift cards, store credit, loyalty). Kept
     * separate from `view` because a customer can be visible in the list
     * without their stored balances being visible.
     */
    public function viewCustomer(User $user, Customer $customer): bool
    {
        return $this->canAccess($user, $customer, 'customers.view');
    }

    /**
     * Tenancy for the customers report is enforced by ReportScope inside
     * CustomersReportService; these abilities only gate access itself.
     */
    public function viewReports(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('customers.view_reports');
    }

    public function export(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('customers.export');
    }

    private function canAccess(User $user, Customer $customer, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $customer->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
