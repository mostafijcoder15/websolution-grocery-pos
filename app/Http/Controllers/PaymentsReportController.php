<?php

namespace App\Http\Controllers;

use App\Http\Requests\Reports\PaymentsReportRequest;
use App\Models\Branch;
use App\Models\Payment;
use App\Models\User;
use App\Services\PaymentsReportService;
use App\Support\ReportScope;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class PaymentsReportController extends Controller
{
    public function __construct(private readonly PaymentsReportService $reports) {}

    public function index(PaymentsReportRequest $request): Response
    {
        Gate::authorize('viewReports', Payment::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        return Inertia::render('reports/payments', [
            'filters' => $filters,
            'summary' => $this->reports->summary($user, $filters),
            'bySource' => $this->reports->bySource($user, $filters),
            'byMethod' => $this->reports->byMethod($user, $filters),
            'byBranch' => $this->reports->byBranch($user, $filters),
            'trend' => $this->reports->byDate($user, $filters, (string) $filters['grain']),
            'register' => $this->reports->register($user, $filters),
            'supplierRegister' => $this->reports->supplierRegister($user, $filters),
            'branches' => $this->branchOptions($user),
            'methods' => PaymentsReportService::methods(),
            'canExport' => $user->can('export', Payment::class),
        ]);
    }

    public function export(PaymentsReportRequest $request): mixed
    {
        Gate::authorize('export', Payment::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        $fileName = 'payments-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'wb');

            fputcsv($handle, [
                'Paid At', 'Branch', 'Method', 'Direction', 'Status',
                'Amount', 'Currency', 'Reference', 'Handled By',
            ]);

            foreach ($this->reports->exportRows($user, $filters) as $row) {
                fputcsv($handle, [
                    $row->paid_at,
                    $row->branch,
                    $row->payment_method,
                    $row->direction,
                    $row->status,
                    $row->amount,
                    $row->currency_code,
                    $row->reference_no,
                    $row->received_by,
                ]);
            }

            fclose($handle);
        }, $fileName, ['Content-Type' => 'text/csv']);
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
