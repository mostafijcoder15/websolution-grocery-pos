<?php

namespace App\Http\Controllers;

use App\Http\Requests\Warehouse\StoreWarehouseLocationRequest;
use App\Http\Requests\Warehouse\StoreWarehouseRequest;
use App\Http\Requests\Warehouse\UpdateWarehouseLocationRequest;
use App\Http\Requests\Warehouse\UpdateWarehouseRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\StockLevel;
use App\Models\User;
use App\Models\Warehouse;
use App\Models\WarehouseLocation;
use App\Services\WarehouseService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class WarehouseController extends Controller
{
    public function __construct(private readonly WarehouseService $warehouseService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Warehouse::class);
        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $filters = [
            'status' => $request->query('status'),
            'type' => $request->query('type'),
            'temperature_zone' => $request->query('temperature_zone'),
            'branch_id' => $request->integer('branch_id') ?: null,
            'manager_id' => $request->integer('manager_id') ?: null,
            'default' => $request->query('default'),
        ];

        $warehouses = Warehouse::query()
            ->with(['branch:id,name', 'manager:id,name', 'company:id,name'])
            ->withCount(['locations', 'locations as active_locations_count' => fn ($query) => $query->where('is_active', true)])
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('warehouses.name', 'like', "%{$search}%")
                    ->orWhere('warehouses.code', 'like', "%{$search}%")
                    ->orWhere('warehouses.phone', 'like', "%{$search}%")
                    ->orWhereHas('manager', fn ($manager) => $manager->where('name', 'like', "%{$search}%"))
                    ->orWhereHas('branch', fn ($branch) => $branch->where('name', 'like', "%{$search}%"));
            }))
            ->when(in_array($filters['status'], ['active', 'inactive'], true), fn ($query) => $query->where('is_active', $filters['status'] === 'active'))
            ->when(in_array($filters['type'], ['store', 'cold', 'central'], true), fn ($query) => $query->where('type', $filters['type']))
            ->when(in_array($filters['temperature_zone'], ['ambient', 'refrigerated', 'frozen'], true), fn ($query) => $query->where('temperature_zone', $filters['temperature_zone']))
            ->when($filters['branch_id'], fn ($query, $branchId) => $query->where('branch_id', $branchId))
            ->when($filters['manager_id'], fn ($query, $managerId) => $query->where('manager_id', $managerId))
            ->when(in_array($filters['default'], ['default', 'regular'], true), fn ($query) => $query->where('is_default', $filters['default'] === 'default'))
            ->orderByDesc('is_default')->orderBy('name')
            ->paginate(15)->withQueryString();

        return Inertia::render('warehouses/index', [
            'warehouses' => $warehouses,
            'filters' => ['search' => $search, ...$filters],
            'branches' => $this->branches($user),
            'canCreate' => $user->can('create', Warehouse::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Warehouse::class);

        return Inertia::render('warehouses/create', $this->formOptions($request));
    }

    public function store(StoreWarehouseRequest $request): RedirectResponse
    {
        $warehouse = $this->warehouseService->create($request->validated());
        FlashToast::success('Warehouse created successfully.');

        return to_route('warehouses.show', $warehouse);
    }

    public function show(Request $request, Warehouse $warehouse): Response
    {
        Gate::authorize('view', $warehouse);
        $this->ensureScoped($request, $warehouse);
        $warehouse->load(['company:id,name,slug', 'branch:id,name,code', 'manager:id,name,email,phone', 'locations' => fn ($query) => $query->orderBy('location_code')]);

        return Inertia::render('warehouses/show', [
            'warehouse' => $warehouse,
            'inventory' => $this->inventorySummary($warehouse),
            'canUpdate' => $request->user()->can('update', $warehouse),
        ]);
    }

    public function edit(Request $request, Warehouse $warehouse): Response
    {
        Gate::authorize('update', $warehouse);
        $this->ensureScoped($request, $warehouse);

        return Inertia::render('warehouses/edit', ['warehouse' => $warehouse, ...$this->formOptions($request, $warehouse)]);
    }

    public function update(UpdateWarehouseRequest $request, Warehouse $warehouse): RedirectResponse
    {
        $this->ensureScoped($request, $warehouse);
        $this->warehouseService->update($warehouse, $request->validated());
        FlashToast::success('Warehouse updated successfully.');

        return to_route('warehouses.show', $warehouse);
    }

    public function updateStatus(Request $request, Warehouse $warehouse): RedirectResponse
    {
        Gate::authorize('manageStatus', $warehouse);
        $this->ensureScoped($request, $warehouse);
        $this->warehouseService->update($warehouse, ['is_active' => ! $warehouse->is_active]);
        FlashToast::success('Warehouse status updated successfully.');

        return back();
    }

    public function setDefault(Request $request, Warehouse $warehouse): RedirectResponse
    {
        Gate::authorize('manageDefault', $warehouse);
        $this->ensureScoped($request, $warehouse);
        abort_unless($warehouse->is_active, 422, 'An inactive warehouse cannot be the default warehouse.');
        $this->warehouseService->update($warehouse, ['is_default' => true]);
        FlashToast::success('Default warehouse updated.');

        return back();
    }

    public function storeLocation(StoreWarehouseLocationRequest $request, Warehouse $warehouse): RedirectResponse
    {
        Gate::authorize('update', $warehouse);
        $this->ensureScoped($request, $warehouse);
        $this->warehouseService->saveLocation($warehouse, null, $request->validated());
        FlashToast::success('Warehouse location added.');

        return back();
    }

    public function updateLocation(UpdateWarehouseLocationRequest $request, Warehouse $warehouse, WarehouseLocation $location): RedirectResponse
    {
        Gate::authorize('update', $location);
        $this->ensureScoped($request, $warehouse);
        abort_unless($location->warehouse_id === $warehouse->id, 404);
        $this->warehouseService->saveLocation($warehouse, $location, $request->validated());
        FlashToast::success('Warehouse location updated.');

        return back();
    }

    public function updateLocationStatus(Request $request, Warehouse $warehouse, WarehouseLocation $location): RedirectResponse
    {
        Gate::authorize('update', $location);
        $this->ensureScoped($request, $warehouse);

        abort_unless($location->warehouse_id === $warehouse->id, 404);
        $location->update(['is_active' => ! $location->is_active]);
        FlashToast::success($location->is_active ? 'Location activated.' : 'Location deactivated.');

        return back();
    }

    public function locations(Request $request): Response
    {
        Gate::authorize('viewAny', Warehouse::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $warehouseId = $request->query('warehouse');

        $locations = WarehouseLocation::query()
            ->with(['warehouse:id,name,branch_id', 'warehouse.branch:id,name'])
            ->when($user->company_id !== null, fn ($query) => $query->where('warehouse_locations.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('warehouse_locations.location_code', 'like', "%{$search}%")
                    ->orWhere('warehouse_locations.zone', 'like', "%{$search}%")
                    ->orWhere('warehouse_locations.aisle', 'like', "%{$search}%")
                    ->orWhere('warehouse_locations.rack', 'like', "%{$search}%")
                    ->orWhere('warehouse_locations.shelf', 'like', "%{$search}%")
                    ->orWhere('warehouse_locations.bin', 'like', "%{$search}%")
                    ->orWhereHas('warehouse', fn ($warehouse) => $warehouse->where('warehouses.name', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('warehouse_locations.is_active', $status === 'active'))
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('warehouse_locations.warehouse_id', (int) $warehouseId))
            ->orderBy('warehouse_locations.warehouse_id')
            ->orderBy('warehouse_locations.location_code')
            ->paginate(15)
            ->withQueryString();

        $statsBase = WarehouseLocation::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('warehouse_locations.company_id', $user->company_id));

        return Inertia::render('warehouses/locations/index', [
            'locations' => $locations,
            'filters' => ['search' => $search, 'status' => $status, 'warehouse' => $warehouseId],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
            ],
            'warehouseOptions' => Warehouse::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('warehouses.company_id', $user->company_id))
                ->where('warehouses.is_active', true)
                ->orderBy('warehouses.name')
                ->limit(200)
                ->get(['warehouses.id', 'warehouses.name'])
                ->map(fn (Warehouse $warehouse) => ['id' => $warehouse->id, 'name' => $warehouse->name])
                ->all(),
        ]);
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?Warehouse $except = null): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'branches' => $this->branches($user),
            'managers' => $this->managers($user),
            'hasDefaultWarehouse' => $user->company_id === null ? false : Warehouse::query()
                ->where('company_id', $user->company_id)
                ->where('is_default', true)
                ->when($except !== null, fn ($query) => $query->where('id', '<>', $except->id))
                ->exists(),
        ];
    }

    private function branches(User $user): mixed
    {
        return Branch::query()->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))->orderBy('name')->get(['id', 'company_id', 'name']);
    }

    private function managers(User $user): mixed
    {
        return User::query()->where('is_active', true)->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
    }

    /** @return array{products: int, stock_units: string, low_stock: int, out_of_stock: int, last_activity_at: ?string} */
    private function inventorySummary(Warehouse $warehouse): array
    {
        $base = StockLevel::query()
            ->where('stock_levels.company_id', $warehouse->company_id)
            ->where('stock_levels.warehouse_id', $warehouse->id);

        $lowStock = (clone $base)
            ->join('products', 'products.id', '=', 'stock_levels.product_id')
            ->where('stock_levels.quantity', '>', 0)
            ->whereColumn('stock_levels.quantity', '<=', 'products.reorder_level')
            ->count();

        $lastActivity = collect([
            (clone $base)->max('last_sold_at'),
            (clone $base)->max('last_received_at'),
            (clone $base)->max('last_counted_at'),
        ])->filter()->max();

        return [
            'products' => (clone $base)->distinct()->count('product_id'),
            'stock_units' => (string) ((clone $base)->sum('quantity')),
            'low_stock' => $lowStock,
            'out_of_stock' => (clone $base)->where('quantity', '<=', 0)->count(),
            'last_activity_at' => $lastActivity !== null ? (string) $lastActivity : null,
        ];
    }

    private function ensureScoped(Request $request, Warehouse $warehouse): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $warehouse->company_id, 404);
    }
}
