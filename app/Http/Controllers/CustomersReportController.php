<?php

namespace App\Http\Controllers;

use App\Http\Requests\Reports\CustomersReportRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\User;
use App\Services\CustomersReportService;
use App\Support\ReportScope;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CustomersReportController extends Controller
{
    public function __construct(private readonly CustomersReportService $reports) {}

    public function index(CustomersReportRequest $request): Response
    {
        Gate::authorize('viewReports', Customer::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        return Inertia::render('reports/customers', [
            'filters' => $filters,
            'summary' => $this->reports->summary($user, $filters),
            'byCustomer' => $this->reports->byCustomer($user, $filters),
            'byPaymentMethod' => $this->reports->byPaymentMethod($user, $filters),
            'leaders' => $this->reports->leaders($user, $filters),
            'register' => $this->reports->register($user, $filters),
            'branches' => $this->branchOptions($user),
            'canExport' => $user->can('export', Customer::class),
        ]);
    }

    public function export(CustomersReportRequest $request): mixed
    {
        Gate::authorize('export', Customer::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        $fileName = 'customers-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'wb');

            fputcsv($handle, [
                'Invoice', 'Date', 'Customer', 'Phone',
                'Total', 'Paid', 'Due', 'Payment Status',
            ]);

            foreach ($this->reports->exportRows($user, $filters) as $row) {
                fputcsv($handle, [
                    $row->sale_no,
                    $row->sale_date,
                    $row->customer,
                    $row->phone,
                    $row->total,
                    $row->paid_amount,
                    $row->due_amount,
                    $row->payment_status,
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
