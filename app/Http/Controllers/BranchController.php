<?php

namespace App\Http\Controllers;

use App\Http\Requests\Branch\StoreBranchRequest;
use App\Http\Requests\Branch\UpdateBranchRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\User;
use App\Services\BranchService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class BranchController extends Controller
{
    public function __construct(private readonly BranchService $branchService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Branch::class);
        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $main = $request->query('main');
        $managerId = $request->integer('manager_id') ?: null;

        $branches = Branch::query()
            ->with(['manager:id,name', 'company:id,name'])
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('branches.name', 'like', "%{$search}%")
                    ->orWhere('branches.code', 'like', "%{$search}%")
                    ->orWhere('branches.phone', 'like', "%{$search}%")
                    ->orWhereHas('manager', fn ($manager) => $manager->where('name', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('is_active', $status === 'active'))
            ->when(in_array($main, ['main', 'regular'], true), fn ($query) => $query->where('is_main', $main === 'main'))
            ->when($managerId !== null, fn ($query) => $query->where('manager_id', $managerId))
            ->orderByDesc('is_main')->orderBy('name')
            ->paginate(15)->withQueryString();

        return Inertia::render('admin/branches/index', [
            'branches' => $branches,
            'filters' => ['search' => $search, 'status' => $status, 'main' => $main, 'manager_id' => $managerId],
            'managers' => $this->managers($user),
            'canCreate' => $user->can('create', Branch::class),
            'canDelete' => $user->isPlatform(),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Branch::class);

        return Inertia::render('admin/branches/create', $this->formOptions($request));
    }

    public function store(StoreBranchRequest $request): RedirectResponse
    {
        $branch = $this->branchService->create($request->validated());
        FlashToast::success('Branch created successfully.');

        return to_route('admin.branches.show', $branch);
    }

    public function show(Request $request, Branch $branch): Response
    {
        Gate::authorize('view', $branch);
        $this->ensureScoped($request, $branch);
        $branch->load(['company:id,name', 'manager:id,name,email,phone']);

        return Inertia::render('admin/branches/show', ['branch' => $branch]);
    }

    public function edit(Request $request, Branch $branch): Response
    {
        Gate::authorize('update', $branch);
        $this->ensureScoped($request, $branch);

        return Inertia::render('admin/branches/edit', ['branch' => $branch, ...$this->formOptions($request, $branch)]);
    }

    public function update(UpdateBranchRequest $request, Branch $branch): RedirectResponse
    {
        $this->ensureScoped($request, $branch);
        $this->branchService->update($branch, $request->safe()->except('company_id'));
        FlashToast::success('Branch updated.');

        return to_route('admin.branches.show', $branch);
    }

    public function destroy(Request $request, Branch $branch): RedirectResponse
    {
        Gate::authorize('delete', $branch);
        $this->ensureScoped($request, $branch);

        $this->branchService->delete($request->user(), $branch);
        FlashToast::success('Branch deleted.');

        return to_route('admin.branches.index');
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?Branch $except = null): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'managers' => $this->managers($user),
            'hasMainBranch' => $user->company_id === null ? false : Branch::query()
                ->where('company_id', $user->company_id)
                ->where('is_main', true)
                ->when($except !== null, fn ($query) => $query->where('id', '<>', $except->id))
                ->exists(),
        ];
    }

    private function managers(User $user): mixed
    {
        return User::query()->where('is_active', true)->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))->orderBy('name')->get(['id', 'company_id', 'name', 'email']);
    }

    private function ensureScoped(Request $request, Branch $branch): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $branch->company_id, 404);
    }
}
