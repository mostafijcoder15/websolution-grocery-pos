<?php

namespace App\Http\Controllers;

use App\Http\Requests\Reports\DeadStockReportRequest;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\DeadStockReport;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\DeadStockReportService;
use App\Support\DeadStockClassifier;
use App\Support\ReportScope;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class DeadStockReportController extends Controller
{
    public function __construct(private readonly DeadStockReportService $reports) {}

    public function index(DeadStockReportRequest $request): Response
    {
        Gate::authorize('viewReports', DeadStockReport::class);

        $user = $request->user();
        $defaults = $this->reports->defaults($user);
        $filters = $request->reportFilters();

        // The company's own default applies until the user picks a period.
        if (empty($filters['inactivity_days'])) {
            $filters['inactivity_days'] = $defaults['inactivity_days'];
        }

        if ($filters['low_turnover_qty'] === null) {
            $filters['low_turnover_qty'] = $defaults['low_turnover_qty'];
        }

        return Inertia::render('reports/dead-stock', [
            'filters' => $filters,
            'summary' => $this->reports->summary($user, $filters),
            'report' => $this->reports->report($user, $filters, (int) ($filters['per_page'] ?? 25)),
            'byCategory' => $this->reports->byCategory($user, $filters),
            'byBranch' => $this->reports->byBranch($user, $filters),
            'byWarehouse' => $this->reports->byWarehouse($user, $filters),
            'branches' => $this->branchOptions($user),
            'warehouses' => $this->warehouseOptions($user),
            'categories' => $this->categoryOptions($user),
            'brands' => $this->brandOptions($user),
            'periods' => DeadStockReportService::PERIODS,
            'classes' => DeadStockClassifier::CLASSES,
            'classLabels' => DeadStockClassifier::labels(),
            'defaults' => $defaults,
            'canExport' => $user->can('exportReports', DeadStockReport::class),
        ]);
    }

    public function export(DeadStockReportRequest $request): mixed
    {
        Gate::authorize('exportReports', DeadStockReport::class);

        $user = $request->user();
        $defaults = $this->reports->defaults($user);
        $filters = $request->reportFilters();

        if (empty($filters['inactivity_days'])) {
            $filters['inactivity_days'] = $defaults['inactivity_days'];
        }

        if ($filters['low_turnover_qty'] === null) {
            $filters['low_turnover_qty'] = $defaults['low_turnover_qty'];
        }

        $summary = $this->reports->summary($user, $filters);
        $rows = $this->reports->exportRows($user, $filters);

        $fileName = 'dead-stock-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($rows, $summary, $filters): void {
            $handle = fopen('php://output', 'wb');

            // Header block: generation time, the filters that produced the
            // file, and the summary totals, so a shared CSV is
            // self-describing and can never be mistaken for another run.
            fputcsv($handle, ['Dead Stock Report']);
            fputcsv($handle, ['Generated', now()->toDateTimeString()]);
            fputcsv($handle, ['Company', (string) ($summary['company_name'] ?? '—')]);
            fputcsv($handle, ['Inactivity period (days)', (string) $filters['inactivity_days']]);
            fputcsv($handle, ['Low turnover threshold (units)', (string) $filters['low_turnover_qty']]);
            fputcsv($handle, ['Branch', (string) ($filters['branch_id'] ?? 'All')]);
            fputcsv($handle, ['Warehouse', (string) ($filters['warehouse_id'] ?? 'All')]);
            fputcsv($handle, ['Category', (string) ($filters['category_id'] ?? 'All')]);
            fputcsv($handle, ['Brand', (string) ($filters['brand_id'] ?? 'All')]);
            fputcsv($handle, ['Product status', (string) ($filters['product_status'] ?: 'All')]);
            fputcsv($handle, ['Class', (string) ($filters['class'] ?: 'All')]);
            fputcsv($handle, ['Search', (string) ($filters['search'] ?? '')]);
            fputcsv($handle, []);
            fputcsv($handle, ['Totals']);
            fputcsv($handle, ['Dead stock products', (string) $summary['products']]);
            fputcsv($handle, ['Dead stock locations', (string) $summary['locations']]);
            fputcsv($handle, ['Dead stock units', (string) $summary['units']]);
            fputcsv($handle, ['Inventory cost value', (string) $summary['cost_value']]);
            fputcsv($handle, ['Potential retail value', (string) $summary['retail_value']]);
            fputcsv($handle, ['Potential margin', (string) $summary['potential_margin']]);
            fputcsv($handle, ['Never sold products', (string) $summary['never_sold']]);
            fputcsv($handle, ['Not sold in period', (string) $summary['inactive']]);
            fputcsv($handle, ['Low turnover', (string) $summary['low_turnover']]);
            fputcsv($handle, ['Expired batches', (string) $summary['expired']]);
            fputcsv($handle, ['Discontinued products', (string) $summary['inactive_product']]);
            fputcsv($handle, ['Insufficient history (excluded)', (string) $summary['insufficient_history']]);
            fputcsv($handle, ['No stock (excluded)', (string) $summary['zero_stock']]);
            fputcsv($handle, []);

            fputcsv($handle, [
                'Product', 'SKU', 'Code', 'Category', 'Brand', 'Branch', 'Warehouse',
                'Current Stock', 'Available', 'Unit', 'Last Qualifying Sale',
                'Days Since Sale', 'Last Purchase', 'Unit Inventory Cost',
                'Inventory Cost Value', 'Selling Price', 'Potential Retail Value',
                'Product Status', 'Classification', 'Last Movement',
            ]);

            foreach ($rows as $row) {
                fputcsv($handle, [
                    $row['product_name'],
                    $row['sku'],
                    $row['code'],
                    $row['category'],
                    $row['brand'],
                    $row['branch'],
                    $row['warehouse'],
                    $row['quantity'],
                    $row['available'],
                    $row['unit'],
                    $row['last_sale'] ?? 'Never',
                    $row['days_since_sale'] ?? '',
                    $row['last_purchase'] ?? '',
                    $row['unit_cost'],
                    $row['cost_value'],
                    $row['selling_price'],
                    $row['retail_value'],
                    $row['product_inactive'] ? 'Inactive' : 'Active',
                    $row['class_label'],
                    $row['last_movement'] ?? '',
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
     * @return Collection<int, Warehouse>
     */
    private function warehouseOptions(User $user): Collection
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
    private function categoryOptions(User $user): Collection
    {
        return Category::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name']);
    }

    /**
     * @return Collection<int, Brand>
     */
    private function brandOptions(User $user): Collection
    {
        return Brand::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name']);
    }
}
