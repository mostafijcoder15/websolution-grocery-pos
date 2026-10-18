<?php

namespace App\Http\Controllers;

use App\Http\Requests\Discount\AssignDiscountTargetsRequest;
use App\Http\Requests\Discount\StoreDiscountRequest;
use App\Http\Requests\Discount\UpdateDiscountRequest;
use App\Models\Branch;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Discount;
use App\Models\Product;
use App\Models\User;
use App\Services\DiscountService;
use App\Support\FlashToast;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class DiscountController extends Controller
{
    /** Targets offered by the assignment picker, per applicable_on type. */
    private const TARGET_LIMIT = 200;

    public function __construct(private readonly DiscountService $discountService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Discount::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $type = $request->query('type');
        $scope = $request->query('applicable_on');
        $sort = $request->query('sort', 'name');
        $direction = strtolower((string) $request->query('direction', 'asc')) === 'desc' ? 'desc' : 'asc';

        $discounts = Discount::query()
            ->with('company:id,name')
            ->withCount('applicables')
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where('discounts.name', 'like', "%{$search}%"))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('discounts.is_active', $status === 'active'))
            ->when(in_array($type, StoreDiscountRequest::TYPES, true), fn ($query) => $query->where('discounts.discount_type', $type))
            ->when(in_array($scope, StoreDiscountRequest::APPLICABLE_ON, true), fn ($query) => $query->where('discounts.applicable_on', $scope))
            ->when($sort === 'created', fn ($query) => $query->orderBy('discounts.created_at', $direction))
            ->when($sort === 'usage', fn ($query) => $query->orderBy('discounts.usage_count', $direction)->orderBy('discounts.name'))
            ->when($sort === 'ends', fn ($query) => $query->orderBy('discounts.valid_until', $direction)->orderBy('discounts.name'))
            ->when(! in_array($sort, ['created', 'usage', 'ends'], true), fn ($query) => $query->orderBy('discounts.name', $direction))
            ->paginate(15)
            ->withQueryString();

        $statsBase = Discount::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id));

        $today = now()->toDateString();

        return Inertia::render('discounts/index', [
            'discounts' => $discounts,
            'filters' => ['search' => $search, 'status' => $status, 'type' => $type, 'applicableOn' => $scope, 'sort' => $sort, 'direction' => $direction],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
                'running' => (clone $statsBase)->where('is_active', true)->where('valid_from', '<=', $today)->where('valid_until', '>=', $today)->count(),
                'upcoming' => (clone $statsBase)->where('is_active', true)->where('valid_from', '>', $today)->count(),
                'expired' => (clone $statsBase)->where('valid_until', '<', $today)->count(),
            ],
            'typeOptions' => $this->typeOptions(),
            'applicableOnOptions' => $this->applicableOnOptions(),
            'canCreate' => $user->can('create', Discount::class),
            'canUpdate' => $this->canGenerally($user, 'discounts.update'),
            'canDelete' => $this->canGenerally($user, 'discounts.delete'),
            'canStatus' => $this->canGenerally($user, 'discounts.status'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Discount::class);

        return Inertia::render('discounts/create', $this->formOptions($request));
    }

    public function store(StoreDiscountRequest $request): RedirectResponse
    {
        $discount = $this->discountService->create(
            $request->user(),
            $request->validated(),
        );

        FlashToast::success('Discount created successfully.');

        return to_route('discounts.show', $discount);
    }

    public function show(Request $request, Discount $discount): Response
    {
        Gate::authorize('view', $discount);
        $this->ensureScoped($request, $discount);

        $discount->load([
            'company:id,name',
            'creator:id,name',
            'applicables.applicable',
        ]);

        return Inertia::render('discounts/show', [
            'discount' => [...$discount->toArray(), 'target_count' => $discount->applicables_count ?? $discount->applicables->count()],
            'targets' => $this->resolvedTargets($discount),
            'availableTargets' => $this->availableTargets($request, $discount),
            'canUpdate' => $request->user()->can('update', $discount),
            'canDelete' => $request->user()->can('delete', $discount),
            'canStatus' => $request->user()->can('manageStatus', $discount),
            'canAssign' => $request->user()->can('assign', $discount),
        ]);
    }

    public function edit(Request $request, Discount $discount): Response
    {
        Gate::authorize('update', $discount);
        $this->ensureScoped($request, $discount);

        return Inertia::render('discounts/edit', [
            'discount' => [
                ...$discount->only([
                    'id', 'company_id', 'name', 'description', 'discount_type', 'discount_value', 'applicable_on',
                    'min_purchase_amount', 'max_discount_amount', 'max_usage_count', 'usage_count', 'is_active',
                ]),
                'valid_from' => $discount->valid_from?->toDateString(),
                'valid_until' => $discount->valid_until?->toDateString(),
            ],
            ...$this->formOptions($request, $discount),
        ]);
    }

    public function update(UpdateDiscountRequest $request, Discount $discount): RedirectResponse
    {
        $this->ensureScoped($request, $discount);

        $this->discountService->update(
            $request->user(),
            $discount,
            $request->validated(),
        );

        FlashToast::success('Discount updated successfully.');

        return to_route('discounts.show', $discount);
    }

    public function destroy(Request $request, Discount $discount): RedirectResponse
    {
        Gate::authorize('delete', $discount);
        $this->ensureScoped($request, $discount);

        $this->discountService->delete($request->user(), $discount);
        FlashToast::success('Discount deleted successfully.');

        return to_route('discounts.index');
    }

    public function updateStatus(Request $request, Discount $discount): RedirectResponse
    {
        Gate::authorize('manageStatus', $discount);
        $this->ensureScoped($request, $discount);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $discount->is_active;
        $this->discountService->updateStatus($request->user(), $discount, $active);
        FlashToast::success($active ? 'Discount activated successfully.' : 'Discount deactivated successfully.');

        return back();
    }

    public function assignTargets(AssignDiscountTargetsRequest $request, Discount $discount): RedirectResponse
    {
        $this->ensureScoped($request, $discount);

        $this->discountService->syncTargets(
            $request->user(),
            $discount,
            $request->targetType(),
            $request->targetIds(),
        );

        FlashToast::success('Discount targets updated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?Discount $except = null): array
    {
        $user = $request->user();
        $companyId = $except?->company_id ?? $user->company_id;

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyId' => $companyId,
            'companyName' => $companyId !== null ? Company::query()->whereKey($companyId)->value('name') : null,
            'branches' => $companyId !== null ? Branch::query()->where('company_id', $companyId)->where('is_active', true)->orderBy('name')->get(['id', 'name', 'company_id']) : [],
            'typeOptions' => $this->typeOptions(),
            'applicableOnOptions' => $this->applicableOnOptions(),
        ];
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function resolvedTargets(Discount $discount): array
    {
        return $discount->applicables
            ->map(function ($applicable): array {
                /** @var Model|null $model */
                $model = $applicable->applicable;

                return [
                    'id' => $applicable->applicable_id,
                    'type' => $applicable->applicable_type,
                    'name' => $model?->name ?? 'Deleted #'.$applicable->applicable_id,
                    'meta' => match ($applicable->applicable_type) {
                        'product' => $model?->sku,
                        'category' => $model?->slug,
                        'customer' => $model?->phone,
                        default => null,
                    },
                ];
            })
            ->values()
            ->all();
    }

    /**
     * @return array<int, array<string, mixed>>
     */
    private function availableTargets(Request $request, Discount $discount): array
    {
        $companyId = $discount->company_id;

        return match ($discount->applicable_on) {
            'products' => Product::query()
                ->where('company_id', $companyId)
                ->orderBy('name')
                ->limit(self::TARGET_LIMIT)
                ->get(['id', 'name', 'sku'])
                ->map(fn (Product $product): array => ['id' => $product->id, 'name' => $product->name, 'meta' => $product->sku])
                ->all(),
            'categories' => Category::query()
                ->where('company_id', $companyId)
                ->orderBy('name')
                ->limit(self::TARGET_LIMIT)
                ->get(['id', 'name', 'slug'])
                ->map(fn (Category $category): array => ['id' => $category->id, 'name' => $category->name, 'meta' => $category->slug])
                ->all(),
            'customers' => Customer::query()
                ->where('company_id', $companyId)
                ->orderBy('name')
                ->limit(self::TARGET_LIMIT)
                ->get(['id', 'name', 'phone'])
                ->map(fn (Customer $customer): array => ['id' => $customer->id, 'name' => $customer->name, 'meta' => $customer->phone])
                ->all(),
            default => [],
        };
    }

    /** @return array<int, array<string, string>> */
    private function typeOptions(): array
    {
        return [
            ['value' => 'percentage', 'label' => 'Percentage'],
            ['value' => 'fixed_amount', 'label' => 'Fixed Amount'],
            ['value' => 'buy_x_get_y', 'label' => 'Buy X Get Y'],
            ['value' => 'bundle', 'label' => 'Bundle'],
        ];
    }

    /** @return array<int, array<string, string>> */
    private function applicableOnOptions(): array
    {
        return [
            ['value' => 'all', 'label' => 'All Items'],
            ['value' => 'products', 'label' => 'Specific Products'],
            ['value' => 'categories', 'label' => 'Specific Categories'],
            ['value' => 'customers', 'label' => 'Specific Customers'],
        ];
    }

    private function ensureScoped(Request $request, Discount $discount): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $discount->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
