<?php

namespace App\Http\Controllers;

use App\Http\Requests\Reports\PurchasesReportRequest;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Purchase;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PurchasesReportService;
use App\Support\ReportScope;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class PurchasesReportController extends Controller
{
    public function __construct(private readonly PurchasesReportService $reports) {}

    public function index(PurchasesReportRequest $request): Response
    {
        Gate::authorize('viewAny', Purchase::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        return Inertia::render('reports/purchases', [
            'filters' => $filters,
            'summary' => $this->reports->summary($user, $filters),
            'trend' => $this->reports->byDate($user, $filters, (string) $filters['grain']),
            'bySupplier' => $this->reports->bySupplier($user, $filters),
            'byProduct' => $this->reports->byProduct($user, $filters),
            'byCategory' => $this->reports->byCategory($user, $filters),
            'byBranch' => $this->reports->byBranch($user, $filters),
            'returns' => $this->reports->returnsReport($user, $filters),
            'invoices' => $this->reports->invoices($user, $filters, (int) ($filters['per_page'] ?? 25)),
            'branches' => $this->branchOptions($user),
            'warehouses' => $this->warehouseOptions($user),
            'categories' => $this->categoryOptions($user),
            'canExport' => $user->can('export', Purchase::class),
        ]);
    }

    /**
     * Streamed CSV export.
     *
     * Runs through the same {@see PurchasesReportRequest::reportFilters()}
     * and the same scope as the screen, so the file always matches what the
     * user was looking at.
     */
    public function export(PurchasesReportRequest $request): mixed
    {
        Gate::authorize('export', Purchase::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        $fileName = 'purchases-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'wb');

            fputcsv($handle, [
                'Purchase No', 'Date', 'Supplier', 'Branch',
                'Subtotal', 'Discount', 'Tax', 'Shipping', 'Total',
                'Paid', 'Due', 'Currency',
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
                    $row->shipping_cost,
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
    private function branchOptions(User $user)
    {
        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when(ReportScope::isBranchRestricted($user), fn ($query) => $query->whereKey($user->branch_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name']);
    }

    /**
     * @return Collection<int, Warehouse>
     */
    private function warehouseOptions(User $user)
    {
        return Warehouse::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when(
                ReportScope::isBranchRestricted($user),
                fn ($query) => $query->where('branch_id', $user->branch_id)
            )
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name']);
    }

    /**
     * @return Collection<int, Category>
     */
    private function categoryOptions(User $user)
    {
        return Category::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name']);
    }
}
