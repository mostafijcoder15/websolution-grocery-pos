<?php

namespace App\Http\Controllers;

use App\Http\Requests\Coupon\StoreCouponRequest;
use App\Http\Requests\Coupon\UpdateCouponRequest;
use App\Models\Company;
use App\Models\Coupon;
use App\Models\Discount;
use App\Models\User;
use App\Services\CouponService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CouponController extends Controller
{
    /** Discounts offered when issuing a coupon. */
    private const DISCOUNT_LIMIT = 200;

    public function __construct(private readonly CouponService $couponService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Coupon::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $sort = $request->query('sort', 'code');
        $direction = strtolower((string) $request->query('direction', 'asc')) === 'desc' ? 'desc' : 'asc';

        $coupons = Coupon::query()
            ->with('discount:id,name,discount_type,discount_value,applicable_on,is_active,valid_from,valid_until')
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where('coupons.code', 'like', "%{$search}%"))
            ->when(in_array($status, ['available', 'used'], true), fn ($query) => $query->where('is_used', $status === 'used'))
            ->when($sort === 'used', fn ($query) => $query->orderByDesc('used_on')->orderBy('code'))
            ->when($sort === 'created', fn ($query) => $query->orderBy('created_at', $direction))
            ->when(! in_array($sort, ['used', 'created'], true), fn ($query) => $query->orderBy('code', $direction))
            ->paginate(15)
            ->withQueryString();

        $statsBase = Coupon::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id));

        return Inertia::render('coupons/index', [
            'coupons' => $coupons,
            'filters' => ['search' => $search, 'status' => $status, 'sort' => $sort, 'direction' => $direction],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'available' => (clone $statsBase)->where('is_used', false)->count(),
                'used' => (clone $statsBase)->where('is_used', true)->count(),
            ],
            'canCreate' => $user->can('create', Coupon::class),
            'canUpdate' => $this->canGenerally($user, 'coupons.update'),
            'canDelete' => $this->canGenerally($user, 'coupons.delete'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Coupon::class);

        $user = $request->user();

        return Inertia::render('coupons/create', [
            'companyId' => $user->company_id,
            'companyName' => $user->company_id !== null ? Company::query()->whereKey($user->company_id)->value('name') : null,
            'discounts' => $this->availableDiscounts($user),
            ...$this->companyOptions($user),
        ]);
    }

    public function store(StoreCouponRequest $request): RedirectResponse
    {
        $coupon = $this->couponService->create(
            $request->user(),
            $request->validated(),
        );

        FlashToast::success('Coupon created successfully.');

        return to_route('coupons.index');
    }

    public function show(Request $request, Coupon $coupon): Response
    {
        Gate::authorize('view', $coupon);
        $this->ensureScoped($request, $coupon);

        $coupon->load([
            'discount:id,name,description,discount_type,discount_value,applicable_on,min_purchase_amount,max_discount_amount,valid_from,valid_until,usage_count,max_usage_count,is_active',
            'company:id,name',
            'usedByCustomer:id,name,phone',
        ]);

        return Inertia::render('coupons/show', [
            'coupon' => $coupon,
            'canUpdate' => $request->user()->can('update', $coupon),
            'canDelete' => $request->user()->can('delete', $coupon),
        ]);
    }

    public function edit(Request $request, Coupon $coupon): Response
    {
        Gate::authorize('update', $coupon);
        $this->ensureScoped($request, $coupon);

        return Inertia::render('coupons/edit', [
            'coupon' => [
                ...$coupon->only(['id', 'company_id', 'code', 'discount_id', 'is_used', 'used_on']),
            ],
            'discounts' => $this->availableDiscounts($request->user(), $coupon),
            ...$this->companyOptions($request->user(), $coupon),
        ]);
    }

    public function update(UpdateCouponRequest $request, Coupon $coupon): RedirectResponse
    {
        $this->ensureScoped($request, $coupon);

        $this->couponService->update(
            $request->user(),
            $coupon,
            $request->validated(),
        );

        FlashToast::success('Coupon updated successfully.');

        return to_route('coupons.index');
    }

    public function destroy(Request $request, Coupon $coupon): RedirectResponse
    {
        Gate::authorize('delete', $coupon);
        $this->ensureScoped($request, $coupon);

        $this->couponService->delete($request->user(), $coupon);
        FlashToast::success('Coupon deleted successfully.');

        return to_route('coupons.index');
    }

    public function reset(Request $request, Coupon $coupon): RedirectResponse
    {
        Gate::authorize('update', $coupon);
        $this->ensureScoped($request, $coupon);

        $this->couponService->reset($request->user(), $coupon);
        FlashToast::success('Coupon reset and available again.');

        return back();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function availableDiscounts(User $user, ?Coupon $except = null): array
    {
        $today = now()->toDateString();

        return Discount::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->whereDate('valid_until', '>=', $today)
            ->where(function ($query) use ($except): void {
                $query
                    ->where(fn ($inner) => $inner
                        ->whereNull('max_usage_count')
                        ->orWhereColumn('usage_count', '<', 'max_usage_count'))
                    ->when($except?->discount_id !== null, fn ($inner) => $inner->orWhere('id', $except->discount_id));
            })
            ->orderBy('name')
            ->limit(self::DISCOUNT_LIMIT)
            ->get(['id', 'name', 'discount_type', 'discount_value', 'applicable_on', 'valid_until'])
            ->map(fn (Discount $discount): array => [
                'id' => $discount->id,
                'name' => $discount->name,
                'discount_type' => $discount->discount_type,
                'discount_value' => $discount->discount_value,
                'applicable_on' => $discount->applicable_on,
                'valid_until' => $discount->valid_until?->toDateString(),
            ])
            ->all();
    }

    /** @return array<string, mixed> */
    private function companyOptions(User $user, ?Coupon $except = null): array
    {
        $companyId = $except?->company_id ?? $user->company_id;

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $companyId !== null ? Company::query()->whereKey($companyId)->value('name') : null,
        ];
    }

    private function ensureScoped(Request $request, Coupon $coupon): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $coupon->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
