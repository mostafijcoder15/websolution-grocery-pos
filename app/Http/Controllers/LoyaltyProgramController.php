<?php

namespace App\Http\Controllers;

use App\Http\Requests\Loyalty\AdjustLoyaltyPointsRequest;
use App\Http\Requests\Loyalty\StoreLoyaltyProgramRequest;
use App\Http\Requests\Loyalty\UpdateLoyaltyProgramRequest;
use App\Models\Company;
use App\Models\Customer;
use App\Models\LoyaltyProgram;
use App\Models\LoyaltyTransaction;
use App\Models\User;
use App\Services\LoyaltyService;
use App\Support\AuditLogger;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class LoyaltyProgramController extends Controller
{
    /** Members listed on the program page. */
    private const MEMBER_LIMIT = 25;

    public function __construct(private readonly LoyaltyService $loyaltyService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', LoyaltyProgram::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');

        $programs = LoyaltyProgram::query()
            ->with('company:id,name')
            ->withCount('transactions')
            ->withSum('transactions', 'points')
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where('name', 'like', "%{$search}%"))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('is_active', $status === 'active'))
            ->orderBy('name')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('loyalty/index', [
            'programs' => $programs,
            'filters' => ['search' => $search, 'status' => $status],
            'members' => $this->members($request),
            'canCreate' => $user->can('create', LoyaltyProgram::class),
            'canManage' => $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('loyalty.manage'),
            'canAdjust' => $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission('loyalty.adjust'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', LoyaltyProgram::class);

        return Inertia::render('loyalty/create', $this->companyOptions($request->user()));
    }

    public function store(StoreLoyaltyProgramRequest $request): RedirectResponse
    {
        $program = DB::transaction(function () use ($request): LoyaltyProgram {
            $program = LoyaltyProgram::query()->create([
                'company_id' => $request->input('company_id'),
                'name' => $request->validated('name'),
                'points_per_currency' => $request->validated('points_per_currency'),
                'redemption_rate' => $request->validated('redemption_rate'),
                'is_active' => $request->has('is_active') ? $request->boolean('is_active') : true,
            ]);

            AuditLogger::record($request->user(), 'Loyalty Program Created', 'loyalty_program', $program->id, $program->company_id, $request->user()->branch_id, [], $program->toArray());

            return $program;
        });

        FlashToast::success('Loyalty program created successfully.');

        return to_route('loyalty.show', $program);
    }

    public function show(Request $request, LoyaltyProgram $loyaltyProgram): Response
    {
        Gate::authorize('view', $loyaltyProgram);
        $this->ensureScoped($request, $loyaltyProgram);

        $transactions = LoyaltyTransaction::query()
            ->with(['customer:id,name,phone', 'sale:id,sale_no'])
            ->where('program_id', $loyaltyProgram->id)
            ->latest('id')
            ->limit(25)
            ->get();

        return Inertia::render('loyalty/show', [
            'program' => [
                ...$loyaltyProgram->only([
                    'id', 'company_id', 'name', 'points_per_currency', 'redemption_rate', 'is_active', 'created_at', 'updated_at',
                ]),
                'transactions_count' => $loyaltyProgram->transactions()->count(),
                'members_count' => $loyaltyProgram->transactions()->distinct('customer_id')->count('customer_id'),
            ],
            'transactions' => $transactions,
            'members' => $this->members($request, $loyaltyProgram),
            'canManage' => $request->user()->can('manage', $loyaltyProgram),
            'canAdjust' => $request->user()->isPlatform() || $request->user()->isCompanyAdmin() || $request->user()->hasPermission('loyalty.adjust'),
        ]);
    }

    public function edit(Request $request, LoyaltyProgram $loyaltyProgram): Response
    {
        Gate::authorize('manage', $loyaltyProgram);
        $this->ensureScoped($request, $loyaltyProgram);

        return Inertia::render('loyalty/edit', [
            'program' => $loyaltyProgram,
            ...$this->companyOptions($request->user(), $loyaltyProgram),
        ]);
    }

    public function update(UpdateLoyaltyProgramRequest $request, LoyaltyProgram $loyaltyProgram): RedirectResponse
    {
        $this->ensureScoped($request, $loyaltyProgram);

        DB::transaction(function () use ($request, $loyaltyProgram): void {
            $old = $loyaltyProgram->only(['name', 'points_per_currency', 'redemption_rate', 'is_active']);

            $loyaltyProgram->fill($request->safe()->only(['name', 'points_per_currency', 'redemption_rate']));

            if ($request->has('is_active')) {
                $loyaltyProgram->is_active = $request->boolean('is_active');
            }

            $loyaltyProgram->save();

            AuditLogger::record($request->user(), 'Loyalty Program Updated', 'loyalty_program', $loyaltyProgram->id, $loyaltyProgram->company_id, $request->user()->branch_id, $old, $loyaltyProgram->only(['name', 'points_per_currency', 'redemption_rate', 'is_active']));
        });

        FlashToast::success('Loyalty program updated successfully.');

        return to_route('loyalty.show', $loyaltyProgram);
    }

    /**
     * Grant, deduct or expire points on a member account.
     */
    public function adjust(AdjustLoyaltyPointsRequest $request, LoyaltyProgram $loyaltyProgram): RedirectResponse
    {
        $this->ensureScoped($request, $loyaltyProgram);

        $customer = $request->customer();

        abort_unless((int) $customer->company_id === (int) $loyaltyProgram->company_id, 404);

        $type = $request->validated('type');
        $points = (int) $request->validated('points');
        $note = (string) ($request->validated('note') ?? '');

        DB::transaction(function () use ($request, $loyaltyProgram, $customer, $type, $points, $note): void {
            match ($type) {
                'expire' => $this->loyaltyService->expire($request->user(), $customer, $points, $note),
                default => $this->loyaltyService->adjust($request->user(), $customer, $points, $note),
            };

            AuditLogger::record($request->user(), 'Loyalty Points Adjusted', 'loyalty_program', $loyaltyProgram->id, $loyaltyProgram->company_id, $request->user()->branch_id, [], [
                'customer_id' => $customer->id,
                'type' => $type,
                'points' => $type === 'expire' ? -$points : $points,
                'balance_after' => (int) $customer->fresh()->loyalty_points,
            ]);
        });

        FlashToast::success($type === 'expire' ? 'Points expired.' : 'Points adjusted successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function companyOptions(User $user, ?LoyaltyProgram $except = null): array
    {
        $companyId = $except?->company_id ?? $user->company_id;

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyId' => $companyId,
            'companyName' => $companyId !== null ? Company::query()->whereKey($companyId)->value('name') : null,
        ];
    }

    /**
     * Members with a point balance, for the adjustment picker.
     *
     * @return array<int, array<string, mixed>>
     */
    private function members(Request $request, ?LoyaltyProgram $except = null): array
    {
        $companyId = $except?->company_id ?? $request->user()->company_id;

        if ($companyId === null) {
            return [];
        }

        return Customer::query()
            ->where('company_id', $companyId)
            ->where('loyalty_points', '>', 0)
            ->orderByDesc('loyalty_points')
            ->orderBy('name')
            ->limit(self::MEMBER_LIMIT)
            ->get(['id', 'name', 'phone', 'loyalty_points'])
            ->map(fn (Customer $customer): array => [
                'id' => $customer->id,
                'name' => $customer->name,
                'phone' => $customer->phone,
                'loyalty_points' => (int) $customer->loyalty_points,
            ])
            ->all();
    }

    private function ensureScoped(Request $request, LoyaltyProgram $program): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $program->company_id, 404);
    }
}
