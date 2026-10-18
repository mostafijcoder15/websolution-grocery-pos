<?php

namespace App\Http\Controllers;

use App\Models\Branch;
use App\Models\Product;
use App\Models\StockMovement;
use App\Models\User;
use App\Models\Warehouse;
use App\Support\StockMovementMeta;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class StockMovementController extends Controller
{
    public const MOVEMENT_TYPES = ['IN', 'OUT'];

    public const SORTS = ['latest', 'oldest', 'qty_desc', 'qty_asc', 'product'];

    public const PER_PAGE = [15, 25, 50, 100];

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', StockMovement::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $movements = $this->baseQuery($user->company_id, $filters)
            ->with([
                'product:id,name,code,sku',
                'batch:id,batch_no',
                'warehouse:id,name,branch_id',
                'warehouse.branch:id,name',
                'branch:id,name',
                'creator:id,name',
            ])
            ->tap(fn ($query) => $this->applySorting($query, $filters['sort']))
            ->select('stock_movements.*')
            ->paginate($filters['per_page'])
            ->withQueryString();

        return Inertia::render('inventory/movements/index', [
            'movements' => $movements,
            'filters' => $filters,
            'summary' => $this->summary($user->company_id, $filters),
            'referenceTypes' => StockMovementMeta::references(),
            'productOptions' => $this->productOptions($user),
            'warehouseOptions' => $this->warehouseOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'userOptions' => $this->userOptions($user),
            'canExport' => $user->can('export', StockMovement::class),
        ]);
    }

    public function show(Request $request, StockMovement $movement): Response
    {
        Gate::authorize('view', $movement);
        $this->ensureScoped($request, $movement);

        $movement->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'product:id,name,code,sku,category_id,brand_id,unit_id',
            'product.category:id,name',
            'product.brand:id,name',
            'product.unit:id,name,short_code',
            'product.primaryBarcode:product_id,code',
            'batch:id,batch_no,expiry_date',
            'creator:id,name',
        ]);

        $sourceRoute = StockMovementMeta::sourceRoute($movement->reference_type);

        return Inertia::render('inventory/movements/show', [
            'movement' => $movement,
            'referenceLabel' => StockMovementMeta::referenceLabel($movement->reference_type),
            'sourceHref' => $sourceRoute !== null && $movement->reference_id !== null
                ? route($sourceRoute, $movement->reference_id, false)
                : null,
        ]);
    }

    /** Filter-respecting CSV export, streamed in chunks, company scoped. */
    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('export', StockMovement::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $fileName = 'stock-movements-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['Date', 'Product', 'SKU', 'Reference', 'Warehouse', 'Branch', 'Direction', 'Quantity', 'Unit Cost', 'Total Cost', 'Balance After', 'User']);

            $this->baseQuery($user->company_id, $filters)
                ->with(['product:id,name,sku', 'warehouse:id,name', 'branch:id,name', 'creator:id,name'])
                ->orderBy('stock_movements.id')
                ->select('stock_movements.*')
                ->chunk(1000, function ($movements) use ($handle): void {
                    foreach ($movements as $movement) {
                        fputcsv($handle, [
                            $movement->created_at?->format('Y-m-d H:i:s'),
                            $movement->product?->name,
                            $movement->product?->sku,
                            $movement->reference_no,
                            $movement->warehouse?->name,
                            $movement->branch?->name,
                            $movement->movement_type,
                            $movement->quantity,
                            $movement->unit_cost,
                            bcmul((string) ($movement->quantity ?? 0), (string) ($movement->unit_cost ?? 0), 2),
                            $movement->balance_after,
                            $movement->creator?->name,
                        ]);
                    }
                });

            fclose($handle);
        }, $fileName, ['Content-Type' => 'text/csv']);
    }

    /** @return array<string, mixed> */
    private function filters(Request $request): array
    {
        $perPage = (int) $request->query('per_page', 15);

        return [
            'search' => trim((string) $request->query('search', '')),
            'type' => $request->query('type'),
            'reference' => $request->query('reference'),
            'product' => $request->query('product'),
            'warehouse' => $request->query('warehouse'),
            'branch' => $request->query('branch'),
            'user' => $request->query('user'),
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'sort' => in_array($request->query('sort'), self::SORTS, true) ? $request->query('sort') : 'latest',
            'per_page' => in_array($perPage, self::PER_PAGE, true) ? $perPage : 15,
        ];
    }

    /** @param array<string, mixed> $filters */
    private function baseQuery(?int $companyId, array $filters): Builder
    {
        $search = $filters['search'];

        return StockMovement::query()
            ->join('products', 'products.id', '=', 'stock_movements.product_id')
            ->when($companyId !== null, fn ($query) => $query->where('stock_movements.company_id', $companyId))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('products.name', 'like', "%{$search}%")
                    ->orWhere('products.code', 'like', "%{$search}%")
                    ->orWhere('products.sku', 'like', "%{$search}%")
                    ->orWhere('stock_movements.reference_no', 'like', "%{$search}%")
                    ->orWhere('stock_movements.reason', 'like', "%{$search}%");
            }))
            ->when(in_array($filters['type'], self::MOVEMENT_TYPES, true), fn ($query) => $query->where('stock_movements.movement_type', $filters['type']))
            ->when(array_key_exists($filters['reference'], StockMovementMeta::references()), fn ($query) => $query->where('stock_movements.reference_type', $filters['reference']))
            ->when(is_numeric($filters['product']), fn ($query) => $query->where('stock_movements.product_id', (int) $filters['product']))
            ->when(is_numeric($filters['warehouse']), fn ($query) => $query->where('stock_movements.warehouse_id', (int) $filters['warehouse']))
            ->when(is_numeric($filters['branch']), fn ($query) => $query->where('stock_movements.branch_id', (int) $filters['branch']))
            ->when(is_numeric($filters['user']), fn ($query) => $query->where('stock_movements.created_by', (int) $filters['user']))
            ->when($this->isDate($filters['from']), fn ($query) => $query->whereDate('stock_movements.created_at', '>=', $filters['from']))
            ->when($this->isDate($filters['to']), fn ($query) => $query->whereDate('stock_movements.created_at', '<=', $filters['to']));
    }

    private function applySorting(Builder $query, string $sort): void
    {
        match ($sort) {
            'oldest' => $query->orderBy('stock_movements.id'),
            'qty_desc' => $query->orderByDesc('stock_movements.quantity')->orderByDesc('stock_movements.id'),
            'qty_asc' => $query->orderBy('stock_movements.quantity')->orderByDesc('stock_movements.id'),
            'product' => $query->orderBy('products.name')->orderByDesc('stock_movements.id'),
            default => $query->orderByDesc('stock_movements.id'),
        };
    }

    /** @param array<string, mixed> $filters @return array<string, string> */
    private function summary(?int $companyId, array $filters): array
    {
        $in = (clone $this->baseQuery($companyId, $filters))
            ->where('stock_movements.movement_type', 'IN');

        $out = (clone $this->baseQuery($companyId, $filters))
            ->where('stock_movements.movement_type', 'OUT');

        $total = (clone $this->baseQuery($companyId, $filters))->count();
        $inQty = (string) $in->sum('stock_movements.quantity');
        $outQty = (string) $out->sum('stock_movements.quantity');
        $inValue = (string) $in->sum(DB::raw('stock_movements.quantity * stock_movements.unit_cost'));
        $outValue = (string) $out->sum(DB::raw('stock_movements.quantity * stock_movements.unit_cost'));

        // `quantity` is a magnitude and the direction lives in
        // `movement_type`, so the net figure is a plain subtraction of the
        // two signed directions. Summing across both directions and calling
        // it a net would cancel a receipt against a matching issue and hide
        // real churn.
        return [
            'total' => $total,
            'in_qty' => $inQty,
            'out_qty' => $outQty,
            'net_qty' => bcsub($inQty, $outQty, 3),
            'in_value' => bcadd($inValue, '0', 2),
            'out_value' => bcadd($outValue, '0', 2),
            'net_value' => bcsub(bcadd($inValue, '0', 2), bcadd($outValue, '0', 2), 2),
        ];
    }

    private function isDate(mixed $value): bool
    {
        return is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1;
    }

    private function ensureScoped(Request $request, StockMovement $movement): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $movement->company_id, 404);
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
    private function userOptions(User $user): array
    {
        return User::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (User $staff) => ['id' => $staff->id, 'name' => $staff->name])
            ->all();
    }
}
