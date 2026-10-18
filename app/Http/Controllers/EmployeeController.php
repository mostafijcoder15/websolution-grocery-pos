<?php

namespace App\Http\Controllers;

use App\Http\Requests\Employee\StoreEmployeeRequest;
use App\Http\Requests\Employee\UpdateEmployeeRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\User;
use App\Services\EmployeeService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class EmployeeController extends Controller
{
    public function __construct(private readonly EmployeeService $employeeService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Employee::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $branchId = $request->query('branch');

        $employees = Employee::query()
            ->with(['company:id,name', 'branch:id,name', 'user:id,name'])
            ->withSum('commissions as paid_total', 'commission_amount')
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('employees.employee_code', 'like', "%{$search}%")
                    ->orWhere('employees.designation', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($q) => $q->where('name', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('employees.is_active', $status === 'active'))
            ->when(is_numeric($branchId), fn ($query) => $query->where('employees.branch_id', (int) $branchId))
            ->orderBy('employees.employee_code')
            ->paginate(15)
            ->withQueryString();

        $statsBase = Employee::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id));

        return Inertia::render('employees/index', [
            'employees' => $employees,
            'filters' => ['search' => $search, 'status' => $status, 'branch' => $branchId],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
            ],
            'branchOptions' => $this->branchOptions($user),
            'canCreate' => $user->can('create', Employee::class),
            'canUpdate' => $this->canGenerally($user, 'employees.update'),
            'canDelete' => $this->canGenerally($user, 'employees.delete'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Employee::class);

        return Inertia::render('employees/create', $this->formOptions($request));
    }

    public function store(StoreEmployeeRequest $request): RedirectResponse
    {
        $employee = $this->employeeService->create($request->user(), $request->validated());
        FlashToast::success('Employee created successfully.');

        return to_route('employees.show', $employee);
    }

    public function show(Request $request, Employee $employee): Response
    {
        Gate::authorize('view', $employee);
        $this->ensureScoped($request, $employee);

        $employee->load(['company:id,name', 'branch:id,name', 'user:id,name']);

        $recent = $employee->commissions()
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        $totals = [
            'pending' => (string) $employee->commissions()->where('status', 'pending')->sum('commission_amount'),
            'approved' => (string) $employee->commissions()->where('status', 'approved')->sum('commission_amount'),
            'paid' => (string) $employee->commissions()->where('status', 'paid')->sum('commission_amount'),
        ];

        $user = $request->user();

        return Inertia::render('employees/show', [
            'employee' => $employee,
            'recentCommissions' => $recent,
            'totals' => $totals,
            'canUpdate' => $user->can('update', $employee),
            'canDelete' => $user->can('delete', $employee),
        ]);
    }

    public function edit(Request $request, Employee $employee): Response
    {
        Gate::authorize('update', $employee);
        $this->ensureScoped($request, $employee);

        return Inertia::render('employees/edit', [
            'employee' => $employee,
            ...$this->formOptions($request, $employee),
        ]);
    }

    public function update(UpdateEmployeeRequest $request, Employee $employee): RedirectResponse
    {
        $this->ensureScoped($request, $employee);

        $this->employeeService->update($request->user(), $employee, $request->validated());
        FlashToast::success('Employee updated successfully.');

        return to_route('employees.show', $employee);
    }

    public function destroy(Request $request, Employee $employee): RedirectResponse
    {
        Gate::authorize('delete', $employee);
        $this->ensureScoped($request, $employee);

        $this->employeeService->delete($request->user(), $employee);
        FlashToast::success('Employee deleted successfully.');

        return to_route('employees.index');
    }

    public function updateStatus(Request $request, Employee $employee): RedirectResponse
    {
        Gate::authorize('manageStatus', $employee);
        $this->ensureScoped($request, $employee);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $employee->is_active;
        $this->employeeService->updateStatus($request->user(), $employee, $active);
        FlashToast::success($active ? 'Employee activated successfully.' : 'Employee deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?Employee $employee = null): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'branchOptions' => $this->branchOptions($user, $employee?->branch_id),
            'userOptions' => $this->userOptions($user, $employee?->user_id),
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

    /** @return array<int, array{id: int, name: string}> */
    private function userOptions(User $user, ?int $keepId = null): array
    {
        return User::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->where(fn ($query) => $query->whereDoesntHave('employeeRecord')->when($keepId !== null, fn ($q) => $q->orWhere('id', $keepId)))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (User $staff) => ['id' => $staff->id, 'name' => $staff->name])
            ->all();
    }

    private function ensureScoped(Request $request, Employee $employee): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $employee->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
