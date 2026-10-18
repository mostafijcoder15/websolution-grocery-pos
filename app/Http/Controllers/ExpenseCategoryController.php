<?php

namespace App\Http\Controllers;

use App\Http\Requests\Expense\StoreExpenseCategoryRequest;
use App\Http\Requests\Expense\UpdateExpenseCategoryRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\ExpenseCategory;
use App\Models\User;
use App\Services\ExpenseCategoryService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class ExpenseCategoryController extends Controller
{
    public function __construct(private readonly ExpenseCategoryService $categoryService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', ExpenseCategory::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $type = $request->query('type');
        $status = $request->query('status');
        $branchId = $request->query('branch');

        $categories = ExpenseCategory::query()
            ->with(['company:id,name', 'branch:id,name'])
            ->withCount('expenses')
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where('expense_categories.name', 'like', "%{$search}%"))
            ->when(in_array($type, ExpenseCategory::TYPES, true), fn ($query) => $query->where('expense_categories.type', $type))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('expense_categories.is_active', $status === 'active'))
            ->when(is_numeric($branchId), fn ($query) => $query->where('expense_categories.branch_id', (int) $branchId))
            ->orderBy('expense_categories.name')
            ->paginate(15)
            ->withQueryString();

        $statsBase = ExpenseCategory::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id));

        return Inertia::render('expenses/categories/index', [
            'categories' => $categories,
            'filters' => ['search' => $search, 'type' => $type, 'status' => $status, 'branch' => $branchId],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
                'fixed' => (clone $statsBase)->where('type', ExpenseCategory::TYPE_FIXED)->count(),
                'operational' => (clone $statsBase)->where('type', ExpenseCategory::TYPE_OPERATIONAL)->count(),
            ],
            'branchOptions' => $this->branchOptions($user),
            'canCreate' => $user->can('create', ExpenseCategory::class),
            'canUpdate' => $this->canGenerally($user, 'expense_categories.update'),
            'canDelete' => $this->canGenerally($user, 'expense_categories.delete'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', ExpenseCategory::class);

        return Inertia::render('expenses/categories/create', $this->formOptions($request));
    }

    public function store(StoreExpenseCategoryRequest $request): RedirectResponse
    {
        $category = $this->categoryService->create($request->user(), $request->validated());
        FlashToast::success('Expense category created successfully.');

        return to_route('expense-categories.show', $category);
    }

    public function show(Request $request, ExpenseCategory $category): Response
    {
        Gate::authorize('view', $category);
        $this->ensureScoped($request, $category);

        $category->load(['company:id,name', 'branch:id,name']);
        $category->loadCount('expenses');

        $recent = $category->expenses()
            ->with(['branch:id,name', 'creator:id,name'])
            ->orderByDesc('expense_date')
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        $user = $request->user();

        return Inertia::render('expenses/categories/show', [
            'category' => $category,
            'recentExpenses' => $recent,
            'canUpdate' => $user->can('update', $category),
            'canDelete' => $user->can('delete', $category),
        ]);
    }

    public function edit(Request $request, ExpenseCategory $category): Response
    {
        Gate::authorize('update', $category);
        $this->ensureScoped($request, $category);

        return Inertia::render('expenses/categories/edit', [
            'category' => $category,
            ...$this->formOptions($request, $category),
        ]);
    }

    public function update(UpdateExpenseCategoryRequest $request, ExpenseCategory $category): RedirectResponse
    {
        $this->ensureScoped($request, $category);

        $this->categoryService->update($request->user(), $category, $request->validated());
        FlashToast::success('Expense category updated successfully.');

        return to_route('expense-categories.show', $category);
    }

    public function destroy(Request $request, ExpenseCategory $category): RedirectResponse
    {
        Gate::authorize('delete', $category);
        $this->ensureScoped($request, $category);

        $this->categoryService->delete($request->user(), $category);
        FlashToast::success('Expense category deleted successfully.');

        return to_route('expense-categories.index');
    }

    public function updateStatus(Request $request, ExpenseCategory $category): RedirectResponse
    {
        Gate::authorize('manageStatus', $category);
        $this->ensureScoped($request, $category);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $category->is_active;
        $this->categoryService->updateStatus($request->user(), $category, $active);
        FlashToast::success($active ? 'Expense category activated successfully.' : 'Expense category deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?ExpenseCategory $category = null): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'branchOptions' => $this->branchOptions($user, $category?->branch_id),
        ];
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

    private function ensureScoped(Request $request, ExpenseCategory $category): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $category->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
