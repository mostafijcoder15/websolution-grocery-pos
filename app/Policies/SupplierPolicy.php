<?php

namespace App\Policies;

use App\Models\Supplier;
use App\Models\User;

class SupplierPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('suppliers.view');
    }

    public function view(User $user, Supplier $supplier): bool
    {
        return $this->canAccess($user, $supplier, 'suppliers.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('suppliers.create');
    }

    public function update(User $user, Supplier $supplier): bool
    {
        return $this->canAccess($user, $supplier, 'suppliers.update');
    }

    public function delete(User $user, Supplier $supplier): bool
    {
        return $this->canAccess($user, $supplier, 'suppliers.delete');
    }

    public function assignProducts(User $user, Supplier $supplier): bool
    {
        return $this->canAccess($user, $supplier, 'suppliers.assign_products');
    }

    public function manageStatus(User $user, Supplier $supplier): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $supplier->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('suppliers.status') || $user->hasPermission('suppliers.update');
    }

    /**
     * Tenancy for the suppliers report is enforced by ReportScope inside
     * SuppliersReportService; these abilities only gate access itself.
     */
    public function viewReports(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('suppliers.view_reports');
    }

    public function export(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('suppliers.export');
    }

    private function canAccess(User $user, Supplier $supplier, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $supplier->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
