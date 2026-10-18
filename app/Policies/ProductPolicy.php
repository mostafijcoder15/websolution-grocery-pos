<?php

namespace App\Policies;

use App\Models\Product;
use App\Models\User;

class ProductPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('products.view');
    }

    public function view(User $user, Product $product): bool
    {
        return $this->canAccess($user, $product, 'products.view');
    }

    public function create(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('products.create');
    }

    public function update(User $user, Product $product): bool
    {
        return $this->canAccess($user, $product, 'products.update');
    }

    public function delete(User $user, Product $product): bool
    {
        return $this->canAccess($user, $product, 'products.delete');
    }

    public function manageStatus(User $user, Product $product): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $product->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('products.status') || $user->hasPermission('products.update');
    }

    public function restore(User $user, Product $product): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $product->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission('products.restore') || $user->hasPermission('products.delete');
    }

    /**
     * Tenancy for the products report is enforced by ReportScope inside
     * ProductsReportService; these abilities only gate access to the report
     * itself, so they deliberately take no model argument.
     */
    public function viewReports(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('products.view_reports');
    }

    public function export(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('products.export');
    }

    private function canAccess(User $user, Product $product, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $product->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
