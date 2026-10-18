<?php

namespace App\Http\Controllers;

use App\Http\Requests\Manufacturer\StoreManufacturerRequest;
use App\Http\Requests\Manufacturer\UpdateManufacturerRequest;
use App\Models\Company;
use App\Models\Manufacturer;
use App\Models\User;
use App\Services\ManufacturerService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class ManufacturerController extends Controller
{
    public function __construct(private readonly ManufacturerService $manufacturerService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Manufacturer::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $sort = $request->query('sort', 'name');
        $direction = strtolower((string) $request->query('direction', 'asc')) === 'desc' ? 'desc' : 'asc';

        $manufacturers = Manufacturer::query()
            ->with('company:id,name')
            ->withCount('products')
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('manufacturers.name', 'like', "%{$search}%")
                    ->orWhere('manufacturers.contact_person', 'like', "%{$search}%")
                    ->orWhere('manufacturers.phone', 'like', "%{$search}%")
                    ->orWhere('manufacturers.email', 'like', "%{$search}%")
                    ->orWhere('manufacturers.city', 'like', "%{$search}%")
                    ->orWhere('manufacturers.address', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('manufacturers.is_active', $status === 'active'))
            ->when($sort === 'created', fn ($query) => $query->orderBy('manufacturers.created_at', $direction))
            ->when($sort === 'updated', fn ($query) => $query->orderBy('manufacturers.updated_at', $direction))
            ->when($sort === 'status', fn ($query) => $query->orderBy('manufacturers.is_active', $direction)->orderBy('manufacturers.name'))
            ->when(! in_array($sort, ['created', 'updated', 'status'], true), fn ($query) => $query->orderBy('manufacturers.name', $direction))
            ->paginate(15)
            ->withQueryString();

        $statsBase = Manufacturer::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id));

        return Inertia::render('manufacturers/index', [
            'manufacturers' => $manufacturers,
            'filters' => ['search' => $search, 'status' => $status, 'sort' => $sort, 'direction' => $direction],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
            ],
            'canCreate' => $user->can('create', Manufacturer::class),
            'canUpdate' => $this->canGenerally($user, 'manufacturers.update'),
            'canDelete' => $this->canGenerally($user, 'manufacturers.delete'),
            'canStatus' => $this->canGenerally($user, 'manufacturers.status'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Manufacturer::class);

        return Inertia::render('manufacturers/create', $this->formOptions($request));
    }

    public function store(StoreManufacturerRequest $request): RedirectResponse
    {
        $manufacturer = $this->manufacturerService->create($request->user(), $request->validated());
        FlashToast::success('Manufacturer created successfully.');

        return to_route('manufacturers.show', $manufacturer);
    }

    public function show(Request $request, Manufacturer $manufacturer): Response
    {
        Gate::authorize('view', $manufacturer);
        $this->ensureScoped($request, $manufacturer);

        $manufacturer->loadCount('products');

        return Inertia::render('manufacturers/show', [
            'manufacturer' => $manufacturer,
            'canUpdate' => $request->user()->can('update', $manufacturer),
            'canDelete' => $request->user()->can('delete', $manufacturer),
            'canStatus' => $request->user()->can('manageStatus', $manufacturer),
        ]);
    }

    public function edit(Request $request, Manufacturer $manufacturer): Response
    {
        Gate::authorize('update', $manufacturer);
        $this->ensureScoped($request, $manufacturer);

        return Inertia::render('manufacturers/edit', [
            'manufacturer' => $manufacturer,
            ...$this->formOptions($request),
        ]);
    }

    public function update(UpdateManufacturerRequest $request, Manufacturer $manufacturer): RedirectResponse
    {
        $this->ensureScoped($request, $manufacturer);

        $this->manufacturerService->update($request->user(), $manufacturer, $request->validated());
        FlashToast::success('Manufacturer updated successfully.');

        return to_route('manufacturers.show', $manufacturer);
    }

    public function destroy(Request $request, Manufacturer $manufacturer): RedirectResponse
    {
        Gate::authorize('delete', $manufacturer);
        $this->ensureScoped($request, $manufacturer);

        $this->manufacturerService->delete($request->user(), $manufacturer);
        FlashToast::success('Manufacturer deleted successfully.');

        return to_route('manufacturers.index');
    }

    public function updateStatus(Request $request, Manufacturer $manufacturer): RedirectResponse
    {
        Gate::authorize('manageStatus', $manufacturer);
        $this->ensureScoped($request, $manufacturer);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $manufacturer->is_active;
        $this->manufacturerService->updateStatus($request->user(), $manufacturer, $active);
        FlashToast::success($active ? 'Manufacturer activated successfully.' : 'Manufacturer deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
        ];
    }

    private function ensureScoped(Request $request, Manufacturer $manufacturer): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $manufacturer->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
