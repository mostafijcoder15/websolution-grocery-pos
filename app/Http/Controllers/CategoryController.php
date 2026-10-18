<?php

namespace App\Http\Controllers;

use App\Http\Requests\Category\StoreCategoryRequest;
use App\Http\Requests\Category\UpdateCategoryRequest;
use App\Models\Category;
use App\Models\Company;
use App\Models\Tax;
use App\Models\User;
use App\Services\CategoryService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class CategoryController extends Controller
{
    public function __construct(private readonly CategoryService $categoryService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Category::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $filters = [
            'status' => $request->query('status'),
            'parent' => $request->query('parent'),
            'expiry' => $request->query('expiry'),
            'batch' => $request->query('batch'),
        ];
        $sort = $request->query('sort', 'default');
        $direction = strtolower((string) $request->query('direction', 'asc')) === 'desc' ? 'desc' : 'asc';

        $baseScope = fn ($query) => $query
            ->when($user->company_id !== null, fn ($q) => $q->where('categories.company_id', $user->company_id))
            ->when($search !== '', fn ($q) => $q->where(function ($q) use ($search): void {
                $q->where('categories.name', 'like', "%{$search}%")
                    ->orWhere('categories.slug', 'like', "%{$search}%")
                    ->orWhere('categories.tax_profile', 'like', "%{$search}%");
            }))
            ->when(in_array($filters['status'], ['active', 'inactive'], true), fn ($q) => $q->where('categories.is_active', $filters['status'] === 'active'))
            ->when($filters['parent'] === 'root', fn ($q) => $q->whereNull('categories.parent_id'))
            ->when(is_numeric($filters['parent']), fn ($q) => $q->where('categories.parent_id', (int) $filters['parent']))
            ->when(in_array($filters['expiry'], ['required', 'not_required'], true), fn ($q) => $q->where('categories.require_expiry_entry', $filters['expiry'] === 'required'))
            ->when(in_array($filters['batch'], ['required', 'not_required'], true), fn ($q) => $q->where('categories.require_batch_entry', $filters['batch'] === 'required'));

        $categories = Category::query()
            ->with(['parent:id,name', 'company:id,name'])
            ->withCount(['children', 'products'])
            ->tap($baseScope)
            ->when($sort === 'name', fn ($q) => $q->orderBy('categories.name', $direction))
            ->when($sort === 'level', fn ($q) => $q->orderBy('categories.level', $direction)->orderBy('categories.sort_order')->orderBy('categories.name'))
            ->when($sort === 'created', fn ($q) => $q->orderBy('categories.created_at', $direction))
            ->when($sort === 'updated', fn ($q) => $q->orderBy('categories.updated_at', $direction))
            ->when($sort === 'sort_order', fn ($q) => $q->orderBy('categories.sort_order', $direction)->orderBy('categories.name'))
            ->when(! in_array($sort, ['name', 'level', 'created', 'updated', 'sort_order'], true), fn ($q) => $q->orderBy('categories.sort_order')->orderBy('categories.name'))
            ->paginate(15)
            ->withQueryString()
            ->through(fn (Category $category) => [...$category->toArray(), 'image_url' => $this->imageUrl($category)]);

        $statsBase = Category::query()
            ->when($user->company_id !== null, fn ($q) => $q->where('company_id', $user->company_id));

        return Inertia::render('categories/index', [
            'categories' => $categories,
            'filters' => ['search' => $search, ...$filters, 'sort' => $sort, 'direction' => $direction],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
                'roots' => (clone $statsBase)->whereNull('parent_id')->count(),
            ],
            'parentOptions' => $this->parentTree($user),
            'canCreate' => $user->can('create', Category::class),
            'canUpdate' => $this->canGenerally($user, 'categories.update'),
            'canDelete' => $this->canGenerally($user, 'categories.delete'),
            'canStatus' => $this->canGenerally($user, 'categories.status'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Category::class);

        return Inertia::render('categories/create', $this->formOptions($request));
    }

    public function store(StoreCategoryRequest $request): RedirectResponse
    {
        $category = $this->categoryService->create(
            $request->user(),
            $request->validated(),
            $this->uploadedImage($request),
        );
        FlashToast::success('Category created successfully.');

        return to_route('categories.show', $category);
    }

    public function show(Request $request, Category $category): Response
    {
        Gate::authorize('view', $category);
        $this->ensureScoped($request, $category);

        $category->load([
            'company:id,name,slug',
            'parent:id,name,slug',
            'children' => fn ($query) => $query->withCount('products')->orderBy('sort_order')->orderBy('name'),
        ]);

        $children = $category->children->map(fn (Category $child) => [...$child->toArray(), 'image_url' => $this->imageUrl($child)])->all();

        return Inertia::render('categories/show', [
            'category' => [...$category->toArray(), 'image_url' => $this->imageUrl($category)],
            'ancestors' => $this->categoryService->ancestors($category->fresh()),
            'children' => $children,
            'canUpdate' => $request->user()->can('update', $category),
            'canDelete' => $request->user()->can('delete', $category),
            'canStatus' => $request->user()->can('manageStatus', $category),
        ]);
    }

    public function edit(Request $request, Category $category): Response
    {
        Gate::authorize('update', $category);
        $this->ensureScoped($request, $category);

        return Inertia::render('categories/edit', [
            'category' => [...$category->toArray(), 'image_url' => $this->imageUrl($category)],
            ...$this->formOptions($request, $category),
        ]);
    }

    public function update(UpdateCategoryRequest $request, Category $category): RedirectResponse
    {
        $this->ensureScoped($request, $category);

        $this->categoryService->update(
            $request->user(),
            $category,
            $request->validated(),
            $this->uploadedImage($request),
            $request->boolean('remove_image'),
        );
        FlashToast::success('Category updated successfully.');

        return to_route('categories.show', $category);
    }

    public function destroy(Request $request, Category $category): RedirectResponse
    {
        Gate::authorize('delete', $category);
        $this->ensureScoped($request, $category);

        $this->categoryService->delete($request->user(), $category);
        FlashToast::success('Category deleted successfully.');

        return to_route('categories.index');
    }

    public function updateStatus(Request $request, Category $category): RedirectResponse
    {
        Gate::authorize('manageStatus', $category);
        $this->ensureScoped($request, $category);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $category->is_active;
        $this->categoryService->updateStatus($request->user(), $category, $active);
        FlashToast::success($active ? 'Category activated successfully.' : 'Category deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?Category $except = null): array
    {
        $user = $request->user();
        $excluded = [];

        if ($except !== null) {
            $excluded = [$except->id, ...$this->categoryService->descendantIds($except)];
        }

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'parentOptions' => $this->parentTree($user, $excluded),
            'taxOptions' => $this->taxOptions($user),
        ];
    }

    /**
     * Hierarchically ordered, company-scoped parent candidates with
     * breadcrumb paths for the tree select.
     *
     * @param  array<int>  $excluded
     * @return array<int, array{id: int, name: string, level: int, parent_id: int|null, path: string}>
     */
    private function parentTree(User $user, array $excluded = []): array
    {
        $all = Category::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('sort_order')
            ->orderBy('name')
            ->get(['id', 'company_id', 'parent_id', 'name', 'level']);

        $byParent = [];
        foreach ($all as $category) {
            if (in_array($category->id, $excluded, true)) {
                continue;
            }
            $byParent[$category->parent_id ?? 0][] = $category;
        }

        $ordered = [];
        $walk = function (?int $parentId, string $prefix) use (&$walk, &$ordered, $byParent): void {
            foreach ($byParent[$parentId ?? 0] ?? [] as $category) {
                // Skip orphaned subtrees whose ancestor was excluded.
                $ordered[] = [
                    'id' => $category->id,
                    'name' => $category->name,
                    'level' => $category->level,
                    'parent_id' => $category->parent_id,
                    'path' => $prefix === '' ? $category->name : "{$prefix} › {$category->name}",
                ];

                if (count($ordered) >= 500) {
                    return;
                }

                $walk($category->id, $prefix === '' ? $category->name : "{$prefix} › {$category->name}");
            }
        };

        $walk(null, '');

        // Include any categories unreachable from roots (defensive: broken links).
        if (count($ordered) < count($byParent, COUNT_RECURSIVE) - count($byParent)) {
            foreach ($all as $category) {
                if (! in_array($category->id, array_column($ordered, 'id'), true) && ! in_array($category->id, $excluded, true)) {
                    $ordered[] = ['id' => $category->id, 'name' => $category->name, 'level' => $category->level, 'parent_id' => $category->parent_id, 'path' => $category->name];
                }
            }
        }

        return $ordered;
    }

    /** @return array<int, array{code: string, name: string, rate: string}> */
    private function taxOptions(User $user): array
    {
        return Tax::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['code', 'name', 'rate'])
            ->map(fn (Tax $tax) => ['code' => $tax->code, 'name' => $tax->name, 'rate' => (string) $tax->rate])
            ->all();
    }

    private function uploadedImage(Request $request): ?UploadedFile
    {
        $file = $request->file('image');

        return $file instanceof UploadedFile ? $file : null;
    }

    private function imageUrl(Category $category): ?string
    {
        if ($category->image === null) {
            return null;
        }

        return Storage::disk('public')->url($category->image);
    }

    private function ensureScoped(Request $request, Category $category): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $category->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
