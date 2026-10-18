<?php

namespace App\Http\Controllers;

use App\Http\Requests\Tax\AssignTaxProductsRequest;
use App\Http\Requests\Tax\StoreTaxRequest;
use App\Http\Requests\Tax\UpdateTaxRequest;
use App\Models\Product;
use App\Models\Tax;
use App\Models\User;
use App\Services\TaxService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class TaxController extends Controller
{
    public function __construct(private readonly TaxService $taxService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Tax::class);
        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $type = $request->query('type');
        $query = Tax::query()->withCount('products')
            ->when($user->company_id !== null, fn ($q) => $q->where('company_id', $user->company_id))
            ->when($search !== '', fn ($q) => $q->where(fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('code', 'like', "%{$search}%")))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($q) => $q->where('is_active', $status === 'active'))
            ->when(in_array($type, Tax::TYPES, true), fn ($q) => $q->where('type', $type))
            ->orderBy('name');

        $taxes = $query->paginate(15)->withQueryString();
        $base = Tax::query()->when($user->company_id !== null, fn ($q) => $q->where('company_id', $user->company_id));

        return Inertia::render('taxes/index', [
            'taxes' => $taxes,
            'filters' => ['search' => $search, 'status' => $status, 'type' => $type],
            'summary' => ['total' => (clone $base)->count(), 'active' => (clone $base)->where('is_active', true)->count(), 'inactive' => (clone $base)->where('is_active', false)->count()],
            'canCreate' => $user->can('create', Tax::class),
            'canUpdate' => $this->canGenerally($user, 'taxes.update'),
            'canDelete' => $this->canGenerally($user, 'taxes.delete'),
            'canStatus' => $this->canGenerally($user, 'taxes.status'),
        ]);
    }

    public function create(): Response
    {
        Gate::authorize('create', Tax::class);

        return Inertia::render('taxes/create');
    }

    public function store(StoreTaxRequest $request): RedirectResponse
    {
        $tax = $this->taxService->create($request->user(), $request->validated());
        FlashToast::success('Tax created successfully.');

        return to_route('taxes.show', $tax);
    }

    public function show(Request $request, Tax $tax): Response
    {
        Gate::authorize('view', $tax);
        $this->ensureScoped($request, $tax);
        $tax->load(['products' => fn ($q) => $q->select('products.id', 'products.name', 'products.sku', 'products.code', 'products.is_active')->orderBy('products.name')]);
        $products = Product::query()->where('company_id', $tax->company_id)->where('is_active', true)->orderBy('name')->limit(200)->get(['id', 'name', 'sku', 'code', 'is_active']);

        return Inertia::render('taxes/show', ['tax' => $tax, 'products' => $products, 'canUpdate' => $request->user()->can('update', $tax), 'canDelete' => $request->user()->can('delete', $tax), 'canStatus' => $request->user()->can('manageStatus', $tax), 'canAssign' => $request->user()->can('assign', $tax)]);
    }

    public function edit(Request $request, Tax $tax): Response
    {
        Gate::authorize('update', $tax);
        $this->ensureScoped($request, $tax);

        return Inertia::render('taxes/edit', ['tax' => $tax]);
    }

    public function update(UpdateTaxRequest $request, Tax $tax): RedirectResponse
    {
        $this->ensureScoped($request, $tax);
        $this->taxService->update($request->user(), $tax, $request->validated());
        FlashToast::success('Tax updated successfully.');

        return to_route('taxes.show', $tax);
    }

    public function destroy(Request $request, Tax $tax): RedirectResponse
    {
        Gate::authorize('delete', $tax);
        $this->ensureScoped($request, $tax);
        $this->taxService->delete($request->user(), $tax);
        FlashToast::success('Tax deleted successfully.');

        return to_route('taxes.index');
    }

    public function updateStatus(Request $request, Tax $tax): RedirectResponse
    {
        Gate::authorize('manageStatus', $tax);
        $this->ensureScoped($request, $tax);
        $this->taxService->updateStatus($request->user(), $tax, $request->has('is_active') ? $request->boolean('is_active') : ! $tax->is_active);
        FlashToast::success('Tax status updated successfully.');

        return back();
    }

    public function assign(AssignTaxProductsRequest $request, Tax $tax): RedirectResponse
    {
        $this->ensureScoped($request, $tax);
        $this->taxService->syncProducts($request->user(), $tax, array_map('intval', $request->validated('product_ids', [])));
        FlashToast::success('Product tax assignments updated successfully.');

        return back();
    }

    private function ensureScoped(Request $request, Tax $tax): void
    {
        abort_unless($request->user()->isPlatform() || $request->user()->company_id === $tax->company_id, 403);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
