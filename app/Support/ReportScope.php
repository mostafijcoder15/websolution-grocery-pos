<?php

namespace App\Support;

use App\Models\Branch;
use App\Models\User;
use Illuminate\Http\Exceptions\HttpResponseException;

/**
 * Centralized report tenancy rules.
 *
 * There are no Eloquent global scopes and no row-level security in this
 * application (MySQL has none), so company and branch isolation for reports
 * is applied per query. Every report re-implemented that logic slightly
 * differently and one of them let a branch-scoped user read another branch
 * by submitting an arbitrary `branch_id`.
 *
 * Two rules are enforced here so no report has to remember them:
 *
 * 1. A user who is scoped to a single branch is *always* restricted to that
 *    branch. A submitted `branch_id` cannot widen their scope.
 * 2. A submitted `branch_id` must belong to the actor's own company, so a
 *    manipulated id cannot reach another tenant's rows.
 *
 * Platform users hold `company_id === null` and legitimately span tenants;
 * they pass their submitted branch through unchanged.
 */
final class ReportScope
{
    /**
     * Resolve the branch a report must be restricted to.
     *
     * Returns null when the report should span every branch the actor can
     * see, and the branch id otherwise.
     *
     * @throws HttpResponseException when the submitted branch belongs to another company
     */
    public static function branchId(User $actor, mixed $requestedBranchId = null): ?int
    {
        if ($actor->isPlatform()) {
            return self::toBranchId($requestedBranchId);
        }

        if (self::isBranchRestricted($actor)) {
            return $actor->branch_id;
        }

        $branchId = self::toBranchId($requestedBranchId);

        if ($branchId === null) {
            return null;
        }

        $belongsToCompany = Branch::query()
            ->where('company_id', $actor->company_id)
            ->whereKey($branchId)
            ->exists();

        abort_unless($belongsToCompany, 422, 'The selected branch does not belong to your company.');

        return $branchId;
    }

    /**
     * Company id every report query must be restricted to, or null for
     * platform users who intentionally span tenants.
     */
    public static function companyId(User $actor): ?int
    {
        return $actor->company_id;
    }

    /**
     * A user is branch-restricted when they are assigned to a branch and
     * hold neither the company-admin nor the platform role.
     */
    public static function isBranchRestricted(User $actor): bool
    {
        if ($actor->company_id === null || $actor->branch_id === null) {
            return false;
        }

        // POS/report branch restrictions apply unless the IT firm granted
        // the company-wide "Access All Branches" permission.
        return ! $actor->hasPermission('company.access_all_branches');
    }

    private static function toBranchId(mixed $value): ?int
    {
        if ($value === null || $value === '') {
            return null;
        }

        return is_numeric($value) ? (int) $value : null;
    }
}
