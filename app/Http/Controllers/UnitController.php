<?php

namespace App\Http\Controllers;

use App\Http\Requests\Unit\StoreUnitRequest;
use App\Http\Requests\Unit\UpdateUnitRequest;
use App\Models\Company;
use App\Models\Unit;
use App\Models\User;
use App\Services\UnitService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class UnitController extends Controller
{
    public function __construct(private readonly UnitService $unitService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Unit::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $filters = [
            'base_type' => $request->query('base_type'),
            'status' => $request->query('status'),
        ];
        $sort = $request->query('sort', 'name');
        $direction = strtolower((string) $request->query('direction', 'asc')) === 'desc' ? 'desc' : 'asc';

        $units = Unit::query()
            ->with('company:id,name')
            ->withCount(['outgoingConversions', 'incomingConversions', 'products', 'purchaseProducts'])
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('units.name', 'like', "%{$search}%")
                    ->orWhere('units.short_code', 'like', "%{$search}%");
            }))
            ->when(in_array($filters['base_type'], Unit::BASE_TYPES, true), fn ($query) => $query->where('units.base_type', $filters['base_type']))
            ->when(in_array($filters['status'], ['active', 'inactive'], true), fn ($query) => $query->where('units.is_active', $filters['status'] === 'active'))
            ->when($sort === 'short_code', fn ($query) => $query->orderBy('units.short_code', $direction)->orderBy('units.name'))
            ->when($sort === 'base_type', fn ($query) => $query->orderBy('units.base_type', $direction)->orderBy('units.name'))
            ->when($sort === 'decimal_places', fn ($query) => $query->orderBy('units.decimal_places', $direction)->orderBy('units.name'))
            ->when($sort === 'created', fn ($query) => $query->orderBy('units.created_at', $direction))
            ->when($sort === 'updated', fn ($query) => $query->orderBy('units.updated_at', $direction))
            ->when($sort === 'status', fn ($query) => $query->orderBy('units.is_active', $direction)->orderBy('units.name'))
            ->when(! in_array($sort, ['short_code', 'base_type', 'decimal_places', 'created', 'updated', 'status'], true), fn ($query) => $query->orderBy('units.name', $direction))
            ->paginate(15)
            ->withQueryString();

        $statsBase = Unit::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id));

        return Inertia::render('units/index', [
            'units' => $units,
            'filters' => ['search' => $search, ...$filters, 'sort' => $sort, 'direction' => $direction],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
                'quantity' => (clone $statsBase)->where('base_type', 'quantity')->count(),
                'packaging' => (clone $statsBase)->where('base_type', 'packaging')->count(),
                'weight' => (clone $statsBase)->where('base_type', 'weight')->count(),
                'volume' => (clone $statsBase)->where('base_type', 'volume')->count(),
                'length' => (clone $statsBase)->where('base_type', 'length')->count(),
            ],
            'canCreate' => $user->can('create', Unit::class),
            'canUpdate' => $this->canGenerally($user, 'units.update'),
            'canDelete' => $this->canGenerally($user, 'units.delete'),
            'canStatus' => $this->canGenerally($user, 'units.status'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Unit::class);

        return Inertia::render('units/create', $this->formOptions($request));
    }

    public function store(StoreUnitRequest $request): RedirectResponse
    {
        $unit = $this->unitService->create($request->user(), $request->validated());
        FlashToast::success('Unit created successfully.');

        return to_route('units.show', $unit);
    }

    public function show(Request $request, Unit $unit): Response
    {
        Gate::authorize('view', $unit);
        $this->ensureScoped($request, $unit);

        $unit->loadCount(['outgoingConversions', 'incomingConversions', 'products', 'purchaseProducts']);
        $unit->load([
            'outgoingConversions.toUnit:id,name,short_code,base_type',
            'outgoingConversions.product:id,name',
            'incomingConversions.fromUnit:id,name,short_code,base_type',
            'incomingConversions.product:id,name',
        ]);

        return Inertia::render('units/show', [
            'unit' => $unit,
            'canUpdate' => $request->user()->can('update', $unit),
            'canDelete' => $request->user()->can('delete', $unit),
            'canStatus' => $request->user()->can('manageStatus', $unit),
        ]);
    }

    public function edit(Request $request, Unit $unit): Response
    {
        Gate::authorize('update', $unit);
        $this->ensureScoped($request, $unit);

        return Inertia::render('units/edit', [
            'unit' => $unit,
            ...$this->formOptions($request),
        ]);
    }

    public function update(UpdateUnitRequest $request, Unit $unit): RedirectResponse
    {
        $this->ensureScoped($request, $unit);

        $this->unitService->update($request->user(), $unit, $request->validated());
        FlashToast::success('Unit updated successfully.');

        return to_route('units.show', $unit);
    }

    public function destroy(Request $request, Unit $unit): RedirectResponse
    {
        Gate::authorize('delete', $unit);
        $this->ensureScoped($request, $unit);

        $this->unitService->delete($request->user(), $unit);
        FlashToast::success('Unit deleted successfully.');

        return to_route('units.index');
    }

    public function updateStatus(Request $request, Unit $unit): RedirectResponse
    {
        Gate::authorize('manageStatus', $unit);
        $this->ensureScoped($request, $unit);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $unit->is_active;
        $this->unitService->updateStatus($request->user(), $unit, $active);
        FlashToast::success($active ? 'Unit activated successfully.' : 'Unit deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'baseTypes' => Unit::BASE_TYPES,
        ];
    }

    private function ensureScoped(Request $request, Unit $unit): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $unit->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->hasPermission($permission);
    }
}
