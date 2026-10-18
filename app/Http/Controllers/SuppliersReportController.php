<?php

namespace App\Http\Controllers;

use App\Http\Requests\Reports\SuppliersReportRequest;
use App\Models\Branch;
use App\Models\Supplier;
use App\Models\User;
use App\Services\SuppliersReportService;
use App\Support\ReportScope;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class SuppliersReportController extends Controller
{
    public function __construct(private readonly SuppliersReportService $reports) {}

    public function index(SuppliersReportRequest $request): Response
    {
        Gate::authorize('viewReports', Supplier::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        return Inertia::render('reports/suppliers', [
            'filters' => $filters,
            'summary' => $this->reports->summary($user, $filters),
            'aging' => $this->reports->aging($user, $filters),
            'trend' => $this->reports->trend($user, $filters, (string) $filters['grain']),
            'bySupplier' => $this->reports->bySupplier($user, $filters),
            'byProduct' => $this->reports->byProduct($user, $filters),
            'register' => $this->reports->register($user, $filters),
            'ledger' => $this->reports->ledger($user, $filters),
            'branches' => $this->branchOptions($user),
            'suppliers' => $this->supplierOptions($user),
            'ledgerTypes' => SuppliersReportRequest::LEDGER_TYPES,
            'canExport' => $user->can('export', Supplier::class),
        ]);
    }

    public function export(SuppliersReportRequest $request): mixed
    {
        Gate::authorize('export', Supplier::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        $fileName = 'suppliers-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'wb');

            fputcsv($handle, [
                'Purchase No', 'Date', 'Supplier', 'Branch',
                'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Due', 'Currency',
            ]);

            foreach ($this->reports->exportRows($user, $filters) as $row) {
                fputcsv($handle, [
                    $row->purchase_no,
                    $row->purchase_date,
                    $row->supplier,
                    $row->branch,
                    $row->subtotal,
                    $row->discount,
                    $row->tax,
                    $row->total,
                    $row->paid_amount,
                    $row->due_amount,
                    $row->currency_code,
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

    /**
     * @return Collection<int, Supplier>
     */
    private function supplierOptions(User $user): Collection
    {
        return Supplier::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name']);
    }
}
