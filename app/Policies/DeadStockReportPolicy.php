<?php

namespace App\Policies;

use App\Models\DeadStockReport;
use App\Models\User;

class DeadStockReportPolicy
{
    public function viewAny(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('dead_stock.view');
    }

    public function view(User $user, DeadStockReport $report): bool
    {
        return $this->canAccess($user, $report, 'dead_stock.view');
    }

    public function generate(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('dead_stock.generate');
    }

    public function resolve(User $user, DeadStockReport $report): bool
    {
        return $this->canAccess($user, $report, 'dead_stock.resolve');
    }

    public function export(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('dead_stock.export');
    }

    /**
     * Access to the LIVE dead stock valuation report.
     *
     * This is a separate capability from `dead_stock.view`, which gates the
     * point-in-time clearance snapshot. Reading a company's live inventory
     * valuation is a broader disclosure than reviewing a stored report, so
     * it carries its own permission slug.
     *
     * Tenancy is enforced by ReportScope inside DeadStockReportService.
     */
    public function viewReports(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('dead_stock.view_reports');
    }

    public function exportReports(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('dead_stock.export_reports');
    }

    private function canAccess(User $user, DeadStockReport $report, string $permission): bool
    {
        if ($user->isPlatform()) {
            return true;
        }

        if ($user->company_id === null || $user->company_id !== $report->company_id) {
            return false;
        }

        return $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
