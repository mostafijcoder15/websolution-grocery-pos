<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProductPrice\StoreProductPriceRequest;
use App\Http\Requests\ProductPrice\UpdateProductPriceRequest;
use App\Models\Branch;
use App\Models\PriceChangeHistory;
use App\Models\Product;
use App\Models\ProductPrice;
use App\Models\User;
use App\Services\ProductPriceService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class ProductPriceController extends Controller
{
    public function __construct(private readonly ProductPriceService $priceService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', ProductPrice::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $priceType = $request->query('price_type');
        $status = $request->query('status');
        $branchId = $request->query('branch');
        $productId = $request->query('product');

        $scope = function ($query) use ($user, $search, $priceType, $status, $branchId, $productId): void {
            $query
                ->when($user->company_id !== null, fn ($q) => $q->whereHas('product', fn ($q) => $q->where('products.company_id', $user->company_id)))
                ->when($search !== '', fn ($q) => $q->whereHas('product', fn ($q) => $q
                    ->where('products.name', 'like', "%{$search}%")
                    ->orWhere('products.code', 'like', "%{$search}%")
                    ->orWhere('products.sku', 'like', "%{$search}%")))
                ->when(in_array($priceType, ProductPriceService::TYPES, true), fn ($q) => $q->where('product_prices.price_type', $priceType))
                ->when(in_array($status, ProductPriceService::STATUSES, true), fn ($q) => $q->where('product_prices.status', $status))
                ->when(is_numeric($branchId), fn ($q) => $q->where('product_prices.branch_id', (int) $branchId))
                ->when(is_numeric($productId), fn ($q) => $q->where('product_prices.product_id', (int) $productId));
        };

        $prices = ProductPrice::query()
            ->with(['product:id,company_id,name,code,sku', 'branch:id,name'])
            ->tap($scope)
            ->orderByDesc('product_prices.effective_from')
            ->orderByDesc('product_prices.id')
            ->paginate(15)
            ->withQueryString();

        $statsBase = ProductPrice::query()
            ->when($user->company_id !== null, fn ($q) => $q->whereHas('product', fn ($q) => $q->where('products.company_id', $user->company_id)));

        return Inertia::render('product-prices/index', [
            'prices' => $prices,
            'filters' => ['search' => $search, 'price_type' => $priceType, 'status' => $status, 'branch' => $branchId, 'product' => $productId],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'pending' => (clone $statsBase)->where('product_prices.status', 'pending_approval')->count(),
                'approved' => (clone $statsBase)->where('product_prices.status', 'approved')->count(),
                'rejected' => (clone $statsBase)->where('product_prices.status', 'rejected')->count(),
            ],
            'productOptions' => $this->productOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'canCreate' => $user->can('create', ProductPrice::class),
            'canUpdate' => $this->canGenerally($user, 'product_prices.update'),
            'canDelete' => $this->canGenerally($user, 'product_prices.delete'),
            'canApprove' => $this->canGenerally($user, 'product_prices.approve'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', ProductPrice::class);

        return Inertia::render('product-prices/create', $this->formOptions($request));
    }

    public function store(StoreProductPriceRequest $request): RedirectResponse
    {
        $price = $this->priceService->create($request->user(), $request->validated());
        FlashToast::success('Product price created successfully.');

        return to_route('product-prices.show', $price);
    }

    public function show(Request $request, ProductPrice $price): Response
    {
        Gate::authorize('view', $price);
        $this->ensureScoped($request, $price);

        $price->load(['product:id,company_id,name,code,sku,price,wholesale_price', 'branch:id,name', 'approver:id,name', 'creator:id,name']);

        $history = PriceChangeHistory::query()
            ->with('changedBy:id,name')
            ->where('product_id', $price->product_id)
            ->where('price_type', $price->price_type)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        $user = $request->user();

        return Inertia::render('product-prices/show', [
            'price' => $price,
            'history' => $history,
            'canUpdate' => $user->can('update', $price),
            'canDelete' => $user->can('delete', $price),
            'canApprove' => $user->can('approve', $price),
        ]);
    }

    public function edit(Request $request, ProductPrice $price): Response
    {
        Gate::authorize('update', $price);
        $this->ensureScoped($request, $price);

        $price->load(['product:id,name,code', 'branch:id,name']);

        return Inertia::render('product-prices/edit', [
            'price' => $price,
            ...$this->formOptions($request, $price),
        ]);
    }

    public function update(UpdateProductPriceRequest $request, ProductPrice $price): RedirectResponse
    {
        $this->ensureScoped($request, $price);

        $this->priceService->update($request->user(), $price, $request->validated());
        FlashToast::success('Product price updated successfully.');

        return to_route('product-prices.show', $price);
    }

    public function destroy(Request $request, ProductPrice $price): RedirectResponse
    {
        Gate::authorize('delete', $price);
        $this->ensureScoped($request, $price);

        $this->priceService->delete($request->user(), $price);
        FlashToast::success('Product price deleted successfully.');

        return to_route('product-prices.index');
    }

    public function approve(Request $request, ProductPrice $price): RedirectResponse
    {
        Gate::authorize('approve', $price);
        $this->ensureScoped($request, $price);

        $this->priceService->approve($request->user(), $price);
        FlashToast::success('Product price approved successfully.');

        return back();
    }

    public function reject(Request $request, ProductPrice $price): RedirectResponse
    {
        Gate::authorize('approve', $price);
        $this->ensureScoped($request, $price);

        $request->validate(['change_reason' => ['nullable', 'string', 'max:1000']]);

        $this->priceService->reject($request->user(), $price, $request->only('change_reason'));
        FlashToast::success('Product price rejected.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?ProductPrice $except = null): array
    {
        $user = $request->user();

        return [
            'productOptions' => $this->productOptions($user, $except?->product_id),
            'branchOptions' => $this->branchOptions($user, $except?->branch_id),
        ];
    }

    /** @return array<int, array{id: int, name: string, code: string|null, sku: string|null}> */
    private function productOptions(User $user, ?int $keepId = null): array
    {
        return Product::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where(fn ($query) => $query->where('is_active', true)->when($keepId !== null, fn ($q) => $q->orWhere('id', $keepId)))
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'code', 'sku'])
            ->map(fn (Product $product) => ['id' => $product->id, 'name' => $product->name, 'code' => $product->code, 'sku' => $product->sku])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function branchOptions(User $user, ?int $keepId = null): array
    {
        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where(fn ($query) => $query->where('is_active', true)->when($keepId !== null, fn ($q) => $q->orWhere('id', $keepId)))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
            ->all();
    }

    private function ensureScoped(Request $request, ProductPrice $price): void
    {
        $price->loadMissing('product:id,company_id');

        abort_unless($request->user()->isPlatform() || $request->user()->company_id === $price->product?->company_id, 403);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
