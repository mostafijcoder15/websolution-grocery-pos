<?php

namespace App\Http\Controllers;

use App\Http\Requests\Brand\StoreBrandRequest;
use App\Http\Requests\Brand\UpdateBrandRequest;
use App\Models\Brand;
use App\Models\Company;
use App\Models\User;
use App\Services\BrandService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class BrandController extends Controller
{
    public function __construct(private readonly BrandService $brandService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Brand::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $sort = $request->query('sort', 'name');
        $direction = strtolower((string) $request->query('direction', 'asc')) === 'desc' ? 'desc' : 'asc';

        $brands = Brand::query()
            ->with('company:id,name')
            ->withCount('products')
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where('brands.name', 'like', "%{$search}%"))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('brands.is_active', $status === 'active'))
            ->when($sort === 'created', fn ($query) => $query->orderBy('brands.created_at', $direction))
            ->when($sort === 'updated', fn ($query) => $query->orderBy('brands.updated_at', $direction))
            ->when($sort === 'status', fn ($query) => $query->orderBy('brands.is_active', $direction)->orderBy('brands.name'))
            ->when(! in_array($sort, ['created', 'updated', 'status'], true), fn ($query) => $query->orderBy('brands.name', $direction))
            ->paginate(15)
            ->withQueryString()
            ->through(fn (Brand $brand) => [...$brand->toArray(), 'logo_url' => $this->logoUrl($brand)]);

        $statsBase = Brand::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id));

        return Inertia::render('brands/index', [
            'brands' => $brands,
            'filters' => ['search' => $search, 'status' => $status, 'sort' => $sort, 'direction' => $direction],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
            ],
            'canCreate' => $user->can('create', Brand::class),
            'canUpdate' => $this->canGenerally($user, 'brands.update'),
            'canDelete' => $this->canGenerally($user, 'brands.delete'),
            'canStatus' => $this->canGenerally($user, 'brands.status'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Brand::class);

        return Inertia::render('brands/create', $this->formOptions($request));
    }

    public function store(StoreBrandRequest $request): RedirectResponse
    {
        $brand = $this->brandService->create(
            $request->user(),
            $request->validated(),
            $this->uploadedLogo($request),
        );
        FlashToast::success('Brand created successfully.');

        return to_route('brands.show', $brand);
    }

    public function show(Request $request, Brand $brand): Response
    {
        Gate::authorize('view', $brand);
        $this->ensureScoped($request, $brand);

        $brand->loadCount('products');

        return Inertia::render('brands/show', [
            'brand' => [...$brand->toArray(), 'logo_url' => $this->logoUrl($brand)],
            'canUpdate' => $request->user()->can('update', $brand),
            'canDelete' => $request->user()->can('delete', $brand),
            'canStatus' => $request->user()->can('manageStatus', $brand),
        ]);
    }

    public function edit(Request $request, Brand $brand): Response
    {
        Gate::authorize('update', $brand);
        $this->ensureScoped($request, $brand);

        return Inertia::render('brands/edit', [
            'brand' => [...$brand->toArray(), 'logo_url' => $this->logoUrl($brand)],
            ...$this->formOptions($request),
        ]);
    }

    public function update(UpdateBrandRequest $request, Brand $brand): RedirectResponse
    {
        $this->ensureScoped($request, $brand);

        $this->brandService->update(
            $request->user(),
            $brand,
            $request->validated(),
            $this->uploadedLogo($request),
            $request->boolean('remove_logo'),
        );
        FlashToast::success('Brand updated successfully.');

        return to_route('brands.show', $brand);
    }

    public function destroy(Request $request, Brand $brand): RedirectResponse
    {
        Gate::authorize('delete', $brand);
        $this->ensureScoped($request, $brand);

        $this->brandService->delete($request->user(), $brand);
        FlashToast::success('Brand deleted successfully.');

        return to_route('brands.index');
    }

    public function updateStatus(Request $request, Brand $brand): RedirectResponse
    {
        Gate::authorize('manageStatus', $brand);
        $this->ensureScoped($request, $brand);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $brand->is_active;
        $this->brandService->updateStatus($request->user(), $brand, $active);
        FlashToast::success($active ? 'Brand activated successfully.' : 'Brand deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
        ];
    }

    private function uploadedLogo(Request $request): ?UploadedFile
    {
        $file = $request->file('logo');

        return $file instanceof UploadedFile ? $file : null;
    }

    private function logoUrl(Brand $brand): ?string
    {
        if ($brand->logo === null) {
            return null;
        }

        return Storage::disk('public')->url($brand->logo);
    }

    private function ensureScoped(Request $request, Brand $brand): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $brand->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
