<?php

namespace App\Http\Controllers;

use App\Http\Requests\Role\StoreRoleRequest;
use App\Http\Requests\Role\UpdateRoleRequest;
use App\Models\Company;
use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Rbac\PermissionCatalog;
use App\Services\RoleService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class RoleController extends Controller
{
    public function __construct(private readonly RoleService $roleService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Role::class);

        $actor = $request->user();
        $filters = $this->indexFilters($request);

        $roles = Role::query()
            ->with(['company:id,name'])
            ->withCount(['users', 'users as active_users_count' => fn ($query) => $query->where('users.is_active', true), 'permissions'])
            ->when($actor->company_id !== null, fn ($query) => $query->where('roles.company_id', $actor->company_id))
            ->when($actor->company_id === null && $filters['company_id'] !== null, fn ($query) => $query->where('roles.company_id', $filters['company_id']))
            ->when($filters['search'] !== '', fn ($query) => $query->where(function ($query) use ($filters): void {
                $query->where('roles.name', 'like', "%{$filters['search']}%")
                    ->orWhere('roles.slug', 'like', "%{$filters['search']}%");
            }))
            ->when($filters['type'] !== null, fn ($query) => $query->where('roles.is_system', $filters['type'] === 'system'))
            ->when($filters['status'] !== null, fn ($query) => $query->where('roles.is_active', $filters['status'] === 'active'))
            ->orderBy($filters['sort_column'], $filters['sort_dir'])
            ->paginate($filters['per_page'])
            ->withQueryString();

        return Inertia::render('admin/roles/index', [
            'roles' => $roles,
            'filters' => $filters,
            'companies' => $actor->company_id === null
                ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name'])
                : [],
            'canCreate' => $actor->can('create', Role::class),
        ]);
    }

    /**
     * Grouped, read-only permission catalog with per-company usage counts.
     */
    public function permissions(Request $request): Response
    {
        Gate::authorize('viewAny', Role::class);

        $actor = $request->user();

        $usage = Permission::query()
            ->withCount(['roles as roles_count' => fn ($query) => $query->when(
                $actor->company_id !== null,
                fn ($scoped) => $scoped->where('roles.company_id', $actor->company_id),
            )])
            ->get(['id', 'slug', 'name', 'group'])
            ->keyBy('slug');

        $groups = array_map(fn (array $group): array => [
            'group' => $group['group'],
            'label' => $group['label'],
            'permissions' => array_map(fn (array $permission): array => [
                'slug' => $permission['slug'],
                'name' => $permission['name'],
                'description' => $permission['description'],
                'roles_count' => $usage->get($permission['slug'])?->roles_count ?? 0,
            ], $group['permissions']),
        ], PermissionCatalog::groups());

        return Inertia::render('admin/roles/permissions', [
            'groups' => $groups,
            'total' => count(PermissionCatalog::slugs()),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Role::class);

        $actor = $request->user();

        return Inertia::render('admin/roles/create', [
            'companies' => $actor->company_id === null
                ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name'])
                : [],
            'defaultCompanyId' => $actor->company_id,
            'isPlatform' => $actor->isPlatform(),
            'permissionGroups' => $this->permissionGroups([]),
        ]);
    }

    public function store(StoreRoleRequest $request): RedirectResponse
    {
        $validated = $request->validated();

        $role = $this->roleService->create($request->user(), $validated, $validated['permissions'] ?? []);

        FlashToast::success('Role created successfully.');

        return to_route('admin.roles.show', $role);
    }

    public function show(Request $request, Role $role): Response
    {
        Gate::authorize('view', $role);
        $this->ensureScoped($request, $role);

        $actor = $request->user();

        $role->load([
            'company:id,name',
            'permissions:id,name,slug,group',
            'users' => fn ($query) => $query
                ->select('users.id', 'users.company_id', 'users.branch_id', 'users.name', 'users.email', 'users.is_active')
                ->with('branch:id,company_id,name')
                ->orderBy('users.name')
                ->limit(50),
        ]);
        $role->loadCount(['users', 'users as active_users_count' => fn ($query) => $query->where('users.is_active', true), 'permissions']);

        $candidates = User::query()
            ->select('users.id', 'users.name', 'users.email')
            ->where('users.company_id', $role->company_id)
            ->where('users.is_active', true)
            ->whereNotExists(fn ($query) => $query->selectRaw('1')->from('user_roles')->whereColumn('user_roles.user_id', 'users.id')->where('user_roles.role_id', $role->id))
            ->orderBy('users.name')
            ->limit(100)
            ->get();

        return Inertia::render('admin/roles/show', [
            'role' => $role,
            'permissionGroups' => $this->permissionGroups($role->permissions->pluck('slug')->all()),
            'candidates' => $candidates,
            'permissions' => [
                'canUpdate' => $actor->can('update', $role),
                'canDelete' => $actor->can('delete', $role),
                'canAssignUsers' => $actor->can('assignUsers', $role),
            ],
        ]);
    }

    public function edit(Request $request, Role $role): Response
    {
        Gate::authorize('update', $role);
        $this->ensureScoped($request, $role);

        $actor = $request->user();
        $role->loadCount(['users', 'permissions']);

        return Inertia::render('admin/roles/edit', [
            'role' => $role->load('company:id,name'),
            'isPlatform' => $actor->isPlatform(),
            'permissionGroups' => $this->permissionGroups($role->permissions()->pluck('permissions.slug')->all()),
        ]);
    }

    public function update(UpdateRoleRequest $request, Role $role): RedirectResponse
    {
        $this->ensureScoped($request, $role);

        $validated = $request->validated();

        $this->roleService->update(
            $request->user(),
            $role,
            $validated,
            array_key_exists('permissions', $validated) ? $validated['permissions'] ?? [] : null,
        );

        FlashToast::success('Role updated successfully.');

        return to_route('admin.roles.show', $role);
    }

    public function duplicate(Request $request, Role $role): RedirectResponse
    {
        Gate::authorize('create', Role::class);
        $this->ensureScoped($request, $role);

        $copy = $this->roleService->duplicate($request->user(), $role);

        FlashToast::success('Role duplicated successfully.');

        return to_route('admin.roles.edit', $copy);
    }

    public function destroy(Request $request, Role $role): RedirectResponse
    {
        Gate::authorize('delete', $role);
        $this->ensureScoped($request, $role);

        $this->roleService->delete($request->user(), $role);

        FlashToast::success('Role deleted successfully.');

        return to_route('admin.roles.index');
    }

    public function attachUser(Request $request, Role $role): RedirectResponse
    {
        Gate::authorize('assignUsers', $role);
        $this->ensureScoped($request, $role);

        $validated = $request->validate([
            'user_id' => ['required', 'integer', Rule::exists('users', 'id')->where(fn ($query) => $query->where('company_id', $role->company_id))],
        ]);

        $this->roleService->attachUser($request->user(), $role, User::query()->findOrFail($validated['user_id']));

        FlashToast::success('User assigned to role.');

        return back();
    }

    public function detachUser(Request $request, Role $role, User $user): RedirectResponse
    {
        Gate::authorize('assignUsers', $role);
        $this->ensureScoped($request, $role);
        abort_unless($user->company_id === $role->company_id, 404);

        $this->roleService->detachUser($request->user(), $role, $user);

        FlashToast::success('User removed from role.');

        return back();
    }

    /** @return array<string, mixed> */
    private function indexFilters(Request $request): array
    {
        $sorts = [
            'name' => 'roles.name',
            'created' => 'roles.created_at',
            'updated' => 'roles.updated_at',
            'users' => 'users_count',
            'permissions' => 'permissions_count',
        ];

        $sort = $request->query('sort');
        $sort = is_string($sort) && isset($sorts[$sort]) ? $sort : 'name';
        $dir = strtolower((string) $request->query('dir', 'asc')) === 'desc' ? 'desc' : 'asc';

        $perPage = (int) $request->query('per_page', 10);
        $perPage = in_array($perPage, [10, 25, 50, 100], true) ? $perPage : 10;

        $type = $request->query('type');
        $type = in_array($type, ['system', 'company'], true) ? $type : null;

        $status = $request->query('status');
        $status = in_array($status, ['active', 'inactive'], true) ? $status : null;

        return [
            'search' => trim((string) $request->query('search', '')),
            'company_id' => $request->integer('company_id') ?: null,
            'type' => $type,
            'status' => $status,
            'sort' => $sort,
            'sort_column' => $sorts[$sort],
            'sort_dir' => $dir,
            'dir' => $dir,
            'per_page' => $perPage,
        ];
    }

    /**
     * Catalog groups merged with assignment state for the form selector.
     *
     * @param  array<int, string>  $selected
     * @return array<int, array<string, mixed>>
     */
    private function permissionGroups(array $selected): array
    {
        $selected = array_flip($selected);

        return array_map(fn (array $group): array => [
            'group' => $group['group'],
            'label' => $group['label'],
            'permissions' => array_map(fn (array $permission): array => [
                'slug' => $permission['slug'],
                'name' => $permission['name'],
                'description' => $permission['description'],
                'selected' => isset($selected[$permission['slug']]),
            ], $group['permissions']),
        ], PermissionCatalog::groups());
    }

    private function ensureScoped(Request $request, Role $role): void
    {
        $actor = $request->user();

        abort_unless($actor->company_id === null || $actor->company_id === $role->company_id, 404);
    }
}
