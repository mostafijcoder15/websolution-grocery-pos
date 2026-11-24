<?php

namespace App\Http\Controllers;

use App\Http\Requests\Sales\RecordReturnRefundRequest;
use App\Http\Requests\Sales\StoreSalesReturnRequest;
use App\Http\Requests\Sales\UpdateSalesReturnRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\ProductBarcode;
use App\Models\ReturnReason;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\SaleService;
use App\Services\SalesReportService;
use App\Services\SalesReturnService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SalesReturnController extends Controller
{
    public function __construct(
        private readonly SalesReturnService $returnService,
        private readonly SaleService $saleService,
        private readonly SalesReportService $reports,
    ) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', SalesReturn::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $returns = SalesReturn::query()
            ->with([
                'sale:id,sale_no,warehouse_id',
                'sale.warehouse:id,name',
                'customer:id,name',
                'returnReason:id,name',
                'creator:id,name',
            ])
            ->withCount('items as lines_count')
            ->withSum('items as qty_sum', 'quantity')
            ->when($user->company_id !== null, fn ($query) => $query->where('sales_returns.company_id', $user->company_id))
            ->when($filters['search'] !== '', fn ($query) => $query->where(function ($query) use ($filters): void {
                $query->where('sales_returns.return_no', 'like', "%{$filters['search']}%")
                    ->orWhereHas('sale', fn ($q) => $q->where('sales.sale_no', 'like', "%{$filters['search']}%"))
                    ->orWhereHas('customer', fn ($q) => $q->where('customers.name', 'like', "%{$filters['search']}%"));
            }))
            ->when($filters['status'] !== '', fn ($query) => $query->where('sales_returns.status', $filters['status']))
            ->when($filters['customer_id'] !== null, fn ($query) => $query->where('sales_returns.customer_id', $filters['customer_id']))
            ->when($filters['branch_id'] !== null, fn ($query) => $query->where('sales_returns.branch_id', $filters['branch_id']))
            ->when($filters['warehouse_id'] !== null, fn ($query) => $query->whereHas('sale', fn ($q) => $q->where('sales.warehouse_id', $filters['warehouse_id'])))
            ->when($filters['return_reason_id'] !== null, fn ($query) => $query->where('sales_returns.return_reason_id', $filters['return_reason_id']))
            ->when($filters['created_by'] !== null, fn ($query) => $query->where('sales_returns.created_by', $filters['created_by']))
            ->when($filters['from'] !== '', fn ($query) => $query->whereDate('sales_returns.return_date', '>=', $filters['from']))
            ->when($filters['to'] !== '', fn ($query) => $query->whereDate('sales_returns.return_date', '<=', $filters['to']))
            ->when($filters['product_id'] !== null, fn ($query) => $query->whereHas('items', fn ($q) => $q->where('sales_return_items.product_id', $filters['product_id'])))
            ->when($filters['refund_status'] !== '', function ($query) use ($filters): void {
                if ($filters['refund_status'] === 'refunded') {
                    $query->whereRaw('refunded_amount >= refund_amount - due_reduction');
                } elseif ($filters['refund_status'] === 'partial') {
                    $query->where('refunded_amount', '>', 0)->whereRaw('refunded_amount < refund_amount - due_reduction');
                } else {
                    $query->where('refunded_amount', '<=', 0)->whereRaw('refund_amount - due_reduction > 0');
                }
            })
            ->orderByDesc('sales_returns.return_date')
            ->orderByDesc('sales_returns.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('sales-returns/index', [
            'returns' => $returns,
            'filters' => $filters,
            'canManageDrafts' => $user->isPlatform() || $user->hasPermission('sales.return'),
            'branches' => $this->options(Branch::query(), $user, ['id', 'name']),
            'warehouses' => $this->options(Warehouse::query(), $user, ['id', 'name']),
            'customers' => Customer::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(100)->get(['id', 'name']),
            'reasons' => ReturnReason::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->where('is_active', true)->orderBy('name')->get(['id', 'name']),
            'users' => User::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(100)->get(['id', 'name']),
        ]);
    }

    /**
     * Invoice search entry: find the original completed sale by invoice
     * number, sale ID, customer name/phone, or product barcode.
     */
    public function select(Request $request): Response
    {
        Gate::authorize('viewAny', SalesReturn::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));

        $sales = Sale::query()
            ->with(['customer:id,name,phone', 'branch:id,name'])
            ->withSum('items as sold_qty', 'quantity')
            ->withSum('items as returned_qty', 'returned_quantity')
            ->when($user->company_id !== null, fn ($query) => $query->where('sales.company_id', $user->company_id))
            ->where('sales.status', 'completed')
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('sales.sale_no', 'like', "%{$search}%")
                        ->orWhereHas('customer', fn ($q) => $q->where('customers.name', 'like', "%{$search}%")->orWhere('customers.phone', 'like', "%{$search}%"));

                    if (ctype_digit($search)) {
                        $query->orWhere('sales.id', (int) $search);
                    }

                    $productIds = ProductBarcode::query()->where('code', $search)->pluck('product_id')->all();

                    if ($productIds !== []) {
                        $query->orWhereHas('items', fn ($q) => $q->whereIn('sale_items.product_id', $productIds));
                    }
                });
            })
            ->orderByDesc('sales.sale_date')
            ->orderByDesc('sales.id')
            ->paginate(10)
            ->withQueryString();

        return Inertia::render('sales-returns/select', [
            'sales' => $sales,
            'search' => $search,
        ]);
    }

    public function create(Request $request, Sale $sale): Response
    {
        Gate::authorize('return', $sale);
        $this->ensureScoped($request, $sale);

        abort_unless($sale->status === 'completed', 422, 'Only completed sales can be returned.');

        return $this->returnForm($request, $sale);
    }

    /**
     * Edit page for a draft return awaiting approval. Renders the same
     * form as create(), pre-filled with the draft's quantities so the
     * manager can adjust lines before approving.
     */
    public function edit(Request $request, SalesReturn $salesReturn): Response
    {
        Gate::authorize('update', $salesReturn);
        $this->ensureReturnScoped($request, $salesReturn);

        abort_unless($salesReturn->status === 'draft', 422, 'Only draft returns can be edited.');

        $sale = $salesReturn->sale()->firstOrFail();
        $this->ensureScoped($request, $sale);

        abort_unless($sale->status === 'completed', 422, 'Only returns of completed sales can be edited.');

        $salesReturn->load(['items']);

        return $this->returnForm($request, $sale, $salesReturn);
    }

    public function update(UpdateSalesReturnRequest $request, SalesReturn $salesReturn): RedirectResponse
    {
        Gate::authorize('update', $salesReturn);
        $this->ensureReturnScoped($request, $salesReturn);

        $return = $this->returnService->updateDraft($request->user(), $salesReturn, $request->validated());

        FlashToast::success('Draft return updated.');

        return to_route('sales-returns.show', $return);
    }

    public function destroy(Request $request, SalesReturn $salesReturn): RedirectResponse
    {
        Gate::authorize('delete', $salesReturn);
        $this->ensureReturnScoped($request, $salesReturn);

        $this->returnService->deleteDraft($request->user(), $salesReturn);

        FlashToast::success('Draft return deleted.');

        return to_route('sales-returns.index');
    }

    public function store(StoreSalesReturnRequest $request, Sale $sale): RedirectResponse
    {
        $this->ensureScoped($request, $sale);

        $return = $this->returnService->create($request->user(), $sale, $request->validated());

        FlashToast::success($return->status === 'draft'
            ? "Return {$return->return_no} held for approval."
            : 'Sales return recorded successfully.');

        return to_route('sales-returns.show', $return);
    }

    /**
     * Shared props for the create/edit return form. Pass a draft
     * $editingReturn to pre-fill the form in edit mode.
     */
    private function returnForm(Request $request, Sale $sale, ?SalesReturn $editingReturn = null): Response
    {
        $sale->load([
            'customer:id,name,phone',
            'branch:id,name',
            'warehouse:id,name',
            'items.product:id,name,code,sku,tax_inclusive',
            'items.variant:id,name',
            'items.unit:id,name,short_code',
            'items.batch:id,batch_no,expiry_date,status',
            'items.returnItems:id,sale_item_id,quantity',
        ]);

        $refunded = (string) ($sale->returns()->where('status', 'completed')->sum('refund_amount') ?? 0);

        return Inertia::render('sales-returns/create', [
            'sale' => $sale,
            'alreadyRefunded' => $refunded,
            'approvalThreshold' => $this->returnService->approvalThreshold($sale->company_id),
            'canApprove' => $request->user()->isPlatform() || $request->user()->hasPermission('sales.approve_return'),
            'reasons' => ReturnReason::query()
                ->when($request->user()->company_id !== null, fn ($query) => $query->where('company_id', $request->user()->company_id))
                ->where('is_active', true)
                ->orderBy('name')
                ->get(['id', 'name', 'category']),
            'editingReturn' => $editingReturn === null ? null : [
                'id' => $editingReturn->id,
                'return_no' => $editingReturn->return_no,
                'return_reason_id' => $editingReturn->return_reason_id,
                'reason' => $editingReturn->reason,
                'refund_method' => $editingReturn->refund_method,
                'restocking_fee_rate' => $editingReturn->restocking_fee_rate !== null ? (string) $editingReturn->restocking_fee_rate : null,
                'items' => $editingReturn->items->map(fn ($item) => [
                    'sale_item_id' => $item->sale_item_id,
                    'quantity' => (string) $item->quantity,
                    'reason' => $item->reason,
                    'condition' => $item->condition,
                ])->values(),
            ],
        ]);
    }

    public function show(Request $request, SalesReturn $salesReturn): Response
    {
        Gate::authorize('view', $salesReturn);
        $this->ensureReturnScoped($request, $salesReturn);

        $salesReturn->load([
            'company:id,name',
            'branch:id,name',
            'sale:id,sale_no,sale_date,total,paid_amount,due_amount,warehouse_id',
            'sale.warehouse:id,name',
            'customer:id,name,phone,address',
            'returnReason:id,name,category',
            'creator:id,name',
            'items.product:id,name,code,sku',
            'items.saleItem:id,batch_id,variant_id,unit_id',
            'items.saleItem.batch:id,batch_no,expiry_date',
            'items.saleItem.variant:id,name',
            'items.saleItem.unit:id,name,short_code',
        ]);

        $refunds = $this->saleService->returnRefunds($salesReturn);

        $restocked = '0';
        $quarantined = '0';

        foreach ($salesReturn->items as $item) {
            if (($item->stock_action ?? 'restock') === 'restock') {
                $restocked = bcadd($restocked, (string) $item->quantity, 3);
            } else {
                $quarantined = bcadd($quarantined, (string) $item->quantity, 3);
            }
        }

        $discount = $salesReturn->discount !== null && bccomp((string) $salesReturn->discount, '0', 2) === 1
            ? (string) $salesReturn->discount
            : bcsub(bcadd((string) ($salesReturn->subtotal ?? 0), (string) ($salesReturn->tax ?? 0), 2), (string) ($salesReturn->total ?? 0), 2);

        if (bccomp($discount, '0', 2) === -1) {
            $discount = '0.00';
        }

        $credit = bcsub(bcsub((string) ($salesReturn->refund_amount ?? 0), (string) ($salesReturn->due_reduction ?? 0), 2), (string) ($salesReturn->refunded_amount ?? 0), 2);

        return Inertia::render('sales-returns/show', [
            'return' => $salesReturn,
            'refunds' => $refunds,
            'discount' => $discount,
            'credit' => $credit,
            'restockedQty' => $restocked,
            'quarantinedQty' => $quarantined,
            'can' => [
                'cancel' => $request->user()->can('cancel', $salesReturn) && in_array($salesReturn->status, ['draft', 'completed'], true),
                'approve' => $request->user()->can('approve', $salesReturn) && $salesReturn->status === 'draft',
                'edit' => $request->user()->can('update', $salesReturn),
                'refund' => $request->user()->can('refund', $salesReturn) && $salesReturn->status === 'completed'
                    && $salesReturn->refund_method !== 'none' && bccomp($credit, '0', 2) === 1,
            ],
        ]);
    }

    public function approve(Request $request, SalesReturn $salesReturn): RedirectResponse
    {
        Gate::authorize('approve', $salesReturn);
        $this->ensureReturnScoped($request, $salesReturn);

        $this->returnService->complete($request->user(), $salesReturn);
        FlashToast::success('Return approved and completed.');

        return back();
    }

    public function recordRefund(RecordReturnRefundRequest $request, SalesReturn $salesReturn): RedirectResponse
    {
        $this->ensureReturnScoped($request, $salesReturn);

        $this->returnService->recordRefund($request->user(), $salesReturn, (string) $request->validated('amount'));
        FlashToast::success('Refund recorded successfully.');

        return back();
    }

    public function cancel(Request $request, SalesReturn $salesReturn): RedirectResponse
    {
        Gate::authorize('cancel', $salesReturn);
        $this->ensureReturnScoped($request, $salesReturn);

        $reason = trim((string) $request->input('reason', ''));

        abort_unless($reason !== '', 422, 'A cancellation reason is required.');

        $this->returnService->cancel($request->user(), $salesReturn, $reason);
        FlashToast::success('Sales return cancelled and reversed.');

        return back();
    }

    public function receipt(Request $request, SalesReturn $salesReturn): Response
    {
        Gate::authorize('view', $salesReturn);
        $this->ensureReturnScoped($request, $salesReturn);

        $salesReturn->load([
            'company:id,name,legal_name,phone,phone_2,address,logo,vat_number',
            'branch:id,name,address,phone,tax_registration_number',
            'sale:id,sale_no,sale_date',
            'customer:id,name,phone',
            'creator:id,name',
            'items.product:id,name,code,sku',
        ]);

        return Inertia::render('sales-returns/receipt', [
            'return' => $salesReturn,
        ]);
    }

    public function report(Request $request): Response
    {
        Gate::authorize('viewAny', SalesReturn::class);

        $user = $request->user();

        $filters = [
            'from' => (string) $request->query('from', today()->startOfMonth()->toDateString()),
            'to' => (string) $request->query('to', today()->toDateString()),
            'branch_id' => is_numeric($request->query('branch_id')) ? (int) $request->query('branch_id') : null,
        ];

        return Inertia::render('sales-returns/report', [
            'filters' => $filters,
            'report' => $this->reports->returnsDetail($user, $filters),
            'branches' => $this->options(Branch::query(), $user, ['id', 'name']),
        ]);
    }

    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('viewAny', SalesReturn::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $rows = SalesReturn::query()
            ->with(['sale:id,sale_no', 'customer:id,name', 'returnReason:id,name', 'creator:id,name'])
            ->withSum('items as qty_sum', 'quantity')
            ->when($user->company_id !== null, fn ($query) => $query->where('sales_returns.company_id', $user->company_id))
            ->when($filters['status'] !== '', fn ($query) => $query->where('sales_returns.status', $filters['status']))
            ->when($filters['branch_id'] !== null, fn ($query) => $query->where('sales_returns.branch_id', $filters['branch_id']))
            ->when($filters['from'] !== '', fn ($query) => $query->whereDate('sales_returns.return_date', '>=', $filters['from']))
            ->when($filters['to'] !== '', fn ($query) => $query->whereDate('sales_returns.return_date', '<=', $filters['to']))
            ->orderByDesc('sales_returns.id')
            ->limit(5000)
            ->get();

        $filename = 'sales-returns-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($rows): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['Return No', 'Invoice', 'Date', 'Customer', 'Reason', 'Qty', 'Total', 'Refunded', 'Due Reduced', 'Method', 'Full', 'Status', 'Created By']);

            foreach ($rows as $return) {
                fputcsv($handle, [
                    $return->return_no, $return->sale?->sale_no, (string) $return->return_date,
                    $return->customer?->name ?? 'Walk-in', $return->returnReason?->name ?? $return->reason,
                    (string) ($return->qty_sum ?? 0), (string) $return->total,
                    (string) $return->refunded_amount, (string) $return->due_reduction,
                    $return->refund_method, $return->is_full ? 'yes' : 'no',
                    $return->status, $return->creator?->name,
                ]);
            }

            fclose($handle);
        }, $filename, ['Content-Type' => 'text/csv']);
    }

    /** @return array<string, mixed> */
    private function filters(Request $request): array
    {
        return [
            'search' => trim((string) $request->query('search', '')),
            'status' => in_array($request->query('status'), ['draft', 'completed', 'cancelled'], true) ? $request->query('status') : '',
            'customer_id' => is_numeric($request->query('customer_id')) ? (int) $request->query('customer_id') : null,
            'product_id' => is_numeric($request->query('product_id')) ? (int) $request->query('product_id') : null,
            'branch_id' => is_numeric($request->query('branch_id')) ? (int) $request->query('branch_id') : null,
            'warehouse_id' => is_numeric($request->query('warehouse_id')) ? (int) $request->query('warehouse_id') : null,
            'return_reason_id' => is_numeric($request->query('return_reason_id')) ? (int) $request->query('return_reason_id') : null,
            'created_by' => is_numeric($request->query('created_by')) ? (int) $request->query('created_by') : null,
            'refund_status' => in_array($request->query('refund_status'), ['pending', 'partial', 'refunded'], true) ? $request->query('refund_status') : '',
            'from' => (string) $request->query('from', ''),
            'to' => (string) $request->query('to', ''),
        ];
    }

    private function options(mixed $query, mixed $user, array $columns): mixed
    {
        return $query
            ->when($user->company_id !== null, fn ($q) => $q->where('company_id', $user->company_id))
            ->orderBy('name')->limit(200)->get($columns);
    }

    private function ensureScoped(Request $request, Sale $sale): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $sale->company_id, 404);
    }

    private function ensureReturnScoped(Request $request, SalesReturn $salesReturn): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $salesReturn->company_id, 404);
    }
}
