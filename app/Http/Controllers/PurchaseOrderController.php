<?php

namespace App\Http\Controllers;

use App\Http\Requests\PurchaseOrder\StorePurchaseOrderRequest;
use App\Http\Requests\PurchaseOrder\UpdatePurchaseOrderRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseOrder;
use App\Models\PurchaseReceiving;
use App\Models\Supplier;
use App\Models\User;
use App\Services\PurchaseOrderService;
use App\Support\FlashToast;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class PurchaseOrderController extends Controller
{
    /** Maximum rows printed in one PDF export. */
    private const EXPORT_LIMIT = 5000;

    public function __construct(private readonly PurchaseOrderService $orderService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', PurchaseOrder::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $orders = $this->listingQuery($user, $filters)
            ->paginate(15)
            ->withQueryString();

        $statsBase = PurchaseOrder::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id));

        return Inertia::render('purchase-orders/index', [
            'orders' => $orders,
            'filters' => $filters,
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'draft' => (clone $statsBase)->where('status', 'draft')->count(),
                'confirmed' => (clone $statsBase)->where('status', 'confirmed')->count(),
                'totalValue' => (string) (clone $statsBase)->where('status', '<>', 'cancelled')->sum('total'),
            ],
            'supplierOptions' => $this->supplierOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'canCreate' => $user->can('create', PurchaseOrder::class),
            'canUpdate' => $this->canGenerally($user, 'purchase_orders.update'),
            'canDelete' => $this->canGenerally($user, 'purchase_orders.delete'),
            'canStatus' => $this->canGenerally($user, 'purchase_orders.status'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', PurchaseOrder::class);

        return Inertia::render('purchase-orders/create', $this->formOptions($request));
    }

    /**
     * Preview the next auto-generated PO number for a branch.
     * Used by the order form to display a readonly number; the final
     * number is still assigned at save time.
     */
    public function nextNumber(Request $request): JsonResponse
    {
        Gate::authorize('create', PurchaseOrder::class);

        $user = $request->user();
        $branch = Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->whereKey((int) $request->query('branch_id', 0))
            ->first();

        abort_unless($branch !== null, 404);

        return response()->json([
            'po_no' => $this->orderService->nextPoNo($branch->company_id, $branch),
        ]);
    }

    public function store(StorePurchaseOrderRequest $request): RedirectResponse
    {
        $order = $this->orderService->create($request->user(), $request->validated());
        FlashToast::success('Purchase order created successfully.');

        return to_route('purchase-orders.show', $order);
    }

    public function show(Request $request, PurchaseOrder $order): Response
    {
        Gate::authorize('view', $order);
        $this->ensureScoped($request, $order);

        $order->load([
            'company:id,name',
            'branch:id,name,code',
            'supplier:id,name,phone,email',
            'creator:id,name',
            'approver:id,name',
            'items.product:id,name,code,sku',
        ]);

        $user = $request->user();

        return Inertia::render('purchase-orders/show', [
            'order' => $order,
            'canUpdate' => $user->can('update', $order) && $order->status === 'draft',
            'canDelete' => $user->can('delete', $order) && $order->status === 'draft',
            'canTransition' => $user->can('transition', $order),
            'canReceive' => $user->can('create', PurchaseReceiving::class),
            'linkedPurchase' => Purchase::query()->where('purchase_order_id', $order->id)->first(['id', 'purchase_no']),
        ]);
    }

    public function edit(Request $request, PurchaseOrder $order): Response
    {
        Gate::authorize('update', $order);
        $this->ensureScoped($request, $order);
        abort_unless($order->status === 'draft', 422, 'Only draft purchase orders can be edited.');

        $order->load(['items.product:id,name,code,sku,cost_price']);

        return Inertia::render('purchase-orders/edit', [
            'order' => $order,
            ...$this->formOptions($request),
        ]);
    }

    public function update(UpdatePurchaseOrderRequest $request, PurchaseOrder $order): RedirectResponse
    {
        $this->ensureScoped($request, $order);

        $this->orderService->update($request->user(), $order, $request->validated());
        FlashToast::success('Purchase order updated successfully.');

        return to_route('purchase-orders.show', $order);
    }

    public function destroy(Request $request, PurchaseOrder $order): RedirectResponse
    {
        Gate::authorize('delete', $order);
        $this->ensureScoped($request, $order);

        $this->orderService->delete($request->user(), $order);
        FlashToast::success('Purchase order deleted successfully.');

        return to_route('purchase-orders.index');
    }

    public function send(Request $request, PurchaseOrder $order): RedirectResponse
    {
        Gate::authorize('transition', $order);
        $this->ensureScoped($request, $order);

        $result = $this->orderService->send($request->user(), $order);

        if ($result['email'] === 'sent') {
            FlashToast::success('Purchase order sent to supplier by email.');
        } elseif ($result['email'] === 'failed') {
            FlashToast::warning('Purchase order marked as sent, but the email could not be delivered.');
        } else {
            FlashToast::info('Purchase order marked as sent. The supplier has no email address on file.');
        }

        return back();
    }

    public function confirm(Request $request, PurchaseOrder $order): RedirectResponse
    {
        Gate::authorize('transition', $order);
        $this->ensureScoped($request, $order);

        $order = $this->orderService->confirm($request->user(), $order);

        $purchase = Purchase::query()->where('purchase_order_id', $order->id)->first();

        if ($request->user()->can('create', PurchaseReceiving::class)) {
            FlashToast::success($purchase !== null
                ? 'Purchase order confirmed. Continue receiving the remaining items.'
                : 'Purchase order confirmed. Receive the items to move them into stock.');

            return $purchase !== null
                ? to_route('purchase-receivings.create', ['purchase_id' => $purchase->id])
                : to_route('purchase-receivings.create', ['purchase_order_id' => $order->id]);
        }

        FlashToast::success('Purchase order confirmed.');

        return to_route('purchase-orders.show', $order);
    }

    public function cancel(Request $request, PurchaseOrder $order): RedirectResponse
    {
        Gate::authorize('transition', $order);
        $this->ensureScoped($request, $order);

        $request->validate(['note' => ['nullable', 'string', 'max:500']]);

        $this->orderService->cancel($request->user(), $order, $request->input('note'));
        FlashToast::success('Purchase order cancelled.');

        return back();
    }

    public function print(Request $request, PurchaseOrder $order): Response
    {
        Gate::authorize('view', $order);
        $this->ensureScoped($request, $order);

        $order->load([
            'company:id,name,legal_name,phone,email,website,address,vat_number,tax_id,logo,currency',
            'branch:id,name,code,address,phone',
            'supplier:id,name,contact_name,phone,email,tax_id,address',
            'creator:id,name',
            'approver:id,name',
            'items.product:id,name,code,sku',
        ]);

        return Inertia::render('purchase-orders/print', [
            'order' => $order,
        ]);
    }

    /**
     * Printable purchase order register that matches the on-screen filters.
     *
     * The browser's print dialog is the PDF destination, so no PDF
     * dependency is needed and the file is always identical to the list
     * the user was looking at.
     */
    public function export(Request $request): Response
    {
        Gate::authorize('viewAny', PurchaseOrder::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $query = $this->listingQuery($user, $filters);
        $total = (clone $query)->count();
        $totalValue = (clone $query)->sum('purchase_orders.total');

        return Inertia::render('purchase-orders/export', [
            'orders' => $query->limit(self::EXPORT_LIMIT)->get(),
            'filters' => [
                'search' => $filters['search'],
                'status' => $filters['status'],
                'supplier' => $this->supplierName($user, $filters['supplier']),
                'branch' => $this->branchName($user, $filters['branch']),
            ],
            'summary' => [
                'total' => $total,
                'totalValue' => (string) $totalValue,
                'truncated' => $total > self::EXPORT_LIMIT,
            ],
            'company' => $user->company_id === null ? null : Company::query()
                ->whereKey($user->company_id)
                ->first(['id', 'name', 'legal_name', 'email', 'phone', 'website', 'address', 'logo', 'currency', 'vat_number', 'tax_id']),
            'generatedAt' => now()->toIso8601String(),
        ]);
    }

    public function download(Request $request, PurchaseOrder $order): StreamedResponse
    {
        Gate::authorize('view', $order);
        $this->ensureScoped($request, $order);

        $order->load(['supplier:id,name', 'branch:id,name', 'items.product:id,name,code,sku']);

        $filename = str_replace(['/', '\\'], '-', $order->po_no).'.csv';

        return response()->streamDownload(function () use ($order): void {
            $out = fopen('php://output', 'w');
            fputcsv($out, ['PO Number', $order->po_no]);
            fputcsv($out, ['Supplier', $order->supplier?->name ?? '']);
            fputcsv($out, ['Branch', $order->branch?->name ?? '']);
            fputcsv($out, ['Order Date', $order->order_date?->toDateString()]);
            fputcsv($out, ['Expected Date', $order->expected_date?->toDateString() ?? '']);
            fputcsv($out, ['Status', $order->status]);
            fputcsv($out, []);
            fputcsv($out, ['Product', 'Code', 'SKU', 'Quantity', 'Received', 'Unit Cost', 'Line Total']);
            foreach ($order->items as $item) {
                fputcsv($out, [
                    $item->product?->name ?? "#{$item->product_id}",
                    $item->product?->code ?? '',
                    $item->product?->sku ?? '',
                    $item->quantity,
                    $item->received_quantity,
                    $item->unit_cost,
                    $item->line_total,
                ]);
            }
            fputcsv($out, []);
            fputcsv($out, ['Subtotal', $order->subtotal]);
            fputcsv($out, ['Discount', $order->discount]);
            fputcsv($out, ['Tax', $order->tax]);
            fputcsv($out, ['Total', $order->total]);
            fclose($out);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    /**
     * @return array{search: string, status: string|null, supplier: string|null, branch: string|null}
     */
    private function listingFilters(Request $request): array
    {
        return [
            'search' => trim((string) $request->query('search', '')),
            'status' => $this->queryString($request, 'status'),
            'supplier' => $this->queryString($request, 'supplier'),
            'branch' => $this->queryString($request, 'branch'),
        ];
    }

    /**
     * Shared query so the screen and the PDF always show the same rows.
     *
     * @param  array{search: string, status: string|null, supplier: string|null, branch: string|null}  $filters
     * @return Builder<PurchaseOrder>
     */
    private function listingQuery(User $user, array $filters): Builder
    {
        $search = $filters['search'];
        $status = $filters['status'];
        $supplierId = $filters['supplier'];
        $branchId = $filters['branch'];

        return PurchaseOrder::query()
            ->with(['supplier:id,name', 'branch:id,name'])
            ->withCount('items')
            ->when($user->company_id !== null, fn ($query) => $query->where('purchase_orders.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('purchase_orders.po_no', 'like', "%{$search}%")
                    ->orWhereHas('supplier', fn ($q) => $q->where('suppliers.name', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, PurchaseOrderService::STATUSES, true), fn ($query) => $query->where('purchase_orders.status', $status))
            ->when(is_numeric($supplierId), fn ($query) => $query->where('purchase_orders.supplier_id', (int) $supplierId))
            ->when(is_numeric($branchId), fn ($query) => $query->where('purchase_orders.branch_id', (int) $branchId))
            ->orderByDesc('purchase_orders.order_date')
            ->orderByDesc('purchase_orders.id');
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

    /** @return array<string, mixed> */
    private function formOptions(Request $request): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'supplierOptions' => $this->supplierOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'productOptions' => $this->productOptions($user),
            'canCreateSupplier' => $this->canGenerally($user, 'suppliers.create'),
        ];
    }

    /** @return array<int, array{id: int, name: string, phone: string|null}> */
    private function supplierOptions(User $user): array
    {
        return Supplier::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'phone'])
            ->map(fn (Supplier $supplier) => ['id' => $supplier->id, 'name' => $supplier->name, 'phone' => $supplier->phone])
            ->all();
    }

    /** @return array<int, array{id: int, name: string, is_main: bool}> */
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

    /** @return array<int, array{id: int, name: string, code: string, sku: string|null, cost_price: string|float|null}> */
    private function productOptions(User $user): array
    {
        return Product::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'code', 'sku', 'cost_price'])
            ->map(fn (Product $product) => ['id' => $product->id, 'name' => $product->name, 'code' => $product->code, 'sku' => $product->sku, 'cost_price' => $product->cost_price])
            ->all();
    }

    private function ensureScoped(Request $request, PurchaseOrder $order): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $order->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->hasPermission($permission);
    }
}
