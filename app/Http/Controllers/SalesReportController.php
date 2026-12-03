<?php

namespace App\Http\Controllers;

use App\Http\Requests\Reports\SalesReportRequest;
use App\Models\Branch;
use App\Models\Sale;
use App\Models\User;
use App\Services\SalesReportService;
use App\Support\ReportScope;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class SalesReportController extends Controller
{
    public function __construct(private readonly SalesReportService $reports) {}

    public function index(SalesReportRequest $request): Response
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        return Inertia::render('reports/sales', [
            'filters' => $filters,
            'summary' => $this->reports->summary($user, $filters),
            'previous' => $this->reports->comparison($user, $filters),
            'trend' => $this->reports->byDate($user, $filters, (string) $filters['grain']),
            'byProduct' => $this->reports->byProduct($user, $filters),
            'byCategory' => $this->reports->byCategory($user, $filters),
            'byCustomer' => $this->reports->byCustomer($user, $filters),
            'byCashier' => $this->reports->byCashier($user, $filters),
            'byBranch' => $this->reports->byBranch($user, $filters),
            'byPaymentMethod' => $this->reports->byPaymentMethod($user, $filters),
            'returns' => $this->reports->returnsReport($user, $filters),
            'branches' => $this->branchOptions($user),
            'cashiers' => $this->cashierOptions($user),
        ]);
    }

    /**
     * Branches the actor may actually filter by. A branch-restricted user is
     * shown only their own branch, so the filter can never offer a scope the
     * query would silently override.
     *
     * @return Collection<int, Branch>
     */
    private function branchOptions(User $user): Collection
    {
        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when(ReportScope::isBranchRestricted($user), fn ($query) => $query->whereKey($user->branch_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name']);
    }

    /**
     * Cashiers the actor may filter by, mirrored onto the same branch scope so
     * the dropdown cannot enumerate staff from a branch the actor cannot see.
     *
     * @return Collection<int, User>
     */
    private function cashierOptions(User $user): Collection
    {
        return User::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when(ReportScope::isBranchRestricted($user), fn ($query) => $query->where('branch_id', $user->branch_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name']);
    }
}
