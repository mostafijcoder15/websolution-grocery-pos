<?php

namespace App\Http\Controllers;

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\ExpiryStatus;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExpiryController extends Controller
{
    public const SORTS = ['expiry_asc', 'expiry_desc', 'qty_desc', 'qty_asc', 'value_desc', 'product'];

    public const PER_PAGE = [15, 25, 50, 100];

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Batch::class);

        $user = $request->user();
        $filters = $this->filters($request);
        $today = today()->toDateString();

        $batches = $this->baseQuery($user->company_id, $filters)
            ->with([
                'product:id,name,code,sku,unit_id',
                'product.unit:id,name,short_code',
                'warehouse:id,name,branch_id',
                'warehouse.branch:id,name',
            ])
            ->tap(fn ($query) => $this->applySorting($query, $filters['sort']))
            ->select('batches.*')
            ->paginate($filters['per_page'])
            ->withQueryString()
            ->through(fn (Batch $batch) => [...$batch->toArray(), ...$this->present($batch)]);

        return Inertia::render('inventory/expiry/index', [
            'batches' => $batches,
            'filters' => $filters,
            'summary' => $this->summary($user->company_id, $filters, $today),
            'statuses' => ExpiryStatus::labels(),
            'productOptions' => $this->productOptions($user),
            'warehouseOptions' => $this->warehouseOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'categoryOptions' => $this->categoryOptions($user),
            'brandOptions' => $this->brandOptions($user),
            'canExport' => $user->can('export', Batch::class),
        ]);
    }

    /** Filter-respecting CSV export, streamed in chunks, company scoped. */
    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('export', Batch::class);

        $user = $request->user();
        $filters = $this->filters($request);

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['Product', 'SKU', 'Batch', 'Expiry Date', 'Remaining Days', 'Status', 'Quantity', 'Unit', 'Warehouse', 'Branch', 'Unit Cost', 'Stock Value']);

            $this->baseQuery($user->company_id, $filters)
                ->with(['product:id,name,sku,unit_id', 'product.unit:id,short_code', 'warehouse:id,name,branch_id', 'warehouse.branch:id,name'])
                ->orderBy('batches.expiry_date')
                ->orderBy('batches.id')
                ->select('batches.*')
                ->chunk(1000, function ($batches) use ($handle): void {
                    foreach ($batches as $batch) {
                        $row = $this->present($batch);
                        fputcsv($handle, [
                            $row['product_name'],
                            $row['product_sku'],
                            $batch->batch_no,
                            $batch->expiry_date?->toDateString(),
                            $row['days_remaining'],
                            $row['status_label'],
                            $batch->remaining_qty,
                            $row['unit_code'],
                            $row['warehouse_name'],
                            $row['branch_name'],
                            $batch->unit_cost,
                            $row['stock_value'],
                        ]);
                    }
                });

            fclose($handle);
        }, 'expiry-tracking-'.now()->format('Ymd-His').'.csv', ['Content-Type' => 'text/csv']);
    }

    /** @return array<string, mixed> */
    private function filters(Request $request): array
    {
        $perPage = (int) $request->query('per_page', 15);
        $statusInput = $request->query('status');
        $status = in_array($statusInput, ExpiryStatus::STATUSES, true) ? $statusInput : null;

        return [
            'search' => trim((string) $request->query('search', '')),
            'status' => $statusInput === 'all' ? 'all' : $status,
            'bucket' => $request->query('bucket', $statusInput === 'all' || $status !== null ? null : 'risk_30'),
            'product' => $request->query('product'),
            'warehouse' => $request->query('warehouse'),
            'branch' => $request->query('branch'),
            'category' => $request->query('category'),
            'brand' => $request->query('brand'),
            'expiry_from' => $request->query('expiry_from'),
            'expiry_to' => $request->query('expiry_to'),
            'sort' => in_array($request->query('sort'), self::SORTS, true) ? $request->query('sort') : 'expiry_asc',
            'per_page' => in_array($perPage, self::PER_PAGE, true) ? $perPage : 15,
        ];
    }

    /** @param array<string, mixed> $filters */
    private function baseQuery(?int $companyId, array $filters): Builder
    {
        $search = $filters['search'];
        $today = today()->toDateString();
        $warning = today()->addDays(ExpiryStatus::WARNING_DAYS)->toDateString();
        $critical = today()->addDays(ExpiryStatus::CRITICAL_DAYS)->toDateString();

        $barcodeProductIds = $search !== ''
            ? ProductBarcode::query()
                ->where('product_barcodes.code', 'like', "%{$search}%")
                ->whereHas('product', fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('products.company_id', $companyId)))
                ->limit(200)
                ->pluck('product_barcodes.product_id')
                ->all()
            : [];

        return Batch::query()
            ->join('products', 'products.id', '=', 'batches.product_id')
            ->leftJoin('warehouses', 'warehouses.id', '=', 'batches.warehouse_id')
            ->when($companyId !== null, fn ($query) => $query->where('batches.company_id', $companyId))
            ->where('batches.remaining_qty', '>', 0)
            ->whereNotNull('batches.expiry_date')
            ->when($filters['status'] !== null, function ($query) use ($filters, $today, $warning, $critical): void {
                match ($filters['status']) {
                    'expired' => $query->whereDate('batches.expiry_date', '<', $today),
                    'today' => $query->whereDate('batches.expiry_date', '=', $today),
                    'critical' => $query->whereDate('batches.expiry_date', '>', $today)->whereDate('batches.expiry_date', '<=', $critical),
                    'soon' => $query->whereDate('batches.expiry_date', '>', $critical)->whereDate('batches.expiry_date', '<=', $warning),
                    'upcoming' => $query->whereDate('batches.expiry_date', '>', $warning),
                    default => null,
                };
            })
            ->when($filters['status'] === null, function ($query) use ($filters, $today): void {
                // Legacy bucket behavior preserved for existing clients.
                match ($filters['bucket']) {
                    'expired' => $query->whereDate('batches.expiry_date', '<', $today),
                    'week' => $query->whereDate('batches.expiry_date', '>=', $today)->whereDate('batches.expiry_date', '<=', today()->addDays(7)->toDateString()),
                    'days_60' => $query->whereDate('batches.expiry_date', '<=', today()->addDays(60)->toDateString()),
                    'all' => null,
                    default => $query->whereDate('batches.expiry_date', '<=', today()->addDays(30)->toDateString()),
                };
            })
            ->when($search !== '', function ($query) use ($search, $barcodeProductIds): void {
                $query->where(function ($query) use ($search, $barcodeProductIds): void {
                    $query->where('batches.batch_no', 'like', "%{$search}%")
                        ->orWhere('products.name', 'like', "%{$search}%")
                        ->orWhere('products.code', 'like', "%{$search}%")
                        ->orWhere('products.sku', 'like', "%{$search}%");

                    if ($barcodeProductIds !== []) {
                        $query->orWhereIn('batches.product_id', $barcodeProductIds);
                    }
                });
            })
            ->when(is_numeric($filters['product']), fn ($query) => $query->where('batches.product_id', (int) $filters['product']))
            ->when(is_numeric($filters['warehouse']), fn ($query) => $query->where('batches.warehouse_id', (int) $filters['warehouse']))
            ->when(is_numeric($filters['branch']), fn ($query) => $query->where('warehouses.branch_id', (int) $filters['branch']))
            ->when(is_numeric($filters['category']), fn ($query) => $query->where('products.category_id', (int) $filters['category']))
            ->when(is_numeric($filters['brand']), fn ($query) => $query->where('products.brand_id', (int) $filters['brand']))
            ->when($this->isDate($filters['expiry_from']), fn ($query) => $query->whereDate('batches.expiry_date', '>=', $filters['expiry_from']))
            ->when($this->isDate($filters['expiry_to']), fn ($query) => $query->whereDate('batches.expiry_date', '<=', $filters['expiry_to']));
    }

    private function applySorting(Builder $query, string $sort): void
    {
        match ($sort) {
            'expiry_desc' => $query->orderByDesc('batches.expiry_date')->orderByDesc('batches.id'),
            'qty_desc' => $query->orderByDesc('batches.remaining_qty')->orderBy('batches.expiry_date'),
            'qty_asc' => $query->orderBy('batches.remaining_qty')->orderBy('batches.expiry_date'),
            'value_desc' => $query->orderByRaw('batches.remaining_qty * batches.unit_cost DESC')->orderBy('batches.expiry_date'),
            'product' => $query->orderBy('products.name')->orderBy('batches.expiry_date'),
            default => $query->orderBy('batches.expiry_date')->orderBy('batches.id'),
        };
    }

    /** Backend-computed status, remaining days and value (app timezone). @return array<string, mixed> */
    private function present(Batch $batch): array
    {
        $classified = ExpiryStatus::classify($batch->expiry_date->toDateString());
        $qty = (string) ($batch->remaining_qty ?? 0);
        $cost = (string) ($batch->unit_cost ?? 0);

        return [
            'product_name' => $batch->product?->name,
            'product_sku' => $batch->product?->sku,
            'unit_code' => $batch->product?->unit?->short_code,
            'warehouse_name' => $batch->warehouse?->name,
            'branch_name' => $batch->warehouse?->branch?->name,
            'status' => $classified['key'],
            'status_label' => ExpiryStatus::label($classified['key']),
            'days_remaining' => $classified['days'],
            'remaining_text' => ExpiryStatus::remainingText($classified['days']),
            'stock_value' => bcmul($qty, $cost, 2),
        ];
    }

    /** @param array<string, mixed> $filters @return array<string, mixed> */
    private function summary(?int $companyId, array $filters, string $today): array
    {
        $warning = today()->addDays(ExpiryStatus::WARNING_DAYS)->toDateString();
        $critical = today()->addDays(ExpiryStatus::CRITICAL_DAYS)->toDateString();

        // Summary honors every filter except the status/bucket filter itself.
        $scoped = $filters;
        $scoped['status'] = null;
        $scoped['bucket'] = 'all';

        $base = fn () => $this->baseQuery($companyId, $scoped);

        $expired = (clone $base)()->whereDate('batches.expiry_date', '<', $today);
        $todayQ = (clone $base)()->whereDate('batches.expiry_date', '=', $today);
        $criticalQ = (clone $base)()->whereDate('batches.expiry_date', '>', $today)->whereDate('batches.expiry_date', '<=', $critical);
        $soon = (clone $base)()->whereDate('batches.expiry_date', '>', $critical)->whereDate('batches.expiry_date', '<=', $warning);
        $upcoming = (clone $base)()->whereDate('batches.expiry_date', '>', $warning);

        // Legacy dashboard keys preserved alongside the new taxonomy.
        return [
            'expired' => (clone $expired)->count(),
            'expired_qty' => (string) (clone $expired)->sum('batches.remaining_qty'),
            'expired_value' => bcadd((string) ((clone $expired)->selectRaw('SUM(batches.remaining_qty * batches.unit_cost) as v')->value('v') ?? 0), '0', 2),
            'today' => (clone $todayQ)->count(),
            'today_qty' => (string) (clone $todayQ)->sum('batches.remaining_qty'),
            'critical' => (clone $criticalQ)->count(),
            'critical_qty' => (string) (clone $criticalQ)->sum('batches.remaining_qty'),
            'soon' => (clone $soon)->count(),
            'soon_qty' => (string) (clone $soon)->sum('batches.remaining_qty'),
            'upcoming' => (clone $upcoming)->count(),
            'upcoming_qty' => (string) (clone $upcoming)->sum('batches.remaining_qty'),
            'week' => (clone $base)()->whereDate('batches.expiry_date', '>=', $today)->whereDate('batches.expiry_date', '<=', today()->addDays(7)->toDateString())->count(),
            'month' => (clone $base)()->whereDate('batches.expiry_date', '<=', today()->addDays(30)->toDateString())->count(),
            'at_risk_qty' => (string) (clone $base)()->whereDate('batches.expiry_date', '<=', today()->addDays(30)->toDateString())->sum('batches.remaining_qty'),
        ];
    }

    private function isDate(mixed $value): bool
    {
        return is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1;
    }

    /** @return array<int, array{id: int, name: string, code: string}> */
    private function productOptions(User $user): array
    {
        return Product::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'code'])
            ->map(fn (Product $product) => ['id' => $product->id, 'name' => $product->name, 'code' => $product->code])
            ->all();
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
}
