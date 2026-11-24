<?php

namespace App\Http\Controllers;

use App\Http\Requests\ReturnReason\StoreReturnReasonRequest;
use App\Http\Requests\ReturnReason\UpdateReturnReasonRequest;
use App\Models\ReturnReason;
use App\Models\User;
use App\Services\ReturnReasonService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class ReturnReasonController extends Controller
{
    public function __construct(private readonly ReturnReasonService $returnReasonService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', ReturnReason::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $category = in_array($request->query('category'), ReturnReason::CATEGORIES, true) ? (string) $request->query('category') : '';
        $status = in_array($request->query('status'), ['active', 'inactive'], true) ? (string) $request->query('status') : '';

        $baseQuery = ReturnReason::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id));

        $reasons = (clone $baseQuery)
            ->withCount(['salesReturns as usage_count' => fn ($query) => $query->withTrashed()])
            ->when($search !== '', fn ($query) => $query->where('return_reasons.name', 'like', "%{$search}%"))
            ->when($category !== '', fn ($query) => $query->where('return_reasons.category', $category))
            ->when($status !== '', fn ($query) => $query->where('return_reasons.is_active', $status === 'active'))
            ->orderBy('return_reasons.name')
            ->get();

        return Inertia::render('return-reasons/index', [
            'reasons' => $reasons,
            'filters' => ['search' => $search, 'category' => $category, 'status' => $status],
            'categories' => collect(ReturnReason::CATEGORIES)
                ->map(fn (string $value): array => ['value' => $value, 'label' => ReturnReason::CATEGORY_LABELS[$value]])
                ->all(),
            'summary' => [
                'total' => (clone $baseQuery)->count(),
                'active' => (clone $baseQuery)->where('is_active', true)->count(),
                'inactive' => (clone $baseQuery)->where('is_active', false)->count(),
                'inUse' => (clone $baseQuery)->whereHas('salesReturns', fn ($query) => $query->withTrashed())->count(),
            ],
            'canCreate' => $this->canGenerally($user, 'return_reasons.create'),
            'canUpdate' => $this->canGenerally($user, 'return_reasons.update'),
            'canDelete' => $this->canGenerally($user, 'return_reasons.delete'),
            'canStatus' => $this->canGenerally($user, 'return_reasons.update'),
        ]);
    }

    public function store(StoreReturnReasonRequest $request): RedirectResponse
    {
        $reason = $this->returnReasonService->create($request->user(), $request->validated());
        FlashToast::success("Return reason \"{$reason->name}\" created.");

        return back();
    }

    public function update(UpdateReturnReasonRequest $request, ReturnReason $returnReason): RedirectResponse
    {
        $this->ensureScoped($request, $returnReason);

        $this->returnReasonService->update($request->user(), $returnReason, $request->validated());
        FlashToast::success('Return reason updated.');

        return back();
    }

    public function updateStatus(Request $request, ReturnReason $returnReason): RedirectResponse
    {
        Gate::authorize('manageStatus', $returnReason);
        $this->ensureScoped($request, $returnReason);

        $active = $request->has('is_active')
            ? $request->boolean('is_active')
            : ! $returnReason->is_active;

        $this->returnReasonService->updateStatus($request->user(), $returnReason, $active);
        FlashToast::success($active ? 'Return reason activated.' : 'Return reason deactivated.');

        return back();
    }

    public function destroy(Request $request, ReturnReason $returnReason): RedirectResponse
    {
        Gate::authorize('delete', $returnReason);
        $this->ensureScoped($request, $returnReason);

        $this->returnReasonService->delete($request->user(), $returnReason);
        FlashToast::success('Return reason deleted.');

        return back();
    }

    private function ensureScoped(Request $request, ReturnReason $reason): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $reason->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->hasPermission($permission);
    }
}
