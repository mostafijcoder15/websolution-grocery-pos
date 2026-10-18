<?php

namespace App\Http\Controllers;

use App\Http\Requests\Register\StoreCashRegisterRequest;
use App\Http\Requests\Register\UpdateCashRegisterRequest;
use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\User;
use App\Services\CashRegisterService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CashRegisterController extends Controller
{
    public function __construct(private readonly CashRegisterService $registerService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', CashRegister::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $branchId = $request->query('branch');

        $registers = CashRegister::query()
            ->with(['company:id,name', 'branch:id,name', 'assignedUser:id,name'])
            ->with(['sessions' => fn ($query) => $query->where('status', 'open')->with('openedBy:id,name')->orderByDesc('opened_at')->limit(1)])
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('cash_registers.name', 'like', "%{$search}%")
                    ->orWhere('cash_registers.code', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('cash_registers.is_active', $status === 'active'))
            ->when(is_numeric($branchId), fn ($query) => $query->where('cash_registers.branch_id', (int) $branchId))
            ->orderBy('cash_registers.name')
            ->paginate(15)
            ->withQueryString();

        $statsBase = CashRegister::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id));

        $openSessions = CashRegisterSession::query()
            ->with(['register:id,name,code', 'branch:id,name', 'openedBy:id,name'])
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when(is_numeric($branchId), fn ($query) => $query->where('cash_register_sessions.branch_id', (int) $branchId))
            ->where('cash_register_sessions.status', 'open')
            ->orderByDesc('cash_register_sessions.opened_at')
            ->limit(25)
            ->get();

        return Inertia::render('cash-registers/index', [
            'registers' => $registers,
            'openSessions' => $openSessions,
            'filters' => ['search' => $search, 'status' => $status, 'branch' => $branchId],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
                'open' => $openSessions->count(),
            ],
            'branchOptions' => $this->branchOptions($user),
            'canCreate' => $user->can('create', CashRegister::class),
            'canUpdate' => $this->canGenerally($user, 'cash_registers.update'),
            'canDelete' => $this->canGenerally($user, 'cash_registers.delete'),
            'canOpen' => $this->canGenerally($user, 'register_sessions.open'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', CashRegister::class);

        return Inertia::render('cash-registers/create', $this->formOptions($request));
    }

    public function store(StoreCashRegisterRequest $request): RedirectResponse
    {
        $register = $this->registerService->create($request->user(), $request->validated());
        FlashToast::success('Cash register created successfully.');

        return to_route('cash-registers.show', $register);
    }

    public function show(Request $request, CashRegister $register): Response
    {
        Gate::authorize('view', $register);
        $this->ensureScoped($request, $register);

        $register->load(['company:id,name', 'branch:id,name', 'assignedUser:id,name']);

        $sessions = $register->sessions()
            ->with('openedBy:id,name')
            ->orderByDesc('opened_at')
            ->orderByDesc('id')
            ->paginate(10);

        $user = $request->user();

        return Inertia::render('cash-registers/show', [
            'register' => $register,
            'sessions' => $sessions,
            'canUpdate' => $user->can('update', $register),
            'canDelete' => $user->can('delete', $register),
            'canOpen' => $this->canGenerally($user, 'register_sessions.open'),
        ]);
    }

    public function edit(Request $request, CashRegister $register): Response
    {
        Gate::authorize('update', $register);
        $this->ensureScoped($request, $register);

        return Inertia::render('cash-registers/edit', [
            'register' => $register,
            ...$this->formOptions($request, $register),
        ]);
    }

    public function update(UpdateCashRegisterRequest $request, CashRegister $register): RedirectResponse
    {
        $this->ensureScoped($request, $register);

        $this->registerService->update($request->user(), $register, $request->validated());
        FlashToast::success('Cash register updated successfully.');

        return to_route('cash-registers.show', $register);
    }

    public function destroy(Request $request, CashRegister $register): RedirectResponse
    {
        Gate::authorize('delete', $register);
        $this->ensureScoped($request, $register);

        $this->registerService->delete($request->user(), $register);
        FlashToast::success('Cash register deleted successfully.');

        return to_route('cash-registers.index');
    }

    public function updateStatus(Request $request, CashRegister $register): RedirectResponse
    {
        Gate::authorize('manageStatus', $register);
        $this->ensureScoped($request, $register);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $register->is_active;
        $this->registerService->updateStatus($request->user(), $register, $active);
        FlashToast::success($active ? 'Cash register activated successfully.' : 'Cash register deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?CashRegister $register = null): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'branchOptions' => $this->branchOptions($user, $register?->branch_id),
            'userOptions' => $this->userOptions($user),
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
    private function userOptions(User $user): array
    {
        return User::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (User $staff) => ['id' => $staff->id, 'name' => $staff->name])
            ->all();
    }

    private function ensureScoped(Request $request, CashRegister $register): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $register->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
