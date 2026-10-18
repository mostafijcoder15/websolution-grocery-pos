<?php

namespace App\Http\Controllers;

use App\Http\Requests\DeadStock\GenerateDeadStockRequest;
use App\Http\Requests\DeadStock\ResolveDeadStockRequest;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\DeadStockReport;
use App\Models\StockLevel;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\DeadStockService;
use App\Support\ExpiryStatus;
use App\Support\FlashToast;
use App\Support\ReportScope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class DeadStockController extends Controller
{
    public const SORTS = ['inactive_desc', 'inactive_asc', 'value_desc', 'value_asc', 'product'];

    public const PER_PAGE = [15, 25, 50, 100];

    public function __construct(private readonly DeadStockService $deadStockService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', DeadStockReport::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $reports = $this->baseQuery($user->company_id, $filters)
            ->with([
                'product:id,name,code,sku,unit_id',
                'product.unit:id,name,short_code',
                'batch:id,batch_no,expiry_date',
                'warehouse:id,name,branch_id',
                'warehouse.branch:id,name',
                'resolvedBy:id,name',
            ])
            ->tap(fn ($query) => $this->applySorting($query, $filters['sort']))
            ->select('dead_stock_reports.*')
            ->paginate($filters['per_page'])
            ->withQueryString();

        return Inertia::render('inventory/dead-stock/index', [
            'reports' => $reports,
            'filters' => $filters,
            'summary' => $this->summary($user->company_id, $filters),
            'warehouseOptions' => $this->warehouseOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'categoryOptions' => $this->categoryOptions($user),
            'brandOptions' => $this->brandOptions($user),
            'canGenerate' => $user->can('generate', DeadStockReport::class),
            'canResolve' => $this->canGenerally($user, 'dead_stock.resolve'),
            'canExport' => $user->can('export', DeadStockReport::class),
        ]);
    }

    public function show(Request $request, DeadStockReport $report): Response
    {
        Gate::authorize('view', $report);
        $this->ensureScoped($request, $report);

        $report->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'product:id,name,code,sku,category_id,brand_id,unit_id',
            'product.category:id,name',
            'product.brand:id,name',
            'product.unit:id,name,short_code',
            'product.primaryBarcode:product_id,code',
            'batch:id,batch_no,expiry_date,manufacturing_date,remaining_qty,unit_cost,supplier_id',
            'batch.supplier:id,name',
            'resolvedBy:id,name',
        ]);

        // Live position alongside the snapshot so stale reports stay honest.
        $level = StockLevel::query()
            ->where('company_id', $report->company_id)
            ->where('warehouse_id', $report->warehouse_id)
            ->where('product_id', $report->product_id)
            ->when($report->batch_id === null, fn ($query) => $query->whereNull('batch_id'), fn ($query) => $query->where('batch_id', $report->batch_id))
            ->first();

        $expiry = $report->batch?->expiry_date !== null
            ? ExpiryStatus::classify($report->batch->expiry_date->toDateString())
            : null;

        return Inertia::render('inventory/dead-stock/show', [
            'report' => $report,
            'live' => $level !== null ? [
                'quantity' => $level->quantity,
                'reserved_quantity' => $level->reserved_quantity,
                'available' => bcsub((string) ($level->quantity ?? 0), (string) ($level->reserved_quantity ?? 0), 3),
                'avg_cost' => $level->avg_cost,
                'last_sold_at' => $level->last_sold_at,
                'last_received_at' => $level->last_received_at,
            ] : null,
            'expiry' => $expiry !== null ? [
                'key' => $expiry['key'],
                'label' => ExpiryStatus::label($expiry['key']),
                'text' => ExpiryStatus::remainingText($expiry['days']),
            ] : null,
            'canResolve' => $this->canGenerally($request->user(), 'dead_stock.resolve') && $report->resolved_by === null,
        ]);
    }

    public function generate(GenerateDeadStockRequest $request): RedirectResponse
    {
        $validated = $request->validated();

        $result = $this->deadStockService->generate($request->user(), $validated['slow_days'], $validated['obsolete_days']);
        FlashToast::success("Dead stock snapshot complete — {$result['flagged']} of {$result['scanned']} lines flagged.");

        return to_route('inventory.dead-stock.index');
    }

    public function resolve(ResolveDeadStockRequest $request, DeadStockReport $report): RedirectResponse
    {
        $this->ensureScoped($request, $report);

        $this->deadStockService->resolve($request->user(), $report, $request->validated()['action_taken']);
        FlashToast::success('Clearance action recorded.');

        return back();
    }

    /** Filter-respecting CSV export, streamed in chunks, company scoped. */
    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('export', DeadStockReport::class);

        $user = $request->user();
        $filters = $this->filters($request);

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['Product', 'SKU', 'Category', 'Batch', 'Warehouse', 'Branch', 'Current Stock', 'Last Sale', 'Days Inactive', 'Unit Cost', 'Stock Value', 'Status', 'Resolved By']);

            $this->baseQuery($user->company_id, $filters)
                ->with(['product:id,name,sku,category_id', 'product.category:id,name', 'batch:id,batch_no', 'warehouse:id,name', 'branch:id,name', 'resolvedBy:id,name'])
                ->orderBy('dead_stock_reports.id')
                ->select('dead_stock_reports.*')
                ->chunk(1000, function ($reports) use ($handle): void {
                    foreach ($reports as $report) {
                        fputcsv($handle, [
                            $report->product?->name,
                            $report->product?->sku,
                            $report->product?->category?->name,
                            $report->batch?->batch_no,
                            $report->warehouse?->name,
                            $report->branch?->name,
                            $report->current_stock,
                            $report->last_sold_date?->toDateString(),
                            $report->days_since_sale,
                            $report->current_stock !== null && $report->current_stock != 0
                                ? bcdiv((string) ($report->stock_value ?? 0), (string) $report->current_stock, 4)
                                : null,
                            $report->stock_value,
                            $report->status,
                            $report->resolvedBy?->name,
                        ]);
                    }
                });

            fclose($handle);
        }, 'dead-stock-'.now()->format('Ymd-His').'.csv', ['Content-Type' => 'text/csv']);
    }

    /** @return array<string, mixed> */
    private function filters(Request $request): array
    {
        $perPage = (int) $request->query('per_page', 15);

        return [
            'search' => trim((string) $request->query('search', '')),
            'status' => $request->query('status'),
            'warehouse' => $request->query('warehouse'),
            'branch' => $request->query('branch'),
            'category' => $request->query('category'),
            'brand' => $request->query('brand'),
            'resolution' => $request->query('resolution'),
            'report_date' => is_string($request->query('report_date')) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $request->query('report_date')) === 1
                ? $request->query('report_date')
                : null,
            'sort' => in_array($request->query('sort'), self::SORTS, true) ? $request->query('sort') : 'inactive_desc',
            'per_page' => in_array($perPage, self::PER_PAGE, true) ? $perPage : 15,
        ];
    }

    /** @param array<string, mixed> $filters */
    private function baseQuery(?int $companyId, array $filters): Builder
    {
        // Branch isolation was missing here entirely: the query was company
        // scoped only, so a branch assigned manager saw every branch's dead
        // stock, and a submitted branch id was accepted unchecked.
        $branchId = ReportScope::branchId(request()->user(), $filters['branch'] ?? null);

        return DeadStockReport::query()
            ->join('products', 'products.id', '=', 'dead_stock_reports.product_id')
            ->leftJoin('warehouses', 'warehouses.id', '=', 'dead_stock_reports.warehouse_id')
            ->when($companyId !== null, fn ($query) => $query->where('dead_stock_reports.company_id', $companyId))
            ->when($branchId !== null, fn ($query) => $query->where('dead_stock_reports.branch_id', $branchId))
            ->when($filters['search'] !== '', fn ($query) => $query->where(function ($query) use ($filters): void {
                $search = $filters['search'];
                $query->where('products.name', 'like', "%{$search}%")
                    ->orWhere('products.code', 'like', "%{$search}%")
                    ->orWhere('products.sku', 'like', "%{$search}%");
            }))
            ->when(in_array($filters['status'], DeadStockService::STATUSES, true), fn ($query) => $query->where('dead_stock_reports.status', $filters['status']))
            // Without this, a product flagged on three different days was
            // counted three times: the table keeps one row per product per
            // day and the query aggregated every day's snapshot at once.
            ->when(! empty($filters['report_date']), fn ($query) => $query->whereDate('dead_stock_reports.report_date', $filters['report_date']))
            ->when(empty($filters['report_date']), fn ($query) => $query->whereRaw('dead_stock_reports.id IN (
                SELECT latest.id FROM dead_stock_reports latest
                WHERE latest.company_id = dead_stock_reports.company_id
                  AND latest.product_id = dead_stock_reports.product_id
                  AND latest.report_date = (SELECT MAX(newest.report_date) FROM dead_stock_reports newest
                                           WHERE newest.company_id = dead_stock_reports.company_id
                                             AND newest.product_id = dead_stock_reports.product_id)
            )'))
            ->when(is_numeric($filters['warehouse']), fn ($query) => $query->where('dead_stock_reports.warehouse_id', (int) $filters['warehouse']))
            ->when(is_numeric($filters['branch']), fn ($query) => $query->where('warehouses.branch_id', (int) $filters['branch']))
            ->when(is_numeric($filters['category']), fn ($query) => $query->where('products.category_id', (int) $filters['category']))
            ->when(is_numeric($filters['brand']), fn ($query) => $query->where('products.brand_id', (int) $filters['brand']))
            ->when($filters['resolution'] === 'open', fn ($query) => $query->whereNull('dead_stock_reports.resolved_by'))
            ->when($filters['resolution'] === 'resolved', fn ($query) => $query->whereNotNull('dead_stock_reports.resolved_by'));
    }

    private function applySorting(Builder $query, string $sort): void
    {
        match ($sort) {
            'inactive_asc' => $query->orderBy('dead_stock_reports.days_since_sale')->orderByDesc('dead_stock_reports.id'),
            'value_desc' => $query->orderByDesc('dead_stock_reports.stock_value')->orderByDesc('dead_stock_reports.id'),
            'value_asc' => $query->orderBy('dead_stock_reports.stock_value')->orderByDesc('dead_stock_reports.id'),
            'product' => $query->orderBy('products.name')->orderByDesc('dead_stock_reports.id'),
            default => $query->orderByRaw('dead_stock_reports.days_since_sale IS NULL, dead_stock_reports.days_since_sale DESC')->orderByDesc('dead_stock_reports.id'),
        };
    }

    /** @param array<string, mixed> $filters @return array<string, mixed> */
    private function summary(?int $companyId, array $filters): array
    {
        // The tiles were computed from a different population than the rows
        // underneath them, so they could not be reconciled. Both now come
        // from the same base query.
        $base = fn () => $this->baseQuery($companyId, $filters)->whereNull('dead_stock_reports.resolved_by');

        return [
            'open' => (clone $base)()->count(),
            'slow' => (clone $base)()->where('dead_stock_reports.status', 'slow_moving')->count(),
            'obsolete' => (clone $base)()->where('dead_stock_reports.status', 'obsolete')->count(),
            'expired' => (clone $base)()->where('dead_stock_reports.status', 'expired')->count(),
            'never_sold' => (clone $base)()->where('dead_stock_reports.status', 'never_sold')->count(),
            'open_value' => bcadd((string) (clone $base)()->sum('dead_stock_reports.stock_value'), '0', 2),
            'open_qty' => bcadd((string) (clone $base)()->sum('dead_stock_reports.current_stock'), '0', 3),
        ];
    }

    /** @return array<int, array{id: int, name: string}> */
    private function warehouseOptions(User $user): array
    {
        return Warehouse::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('warehouses.company_id', $user->company_id))
            ->where('warehouses.is_active', true)
            ->orderBy('warehouses.name')
            ->limit(200)
            ->get(['warehouses.id', 'warehouses.name'])
            ->map(fn (Warehouse $warehouse) => ['id' => $warehouse->id, 'name' => $warehouse->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function branchOptions(User $user): array
    {
        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function categoryOptions(User $user): array
    {
        return Category::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Category $category) => ['id' => $category->id, 'name' => $category->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function brandOptions(User $user): array
    {
        return Brand::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Brand $brand) => ['id' => $brand->id, 'name' => $brand->name])
            ->all();
    }

    private function ensureScoped(Request $request, DeadStockReport $report): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $report->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
