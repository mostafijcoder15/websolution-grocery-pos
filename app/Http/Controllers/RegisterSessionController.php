<?php

namespace App\Http\Controllers;

use App\Http\Requests\Register\CashMovementRequest;
use App\Http\Requests\Register\CloseSessionRequest;
use App\Http\Requests\Register\OpenSessionRequest;
use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\User;
use App\Services\RegisterSessionService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class RegisterSessionController extends Controller
{
    public function __construct(private readonly RegisterSessionService $sessionService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', CashRegisterSession::class);

        $user = $request->user();
        $status = $request->query('status');
        $branchId = $request->query('branch');
        $registerId = $request->query('register');

        $sessions = CashRegisterSession::query()
            ->with(['register:id,name,code', 'branch:id,name', 'openedBy:id,name', 'closedBy:id,name'])
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when(in_array($status, ['open', 'closed'], true), fn ($query) => $query->where('cash_register_sessions.status', $status))
            ->when(is_numeric($branchId), fn ($query) => $query->where('cash_register_sessions.branch_id', (int) $branchId))
            ->when(is_numeric($registerId), fn ($query) => $query->where('cash_register_sessions.register_id', (int) $registerId))
            ->orderByDesc('cash_register_sessions.opened_at')
            ->orderByDesc('cash_register_sessions.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('cash-registers/sessions/index', [
            'sessions' => $sessions,
            'filters' => ['status' => $status, 'branch' => $branchId, 'register' => $registerId],
            'branchOptions' => $this->branchOptions($user),
            'registerOptions' => $this->registerOptions($user),
            'canOpen' => $this->canGenerally($user, 'register_sessions.open'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('open', CashRegisterSession::class);

        $user = $request->user();

        return Inertia::render('cash-registers/sessions/create', [
            'registerOptions' => CashRegister::query()
                ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
                ->where('is_active', true)
                ->whereDoesntHave('sessions', fn ($query) => $query->where('status', 'open'))
                ->with('branch:id,name')
                ->orderBy('name')
                ->limit(200)
                ->get(['id', 'name', 'code', 'branch_id'])
                ->map(fn (CashRegister $register) => ['id' => $register->id, 'name' => $register->name, 'code' => $register->code, 'branch' => $register->branch?->name])
                ->all(),
        ]);
    }

    public function store(OpenSessionRequest $request): RedirectResponse
    {
        $register = $request->register();
        abort_if($register === null, 422, 'The selected register is invalid.');
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $register->company_id, 404);

        $session = $this->sessionService->open($request->user(), $register, $request->validated());
        FlashToast::success('Register session opened.');

        return to_route('cash-registers.sessions.show', $session);
    }

    public function show(Request $request, CashRegisterSession $session): Response
    {
        Gate::authorize('view', $session);
        $this->ensureScoped($request, $session);

        $session->load([
            'company:id,name,currency',
            'branch:id,name',
            'register:id,name,code',
            'openedBy:id,name',
            'closedBy:id,name',
        ]);

        $movements = $session->transactions()
            ->with('creator:id,name')
            ->orderBy('created_at')
            ->orderBy('id')
            ->limit(200)
            ->get();

        $linkedExpenses = $session->expenses()
            ->with(['category:id,name', 'creator:id,name'])
            ->orderByDesc('expense_date')
            ->orderByDesc('id')
            ->limit(50)
            ->get();

        $user = $request->user();

        return Inertia::render('cash-registers/sessions/show', [
            'session' => $session,
            'breakdown' => $this->sessionService->breakdown($session),
            'movements' => $movements,
            'linkedExpenses' => $linkedExpenses,
            'movementTypes' => CashMovementRequest::TYPES,
            'canMove' => $user->can('move', $session) && $session->isOpen(),
            'canClose' => $user->can('close', $session) && $session->isOpen(),
        ]);
    }

    public function move(CashMovementRequest $request, CashRegisterSession $session): RedirectResponse
    {
        $this->ensureScoped($request, $session);

        $this->sessionService->movement($request->user(), $session, $request->validated());
        FlashToast::success('Cash movement recorded.');

        return back();
    }

    public function close(CloseSessionRequest $request, CashRegisterSession $session): RedirectResponse
    {
        $this->ensureScoped($request, $session);

        $this->sessionService->close($request->user(), $session, $request->validated());
        FlashToast::success('Session closed and reconciled.');

        return back();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function branchOptions(User $user): array
    {
        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function registerOptions(User $user): array
    {
        return CashRegister::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (CashRegister $register) => ['id' => $register->id, 'name' => $register->name])
            ->all();
    }

    private function ensureScoped(Request $request, CashRegisterSession $session): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $session->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
