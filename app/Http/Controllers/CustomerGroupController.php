<?php

namespace App\Http\Controllers;

use App\Http\Requests\CustomerGroup\StoreCustomerGroupRequest;
use App\Http\Requests\CustomerGroup\UpdateCustomerGroupRequest;
use App\Models\Company;
use App\Models\CustomerGroup;
use App\Models\User;
use App\Services\CustomerGroupService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CustomerGroupController extends Controller
{
    public function __construct(private readonly CustomerGroupService $groupService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', CustomerGroup::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');

        $groups = CustomerGroup::query()
            ->with('company:id,name')
            ->withCount('customers')
            ->when($user->company_id !== null, fn ($query) => $query->where('customer_groups.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where('customer_groups.name', 'like', "%{$search}%"))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('customer_groups.is_active', $status === 'active'))
            ->orderByDesc('customer_groups.is_default')
            ->orderBy('customer_groups.name')
            ->paginate(15)
            ->withQueryString();

        $statsBase = CustomerGroup::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id));

        return Inertia::render('customers/groups/index', [
            'groups' => $groups,
            'filters' => ['search' => $search, 'status' => $status],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
            ],
            'canCreate' => $user->can('create', CustomerGroup::class),
            'canUpdate' => $this->canGenerally($user, 'customer_groups.update'),
            'canDelete' => $this->canGenerally($user, 'customer_groups.delete'),
            'canStatus' => $this->canGenerally($user, 'customer_groups.status'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', CustomerGroup::class);

        return Inertia::render('customers/groups/create', $this->formOptions($request));
    }

    public function store(StoreCustomerGroupRequest $request): RedirectResponse
    {
        $group = $this->groupService->create($request->user(), $request->validated());
        FlashToast::success('Customer group created successfully.');

        return to_route('customers.groups.show', $group);
    }

    public function show(Request $request, CustomerGroup $group): Response
    {
        Gate::authorize('view', $group);
        $this->ensureScoped($request, $group);

        $group->loadCount('customers');

        return Inertia::render('customers/groups/show', [
            'group' => $group,
            'canUpdate' => $request->user()->can('update', $group),
            'canDelete' => $request->user()->can('delete', $group),
            'canStatus' => $request->user()->can('manageStatus', $group),
        ]);
    }

    public function edit(Request $request, CustomerGroup $group): Response
    {
        Gate::authorize('update', $group);
        $this->ensureScoped($request, $group);

        return Inertia::render('customers/groups/edit', [
            'group' => $group,
            ...$this->formOptions($request),
        ]);
    }

    public function update(UpdateCustomerGroupRequest $request, CustomerGroup $group): RedirectResponse
    {
        $this->ensureScoped($request, $group);

        $this->groupService->update($request->user(), $group, $request->validated());
        FlashToast::success('Customer group updated successfully.');

        return to_route('customers.groups.show', $group);
    }

    public function destroy(Request $request, CustomerGroup $group): RedirectResponse
    {
        Gate::authorize('delete', $group);
        $this->ensureScoped($request, $group);

        $this->groupService->delete($request->user(), $group);
        FlashToast::success('Customer group deleted successfully.');

        return to_route('customers.groups.index');
    }

    public function updateStatus(Request $request, CustomerGroup $group): RedirectResponse
    {
        Gate::authorize('manageStatus', $group);
        $this->ensureScoped($request, $group);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $group->is_active;
        $this->groupService->updateStatus($request->user(), $group, $active);
        FlashToast::success($active ? 'Customer group activated successfully.' : 'Customer group deactivated successfully.');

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

    private function ensureScoped(Request $request, CustomerGroup $group): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $group->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
