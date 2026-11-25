<?php

namespace App\Http\Controllers;

use App\Http\Requests\Purchase\RecordPurchasePaymentRequest;
use App\Http\Requests\Purchase\StorePurchaseRequest;
use App\Http\Requests\Purchase\UpdatePurchaseRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseOrder;
use App\Models\PurchaseReceiving;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PurchaseService;
use App\Support\FlashToast;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class PurchaseController extends Controller
{
    public function __construct(private readonly PurchaseService $purchaseService) {}

    /** Maximum rows printed in one PDF export. */
    private const EXPORT_LIMIT = 5000;

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Purchase::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $purchases = $this->listingQuery($user, $filters)
            ->paginate(15)
            ->withQueryString();

        $statsBase = Purchase::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id));

        return Inertia::render('purchases/index', [
            'purchases' => $purchases,
            'filters' => $filters,
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'totalValue' => (string) (clone $statsBase)->sum('total'),
                'totalPaid' => (string) (clone $statsBase)->sum('paid_amount'),
                'totalDue' => (string) (clone $statsBase)->sum('due_amount'),
            ],
            'supplierOptions' => $this->supplierOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'canCreate' => $user->can('create', Purchase::class),
            'canUpdate' => $this->canGenerally($user, 'purchases.update'),
            'canDelete' => $this->canGenerally($user, 'purchases.delete'),
            'canPay' => $this->canGenerally($user, 'purchases.pay'),
            'canReturn' => $this->canGenerally($user, 'purchases.returns'),
            'canExport' => $user->can('export', Purchase::class),
        ]);
    }

    /**
     * Printable purchase register that matches the on-screen filters.
     *
     * The browser's print dialog is the PDF destination, so no PDF
     * dependency is needed and the file is always identical to the list
     * the user was looking at.
     */
    public function export(Request $request): Response
    {
        Gate::authorize('export', Purchase::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $query = $this->listingQuery($user, $filters);
        $total = (clone $query)->count();
        $totalValue = (clone $query)->sum('purchases.total');
        $totalPaid = (clone $query)->sum('purchases.paid_amount');
        $totalDue = (clone $query)->sum('purchases.due_amount');

        return Inertia::render('purchases/print', [
            'purchases' => $query->limit(self::EXPORT_LIMIT)->get(),
            'filters' => [
                'search' => $filters['search'],
                'payment' => $filters['payment'],
                'supplier' => $this->supplierName($user, $filters['supplier']),
                'branch' => $this->branchName($user, $filters['branch']),
            ],
            'summary' => [
                'total' => $total,
                'totalValue' => (string) $totalValue,
                'totalPaid' => (string) $totalPaid,
                'totalDue' => (string) $totalDue,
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
        Gate::authorize('create', Purchase::class);

        return Inertia::render('purchases/create', $this->formOptions($request));
    }

    public function store(StorePurchaseRequest $request): RedirectResponse
    {
        $purchase = $this->purchaseService->create($request->user(), $request->validated());
        FlashToast::success('Purchase created successfully.');

        return to_route('purchases.show', $purchase);
    }

    public function show(Request $request, Purchase $purchase): Response
    {
        Gate::authorize('view', $purchase);
        $this->ensureScoped($request, $purchase);

        $purchase->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'supplier:id,name,phone,email',
            'purchaseOrder:id,po_no',
            'creator:id,name',
            'items.product:id,name,code,sku',
            'items.unit:id,name,short_code',
            'returns' => fn ($query) => $query->orderByDesc('id'),
            'receivings' => fn ($query) => $query->with(['warehouse:id,name', 'receivedBy:id,name'])->withCount('items')->orderByDesc('id'),
        ]);

        $ledger = $purchase->supplier->ledgerEntries()
            ->where('reference_type', 'purchase')
            ->where('reference_id', $purchase->id)
            ->orderBy('id')
            ->get(['id', 'type', 'amount', 'balance_before', 'balance_after', 'note', 'created_at']);

        $user = $request->user();

        return Inertia::render('purchases/show', [
            'purchase' => $purchase,
            'ledger' => $ledger,
            'canUpdate' => $user->can('update', $purchase),
            'canDelete' => $user->can('delete', $purchase),
            'canPay' => $user->can('pay', $purchase) && bccomp((string) $purchase->due_amount, '0', 2) === 1,
            'canReturn' => $user->can('returns', $purchase),
            'canReceive' => $user->can('create', PurchaseReceiving::class),
        ]);
    }

    public function edit(Request $request, Purchase $purchase): Response
    {
        Gate::authorize('update', $purchase);
        $this->ensureScoped($request, $purchase);

        $purchase->load(['items.product:id,name,code,sku', 'items.unit:id,name,short_code']);

        return Inertia::render('purchases/edit', [
            'purchase' => $purchase,
            ...$this->formOptions($request),
        ]);
    }

    public function update(UpdatePurchaseRequest $request, Purchase $purchase): RedirectResponse
    {
        $this->ensureScoped($request, $purchase);

        $this->purchaseService->update($request->user(), $purchase, $request->validated());
        FlashToast::success('Purchase updated successfully.');

        return to_route('purchases.show', $purchase);
    }

    public function destroy(Request $request, Purchase $purchase): RedirectResponse
    {
        Gate::authorize('delete', $purchase);
        $this->ensureScoped($request, $purchase);

        $this->purchaseService->delete($request->user(), $purchase);
        FlashToast::success('Purchase cancelled successfully.');

        return to_route('purchases.index');
    }

    public function recordPayment(RecordPurchasePaymentRequest $request, Purchase $purchase): RedirectResponse
    {
        $this->ensureScoped($request, $purchase);

        $this->purchaseService->recordPayment(
            $request->user(),
            $purchase,
            (string) $request->validated('amount'),
            $request->validated('payment_method'),
            $request->validated('note')
        );
        FlashToast::success('Payment recorded successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'supplierOptions' => $this->supplierOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'warehouseOptions' => $this->warehouseOptions($user),
            'productOptions' => $this->productOptions($user),
            'unitOptions' => $this->unitOptions($user),
            'orderOptions' => $this->orderOptions($user),
        ];
    }

    /** @return array<int, array{id: int, name: string}> */
    private function supplierOptions(User $user): array
    {
        return Supplier::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name'])
            ->map(fn (Supplier $supplier) => ['id' => $supplier->id, 'name' => $supplier->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function branchOptions(User $user): array
    {
        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string, branch_id: int}> */
    private function warehouseOptions(User $user): array
    {
        return Warehouse::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('warehouses.company_id', $user->company_id))
            ->where('warehouses.is_active', true)
            ->orderBy('warehouses.name')
            ->limit(200)
            ->get(['warehouses.id', 'warehouses.name', 'warehouses.branch_id'])
            ->map(fn (Warehouse $warehouse) => ['id' => $warehouse->id, 'name' => $warehouse->name, 'branch_id' => $warehouse->branch_id])
            ->all();
    }

    /** @return array<int, array{id: int, name: string, code: string, sku: string|null, cost_price: string|float|null, unit_id: int}> */
    private function productOptions(User $user): array
    {
        return Product::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'code', 'sku', 'cost_price', 'unit_id'])
            ->map(fn (Product $product) => ['id' => $product->id, 'name' => $product->name, 'code' => $product->code, 'sku' => $product->sku, 'cost_price' => $product->cost_price, 'unit_id' => $product->unit_id])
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

    /** @return array<int, array{id: int, po_no: string, supplier_id: int, branch_id: int}> */
    private function orderOptions(User $user): array
    {
        return PurchaseOrder::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->whereIn('status', ['sent', 'confirmed'])
            ->orderByDesc('id')
            ->limit(200)
            ->get(['id', 'po_no', 'supplier_id', 'branch_id'])
            ->map(fn (PurchaseOrder $order) => ['id' => $order->id, 'po_no' => $order->po_no, 'supplier_id' => $order->supplier_id, 'branch_id' => $order->branch_id])
            ->all();
    }

    /**
     * @return array{search: string, payment: string|null, supplier: string|null, branch: string|null}
     */
    private function listingFilters(Request $request): array
    {
        return [
            'search' => trim((string) $request->query('search', '')),
            'payment' => $this->queryString($request, 'payment'),
            'supplier' => $this->queryString($request, 'supplier'),
            'branch' => $this->queryString($request, 'branch'),
        ];
    }

    /**
     * Shared query so the screen and the PDF always show the same rows.
     *
     * @param  array{search: string, payment: string|null, supplier: string|null, branch: string|null}  $filters
     * @return Builder<Purchase>
     */
    private function listingQuery(User $user, array $filters): Builder
    {
        $search = $filters['search'];
        $payment = $filters['payment'];
        $supplierId = $filters['supplier'];
        $branchId = $filters['branch'];

        return Purchase::query()
            ->with(['supplier:id,name', 'branch:id,name'])
            ->withCount('items')
            ->when($user->company_id !== null, fn ($query) => $query->where('purchases.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('purchases.purchase_no', 'like', "%{$search}%")
                    ->orWhere('purchases.reference_no', 'like', "%{$search}%")
                    ->orWhereHas('supplier', fn ($q) => $q->where('suppliers.name', 'like', "%{$search}%"));
            }))
            ->when($payment === 'unpaid', fn ($query) => $query->where('purchases.paid_amount', '<=', 0))
            ->when($payment === 'partial', fn ($query) => $query->where('purchases.paid_amount', '>', 0)->where('purchases.due_amount', '>', 0))
            ->when($payment === 'paid', fn ($query) => $query->where('purchases.due_amount', '<=', 0))
            ->when(is_numeric($supplierId), fn ($query) => $query->where('purchases.supplier_id', (int) $supplierId))
            ->when(is_numeric($branchId), fn ($query) => $query->where('purchases.branch_id', (int) $branchId))
            ->orderByDesc('purchases.purchase_date')
            ->orderByDesc('purchases.id');
    }

    private function queryString(Request $request, string $key): ?string
    {
        $value = $request->query($key);

        return is_string($value) && $value !== '' ? $value : null;
    }

    private function supplierName(User $user, ?string $supplierId): ?string
    {
        if (! is_numeric($supplierId)) {
            return null;
        }

        return Supplier::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->whereKey((int) $supplierId)
            ->value('name');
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

    private function ensureScoped(Request $request, Purchase $purchase): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $purchase->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->hasPermission($permission);
    }
}
