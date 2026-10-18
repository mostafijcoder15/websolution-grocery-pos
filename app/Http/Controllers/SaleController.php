<?php

namespace App\Http\Controllers;

use App\Http\Requests\Sales\CancelSaleRequest;
use App\Http\Requests\Sales\RecordSalePaymentRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Quotation;
use App\Models\Sale;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\SaleService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class SaleController extends Controller
{
    public function __construct(private readonly SaleService $saleService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Sale::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $sales = Sale::query()
            ->with(['customer:id,name,phone', 'branch:id,name', 'warehouse:id,name', 'cashier:id,name'])
            ->withCount('items as items_count')
            ->when($user->company_id !== null, fn ($query) => $query->where('sales.company_id', $user->company_id))
            ->when($filters['search'] !== '', function ($query) use ($filters): void {
                $query->where(function ($query) use ($filters): void {
                    $query->where('sales.sale_no', 'like', "%{$filters['search']}%")
                        ->orWhereHas('customer', fn ($q) => $q->where('name', 'like', "%{$filters['search']}%")->orWhere('phone', 'like', "%{$filters['search']}%"));
                });
            })
            ->when($filters['status'] !== '', fn ($query) => $query->where('sales.status', $filters['status']))
            ->when($filters['payment_status'] !== '', fn ($query) => $query->where('sales.payment_status', $filters['payment_status']))
            ->when($filters['channel'] !== '', fn ($query) => $query->where('sales.channel', $filters['channel']))
            ->when($filters['branch_id'] !== null, fn ($query) => $query->where('sales.branch_id', $filters['branch_id']))
            ->when($filters['warehouse_id'] !== null, fn ($query) => $query->where('sales.warehouse_id', $filters['warehouse_id']))
            ->when($filters['customer_id'] !== null, fn ($query) => $query->where('sales.customer_id', $filters['customer_id']))
            ->when($filters['cashier_id'] !== null, fn ($query) => $query->where('sales.cashier_id', $filters['cashier_id']))
            ->when($filters['from'] !== '', fn ($query) => $query->whereDate('sales.sale_date', '>=', $filters['from']))
            ->when($filters['to'] !== '', fn ($query) => $query->whereDate('sales.sale_date', '<=', $filters['to']))
            ->when($filters['min_total'] !== '', fn ($query) => $query->where('sales.total', '>=', $filters['min_total']))
            ->when($filters['max_total'] !== '', fn ($query) => $query->where('sales.total', '<=', $filters['max_total']))
            ->orderByDesc('sales.sale_date')
            ->orderByDesc('sales.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('sales/index', [
            'sales' => $sales,
            'filters' => $filters,
            'branches' => $this->options(Branch::query(), $user, 'id,name'),
            'warehouses' => $this->options(Warehouse::query(), $user, 'id,name,branch_id'),
            'customers' => Customer::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(100)->get(['id', 'name']),
            'cashiers' => User::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(100)->get(['id', 'name']),
        ]);
    }

    public function show(Request $request, Sale $sale): Response
    {
        Gate::authorize('view', $sale);
        $this->ensureScoped($request, $sale);

        $sale->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'cashier:id,name',
            'creator:id,name',
            'customer:id,name,phone,address,current_balance,credit_limit',
            'items.product:id,name,code,sku',
            'items.variant:id,name',
            'items.unit:id,name,short_code',
            'items.batch:id,batch_no,expiry_date',
            'returns:id,sale_id,return_no,return_date,total,refund_amount,status',
        ]);

        $previousDue = null;

        if ($sale->customer_id !== null) {
            $previousDue = $sale->customer->ledgerEntries()
                ->where('created_at', '<', $sale->created_at)
                ->orderByDesc('id')
                ->value('balance_after');
        }

        return Inertia::render('sales/show', [
            'sale' => $sale,
            'sourceQuotation' => Quotation::query()
                ->where('converted_sale_id', $sale->id)
                ->first(['id', 'quote_no', 'quote_date', 'total', 'status']),
            'payments' => $this->saleService->paymentHistory($sale),
            'previousDue' => $previousDue !== null ? (string) $previousDue : null,
            'can' => [
                'cancel' => $request->user()->can('cancel', $sale) && $sale->status === 'completed'
                    && $sale->returns->where('status', 'completed')->isEmpty(),
                'return' => $request->user()->can('return', $sale) && $sale->status === 'completed',
                'collectPayment' => $request->user()->can('collectPayment', $sale) && $sale->status === 'completed'
                    && $sale->customer_id !== null && bccomp((string) $sale->due_amount, '0', 2) === 1,
            ],
        ]);
    }

    public function cancel(CancelSaleRequest $request, Sale $sale): RedirectResponse
    {
        $this->ensureScoped($request, $sale);

        $this->saleService->cancel($request->user(), $sale, (string) $request->validated('reason'));
        FlashToast::success('Sale cancelled and reversed successfully.');

        return to_route('sales.show', $sale);
    }

    public function recordPayment(RecordSalePaymentRequest $request, Sale $sale): RedirectResponse
    {
        $this->ensureScoped($request, $sale);

        $this->saleService->collectDuePayment($request->user(), $sale, $request->validated());
        FlashToast::success('Due payment recorded successfully.');

        return back();
    }

    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('export', Sale::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $rows = Sale::query()
            ->with(['customer:id,name', 'branch:id,name', 'cashier:id,name'])
            ->when($user->company_id !== null, fn ($query) => $query->where('sales.company_id', $user->company_id))
            ->when($filters['status'] !== '', fn ($query) => $query->where('sales.status', $filters['status']))
            ->when($filters['payment_status'] !== '', fn ($query) => $query->where('sales.payment_status', $filters['payment_status']))
            ->when($filters['branch_id'] !== null, fn ($query) => $query->where('sales.branch_id', $filters['branch_id']))
            ->when($filters['from'] !== '', fn ($query) => $query->whereDate('sales.sale_date', '>=', $filters['from']))
            ->when($filters['to'] !== '', fn ($query) => $query->whereDate('sales.sale_date', '<=', $filters['to']))
            ->orderByDesc('sales.id')
            ->limit(5000)
            ->get();

        $filename = 'sales-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($rows): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['Invoice', 'Date', 'Customer', 'Branch', 'Cashier', 'Items', 'Subtotal', 'Discount', 'Tax', 'Total', 'Paid', 'Due', 'Payment Status', 'Status', 'Channel']);

            foreach ($rows as $sale) {
                fputcsv($handle, [
                    $sale->sale_no, (string) $sale->sale_date, $sale->customer?->name ?? 'Walk-in',
                    $sale->branch?->name, $sale->cashier?->name, $sale->total_items_count,
                    (string) $sale->subtotal, (string) $sale->total_discount, (string) $sale->total_tax,
                    (string) $sale->total, (string) $sale->paid_amount, (string) $sale->due_amount,
                    $sale->payment_status, $sale->status, $sale->channel,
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
            'status' => in_array($request->query('status'), ['completed', 'hold', 'cancelled', 'returned'], true) ? $request->query('status') : '',
            'payment_status' => in_array($request->query('payment_status'), ['paid', 'partial', 'unpaid', 'overpaid'], true) ? $request->query('payment_status') : '',
            'channel' => in_array($request->query('channel'), ['pos', 'online', 'phone', 'delivery'], true) ? $request->query('channel') : '',
            'branch_id' => is_numeric($request->query('branch_id')) ? (int) $request->query('branch_id') : null,
            'warehouse_id' => is_numeric($request->query('warehouse_id')) ? (int) $request->query('warehouse_id') : null,
            'customer_id' => is_numeric($request->query('customer_id')) ? (int) $request->query('customer_id') : null,
            'cashier_id' => is_numeric($request->query('cashier_id')) ? (int) $request->query('cashier_id') : null,
            'from' => (string) $request->query('from', ''),
            'to' => (string) $request->query('to', ''),
            'min_total' => is_numeric($request->query('min_total')) ? (string) $request->query('min_total') : '',
            'max_total' => is_numeric($request->query('max_total')) ? (string) $request->query('max_total') : '',
        ];
    }

    private function options(mixed $query, mixed $user, string $columns): mixed
    {
        return $query
            ->when($user->company_id !== null, fn ($q) => $q->where('company_id', $user->company_id))
            ->orderBy('name')->limit(200)->get(explode(',', $columns));
    }

    private function ensureScoped(Request $request, Sale $sale): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $sale->company_id, 404);
    }
}
