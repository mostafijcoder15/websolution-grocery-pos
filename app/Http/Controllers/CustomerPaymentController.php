<?php

namespace App\Http\Controllers;

use App\Http\Requests\Customer\StoreCustomerPaymentRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\CustomerLedger;
use App\Models\Payment;
use App\Models\Sale;
use App\Models\User;
use App\Services\CustomerPaymentService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CustomerPaymentController extends Controller
{
    public function __construct(private readonly CustomerPaymentService $paymentService) {}

    public function due(Request $request): Response
    {
        Gate::authorize('viewAny', Customer::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $groupId = $request->query('group');
        $branchId = $request->query('branch');

        $customers = Customer::query()
            ->with(['group:id,name', 'branch:id,name'])
            ->when($user->company_id !== null, fn ($query) => $query->where('customers.company_id', $user->company_id))
            ->where('customers.current_balance', '>', 0)
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('customers.name', 'like', "%{$search}%")
                    ->orWhere('customers.phone', 'like', "%{$search}%")
                    ->orWhere('customers.email', 'like', "%{$search}%");
            }))
            ->when(is_numeric($groupId), fn ($query) => $query->where('customers.group_id', (int) $groupId))
            ->when(is_numeric($branchId), fn ($query) => $query->where('customers.branch_id', (int) $branchId))
            ->orderByDesc('customers.current_balance')
            ->paginate(15)
            ->withQueryString();

        $statsBase = Customer::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('current_balance', '>', 0);

        return Inertia::render('customers/due/index', [
            'customers' => $customers,
            'filters' => ['search' => $search, 'group' => $groupId, 'branch' => $branchId],
            'summary' => [
                'withDue' => (clone $statsBase)->count(),
                'totalDue' => (string) (clone $statsBase)->sum('current_balance'),
            ],
            'groupOptions' => $this->groupOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'canPay' => $this->canGenerally($user, 'customers.pay'),
        ]);
    }

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Customer::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $method = $request->query('method');
        $branchId = $request->query('branch');

        $payments = Payment::query()
            ->with(['branch:id,name'])
            ->with(['allocations' => fn ($query) => $query->orderBy('id')])
            ->where('payments.party_type', 'customer')
            ->when($user->company_id !== null, fn ($query) => $query->where('payments.company_id', $user->company_id))
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($query) use ($search): void {
                    $query->where('payments.reference_no', 'like', "%{$search}%")
                        ->orWhere('payments.note', 'like', "%{$search}%")
                        ->orWhereHas('customer', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"));
                });
            })
            ->when(in_array($method, ['cash', 'card', 'mobile', 'bank'], true), fn ($query) => $query->where('payments.payment_method', $method))
            ->when(is_numeric($branchId), fn ($query) => $query->where('payments.branch_id', (int) $branchId))
            ->orderByDesc('payments.paid_at')
            ->orderByDesc('payments.id')
            ->paginate(15)
            ->withQueryString();

        $payments->getCollection()->transform(function (Payment $payment): Payment {
            $payment->setAttribute('customer_name', $payment->customer?->name);
            $payment->setAttribute('customer_phone', $payment->customer?->phone);

            return $payment;
        });

        $statsBase = Payment::query()
            ->where('party_type', 'customer')
            ->where('status', 'completed')
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id));

        return Inertia::render('customers/payments/index', [
            'payments' => $payments,
            'filters' => ['search' => $search, 'method' => $method, 'branch' => $branchId],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'totalAmount' => (string) (clone $statsBase)->sum('amount'),
            ],
            'branchOptions' => $this->branchOptions($user),
            'canPay' => $this->canGenerally($user, 'customers.pay'),
        ]);
    }

    public function create(Request $request, Customer $customer): Response
    {
        Gate::authorize('pay', $customer);
        $this->ensureScoped($request, $customer);

        $customer->load(['group:id,name', 'branch:id,name']);

        $dueSales = $customer->sales()
            ->where('due_amount', '>', 0)
            ->orderBy('sale_date')
            ->orderBy('id')
            ->limit(50)
            ->get(['id', 'sale_no', 'sale_date', 'total', 'paid_amount', 'due_amount']);

        return Inertia::render('customers/payments/create', [
            'customer' => $customer,
            'dueSales' => $dueSales,
            'branchOptions' => $this->branchOptions($request->user()),
            'defaultBranchId' => $customer->branch_id ?? $request->user()->branch_id,
        ]);
    }

    public function store(StoreCustomerPaymentRequest $request, Customer $customer): RedirectResponse
    {
        $this->ensureScoped($request, $customer);

        $payment = $this->paymentService->collect($request->user(), $customer, $request->validated());
        FlashToast::success('Payment collected successfully.');

        return to_route('customers.payments.show', $payment);
    }

    public function reverse(Request $request, Payment $payment): RedirectResponse
    {
        abort_unless($payment->party_type === 'customer', 404);

        $customer = Customer::query()->whereKey($payment->party_id)->firstOrFail();
        Gate::authorize('pay', $customer);
        $this->ensureScoped($request, $customer);
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $payment->company_id, 404);

        $request->validate(['reason' => ['nullable', 'string', 'max:500']]);

        $this->paymentService->reverse($request->user(), $payment, $request->input('reason'));
        FlashToast::success('Payment reversed. Sale dues and ledger restored.');

        return to_route('customers.payments.index');
    }

    public function show(Request $request, Payment $payment): Response
    {
        abort_unless($payment->party_type === 'customer', 404);

        $customer = Customer::query()
            ->with(['group:id,name', 'branch:id,name'])
            ->whereKey($payment->party_id)
            ->firstOrFail();

        Gate::authorize('view', $customer);
        $this->ensureScoped($request, $customer);
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $payment->company_id, 404);

        $payment->load(['branch:id,name', 'paidBy:id,name', 'allocations']);

        $saleIds = $payment->allocations
            ->where('allocatable_type', Sale::class)
            ->pluck('allocatable_id')
            ->all();

        $sales = $saleIds === []
            ? collect()
            : Sale::query()->whereKey($saleIds)->get(['id', 'sale_no', 'sale_date', 'total', 'paid_amount', 'due_amount']);

        $ledger = CustomerLedger::query()
            ->where('reference_type', 'payment')
            ->where('reference_id', $payment->id)
            ->orderBy('id')
            ->get();

        return Inertia::render('customers/payments/show', [
            'payment' => $payment,
            'customer' => $customer,
            'sales' => $sales,
            'ledger' => $ledger,
            'canPay' => $request->user()->can('pay', $customer) && bccomp((string) $customer->current_balance, '0', 2) === 1,
            'canReverse' => $request->user()->can('pay', $customer) && $payment->status === 'completed',
        ]);
    }

    public function ledger(Request $request): Response
    {
        Gate::authorize('viewAny', Customer::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $type = $request->query('type');
        $customerId = $request->query('customer');

        $entries = CustomerLedger::query()
            ->with(['customer:id,name,phone', 'creator:id,name'])
            ->when($user->company_id !== null, fn ($query) => $query->where('customer_ledger.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('customer_ledger.note', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"));
            }))
            ->when(in_array($type, ['opening', 'sale', 'payment', 'credit', 'debit', 'adjustment'], true), fn ($query) => $query->where('customer_ledger.type', $type))
            ->when(is_numeric($customerId), fn ($query) => $query->where('customer_ledger.customer_id', (int) $customerId))
            ->orderByDesc('customer_ledger.created_at')
            ->orderByDesc('customer_ledger.id')
            ->paginate(20)
            ->withQueryString();

        return Inertia::render('customers/ledger/index', [
            'entries' => $entries,
            'filters' => ['search' => $search, 'type' => $type, 'customer' => $customerId],
        ]);
    }

    /**
     * Due aging report: invoice-wise outstanding grouped into
     * 0–30 / 31–60 / 61–90 / 90+ day buckets by sale date, plus any
     * unallocated (opening) balance per customer.
     */
    public function aging(Request $request): Response
    {
        Gate::authorize('viewAny', Customer::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $branchId = $request->query('branch');

        $companyScope = fn ($query) => $user->company_id !== null
            ? $query->where('sales.company_id', $user->company_id)
            : $query;

        // Branch semantics, previously inconsistent across this method:
        // the rows filtered on `customers.branch_id` AND `sales.branch_id`,
        // the bucket totals on `sales.branch_id` alone, and the receivable
        // totals on `customers.branch_id` alone. Three different populations
        // meant the tiles could not be reconciled with the rows, and a
        // customer could be counted in the totals but absent from the list.
        //
        // One semantic now: the branch filter scopes the RECEIVABLES, i.e.
        // the sales that created the debt. A customer's own registered
        // branch is a customer attribute and must not silently remove them
        // from the debts they actually owe.
        $openSales = Sale::query()
            ->selectRaw('sales.customer_id')
            ->selectRaw('SUM(CASE WHEN DATEDIFF(CURDATE(), sales.sale_date) <= 30 THEN sales.due_amount ELSE 0 END) AS bucket_30')
            ->selectRaw('SUM(CASE WHEN DATEDIFF(CURDATE(), sales.sale_date) BETWEEN 31 AND 60 THEN sales.due_amount ELSE 0 END) AS bucket_60')
            ->selectRaw('SUM(CASE WHEN DATEDIFF(CURDATE(), sales.sale_date) BETWEEN 61 AND 90 THEN sales.due_amount ELSE 0 END) AS bucket_90')
            ->selectRaw('SUM(CASE WHEN DATEDIFF(CURDATE(), sales.sale_date) > 90 THEN sales.due_amount ELSE 0 END) AS bucket_over_90')
            ->selectRaw('SUM(sales.due_amount) AS sales_due')
            ->tap($companyScope)
            ->whereNotNull('sales.customer_id')
            ->where('sales.due_amount', '>', 0)
            ->when(is_numeric($branchId), fn ($query) => $query->where('sales.branch_id', (int) $branchId))
            ->groupBy('sales.customer_id');

        $scopedCustomers = Customer::query()
            ->leftJoinSub($openSales, 'aging', fn ($join) => $join->on('customers.id', '=', 'aging.customer_id'))
            ->when($user->company_id !== null, fn ($query) => $query->where('customers.company_id', $user->company_id))
            ->where(function ($query): void {
                $query->where('customers.current_balance', '>', 0)
                    ->orWhereNotNull('aging.customer_id');
            });

        $rows = (clone $scopedCustomers)
            ->with(['group:id,name', 'branch:id,name'])
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('customers.name', 'like', "%{$search}%")
                    ->orWhere('customers.phone', 'like', "%{$search}%");
            }))
            ->orderByDesc('customers.current_balance')
            ->select('customers.*')
            ->selectRaw('COALESCE(aging.bucket_30, 0) AS bucket_30')
            ->selectRaw('COALESCE(aging.bucket_60, 0) AS bucket_60')
            ->selectRaw('COALESCE(aging.bucket_90, 0) AS bucket_90')
            ->selectRaw('COALESCE(aging.bucket_over_90, 0) AS bucket_over_90')
            ->selectRaw('COALESCE(aging.sales_due, 0) AS sales_due')
            ->selectRaw('GREATEST(customers.current_balance - COALESCE(aging.sales_due, 0), 0) AS unallocated_due')
            ->paginate(15)
            ->withQueryString();

        // Totals are derived from the SAME scoped population as the rows, so
        // the tiles always reconcile with the table underneath them.
        $totalsBase = (clone $scopedCustomers)
            ->selectRaw('COALESCE(SUM(COALESCE(aging.bucket_30, 0)), 0) AS bucket_30')
            ->selectRaw('COALESCE(SUM(COALESCE(aging.bucket_60, 0)), 0) AS bucket_60')
            ->selectRaw('COALESCE(SUM(COALESCE(aging.bucket_90, 0)), 0) AS bucket_90')
            ->selectRaw('COALESCE(SUM(COALESCE(aging.bucket_over_90, 0)), 0) AS bucket_over_90')
            ->selectRaw('COALESCE(SUM(CASE WHEN customers.current_balance > 0 THEN customers.current_balance ELSE 0 END), 0) AS receivable')
            ->selectRaw('COALESCE(SUM(CASE WHEN customers.current_balance < 0 THEN customers.current_balance ELSE 0 END), 0) AS advance');

        $totals = (clone $totalsBase)->first();

        return Inertia::render('customers/aging/index', [
            'rows' => $rows,
            'filters' => ['search' => $search, 'branch' => $branchId],
            'summary' => [
                'bucket30' => (string) ($totals->bucket_30 ?? '0.00'),
                'bucket60' => (string) ($totals->bucket_60 ?? '0.00'),
                'bucket90' => (string) ($totals->bucket_90 ?? '0.00'),
                'bucketOver90' => (string) ($totals->bucket_over_90 ?? '0.00'),
                'totalReceivable' => (string) ($totals->receivable ?? '0.00'),
                'totalAdvance' => (string) ($totals->advance ?? '0.00'),
            ],
            'branchOptions' => $this->branchOptions($user),
        ]);
    }

    /**
     * Customer due statement: opening/closing balances derived from the
     * ledger chain, billed vs collected totals, and invoice-wise dues.
     */
    public function statement(Request $request, Customer $customer): Response
    {
        Gate::authorize('view', $customer);
        $this->ensureScoped($request, $customer);

        $validated = $request->validate([
            'from' => ['nullable', 'date'],
            'to' => ['nullable', 'date', 'after_or_equal:from'],
        ]);

        $from = $validated['from'] ?? null;
        $to = $validated['to'] ?? null;

        $customer->load(['group:id,name', 'branch:id,name']);

        $opening = $from !== null
            ? (CustomerLedger::query()
                ->where('customer_id', $customer->id)
                ->where('created_at', '<', $from)
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->value('balance_after') ?? '0.00')
            : '0.00';

        $rangeEntries = CustomerLedger::query()
            ->with('creator:id,name')
            ->where('customer_id', $customer->id)
            ->when($from !== null, fn ($query) => $query->where('created_at', '>=', $from))
            ->when($to !== null, fn ($query) => $query->where('created_at', '<=', $to.' 23:59:59'))
            ->orderBy('created_at')
            ->orderBy('id')
            ->paginate(20)
            ->withQueryString();

        $rangeBase = CustomerLedger::query()
            ->where('customer_id', $customer->id)
            ->when($from !== null, fn ($query) => $query->where('created_at', '>=', $from))
            ->when($to !== null, fn ($query) => $query->where('created_at', '<=', $to.' 23:59:59'));

        $billed = (string) (clone $rangeBase)->where('amount', '>', 0)->sum('amount');
        $collected = (string) (clone $rangeBase)->where('amount', '<', 0)->sum('amount');

        // The closing balance must be the ledger's true last position in the
        // range, not the last row of the current PAGE. Taking it from the
        // paginator made the statement change its closing balance whenever
        // the user turned the page, and report a different balance for the
        // same statement.
        $closing = (clone $rangeBase)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->value('balance_after');

        $closing = $closing === null ? (string) $opening : (string) $closing;

        $openSales = $customer->sales()
            ->where('due_amount', '>', 0)
            ->orderBy('sale_date')
            ->orderBy('id')
            ->limit(100)
            ->get(['id', 'sale_no', 'sale_date', 'total', 'paid_amount', 'due_amount']);

        return Inertia::render('customers/statement/index', [
            'customer' => $customer,
            'entries' => $rangeEntries,
            'filters' => ['from' => $from, 'to' => $to],
            'summary' => [
                'opening' => (string) $opening,
                'billed' => $billed,
                'collected' => $collected,
                'closing' => $closing,
                'currentBalance' => (string) $customer->current_balance,
            ],
            'openSales' => $openSales,
        ]);
    }

    /** @return array<int, array{id: int, name: string}> */
    private function groupOptions(User $user): array
    {
        return CustomerGroup::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderByDesc('is_default')
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (CustomerGroup $group) => ['id' => $group->id, 'name' => $group->name])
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

    private function ensureScoped(Request $request, Customer $customer): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $customer->company_id, 404);
    }

    private function ensurePaymentScoped(Request $request, Payment $payment): void
    {
        abort_unless($payment->party_type === 'customer', 404);
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $payment->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
