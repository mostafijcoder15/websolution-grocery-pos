<?php

namespace App\Http\Controllers;

use App\Http\Requests\Promotion\StorePromotionRequest;
use App\Http\Requests\Promotion\UpdatePromotionRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Promotion;
use App\Models\User;
use App\Services\PromotionService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class PromotionController extends Controller
{
    public function __construct(private readonly PromotionService $promotionService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Promotion::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $type = $request->query('type');
        $sort = $request->query('sort', 'name');
        $direction = strtolower((string) $request->query('direction', 'asc')) === 'desc' ? 'desc' : 'asc';

        $promotions = Promotion::query()
            ->with(['company:id,name', 'branch:id,name,company_id'])
            ->withCount('products')
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where('promotions.name', 'like', "%{$search}%"))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('promotions.is_active', $status === 'active'))
            ->when(in_array($type, ['percentage', 'fixed', 'bxgy', 'promotional_price'], true), fn ($query) => $query->where('promotions.type', $type))
            ->when($sort === 'created', fn ($query) => $query->orderBy('promotions.created_at', $direction))
            ->when($sort === 'updated', fn ($query) => $query->orderBy('promotions.updated_at', $direction))
            ->when($sort === 'status', fn ($query) => $query->orderBy('promotions.is_active', $direction)->orderBy('promotions.name'))
            ->when($sort === 'starts', fn ($query) => $query->orderBy('promotions.start_date', $direction)->orderBy('promotions.name'))
            ->when($sort === 'ends', fn ($query) => $query->orderBy('promotions.end_date', $direction)->orderBy('promotions.name'))
            ->when(! in_array($sort, ['created', 'updated', 'status', 'starts', 'ends'], true), fn ($query) => $query->orderBy('promotions.name', $direction))
            ->paginate(15)
            ->withQueryString();

        $statsBase = Promotion::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id));

        $today = now()->toDateString();

        return Inertia::render('promotions/index', [
            'promotions' => $promotions,
            'filters' => ['search' => $search, 'status' => $status, 'type' => $type, 'sort' => $sort, 'direction' => $direction],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
                'running' => (clone $statsBase)->where('is_active', true)->where('start_date', '<=', $today)->where('end_date', '>=', $today)->count(),
                'upcoming' => (clone $statsBase)->where('is_active', true)->where('start_date', '>', $today)->count(),
                'expired' => (clone $statsBase)->where('end_date', '<', $today)->count(),
            ],
            'typeOptions' => [
                ['value' => 'percentage', 'label' => 'Percentage'],
                ['value' => 'fixed', 'label' => 'Fixed Amount'],
                ['value' => 'bxgy', 'label' => 'Buy X Get Y'],
                ['value' => 'promotional_price', 'label' => 'Promotional Price'],
            ],
            'canCreate' => $user->can('create', Promotion::class),
            'canUpdate' => $this->canGenerally($user, 'promotions.update'),
            'canDelete' => $this->canGenerally($user, 'promotions.delete'),
            'canStatus' => $this->canGenerally($user, 'promotions.status'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Promotion::class);

        return Inertia::render('promotions/create', $this->formOptions($request));
    }

    public function store(StorePromotionRequest $request): RedirectResponse
    {
        $promotion = $this->promotionService->create(
            $request->user(),
            $request->validated(),
        );
        FlashToast::success('Promotion created successfully.');

        return to_route('promotions.show', $promotion);
    }

    public function show(Request $request, Promotion $promotion): Response
    {
        Gate::authorize('view', $promotion);
        $this->ensureScoped($request, $promotion);

        $promotion->loadCount('products');
        $promotion->load([
            'company:id,name',
            'branch:id,name,company_id',
            'products' => fn ($query) => $query->orderBy('products.name')->select('products.id', 'products.name', 'products.sku', 'products.code'),
            'categories' => fn ($query) => $query->orderBy('categories.name')->select('categories.id', 'categories.name', 'categories.slug'),
            'customerGroups' => fn ($query) => $query->orderBy('customer_groups.name')->select('customer_groups.id', 'customer_groups.name', 'customer_groups.discount_percent'),
            'creator:id,name',
        ]);

        return Inertia::render('promotions/show', [
            'promotion' => [...$promotion->toArray(), 'product_count' => $promotion->products_count],
            'canUpdate' => $request->user()->can('update', $promotion),
            'canDelete' => $request->user()->can('delete', $promotion),
            'canStatus' => $request->user()->can('manageStatus', $promotion),
        ]);
    }

    public function edit(Request $request, Promotion $promotion): Response
    {
        Gate::authorize('update', $promotion);
        $this->ensureScoped($request, $promotion);

        return Inertia::render('promotions/edit', [
            'promotion' => [
                ...$promotion->only([
                    'id', 'company_id', 'name', 'description', 'type', 'value', 'buy_quantity', 'get_quantity',
                    'get_discount_percent', 'min_quantity', 'min_amount',
                    'stackable', 'priority', 'max_uses_total', 'max_uses_per_customer', 'current_uses', 'is_active',
                    'branch_id',
                ]),
                'start_date' => $promotion->start_date?->toDateString(),
                'end_date' => $promotion->end_date?->toDateString(),
            ],
            ...$this->formOptions($request, $promotion),
        ]);
    }

    public function update(UpdatePromotionRequest $request, Promotion $promotion): RedirectResponse
    {
        $this->ensureScoped($request, $promotion);

        $this->promotionService->update(
            $request->user(),
            $promotion,
            $request->validated(),
        );
        FlashToast::success('Promotion updated successfully.');

        return to_route('promotions.show', $promotion);
    }

    public function destroy(Request $request, Promotion $promotion): RedirectResponse
    {
        Gate::authorize('delete', $promotion);
        $this->ensureScoped($request, $promotion);

        $this->promotionService->delete($request->user(), $promotion);
        FlashToast::success('Promotion deleted successfully.');

        return to_route('promotions.index');
    }

    public function updateStatus(Request $request, Promotion $promotion): RedirectResponse
    {
        Gate::authorize('manageStatus', $promotion);
        $this->ensureScoped($request, $promotion);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $promotion->is_active;
        $this->promotionService->updateStatus($request->user(), $promotion, $active);
        FlashToast::success($active ? 'Promotion activated successfully.' : 'Promotion deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?Promotion $except = null): array
    {
        $user = $request->user();
        $companyId = $except?->company_id ?? $user->company_id;

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyId' => $companyId,
            'companyName' => $companyId !== null ? Company::query()->whereKey($companyId)->value('name') : null,
            'branches' => $companyId !== null ? Branch::query()->where('company_id', $companyId)->where('is_active', true)->orderBy('name')->get(['id', 'name', 'company_id']) : [],
        ];
    }

    private function ensureScoped(Request $request, Promotion $promotion): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $promotion->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
