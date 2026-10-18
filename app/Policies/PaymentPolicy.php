<?php

namespace App\Policies;

use App\Models\User;

class PaymentPolicy
{
    /**
     * Row-level tenancy for the payments report is enforced by ReportScope
     * inside PaymentsReportService; these abilities only gate whether the
     * report may be opened or exported at all.
     */
    public function viewReports(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('sales.payments_report');
    }

    public function export(User $user): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('sales.payments_export');
    }
}
