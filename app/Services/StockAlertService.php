<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\ProductBarcode;
use App\Models\StockLevel;
use App\Models\Warehouse;
use Illuminate\Contracts\Pagination\LengthAwarePaginator;
use Illuminate\Database\Eloquent\Builder as EloquentBuilder;
use Illuminate\Support\Facades\DB;

class StockAlertService
{
    public const TYPES = ['out_of_stock', 'expired', 'failed_qc', 'low_stock', 'expiring_soon'];

    public const SORTS = ['severity', 'name', 'stock_asc', 'stock_desc'];

    /**
     * Paginated alert lines derived from the live inventory source of truth.
     *
     * Levels drive out/low stock; batches drive expired/failed-QC/expiring.
     * Nothing is persisted: every row is classified from current state.
     *
     * @param  array{search?: ?string, type?: ?string, warehouse?: ?string, branch?: ?string, category?: ?string, brand?: ?string, sort?: ?string}  $filters
     */
    public function paginate(?int $companyId, array $filters, int $perPage = 15): LengthAwarePaginator
    {
        $search = trim((string) ($filters['search'] ?? ''));
        $type = $filters['type'] ?? null;
        $sort = in_array($filters['sort'] ?? null, self::SORTS, true) ? $filters['sort'] : 'severity';
        $warehouseId = $this->scopedId('warehouses', $filters['warehouse'] ?? null, $companyId);
        $branchId = $this->scopedId('branches', $filters['branch'] ?? null, $companyId);
        $categoryId = $this->scopedId('categories', $filters['category'] ?? null, $companyId);
        $brandId = $this->scopedId('brands', $filters['brand'] ?? null, $companyId);
        $barcodeProductIds = $search !== '' ? $this->barcodeProductIds($companyId, $search) : [];

        $union = $this->outOfStock($companyId)
            ->unionAll($this->lowStock($companyId))
            ->unionAll($this->expired($companyId))
            ->unionAll($this->failedQc($companyId))
            ->unionAll($this->expiringSoon($companyId));

        $query = DB::query()
            ->fromSub($union, 'alerts')
            ->leftJoin('warehouses', 'warehouses.id', '=', 'alerts.warehouse_id')
            ->when(in_array($type, self::TYPES, true), fn ($query) => $query->where('alerts.type', $type))
            ->when($warehouseId !== null, fn ($query) => $query->where('alerts.warehouse_id', $warehouseId))
            ->when($branchId !== null, fn ($query) => $query->where('warehouses.branch_id', $branchId))
            ->when($categoryId !== null, fn ($query) => $query->where('alerts.category_id', $categoryId))
            ->when($brandId !== null, fn ($query) => $query->where('alerts.brand_id', $brandId))
            ->when($search !== '', function ($query) use ($search, $barcodeProductIds): void {
                $query->where(function ($query) use ($search, $barcodeProductIds): void {
                    $query->where('alerts.product_name', 'like', "%{$search}%")
                        ->orWhere('alerts.product_code', 'like', "%{$search}%")
                        ->orWhere('alerts.product_sku', 'like', "%{$search}%")
                        ->orWhere('alerts.batch_no', 'like', "%{$search}%");

                    if ($barcodeProductIds !== []) {
                        $query->orWhereIn('alerts.product_id', $barcodeProductIds);
                    }
                });
            });

        match ($sort) {
            'name' => $query->orderBy('alerts.product_name')->orderBy('alerts.severity'),
            'stock_asc' => $query->orderBy('alerts.quantity')->orderBy('alerts.severity'),
            'stock_desc' => $query->orderByDesc('alerts.quantity')->orderBy('alerts.severity'),
            default => $query->orderBy('alerts.severity')->orderByDesc('alerts.alert_key'),
        };

        return $query
            ->select('alerts.*', 'warehouses.name as warehouse_name', 'warehouses.branch_id as branch_id')
            ->paginate($perPage)
            ->withQueryString();
    }

    /**
     * Summary counts honoring every filter except the alert-type filter
     * itself, so cards stay consistent with the visible table scope.
     *
     * @param  array{search?: ?string, warehouse?: ?string, branch?: ?string, category?: ?string, brand?: ?string}  $filters
     * @return array<string, int>
     */
    public function summary(?int $companyId, array $filters): array
    {
        $today = today()->toDateString();
        $search = trim((string) ($filters['search'] ?? ''));
        $warehouseId = $this->scopedId('warehouses', $filters['warehouse'] ?? null, $companyId);
        $branchId = $this->scopedId('branches', $filters['branch'] ?? null, $companyId);
        $categoryId = $this->scopedId('categories', $filters['category'] ?? null, $companyId);
        $brandId = $this->scopedId('brands', $filters['brand'] ?? null, $companyId);
        $barcodeProductIds = $search !== '' ? $this->barcodeProductIds($companyId, $search) : [];

        $levels = fn () => $this->filteredLevels($companyId, $search, $barcodeProductIds, $warehouseId, $branchId, $categoryId, $brandId);
        $batches = fn () => $this->filteredBatches($companyId, $search, $barcodeProductIds, $warehouseId, $branchId, $categoryId, $brandId);

        $out = (clone $levels())->where('stock_levels.quantity', '<=', 0)->count();
        $low = (clone $levels())->where('stock_levels.quantity', '>', 0)
            ->whereRaw('stock_levels.quantity <= COALESCE(products.reorder_level, products.min_stock, 0)')
            ->whereRaw('COALESCE(products.reorder_level, products.min_stock, 0) > 0')->count();
        $expired = (clone $batches)()->whereNotNull('batches.expiry_date')->whereDate('batches.expiry_date', '<', $today)->count();
        $failed = (clone $batches)()->where('batches.qc_status', 'failed')->count();
        $expiring = (clone $batches)()->whereNotNull('batches.expiry_date')
            ->whereDate('batches.expiry_date', '>=', $today)
            ->whereDate('batches.expiry_date', '<=', today()->addDays(30)->toDateString())->count();

        return [
            'total' => $out + $low + $expired + $failed + $expiring,
            'out_of_stock' => $out,
            'low_stock' => $low,
            'expired' => $expired,
            'failed_qc' => $failed,
            'expiring_soon' => $expiring,
        ];
    }

    /** @return array<int, array{id: int, name: string}> */
    public function warehouseOptions(?int $companyId): array
    {
        return Warehouse::query()
            ->when($companyId !== null, fn ($query) => $query->where('warehouses.company_id', $companyId))
            ->where('warehouses.is_active', true)
            ->orderBy('warehouses.name')
            ->limit(200)
            ->get(['warehouses.id', 'warehouses.name'])
            ->map(fn (Warehouse $warehouse) => ['id' => $warehouse->id, 'name' => $warehouse->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    public function branchOptions(?int $companyId): array
    {
        return Branch::query()
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    public function categoryOptions(?int $companyId): array
    {
        return Category::query()
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Category $category) => ['id' => $category->id, 'name' => $category->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    public function brandOptions(?int $companyId): array
    {
        return Brand::query()
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Brand $brand) => ['id' => $brand->id, 'name' => $brand->name])
            ->all();
    }

    /**
     * Company-scoped filter id. Unknown ids from another tenant collapse to
     * -1 so they match nothing instead of leaking across companies.
     */
    private function scopedId(string $table, mixed $value, ?int $companyId): ?int
    {
        if (! is_numeric($value)) {
            return null;
        }

        $exists = DB::table($table)
            ->when($companyId !== null, fn ($query) => $query->where('company_id', $companyId))
            ->where('id', (int) $value)
            ->exists();

        return $exists ? (int) $value : -1;
    }

    /** @return array<int, int> */
    private function barcodeProductIds(?int $companyId, string $search): array
    {
        return ProductBarcode::query()
            ->where('product_barcodes.code', 'like', "%{$search}%")
            ->whereHas('product', fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('products.company_id', $companyId)))
            ->limit(200)
            ->pluck('product_barcodes.product_id')
            ->all();
    }

    private function productColumns(string $levelSelect): string
    {
        return "{$levelSelect}, products.name as product_name, products.code as product_code, products.sku as product_sku,"
            .' products.category_id as category_id, categories.name as category_name,'
            .' products.brand_id as brand_id, brands.name as brand_name, units.short_code as unit_code,'
            .' COALESCE(products.reorder_level, products.min_stock, 0) as min_stock';
    }

    private function joinProductMeta(EloquentBuilder $query): EloquentBuilder
    {
        return $query
            ->leftJoin('categories', 'categories.id', '=', 'products.category_id')
            ->leftJoin('brands', 'brands.id', '=', 'products.brand_id')
            ->leftJoin('units', 'units.id', '=', 'products.unit_id');
    }

    private function outOfStock(?int $companyId): EloquentBuilder
    {
        $query = StockLevel::query()
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->when($companyId !== null, fn ($query) => $query->where('stock_levels.company_id', $companyId))
            ->where('stock_levels.quantity', '<=', 0);

        return $this->joinProductMeta($query)
            ->selectRaw($this->productColumns(
                "CONCAT('level-', stock_levels.id) as alert_key, 1 as severity, 'out_of_stock' as type,"
                .' stock_levels.id, stock_levels.product_id, stock_levels.warehouse_id, stock_levels.batch_id, stock_levels.quantity'
            ).', NULL as batch_no, COALESCE(products.reorder_level, products.min_stock, 0) as threshold, NULL as expiry_date,'
            ." CONCAT('/products/', stock_levels.product_id) as link");
    }

    private function lowStock(?int $companyId): EloquentBuilder
    {
        $query = StockLevel::query()
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->when($companyId !== null, fn ($query) => $query->where('stock_levels.company_id', $companyId))
            ->where('stock_levels.quantity', '>', 0)
            ->whereRaw('stock_levels.quantity <= COALESCE(products.reorder_level, products.min_stock, 0)')
            ->whereRaw('COALESCE(products.reorder_level, products.min_stock, 0) > 0');

        return $this->joinProductMeta($query)
            ->selectRaw($this->productColumns(
                "CONCAT('level-', stock_levels.id) as alert_key, 4 as severity, 'low_stock' as type,"
                .' stock_levels.id, stock_levels.product_id, stock_levels.warehouse_id, stock_levels.batch_id, stock_levels.quantity'
            ).', NULL as batch_no, COALESCE(products.reorder_level, products.min_stock, 0) as threshold, NULL as expiry_date,'
            ." CONCAT('/products/', stock_levels.product_id) as link");
    }

    private function expired(?int $companyId): EloquentBuilder
    {
        $query = Batch::query()
            ->join('products', 'products.id', '=', 'batches.product_id')
            ->when($companyId !== null, fn ($query) => $query->where('batches.company_id', $companyId))
            ->where('batches.remaining_qty', '>', 0)
            ->whereNotNull('batches.expiry_date')
            ->whereDate('batches.expiry_date', '<', today()->toDateString());

        return $this->joinProductMeta($query)
            ->selectRaw($this->productColumns(
                "CONCAT('batch-', batches.id) as alert_key, 2 as severity, 'expired' as type,"
                .' batches.id as batch_source_id, batches.product_id, batches.warehouse_id, batches.id as batch_id, batches.remaining_qty as quantity'
            ).', batches.batch_no as batch_no, NULL as threshold, batches.expiry_date as expiry_date,'
            ." CONCAT('/inventory/batches/', batches.id) as link");
    }

    private function failedQc(?int $companyId): EloquentBuilder
    {
        $query = Batch::query()
            ->join('products', 'products.id', '=', 'batches.product_id')
            ->when($companyId !== null, fn ($query) => $query->where('batches.company_id', $companyId))
            ->where('batches.remaining_qty', '>', 0)
            ->where('batches.qc_status', 'failed');

        return $this->joinProductMeta($query)
            ->selectRaw($this->productColumns(
                "CONCAT('batch-', batches.id) as alert_key, 3 as severity, 'failed_qc' as type,"
                .' batches.id as batch_source_id, batches.product_id, batches.warehouse_id, batches.id as batch_id, batches.remaining_qty as quantity'
            ).', batches.batch_no as batch_no, NULL as threshold, batches.expiry_date as expiry_date,'
            ." CONCAT('/inventory/batches/', batches.id) as link");
    }

    private function expiringSoon(?int $companyId): EloquentBuilder
    {
        $today = today()->toDateString();

        $query = Batch::query()
            ->join('products', 'products.id', '=', 'batches.product_id')
            ->when($companyId !== null, fn ($query) => $query->where('batches.company_id', $companyId))
            ->where('batches.remaining_qty', '>', 0)
            ->whereNotNull('batches.expiry_date')
            ->whereDate('batches.expiry_date', '>=', $today)
            ->whereDate('batches.expiry_date', '<=', today()->addDays(30)->toDateString());

        return $this->joinProductMeta($query)
            ->selectRaw($this->productColumns(
                "CONCAT('batch-', batches.id) as alert_key, 5 as severity, 'expiring_soon' as type,"
                .' batches.id as batch_source_id, batches.product_id, batches.warehouse_id, batches.id as batch_id, batches.remaining_qty as quantity'
            ).', batches.batch_no as batch_no, NULL as threshold, batches.expiry_date as expiry_date,'
            ." CONCAT('/inventory/batches/', batches.id) as link");
    }

    /**
     * @param  array<int, int>  $barcodeProductIds
     */
    private function filteredLevels(?int $companyId, string $search, array $barcodeProductIds, ?int $warehouseId, ?int $branchId, ?int $categoryId, ?int $brandId): EloquentBuilder
    {
        return StockLevel::query()
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->join('warehouses', 'warehouses.id', '=', 'stock_levels.warehouse_id')
            ->when($companyId !== null, fn ($query) => $query->where('stock_levels.company_id', $companyId))
            ->when($warehouseId !== null, fn ($query) => $query->where('stock_levels.warehouse_id', $warehouseId))
            ->when($branchId !== null, fn ($query) => $query->where('warehouses.branch_id', $branchId))
            ->when($categoryId !== null, fn ($query) => $query->where('products.category_id', $categoryId))
            ->when($brandId !== null, fn ($query) => $query->where('products.brand_id', $brandId))
            ->when($search !== '', function ($query) use ($search, $barcodeProductIds): void {
                $query->where(function ($query) use ($search, $barcodeProductIds): void {
                    $query->where('products.name', 'like', "%{$search}%")
                        ->orWhere('products.code', 'like', "%{$search}%")
                        ->orWhere('products.sku', 'like', "%{$search}%");

                    if ($barcodeProductIds !== []) {
                        $query->orWhereIn('stock_levels.product_id', $barcodeProductIds);
                    }
                });
            });
    }

    /**
     * @param  array<int, int>  $barcodeProductIds
     */
    private function filteredBatches(?int $companyId, string $search, array $barcodeProductIds, ?int $warehouseId, ?int $branchId, ?int $categoryId, ?int $brandId): EloquentBuilder
    {
        return Batch::query()
            ->join('products', 'products.id', '=', 'batches.product_id')
            ->join('warehouses', 'warehouses.id', '=', 'batches.warehouse_id')
            ->when($companyId !== null, fn ($query) => $query->where('batches.company_id', $companyId))
            ->where('batches.remaining_qty', '>', 0)
            ->when($warehouseId !== null, fn ($query) => $query->where('batches.warehouse_id', $warehouseId))
            ->when($branchId !== null, fn ($query) => $query->where('warehouses.branch_id', $branchId))
            ->when($categoryId !== null, fn ($query) => $query->where('products.category_id', $categoryId))
            ->when($brandId !== null, fn ($query) => $query->where('products.brand_id', $brandId))
            ->when($search !== '', function ($query) use ($search, $barcodeProductIds): void {
                $query->where(function ($query) use ($search, $barcodeProductIds): void {
                    $query->where('products.name', 'like', "%{$search}%")
                        ->orWhere('products.code', 'like', "%{$search}%")
                        ->orWhere('products.sku', 'like', "%{$search}%")
                        ->orWhere('batches.batch_no', 'like', "%{$search}%");

                    if ($barcodeProductIds !== []) {
                        $query->orWhereIn('batches.product_id', $barcodeProductIds);
                    }
                });
            });
    }
}
