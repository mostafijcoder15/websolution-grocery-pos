<?php

namespace App\Http\Controllers;

use App\Http\Requests\Supplier\StoreSupplierRequest;
use App\Http\Requests\Supplier\UpdateSupplierRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Product;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Services\SupplierService;
use App\Support\FlashToast;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class SupplierController extends Controller
{
    /** Maximum rows printed in one PDF export. */
    private const EXPORT_LIMIT = 5000;

    public function __construct(private readonly SupplierService $supplierService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Supplier::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $suppliers = $this->listingQuery($user, $filters)
            ->paginate(15)
            ->withQueryString();

        $statsBase = Supplier::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id));

        return Inertia::render('suppliers/index', [
            'suppliers' => $suppliers,
            'filters' => $filters,
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'inactive' => (clone $statsBase)->where('is_active', false)->count(),
                'payable' => (string) (clone $statsBase)->sum('current_balance'),
            ],
            'branchOptions' => $this->branchOptions($user),
            'canCreate' => $user->can('create', Supplier::class),
            'canUpdate' => $this->canGenerally($user, 'suppliers.update'),
            'canDelete' => $this->canGenerally($user, 'suppliers.delete'),
            'canStatus' => $this->canGenerally($user, 'suppliers.status'),
        ]);
    }

    /**
     * Printable supplier register that matches the on-screen filters.
     *
     * The browser's print dialog is the PDF destination, so no PDF
     * dependency is needed and the file is always identical to the list
     * the user was looking at.
     */
    public function export(Request $request): Response
    {
        Gate::authorize('viewAny', Supplier::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $query = $this->listingQuery($user, $filters);
        $total = (clone $query)->count();
        $payable = (clone $query)->sum('suppliers.current_balance');

        return Inertia::render('suppliers/export', [
            'suppliers' => $query->limit(self::EXPORT_LIMIT)->get(),
            'filters' => [
                'search' => $filters['search'],
                'status' => $filters['status'],
                'branch' => $this->branchName($user, $filters['branch']),
            ],
            'summary' => [
                'total' => $total,
                'payable' => (string) $payable,
                'truncated' => $total > self::EXPORT_LIMIT,
            ],
            'company' => $user->company_id === null ? null : Company::query()
                ->whereKey($user->company_id)
                ->first(['id', 'name', 'legal_name', 'email', 'phone', 'website', 'address', 'logo', 'currency', 'vat_number', 'tax_id']),
            'generatedAt' => now()->toIso8601String(),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Supplier::class);

        return Inertia::render('suppliers/create', $this->formOptions($request));
    }

    public function store(StoreSupplierRequest $request): RedirectResponse|JsonResponse
    {
        $supplier = $this->supplierService->create($request->user(), $request->validated());

        if ($request->wantsJson()) {
            return response()->json(['supplier' => ['id' => $supplier->id, 'name' => $supplier->name, 'phone' => $supplier->phone]], 201);
        }

        FlashToast::success('Supplier created successfully.');

        return to_route('suppliers.show', $supplier);
    }

    public function show(Request $request, Supplier $supplier): Response
    {
        Gate::authorize('view', $supplier);
        $this->ensureScoped($request, $supplier);

        $supplier->load(['company:id,name', 'branch:id,name', 'creator:id,name']);
        $supplier->loadCount(['products', 'purchases']);

        $links = $supplier->products()
            ->with(['product:id,name,code,sku', 'packUnit:id,name,short_code'])
            ->orderByDesc('is_preferred')
            ->orderBy('id')
            ->get();

        $ledger = $supplier->ledgerEntries()
            ->with('creator:id,name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        $user = $request->user();

        return Inertia::render('suppliers/show', [
            'supplier' => $supplier,
            'links' => $links,
            'ledger' => $ledger,
            'productOptions' => $this->productOptions($user, $supplier),
            'unitOptions' => $this->unitOptions($user),
            'canUpdate' => $user->can('update', $supplier),
            'canDelete' => $user->can('delete', $supplier),
            'canStatus' => $user->can('manageStatus', $supplier),
            'canAssignProducts' => $user->can('assignProducts', $supplier),
        ]);
    }

    public function edit(Request $request, Supplier $supplier): Response
    {
        Gate::authorize('update', $supplier);
        $this->ensureScoped($request, $supplier);

        return Inertia::render('suppliers/edit', [
            'supplier' => $supplier,
            ...$this->formOptions($request, $supplier),
        ]);
    }

    public function update(UpdateSupplierRequest $request, Supplier $supplier): RedirectResponse
    {
        $this->ensureScoped($request, $supplier);

        $this->supplierService->update($request->user(), $supplier, $request->validated());
        FlashToast::success('Supplier updated successfully.');

        return to_route('suppliers.show', $supplier);
    }

    public function destroy(Request $request, Supplier $supplier): RedirectResponse
    {
        Gate::authorize('delete', $supplier);
        $this->ensureScoped($request, $supplier);

        $this->supplierService->delete($request->user(), $supplier);
        FlashToast::success('Supplier deleted successfully.');

        return to_route('suppliers.index');
    }

    public function updateStatus(Request $request, Supplier $supplier): RedirectResponse
    {
        Gate::authorize('manageStatus', $supplier);
        $this->ensureScoped($request, $supplier);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $supplier->is_active;
        $this->supplierService->updateStatus($request->user(), $supplier, $active);
        FlashToast::success($active ? 'Supplier activated successfully.' : 'Supplier deactivated successfully.');

        return back();
    }

    /**
     * @return array{search: string, status: string|null, branch: string|null}
     */
    private function listingFilters(Request $request): array
    {
        return [
            'search' => trim((string) $request->query('search', '')),
            'status' => $this->queryString($request, 'status'),
            'branch' => $this->queryString($request, 'branch'),
        ];
    }

    /**
     * Shared query so the screen and the PDF always show the same rows.
     *
     * @param  array{search: string, status: string|null, branch: string|null}  $filters
     * @return Builder<Supplier>
     */
    private function listingQuery(User $user, array $filters): Builder
    {
        $search = $filters['search'];
        $status = $filters['status'];
        $branchId = $filters['branch'];

        return Supplier::query()
            ->with(['company:id,name', 'branch:id,name'])
            ->withCount('products')
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('suppliers.name', 'like', "%{$search}%")
                    ->orWhere('suppliers.contact_name', 'like', "%{$search}%")
                    ->orWhere('suppliers.phone', 'like', "%{$search}%")
                    ->orWhere('suppliers.email', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('suppliers.is_active', $status === 'active'))
            ->when(is_numeric($branchId), fn ($query) => $query->where('suppliers.branch_id', (int) $branchId))
            ->orderBy('suppliers.name');
    }

    private function queryString(Request $request, string $key): ?string
    {
        $value = $request->query($key);

        return is_string($value) && $value !== '' ? $value : null;
    }

    private function branchName(User $user, ?string $branchId): ?string
    {
        if (! is_numeric($branchId)) {
            return null;
        }

        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->whereKey((int) $branchId)
            ->value('name');
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?Supplier $supplier = null): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'branchOptions' => $this->branchOptions($user, $supplier?->branch_id),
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

    /** @return array<int, array{id: int, name: string, code: string, sku: string|null}> */
    private function productOptions(User $user, Supplier $supplier): array
    {
        $linkedIds = $supplier->products()->pluck('product_id')->all();

        return Product::query()
            ->where('company_id', $supplier->company_id)
            ->where('is_active', true)
            ->when($linkedIds !== [], fn ($query) => $query->whereNotIn('id', $linkedIds))
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'code', 'sku'])
            ->map(fn (Product $product) => ['id' => $product->id, 'name' => $product->name, 'code' => $product->code, 'sku' => $product->sku])
            ->all();
    }

    /** @return array<int, array{id: int, name: string, short_code: string|null}> */
    private function unitOptions(User $user): array
    {
        return Unit::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name', 'short_code'])
            ->map(fn (Unit $unit) => ['id' => $unit->id, 'name' => $unit->name, 'short_code' => $unit->short_code])
            ->all();
    }

    private function ensureScoped(Request $request, Supplier $supplier): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $supplier->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->hasPermission($permission);
    }
}
