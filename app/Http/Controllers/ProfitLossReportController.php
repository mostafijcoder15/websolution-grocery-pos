<?php

namespace App\Http\Controllers;

use App\Http\Requests\Reports\ProfitLossReportRequest;
use App\Models\Branch;
use App\Models\Sale;
use App\Models\User;
use App\Services\ProfitLossReportService;
use App\Support\ReportScope;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class ProfitLossReportController extends Controller
{
    public function __construct(private readonly ProfitLossReportService $reports) {}

    public function index(ProfitLossReportRequest $request): Response
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        return Inertia::render('reports/profit-loss', [
            'filters' => $filters,
            'summary' => $this->reports->summary($user, $filters),
            'previous' => $this->reports->previousPeriod($user, $filters),
            'trend' => $this->reports->trend($user, $filters, (string) $filters['grain']),
            'expensesByCategory' => $this->reports->expensesByCategory($user, $filters),
            'expensesByBranch' => $this->reports->expensesByBranch($user, $filters),
            'byProduct' => $this->reports->byProduct($user, $filters),
            'branches' => $this->branchOptions($user),
        ]);
    }

    /**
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
}
