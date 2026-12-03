<?php

namespace App\Http\Controllers;

use App\Http\Requests\Product\StoreProductRequest;
use App\Http\Requests\Product\UpdateProductRequest;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\Manufacturer;
use App\Models\Product;
use App\Models\Tax;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\ProductService;
use App\Services\StockInService;
use App\Support\FlashToast;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class ProductController extends Controller
{
    public function __construct(private readonly ProductService $productService, private readonly StockInService $stockInService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Product::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $categoryId = $request->query('category');
        $brandId = $request->query('brand');
        $trashed = $request->query('trashed');

        $scope = function ($query) use ($user, $search, $status, $categoryId, $brandId, $trashed): void {
            $query
                ->when($user->company_id !== null, fn ($q) => $q->where('products.company_id', $user->company_id))
                ->when($search !== '', fn ($q) => $q->where(fn ($q) => $q
                    ->where('products.name', 'like', "%{$search}%")
                    ->orWhere('products.code', 'like', "%{$search}%")
                    ->orWhere('products.sku', 'like', "%{$search}%")
                    ->orWhereHas('barcodes', fn ($q) => $q->where('product_barcodes.code', 'like', "%{$search}%"))))
                ->when(in_array($status, ['active', 'inactive'], true), fn ($q) => $q->where('products.is_active', $status === 'active'))
                ->when(is_numeric($categoryId), fn ($q) => $q->where('products.category_id', (int) $categoryId))
                ->when(is_numeric($brandId), fn ($q) => $q->where('products.brand_id', (int) $brandId));

            if ($trashed === 'archived') {
                $query->onlyTrashed();
            } elseif ($trashed === 'all') {
                $query->withTrashed();
            }
        };

        $products = Product::query()
            ->with(['category:id,name', 'brand:id,name', 'unit:id,name,short_code', 'company:id,name', 'tax:id,name', 'primaryBarcode:id,product_id,code'])
            ->withCount(['variants', 'barcodes', 'taxes'])
            ->withSum('stockLevels as stock_quantity', 'quantity')
            ->tap($scope)
            ->orderBy('products.name')
            ->paginate(15)
            ->withQueryString()
            ->through(fn (Product $product) => [...$product->toArray(), 'image_url' => $this->imageUrl($product)]);

        $statsBase = Product::query()
            ->when($user->company_id !== null, fn ($q) => $q->where('company_id', $user->company_id));

        return Inertia::render('products/index', [
            'products' => $products,
            'filters' => ['search' => $search, 'status' => $status, 'category' => $categoryId, 'brand' => $brandId, 'trashed' => $trashed],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
                'archived' => (clone $statsBase)->onlyTrashed()->count(),
            ],
            'categoryOptions' => $this->companyOptions($user, Category::class),
            'brandOptions' => $this->companyOptions($user, Brand::class),
            'units' => $this->companyOptions($user, Unit::class, ['id', 'name', 'short_code']),
            'canCreate' => $user->can('create', Product::class),
            'canUpdate' => $this->canGenerally($user, 'products.update'),
            'canDelete' => $this->canGenerally($user, 'products.delete'),
            'canStatus' => $this->canGenerally($user, 'products.status'),
            'canRestore' => $this->canGenerally($user, 'products.restore'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Product::class);

        $user = $request->user();

        return Inertia::render('products/create', [
            ...$this->formOptions($request),
            'nextCode' => $user->company_id === null ? null : $this->productService->nextCode($user->company_id),
        ]);
    }

    public function store(StoreProductRequest $request): RedirectResponse|JsonResponse
    {
        $product = DB::transaction(function () use ($request): Product {
            $product = $this->productService->create(
                $request->user(),
                $request->validated(),
                $this->uploadedImage($request, 'image'),
                $this->uploadedGallery($request),
            );

            $this->recordOpeningStock($request->user(), $product, $request->validated());

            return $product;
        });

        if ($request->wantsJson()) {
            return response()->json([
                'product' => [
                    'id' => $product->id,
                    'name' => $product->name,
                    'code' => $product->code,
                    'sku' => $product->sku,
                    'cost_price' => $product->cost_price,
                    'unit_id' => $product->unit_id,
                ],
            ], 201);
        }

        FlashToast::success('Product created successfully.');

        return to_route('products.show', $product);
    }

    /** @param array<string, mixed> $attributes */
    private function recordOpeningStock(User $actor, Product $product, array $attributes): void
    {
        $quantity = $attributes['opening_stock'] ?? null;

        if ($quantity === null || $quantity === '' || (float) $quantity <= 0) {
            return;
        }

        $stockIn = $this->stockInService->create($actor, [
            'warehouse_id' => $attributes['warehouse_id'],
            'source_type' => 'opening',
            'note' => "Opening stock for {$product->name}",
            'items' => [[
                'product_id' => $product->id,
                'batch_no' => 'OPENING',
                'quantity' => $quantity,
                'unit_cost' => $product->cost_price,
            ]],
        ]);

        $this->stockInService->post($actor, $stockIn);
    }

    public function show(Request $request, Product $product): Response
    {
        Gate::authorize('view', $product);
        $this->ensureScoped($request, $product);

        $product->load([
            'company:id,name',
            'category:id,name,slug',
            'brand:id,name',
            'manufacturer:id,name',
            'unit:id,name,short_code',
            'purchaseUnit:id,name,short_code',
            'tax:id,name,code,rate,type',
            'taxes:id,name,code,rate,type,is_compound,is_active',
            'variants' => fn ($query) => $query->orderBy('name'),
            'barcodes' => fn ($query) => $query->orderByDesc('is_primary')->orderBy('code'),
            'barcodes.unit:id,name,short_code',
            'prices' => fn ($query) => $query->orderByDesc('effective_from')->orderBy('id'),
            'prices.branch:id,name',
        ]);
        $product->loadCount(['variants', 'barcodes', 'saleItems', 'stockLevels']);

        return Inertia::render('products/show', [
            'product' => [...$product->toArray(), 'image_url' => $this->imageUrl($product), 'gallery_urls' => $this->galleryUrls($product)],
            'units' => $this->companyOptions($request->user(), Unit::class, ['id', 'name', 'short_code']),
            'canUpdate' => $request->user()->can('update', $product),
            'canDelete' => $request->user()->can('delete', $product),
            'canStatus' => $request->user()->can('manageStatus', $product),
        ]);
    }

    public function edit(Request $request, Product $product): Response
    {
        Gate::authorize('update', $product);
        $this->ensureScoped($request, $product);

        return Inertia::render('products/edit', [
            'product' => [...$product->toArray(), 'image_url' => $this->imageUrl($product), 'gallery_urls' => $this->galleryUrls($product)],
            ...$this->formOptions($request),
        ]);
    }

    public function update(UpdateProductRequest $request, Product $product): RedirectResponse
    {
        $this->ensureScoped($request, $product);

        $this->productService->update(
            $request->user(),
            $product,
            $request->validated(),
            $this->uploadedImage($request, 'image'),
            $request->boolean('remove_image'),
            $this->uploadedGallery($request),
            array_values(array_filter((array) $request->input('remove_gallery', []))),
        );
        FlashToast::success('Product updated successfully.');

        return to_route('products.show', $product);
    }

    public function destroy(Request $request, Product $product): RedirectResponse
    {
        Gate::authorize('delete', $product);
        $this->ensureScoped($request, $product);
        $this->productService->delete($request->user(), $product);
        FlashToast::success('Product archived successfully.');

        return to_route('products.index');
    }

    public function restore(Request $request, int $product): RedirectResponse
    {
        $model = Product::query()->withTrashed()->findOrFail($product);
        Gate::authorize('restore', $model);
        $this->ensureScoped($request, $model);
        abort_unless($model->trashed(), 422, 'Only archived products can be restored.');
        $this->productService->restore($request->user(), $model);
        FlashToast::success('Product restored successfully.');

        return to_route('products.show', $model);
    }

    public function updateStatus(Request $request, Product $product): RedirectResponse
    {
        Gate::authorize('manageStatus', $product);
        $this->ensureScoped($request, $product);
        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $product->is_active;
        $this->productService->updateStatus($request->user(), $product, $active);
        FlashToast::success($active ? 'Product activated successfully.' : 'Product deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request): array
    {
        $user = $request->user();

        return [
            'categories' => $this->companyOptions($user, Category::class, ['id', 'name', 'require_expiry_entry', 'require_batch_entry']),
            'brands' => $this->companyOptions($user, Brand::class),
            'manufacturers' => $this->companyOptions($user, Manufacturer::class),
            'units' => $this->companyOptions($user, Unit::class, ['id', 'name', 'short_code']),
            'warehouses' => Warehouse::query()
                ->when($user->company_id !== null, fn ($q) => $q->where('company_id', $user->company_id))
                ->where('is_active', true)
                ->orderByDesc('is_default')
                ->orderBy('name')
                ->get(['id', 'company_id', 'name', 'is_default']),
            'taxes' => Tax::query()
                ->when($user->company_id !== null, fn ($q) => $q->where('company_id', $user->company_id))
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'code', 'rate', 'type']),
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
        ];
    }

    /** @return Collection<int, mixed> */
    private function companyOptions(User $user, string $model, array $columns = ['id', 'name'])
    {
        return $model::query()
            ->when($user->company_id !== null, fn ($q) => $q->where('company_id', $user->company_id))
            ->orderBy('name')
            ->get($columns);
    }

    private function uploadedImage(Request $request, string $field): ?UploadedFile
    {
        $file = $request->file($field);

        return $file instanceof UploadedFile ? $file : null;
    }

    /** @return array<int, UploadedFile> */
    private function uploadedGallery(Request $request): array
    {
        $files = array_filter((array) $request->file('gallery', []));

        return array_values(array_filter($files, fn ($file) => $file instanceof UploadedFile));
    }

    private function imageUrl(Product $product): ?string
    {
        if ($product->image === null) {
            return null;
        }

        return Storage::disk('public')->url($product->image);
    }

    /** @return array<int, string> */
    private function galleryUrls(Product $product): array
    {
        $gallery = $product->gallery;

        if (! is_array($gallery)) {
            return [];
        }

        return array_values(array_filter(array_map(
            fn ($path) => is_string($path) && $path !== '' ? Storage::disk('public')->url($path) : null,
            $gallery
        )));
    }

    private function ensureScoped(Request $request, Product $product): void
    {
        abort_unless($request->user()->isPlatform() || $request->user()->company_id === $product->company_id, 403);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->hasPermission($permission);
    }
}
