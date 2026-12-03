<?php

namespace App\Http\Controllers;

use App\Http\Requests\Purchase\RecordPurchasePaymentRequest;
use App\Http\Requests\Purchase\StorePurchaseRequest;
use App\Http\Requests\Purchase\UpdatePurchaseRequest;
use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\Manufacturer;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseOrder;
use App\Models\PurchaseReceiving;
use App\Models\Supplier;
use App\Models\SupplierLedger;
use App\Models\Tax;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PurchaseReceivingService;
use App\Services\PurchaseService;
use App\Support\FlashToast;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class PurchaseController extends Controller
{
    public function __construct(
        private readonly PurchaseService $purchaseService,
        private readonly PurchaseReceivingService $purchaseReceivingService,
    ) {}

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

        $branches = $this->branchOptions($request->user());
        $mainBranch = collect($branches)->firstWhere('is_main', true);
        $branchId = $request->integer('branch_id')
            ?: (count($branches) === 1 ? $branches[0]['id'] : ($mainBranch['id'] ?? 0));
        $branchCompanyId = $branchId ? Branch::query()->whereKey($branchId)->value('company_id') : null;
        $companyId = $request->user()->company_id ?? $branchCompanyId ?? ($request->integer('company_id') ?: null);

        return Inertia::render('purchases/create', [
            ...$this->formOptions($request),
            ...$this->productCreateOptions($request->user()),
            'defaultCompanyId' => $companyId ? (int) $companyId : null,
            'nextPurchaseNo' => fn () => $companyId && $branchId && Branch::query()->whereKey($branchId)->where('company_id', $companyId)->exists()
                ? $this->purchaseService->nextPurchaseNo((int) $companyId, $branchId)
                : null,
        ]);
    }

    /** @return array<string, mixed> */
    private function productCreateOptions(User $user): array
    {
        return [
            'productBrandOptions' => $this->productScopedOptions($user, Brand::class),
            'productManufacturerOptions' => $this->productScopedOptions($user, Manufacturer::class),
            'productWarehouseOptions' => Warehouse::query()
                ->when($user->company_id !== null, fn (Builder $query) => $query->where('company_id', $user->company_id))
                ->where('is_active', true)
                ->orderByDesc('is_default')
                ->orderBy('name')
                ->get(['id', 'company_id', 'name', 'is_default']),
        ];
    }

    /** @param class-string $model */
    private function productScopedOptions(User $user, string $model): Collection
    {
        return $model::query()
            ->when($user->company_id !== null, fn (Builder $query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->get(['id', 'name']);
    }

    public function store(StorePurchaseRequest $request): RedirectResponse
    {
        $purchase = DB::transaction(function () use ($request): Purchase {
            $purchase = $this->purchaseService->create($request->user(), $request->validated());
            $this->purchaseReceivingService->receiveAllItems($request->user(), $purchase);

            return $purchase;
        });
        FlashToast::success('Purchase created and stock updated.');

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
            'updater:id,name',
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
            'payments' => $this->paymentHistory($purchase),
            'ledger' => $ledger,
            'canUpdate' => $user->can('update', $purchase),
            'canDelete' => $user->can('delete', $purchase),
            'canPay' => $user->can('pay', $purchase) && bccomp((string) $purchase->due_amount, '0', 2) === 1,
            'canReturn' => $user->can('returns', $purchase),
            'canReceive' => $user->can('create', PurchaseReceiving::class),
        ]);
    }

    /**
     * Printable purchase invoice for one purchase.
     *
     * The browser's print dialog is the PDF destination, so the document is
     * always identical to the purchase the user was reviewing.
     */
    public function print(Request $request, Purchase $purchase): Response
    {
        Gate::authorize('view', $purchase);
        $this->ensureScoped($request, $purchase);

        $purchase->load([
            'company:id,name,legal_name,email,phone,website,address,logo,currency,vat_number,tax_id',
            'branch:id,name,address,phone',
            'warehouse:id,name',
            'supplier:id,name,contact_name,phone,email,address',
            'purchaseOrder:id,po_no',
            'creator:id,name',
            'items.product:id,name,code,sku',
            'items.unit:id,name,short_code',
        ]);

        return Inertia::render('purchases/print-detail', [
            'purchase' => $purchase,
            'payments' => $this->paymentHistory($purchase),
        ]);
    }

    public function edit(Request $request, Purchase $purchase): Response
    {
        Gate::authorize('update', $purchase);
        $this->ensureScoped($request, $purchase);

        $purchase->load(['creator:id,name', 'updater:id,name', 'items.product:id,name,code,sku', 'items.unit:id,name,short_code']);

        return Inertia::render('purchases/edit', [
            'purchase' => $purchase,
            'payments' => $this->paymentHistory($purchase),
            'canPay' => $request->user()->can('pay', $purchase) && bccomp((string) $purchase->due_amount, '0', 2) === 1,
            ...$this->formOptions($request),
            ...$this->productCreateOptions($request->user()),
        ]);
    }

    /**
     * Purchase, supplier and payment history for the list payments dialog.
     */
    public function payments(Request $request, Purchase $purchase): JsonResponse
    {
        Gate::authorize('view', $purchase);
        $this->ensureScoped($request, $purchase);

        $purchase->load('supplier:id,name,phone,email');

        return response()->json([
            'purchase' => [
                'id' => $purchase->id,
                'purchase_no' => $purchase->purchase_no,
                'purchase_date' => $purchase->purchase_date->toDateString(),
                'total' => (string) $purchase->total,
                'paid_amount' => (string) $purchase->paid_amount,
                'due_amount' => (string) $purchase->due_amount,
            ],
            'supplier' => [
                'name' => $purchase->supplier->name,
                'phone' => $purchase->supplier->phone,
                'email' => $purchase->supplier->email,
            ],
            'payments' => $this->paymentHistory($purchase),
        ]);
    }

    /**
     * Printable receipt containing the payment history shown in the payments dialog.
     */
    public function paymentReceipt(Request $request, Purchase $purchase): Response
    {
        Gate::authorize('view', $purchase);
        $this->ensureScoped($request, $purchase);

        $purchase->load([
            'company:id,name,legal_name,email,phone,website,address,logo,currency,vat_number,tax_id',
            'branch:id,name,address,phone',
            'supplier:id,name,contact_name,phone,email,address',
        ]);

        return Inertia::render('purchases/payment-receipt', [
            'purchase' => $purchase,
            'payments' => $this->paymentHistory($purchase),
            'generatedAt' => now()->toIso8601String(),
        ]);
    }

    /**
     * Earlier payments on this supplier's purchases that contain any of the selected products.
     */
    public function supplierProductPayments(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', Purchase::class);

        $validated = $request->validate([
            'supplier_id' => ['required', 'integer'],
            'product_ids' => ['required', 'array', 'min:1'],
            'product_ids.*' => ['integer'],
        ]);

        $purchases = Purchase::query()
            ->with('supplier:id,company_id')
            ->when($request->user()->company_id !== null, fn (Builder $query) => $query->where('company_id', $request->user()->company_id))
            ->where('supplier_id', $validated['supplier_id'])
            ->whereHas('items', fn (Builder $query) => $query->whereIn('product_id', $validated['product_ids']))
            ->orderBy('purchase_date')
            ->orderBy('id')
            ->get(['id', 'company_id', 'supplier_id', 'purchase_no']);

        return response()->json([
            'has_previous_purchase' => $purchases->isNotEmpty(),
            'payments' => $purchases
                ->flatMap(fn (Purchase $purchase): array => array_map(
                    fn (array $payment): array => [...$payment, 'purchase_no' => $purchase->purchase_no],
                    $this->paymentHistory($purchase),
                ))
                ->values()
                ->all(),
        ]);
    }

    /**
     * Payments posted to the supplier ledger for this purchase, newest last.
     *
     * @return array<int, array{id: int, paid_at: string, method: string|null, note: string|null, amount: string, created_by: string|null}>
     */
    private function paymentHistory(Purchase $purchase): array
    {
        return $purchase->supplier->ledgerEntries()
            ->with('creator:id,name')
            ->where('reference_type', 'purchase')
            ->where('reference_id', $purchase->id)
            ->where('type', 'payment')
            ->whereNotIn('id', SupplierLedger::query()
                ->select('reference_id')
                ->where('reference_type', 'supplier_ledger'))
            ->orderBy('id')
            ->get(['id', 'amount', 'note', 'created_by', 'created_at'])
            ->map(function (SupplierLedger $entry): array {
                preg_match('/^Payment(?: via (\w+))?(?: — (.*))?$/u', (string) $entry->note, $parts);

                return [
                    'id' => $entry->id,
                    'paid_at' => $entry->created_at->toDateString(),
                    'method' => $parts[1] ?? null,
                    'note' => $parts[2] ?? null,
                    'amount' => bcsub('0', (string) $entry->amount, 2),
                    'created_by' => $entry->creator?->name,
                ];
            })
            ->values()
            ->all();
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

    public function reversePayment(Request $request, Purchase $purchase, SupplierLedger $payment): RedirectResponse
    {
        $this->ensureScoped($request, $purchase);

        $this->purchaseService->reversePayment($request->user(), $purchase, $payment);
        FlashToast::success('Payment deleted successfully.');

        return back();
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
            'canCreateSupplier' => $this->canGenerally($user, 'suppliers.create'),
            'canCreateProduct' => $this->canGenerally($user, 'products.create'),
            'productCategoryOptions' => Category::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')
                ->get(['id', 'name', 'require_expiry_entry', 'require_batch_entry']),
            'productTaxOptions' => Tax::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'code', 'rate', 'type']),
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
            ->orderByDesc('is_main')
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name', 'is_main'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name, 'is_main' => (bool) $branch->is_main])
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
