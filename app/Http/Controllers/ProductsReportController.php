<?php

namespace App\Http\Controllers;

use App\Http\Requests\Reports\ProductsReportRequest;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\ProductsReportService;
use App\Support\ReportScope;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class ProductsReportController extends Controller
{
    public function __construct(private readonly ProductsReportService $reports) {}

    public function index(ProductsReportRequest $request): Response
    {
        Gate::authorize('viewReports', Product::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        return Inertia::render('reports/products', [
            'filters' => $filters,
            'summary' => $this->reports->summary($user, $filters),
            'trend' => $this->reports->trend($user, $filters, (string) $filters['grain']),
            'byProduct' => $this->reports->byProduct($user, $filters),
            'byCategory' => $this->reports->byCategory($user, $filters),
            'byBrand' => $this->reports->byBrand($user, $filters),
            'leaderboard' => $this->reports->leaderboard($user, $filters),
            'branches' => $this->branchOptions($user),
            'warehouses' => $this->warehouseOptions($user),
            'categories' => $this->categoryOptions($user),
            'brands' => $this->brandOptions($user),
            'canExport' => $user->can('export', Product::class),
        ]);
    }

    public function export(ProductsReportRequest $request): mixed
    {
        Gate::authorize('export', Product::class);

        $user = $request->user();
        $filters = $request->reportFilters();

        $fileName = 'products-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'wb');

            fputcsv($handle, [
                'SKU', 'Product', 'Category', 'Brand',
                'Quantity', 'Returned', 'Unit Price', 'Unit Cost',
                'Discount', 'Tax', 'Line Total',
            ]);

            foreach ($this->reports->exportRows($user, $filters) as $row) {
                fputcsv($handle, [
                    $row->sku,
                    $row->product_name,
                    $row->category,
                    $row->brand,
                    $row->quantity,
                    $row->returned_quantity,
                    $row->unit_price,
                    $row->cost_price,
                    $row->discount,
                    $row->tax_amount,
                    $row->line_total,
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
