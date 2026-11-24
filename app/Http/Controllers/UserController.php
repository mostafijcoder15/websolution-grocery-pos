<?php

namespace App\Http\Controllers;

use App\Http\Requests\User\ResetUserPasswordRequest;
use App\Http\Requests\User\StoreUserRequest;
use App\Http\Requests\User\UpdateUserRequest;
use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\Expense;
use App\Models\Payment;
use App\Models\Purchase;
use App\Models\Role;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\User;
use App\Services\UserService;
use App\Support\FlashToast;
use Carbon\CarbonInterface;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class UserController extends Controller
{
    public function __construct(private readonly UserService $userService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', User::class);

        $actor = $request->user();
        $filters = $this->indexFilters($request);

        $users = User::query()
            ->with([
                'company:id,name',
                'branch:id,company_id,name',
                'roles:id,name,slug',
            ])
            ->when($actor->company_id !== null, fn ($query) => $query->where('users.company_id', $actor->company_id))
            ->when($actor->company_id === null && $filters['company_id'] !== null, fn ($query) => $query->where('users.company_id', $filters['company_id']))
            ->when($this->isBranchScoped($actor), fn ($query) => $query->where('users.branch_id', $actor->branch_id))
            ->when($actor->company_id !== null && $filters['branch_id'] !== null, fn ($query) => $query->where('users.branch_id', $filters['branch_id']))
            ->when($actor->company_id === null && $filters['branch_id'] !== null, fn ($query) => $query->where('users.branch_id', $filters['branch_id']))
            ->when($filters['search'] !== '', fn ($query) => $query->where(function ($query) use ($filters): void {
                $query->where('users.name', 'like', "%{$filters['search']}%")
                    ->orWhere('users.email', 'like', "%{$filters['search']}%")
                    ->orWhere('users.phone', 'like', "%{$filters['search']}%");
            }))
            ->when($filters['status'] !== null, fn ($query) => $query->where('users.is_active', $filters['status'] === 'active'))
            ->when($filters['role_id'] !== null, fn ($query) => $query->whereHas('roles', fn ($roles) => $roles->where('roles.id', $filters['role_id'])))
            ->when($filters['from'] !== null, fn ($query) => $query->where('users.created_at', '>=', $filters['from']))
            ->when($filters['to'] !== null, fn ($query) => $query->where('users.created_at', '<=', $filters['to']))
            ->orderBy($filters['sort_column'], $filters['sort_dir'])
            ->paginate($filters['per_page'])
            ->withQueryString();

        return Inertia::render('admin/users/index', [
            'users' => $users,
            'filters' => $filters,
            'roles' => $this->roleOptions($actor, $filters['company_id']),
            'companies' => $actor->company_id === null
                ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name'])
                : [],
            'branches' => $this->branchOptions($actor, $filters['company_id']),
            'canCreate' => $actor->can('create', User::class),
            'canManage' => $actor->company_id === null || $actor->roles()->where('slug', 'admin')->exists(),
            'viewerId' => $actor->id,
            'passwordHint' => $this->passwordHint(),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', User::class);

        $actor = $request->user();
        $companyId = $actor->company_id;

        return Inertia::render('admin/users/create', [
            'companies' => $actor->company_id === null
                ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name'])
                : [],
            'roles' => $this->roleOptions($actor, $companyId),
            'branches' => $this->branchOptions($actor, $companyId),
            'defaultCompanyId' => $companyId,
            'passwordHint' => $this->passwordHint(),
        ]);
    }

    public function store(StoreUserRequest $request): RedirectResponse
    {
        $user = $this->userService->create($request->user(), $request->validated());

        FlashToast::success('User created successfully.');

        return to_route('admin.users.show', $user);
    }

    public function show(Request $request, User $user): Response
    {
        Gate::authorize('view', $user);
        $this->ensureScoped($request, $user);

        $actor = $request->user();

        // Only non-sensitive columns reach the frontend: the User model
        // hides password, remember_token and two-factor secrets.
        $user->load([
            'company:id,name',
            'branch:id,company_id,name',
            'roles:id,name,slug',
            'roles.permissions:id,name,slug,group',
            'createdBy:id,name,email',
        ]);

        $employee = Employee::query()->where('user_id', $user->id)->first(['id', 'employee_code', 'designation', 'department', 'hire_date', 'is_active']);

        $activity = AuditLog::query()
            ->with('user:id,name')
            ->where('entity_type', 'user')
            ->where('entity_id', $user->id)
            ->when($actor->company_id !== null, fn ($query) => $query->where('company_id', $actor->company_id))
            ->orderByDesc('id')
            ->limit(10)
            ->get();

        return Inertia::render('admin/users/show', [
            'user' => $user,
            'employee' => $employee,
            'activity' => $activity,
            'twoFactorEnabled' => $user->two_factor_confirmed_at !== null,
            'summary' => $this->businessSummary($user),
            'permissions' => [
                'canUpdate' => $actor->can('update', $user),
                'canToggleStatus' => $actor->can('toggleStatus', $user),
                'canResetPassword' => $actor->can('resetPassword', $user),
                'canDelete' => $actor->can('delete', $user),
                'canRestore' => $actor->can('restore', $user),
                'canManageRoles' => $actor->isPlatform() || ($actor->company_id === $user->company_id && $actor->hasPermission('roles.assign_users')),
                'isSelf' => $actor->id === $user->id,
            ],
            'passwordHint' => $this->passwordHint(),
        ]);
    }

    public function edit(Request $request, User $user): Response
    {
        Gate::authorize('update', $user);
        $this->ensureScoped($request, $user);

        $actor = $request->user();
        $user->load(['company:id,name', 'branch:id,company_id,name', 'roles:id,name,slug']);

        return Inertia::render('admin/users/edit', [
            'user' => $user,
            'roles' => $this->roleOptions($actor, $user->company_id),
            'branches' => $this->branchOptions($actor, $user->company_id),
            'canAssignAccess' => $actor->can('assignAccess', $user),
            'passwordHint' => $this->passwordHint(),
        ]);
    }

    public function update(UpdateUserRequest $request, User $user): RedirectResponse
    {
        $this->ensureScoped($request, $user);

        $validated = $request->validated();

        if ($this->accessAssignmentChanged($user, $validated)) {
            Gate::authorize('assignAccess', $user);
        }

        $this->userService->update($request->user(), $user, $validated);

        FlashToast::success('User updated successfully.');

        return to_route('admin.users.show', $user);
    }

    public function toggleStatus(Request $request, User $user): RedirectResponse
    {
        Gate::authorize('toggleStatus', $user);
        $this->ensureScoped($request, $user);

        $user = $this->userService->toggleStatus($request->user(), $user);

        FlashToast::success($user->is_active ? 'User activated.' : 'User deactivated.');

        return back();
    }

    public function resetPassword(ResetUserPasswordRequest $request, User $user): RedirectResponse
    {
        Gate::authorize('resetPassword', $user);
        $this->ensureScoped($request, $user);

        $this->userService->resetPassword($request->user(), $user, $request->validated()['password']);

        FlashToast::success('Password has been reset.');

        return back();
    }

    public function destroy(Request $request, User $user): RedirectResponse
    {
        Gate::authorize('delete', $user);
        $this->ensureScoped($request, $user);

        $this->userService->delete($request->user(), $user);

        FlashToast::success('User deleted. Historical transactions remain preserved.');

        return to_route('admin.users.index');
    }

    public function restore(Request $request, User $user): RedirectResponse
    {
        Gate::authorize('restore', $user);
        $this->ensureScoped($request, $user);

        abort_unless($user->trashed(), 404);

        $user = $this->userService->restore($request->user(), $user);

        FlashToast::success('User restored successfully.');

        return to_route('admin.users.show', $user);
    }

    /**
     * Dependent dropdown data for the user form: roles and branches of
     * the given company, scoped to what the actor may manage.
     */
    public function options(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', User::class);

        $actor = $request->user();
        $companyId = $request->integer('company_id') ?: null;

        if ($actor->company_id !== null) {
            $companyId = $actor->company_id;
        }

        abort_unless($companyId !== null, 422, 'Select a company first.');

        if ($actor->company_id === null) {
            abort_unless(Company::query()->whereKey($companyId)->exists(), 404);
        }

        return response()->json([
            'roles' => $this->roleOptions($actor, $companyId),
            'branches' => $this->branchOptions($actor, $companyId),
        ]);
    }

    /** @return array<string, mixed> */
    private function indexFilters(Request $request): array
    {
        $sorts = [
            'name' => 'users.name',
            'email' => 'users.email',
            'status' => 'users.is_active',
            'created' => 'users.created_at',
            'last_login' => 'users.last_login_at',
        ];

        $sort = $request->query('sort');
        $sort = is_string($sort) && isset($sorts[$sort]) ? $sort : 'created';
        $dir = strtolower((string) $request->query('dir', 'desc')) === 'asc' ? 'asc' : 'desc';

        $perPage = (int) $request->query('per_page', 20);
        $perPage = in_array($perPage, [10, 20, 50, 100], true) ? $perPage : 20;

        $status = $request->query('status');
        $status = in_array($status, ['active', 'inactive'], true) ? $status : null;

        $date = $request->query('date');
        $date = in_array($date, ['today', 'week', 'month', 'custom'], true) ? $date : null;

        $from = null;
        $to = null;

        if ($date === 'today') {
            $from = Carbon::today()->startOfDay();
            $to = Carbon::today()->endOfDay();
        } elseif ($date === 'week') {
            $from = Carbon::now()->startOfWeek();
        } elseif ($date === 'month') {
            $from = Carbon::now()->startOfMonth();
        } elseif ($date === 'custom') {
            $from = $this->parseDate($request->query('from'));
            $to = $this->parseDate($request->query('to'), true);
        }

        return [
            'search' => trim((string) $request->query('search', '')),
            'status' => $status,
            'role_id' => $request->integer('role_id') ?: null,
            'company_id' => $request->integer('company_id') ?: null,
            'branch_id' => $request->integer('branch_id') ?: null,
            'date' => $date,
            'from' => $from?->toDateTimeString(),
            'to' => $to?->toDateTimeString(),
            'sort' => $sort,
            'sort_column' => $sorts[$sort],
            'sort_dir' => $dir,
            'dir' => $dir,
            'per_page' => $perPage,
        ];
    }

    private function parseDate(mixed $value, bool $endOfDay = false): ?CarbonInterface
    {
        if (! is_string($value) || trim($value) === '') {
            return null;
        }

        try {
            $date = Carbon::parse($value);
        } catch (\Throwable) {
            return null;
        }

        return $endOfDay ? $date->endOfDay() : $date->startOfDay();
    }

    private function isBranchScoped(User $actor): bool
    {
        if ($actor->company_id === null || $actor->branch_id === null) {
            return false;
        }

        return $actor->roles()->where('slug', 'manager')->exists()
            && ! $actor->roles()->where('slug', 'admin')->exists();
    }

    private function roleOptions(User $actor, ?int $companyId): mixed
    {
        if ($companyId === null) {
            return [];
        }

        if ($actor->company_id !== null && $actor->company_id !== $companyId) {
            return [];
        }

        return Role::query()
            ->where('company_id', $companyId)
            ->orderBy('name')
            ->get(['id', 'company_id', 'name', 'slug']);
    }

    private function branchOptions(User $actor, ?int $companyId): mixed
    {
        if ($companyId === null) {
            if ($actor->company_id === null) {
                return [];
            }
            $companyId = $actor->company_id;
        }

        if ($actor->company_id !== null && $actor->company_id !== $companyId) {
            return [];
        }

        return Branch::query()
            ->where('company_id', $companyId)
            ->where('is_active', true)
            ->orderByDesc('is_main')
            ->orderBy('name')
            ->get(['id', 'company_id', 'name']);
    }

    /** @param array<string, mixed> $validated */
    private function accessAssignmentChanged(User $user, array $validated): bool
    {
        $currentRoleId = $user->roles()->orderBy('roles.id')->value('roles.id');

        if (array_key_exists('role_id', $validated) && $validated['role_id'] !== null && (int) $validated['role_id'] !== (int) $currentRoleId) {
            return true;
        }

        if (array_key_exists('branch_id', $validated) && $validated['branch_id'] != $user->branch_id) {
            return true;
        }

        return false;
    }

    private function ensureScoped(Request $request, User $user): void
    {
        $actor = $request->user();

        abort_unless($actor->company_id === null || $actor->company_id === $user->company_id, 404);
    }

    /**
     * Real operational footprint of the user, counted from existing
     * relationships only. All predicates use indexed foreign keys.
     *
     * @return array{sales: int, payments: int, sales_returns: int, purchases: int, expenses: int}
     */
    private function businessSummary(User $user): array
    {
        return [
            'sales' => Sale::query()->where('cashier_id', $user->id)->count(),
            'payments' => Payment::query()->where('paid_by', $user->id)->count(),
            'sales_returns' => SalesReturn::query()->where('created_by', $user->id)->count(),
            'purchases' => Purchase::query()->where('created_by', $user->id)->count(),
            'expenses' => Expense::query()->where('created_by', $user->id)->count(),
        ];
    }

    private function passwordHint(): string
    {
        return 'Minimum 8 characters with uppercase, lowercase, number and symbol.';
    }
}
