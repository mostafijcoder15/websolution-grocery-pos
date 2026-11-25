<?php

namespace App\Http\Controllers;

use App\Http\Requests\Purchase\StorePurchaseReceivingRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Purchase;
use App\Models\PurchaseOrder;
use App\Models\PurchaseReceiving;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PurchaseReceivingService;
use App\Services\PurchaseService;
use App\Support\FlashToast;
use App\Support\Idempotency;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class PurchaseReceivingController extends Controller
{
    /** Maximum rows printed in one PDF export. */
    private const EXPORT_LIMIT = 5000;

    public function __construct(private readonly PurchaseReceivingService $receivingService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', PurchaseReceiving::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $receivings = $this->listingQuery($user, $filters)
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('purchase-receivings/index', [
            'receivings' => $receivings,
            'filters' => $filters,
            'branchOptions' => $this->branchOptions($user),
            'canCreate' => $user->can('create', PurchaseReceiving::class),
        ]);
    }

    public function create(Request $request): Response|RedirectResponse
    {
        Gate::authorize('create', PurchaseReceiving::class);

        $user = $request->user();
        $preselected = is_numeric($request->query('purchase_id')) ? (int) $request->query('purchase_id') : null;
        $preselectedOrderId = is_numeric($request->query('purchase_order_id')) ? (int) $request->query('purchase_order_id') : null;

        if ($preselectedOrderId !== null) {
            $order = PurchaseOrder::query()
                ->with(['supplier:id,name', 'branch:id,name', 'items.product:id,name,code,sku,has_expiry'])
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->whereKey($preselectedOrderId)
                ->first();

            abort_unless($order !== null, 404);

            $linkedPurchaseId = Purchase::query()->where('purchase_order_id', $order->id)->value('id');

            if ($linkedPurchaseId !== null) {
                return to_route('purchase-receivings.create', ['purchase_id' => $linkedPurchaseId]);
            }

            abort_unless($order->status === 'confirmed', 422, 'Only confirmed purchase orders can be received.');

            return Inertia::render('purchase-receivings/create', [
                'purchaseOptions' => [],
                'warehouseOptions' => $this->warehouseOptions($user),
                'preselectedPurchase' => null,
                'preselectedPurchaseId' => null,
                'preselectedOrder' => $this->presentOrder($order),
                'paymentMethods' => PurchaseService::PAYMENT_METHODS,
            ]);
        }

        $purchase = null;

        if ($preselected !== null) {
            $purchase = Purchase::query()
                ->with(['items.product:id,name,code,sku,has_expiry', 'supplier:id,name', 'warehouse:id,name,branch_id', 'branch:id,name'])
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->whereKey($preselected)
                ->first();

            abort_unless($purchase !== null, 404);
        }

        return Inertia::render('purchase-receivings/create', [
            'purchaseOptions' => $this->purchaseOptions($user),
            'warehouseOptions' => $this->warehouseOptions($user),
            'preselectedPurchase' => $purchase,
            'preselectedPurchaseId' => $preselected,
            'preselectedOrder' => null,
            'paymentMethods' => PurchaseService::PAYMENT_METHODS,
        ]);
    }

    public function store(StorePurchaseReceivingRequest $request): RedirectResponse
    {
        $receiving = Idempotency::once(
            $request->user(),
            'purchase_receiving.create',
            $request->header('X-Idempotency-Key'),
            fn () => $request->filled('purchase_order_id')
                ? $this->receivingService->createFromOrder($request->user(), $request->validated())
                : $this->receivingService->create($request->user(), $request->validated())
        );
        FlashToast::success('Purchase received successfully.');

        return to_route('purchase-receivings.show', $receiving);
    }

    public function show(Request $request, PurchaseReceiving $receiving): Response
    {
        Gate::authorize('view', $receiving);
        $this->ensureScoped($request, $receiving);

        $receiving->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'purchase:id,purchase_no,supplier_id',
            'purchase.supplier:id,name',
            'receivedBy:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no,expiry_date,manufacturing_date',
            'items.purchaseItem:id,quantity,received_quantity',
        ]);

        return Inertia::render('purchase-receivings/show', [
            'receiving' => $receiving,
            'canComplete' => $request->user()->can('complete', $receiving) && $receiving->status === 'in_progress',
        ]);
    }

    public function print(Request $request, PurchaseReceiving $receiving): Response
    {
        Gate::authorize('view', $receiving);
        $this->ensureScoped($request, $receiving);

        $receiving->load([
            'company:id,name,legal_name,phone,email,address,vat_number,tax_id',
            'branch:id,name,address,phone',
            'warehouse:id,name',
            'purchase:id,purchase_no,purchase_date,supplier_id',
            'purchase.supplier:id,name,phone,email,address',
            'receivedBy:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no,expiry_date',
            'items.purchaseItem:id,unit_id',
            'items.purchaseItem.unit:id,name,short_code',
        ]);

        return Inertia::render('purchase-receivings/print', [
            'receiving' => $receiving,
        ]);
    }

    /**
     * Printable goods received register that matches the on-screen filters.
     *
     * The browser's print dialog is the PDF destination, so no PDF
     * dependency is needed and the file is always identical to the list
     * the user was looking at.
     */
    public function export(Request $request): Response
    {
        Gate::authorize('viewAny', PurchaseReceiving::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $query = $this->listingQuery($user, $filters);
        $total = (clone $query)->count();
        $completed = (clone $query)->where('purchase_receivings.status', 'completed')->count();
        $inProgress = (clone $query)->where('purchase_receivings.status', 'in_progress')->count();

        return Inertia::render('purchase-receivings/export', [
            'receivings' => $query->limit(self::EXPORT_LIMIT)->get(),
            'filters' => [
                'search' => $filters['search'],
                'status' => $filters['status'],
                'branch' => $this->branchName($user, $filters['branch']),
            ],
            'summary' => [
                'total' => $total,
                'completed' => $completed,
                'inProgress' => $inProgress,
                'truncated' => $total > self::EXPORT_LIMIT,
            ],
            'company' => $user->company_id === null ? null : Company::query()
                ->whereKey($user->company_id)
                ->first(['id', 'name', 'legal_name', 'email', 'phone', 'website', 'address', 'logo', 'currency', 'vat_number', 'tax_id']),
            'generatedAt' => now()->toIso8601String(),
        ]);
    }

    public function complete(Request $request, PurchaseReceiving $receiving): RedirectResponse
    {
        Gate::authorize('complete', $receiving);
        $this->ensureScoped($request, $receiving);

        $this->receivingService->complete($request->user(), $receiving);
        FlashToast::success('Receiving marked as completed.');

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
     * @return Builder<PurchaseReceiving>
     */
    private function listingQuery(User $user, array $filters): Builder
    {
        $search = $filters['search'];
        $status = $filters['status'];
        $branchId = $filters['branch'];

        return PurchaseReceiving::query()
            ->with([
                'purchase:id,purchase_no,supplier_id',
                'purchase.supplier:id,name',
                'warehouse:id,name',
                'branch:id,name',
                'receivedBy:id,name',
            ])
            ->withCount('items')
            ->when($user->company_id !== null, fn ($query) => $query->where('purchase_receivings.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->whereHas('purchase', fn ($q) => $q->where('purchases.purchase_no', 'like', "%{$search}%"))
                    ->orWhereHas('warehouse', fn ($q) => $q->where('warehouses.name', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, ['in_progress', 'completed'], true), fn ($query) => $query->where('purchase_receivings.status', $status))
            ->when(is_numeric($branchId), fn ($query) => $query->where('purchase_receivings.branch_id', (int) $branchId))
            ->orderByDesc('purchase_receivings.received_date')
            ->orderByDesc('purchase_receivings.id');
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

    /** @return array<int, array{id: int, purchase_no: string, supplier_name: string|null, branch_id: int, remaining: string}> */
    private function purchaseOptions(User $user): array
    {
        return Purchase::query()
            ->with(['supplier:id,name', 'items'])
            ->when($user->company_id !== null, fn ($query) => $query->where('purchases.company_id', $user->company_id))
            ->orderByDesc('purchases.id')
            ->limit(200)
            ->get()
            ->filter(fn (Purchase $purchase) => $purchase->items->contains(fn ($item) => bccomp((string) $item->quantity, (string) ($item->received_quantity ?? 0), 3) === 1))
            ->map(fn (Purchase $purchase) => [
                'id' => $purchase->id,
                'purchase_no' => $purchase->purchase_no,
                'supplier_name' => $purchase->supplier?->name,
                'branch_id' => $purchase->branch_id,
                'warehouse_id' => $purchase->warehouse_id,
                'remaining' => (string) $purchase->items->reduce(fn ($carry, $item) => bcadd((string) $carry, bcsub((string) $item->quantity, (string) ($item->received_quantity ?? 0), 3), 3), '0'),
            ])
            ->values()
            ->all();
    }

    /**
     * Payload for the receiving screen when it is opened straight from a
     * purchase order: the order lines replace the purchase lines until the
     * invoice is created on submit.
     *
     * @return array<string, mixed>
     */
    private function presentOrder(PurchaseOrder $order): array
    {
        return [
            'id' => $order->id,
            'po_no' => $order->po_no,
            'order_date' => $order->order_date?->toDateString(),
            'expected_date' => $order->expected_date?->toDateString(),
            'total' => (string) ($order->total ?? 0),
            'supplier' => $order->supplier?->only(['id', 'name']),
            'branch' => $order->branch?->only(['id', 'name']),
            'items' => $order->items->map(fn ($item) => [
                'purchase_order_item_id' => $item->id,
                'product_id' => $item->product_id,
                'product_name' => $item->product?->name,
                'product_code' => $item->product?->code,
                'quantity' => (string) $item->quantity,
                'received_quantity' => (string) ($item->received_quantity ?? 0),
                'unit_cost' => (string) ($item->unit_cost ?? 0),
                'has_expiry' => (bool) ($item->product?->has_expiry ?? false),
            ])->all(),
        ];
    }

    private function ensureScoped(Request $request, PurchaseReceiving $receiving): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $receiving->company_id, 404);
    }
}
