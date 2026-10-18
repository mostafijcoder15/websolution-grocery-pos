<?php

namespace App\Http\Controllers;

use App\Http\Requests\Stock\CountStockTakeRequest;
use App\Http\Requests\Stock\StoreStockTakeRequest;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Product;
use App\Models\StockTake;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\StockTakeService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class StockTakeController extends Controller
{
    public function __construct(private readonly StockTakeService $takeService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', StockTake::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $warehouseId = $request->query('warehouse');
        $dateFrom = $request->query('date_from');
        $dateTo = $request->query('date_to');

        $takes = StockTake::query()
            ->with(['warehouse:id,name', 'branch:id,name', 'startedBy:id,name'])
            ->withCount('items')
            ->when($user->company_id !== null, fn ($query) => $query->where('stock_takes.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('stock_takes.stock_take_no', 'like', "%{$search}%")
                    ->orWhereHas('warehouse', fn ($q) => $q->where('warehouses.name', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, ['in_progress', 'pending_approval', 'approved', 'cancelled'], true), fn ($query) => $query->where('stock_takes.status', $status))
            ->when(is_numeric($warehouseId), fn ($query) => $query->where('stock_takes.warehouse_id', (int) $warehouseId))
            ->when($dateFrom !== null && $dateFrom !== '', fn ($query) => $query->whereDate('stock_takes.take_date', '>=', $dateFrom))
            ->when($dateTo !== null && $dateTo !== '', fn ($query) => $query->whereDate('stock_takes.take_date', '<=', $dateTo))
            ->orderByDesc('stock_takes.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('inventory/stock-takes/index', [
            'takes' => $takes,
            'filters' => ['search' => $search, 'status' => $status, 'warehouse' => $warehouseId, 'date_from' => $dateFrom, 'date_to' => $dateTo],
            'warehouseOptions' => $this->warehouseOptions($user),
            'canCreate' => $user->can('create', StockTake::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', StockTake::class);

        return Inertia::render('inventory/stock-takes/create', [
            'warehouseOptions' => $this->warehouseOptions($request->user()),
            'productOptions' => $this->productOptions($request->user()),
            'categoryOptions' => $this->categoryOptions($request->user()),
            'brandOptions' => $this->brandOptions($request->user()),
        ]);
    }

    public function store(StoreStockTakeRequest $request): RedirectResponse
    {
        $take = $this->takeService->create($request->user(), $request->validated());
        FlashToast::success('Stock take started with system snapshot.');

        return to_route('inventory.stock-takes.show', $take);
    }

    public function show(Request $request, StockTake $take): Response
    {
        Gate::authorize('view', $take);
        $this->ensureScoped($request, $take);

        $take->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'startedBy:id,name',
            'approver:id,name',
            'cancelledBy:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no,expiry_date',
        ]);

        $user = $request->user();
        $items = $take->items;

        $counted = $items->whereNotNull('physical_quantity')->count();
        $matched = $items->filter(fn ($item) => $item->physical_quantity !== null && bccomp((string) ($item->difference ?? 0), '0', 3) === 0)->count();
        $shortage = $items->filter(fn ($item) => $item->physical_quantity !== null && bccomp((string) ($item->difference ?? 0), '0', 3) === -1)->count();
        $surplus = $items->filter(fn ($item) => $item->physical_quantity !== null && bccomp((string) ($item->difference ?? 0), '0', 3) === 1)->count();

        $shortageValue = '0';
        $surplusValue = '0';

        foreach ($items as $item) {
            if ($item->physical_quantity === null) {
                continue;
            }

            if (bccomp((string) ($item->difference ?? 0), '0', 3) === -1) {
                $shortageValue = bcadd($shortageValue, (string) ($item->difference_value ?? 0), 2);
            } elseif (bccomp((string) ($item->difference ?? 0), '0', 3) === 1) {
                $surplusValue = bcadd($surplusValue, (string) ($item->difference_value ?? 0), 2);
            }
        }

        return Inertia::render('inventory/stock-takes/show', [
            'take' => $take,
            'summary' => [
                'lines' => $items->count(),
                'counted' => $counted,
                'remaining' => $items->count() - $counted,
                'matched' => $matched,
                'shortage' => $shortage,
                'surplus' => $surplus,
                'variance' => $shortage + $surplus,
                'shortage_value' => $shortageValue,
                'surplus_value' => $surplusValue,
            ],
            'canCount' => $user->can('count', $take) && $take->status === 'in_progress',
            'canSubmit' => $user->can('count', $take) && $take->status === 'in_progress',
            'canApprove' => $user->can('approve', $take) && $take->status === 'pending_approval',
            'canCancel' => $user->can('cancel', $take) && in_array($take->status, ['in_progress', 'pending_approval'], true),
            'canDelete' => $user->can('delete', $take) && in_array($take->status, ['in_progress', 'pending_approval'], true),
        ]);
    }

    public function count(CountStockTakeRequest $request, StockTake $take): RedirectResponse
    {
        $this->ensureScoped($request, $take);

        $this->takeService->count($request->user(), $take, $request->validated());
        FlashToast::success('Counts recorded.');

        return back();
    }

    public function submit(Request $request, StockTake $take): RedirectResponse
    {
        Gate::authorize('count', $take);
        $this->ensureScoped($request, $take);

        $this->takeService->submit($request->user(), $take);
        FlashToast::success('Stock take submitted for approval.');

        return back();
    }

    public function approve(Request $request, StockTake $take): RedirectResponse
    {
        Gate::authorize('approve', $take);
        $this->ensureScoped($request, $take);

        $this->takeService->approve($request->user(), $take);
        FlashToast::success('Stock take approved. Variances applied to stock.');

        return back();
    }

    public function cancel(Request $request, StockTake $take): RedirectResponse
    {
        Gate::authorize('cancel', $take);
        $this->ensureScoped($request, $take);

        $reason = $request->input('reason');
        $this->takeService->cancel($request->user(), $take, is_string($reason) ? trim($reason) : null);
        FlashToast::success('Stock take cancelled without touching stock.');

        return back();
    }

    public function destroy(Request $request, StockTake $take): RedirectResponse
    {
        Gate::authorize('delete', $take);
        $this->ensureScoped($request, $take);

        $this->takeService->delete($request->user(), $take);
        FlashToast::success('Stock take deleted.');

        return to_route('inventory.stock-takes.index');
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

    private function ensureScoped(Request $request, StockTake $take): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $take->company_id, 404);
    }
}
