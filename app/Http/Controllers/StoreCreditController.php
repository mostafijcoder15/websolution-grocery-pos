<?php

namespace App\Http\Controllers;

use App\Http\Requests\StoreCredit\AddStoreCreditRequest;
use App\Http\Requests\StoreCredit\AdjustStoreCreditRequest;
use App\Http\Requests\StoreCredit\UseStoreCreditRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\StoreCredit;
use App\Models\StoreCreditTransaction;
use App\Services\StoreCreditService;
use App\Support\FlashToast;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class StoreCreditController extends Controller
{
    public function __construct(private readonly StoreCreditService $storeCreditService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', StoreCredit::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $customerId = $request->query('customer');
        $branchId = $request->query('branch');

        $base = StoreCredit::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('store_credits.company_id', $user->company_id));

        $credits = (clone $base)
            ->with(['customer:id,name,phone', 'branch:id,name'])
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('store_credits.code', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, StoreCredit::statuses(), true), fn ($query) => $query->where('store_credits.status', $status))
            ->when(is_numeric($customerId), fn ($query) => $query->where('store_credits.customer_id', (int) $customerId))
            ->when(is_numeric($branchId), fn ($query) => $query->where('store_credits.branch_id', (int) $branchId))
            ->orderByDesc('store_credits.id')
            ->paginate(15)
            ->withQueryString();

        $stats = (clone $base);

        return Inertia::render('store-credits/index', [
            'credits' => $credits,
            'filters' => ['search' => $search, 'status' => $status, 'customer' => $customerId, 'branch' => $branchId],
            'summary' => [
                'vouchers' => (clone $stats)->count(),
                'outstanding' => (string) (clone $stats)->where('current_amount', '>', 0)->sum('current_amount'),
                'active' => (clone $stats)->where('status', StoreCredit::STATUS_ACTIVE)->count(),
            ],
            'statuses' => StoreCredit::statuses(),
            'branchOptions' => $this->branchOptions($request),
            'canCreate' => $user->can('create', StoreCredit::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', StoreCredit::class);

        return Inertia::render('store-credits/create', [
            'branchOptions' => $this->branchOptions($request),
            'customerOptions' => $this->customerOptions($request),
        ]);
    }

    public function show(Request $request, StoreCredit $storeCredit): Response
    {
        Gate::authorize('view', $storeCredit);
        $this->ensureScoped($request, $storeCredit);

        $storeCredit->load(['company:id,name', 'branch:id,name', 'customer:id,name,phone,email', 'issuedBy:id,name']);

        $transactions = $storeCredit->transactions()
            ->with('creator:id,name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $user = $request->user();

        return Inertia::render('store-credits/show', [
            'credit' => $storeCredit,
            'transactions' => $transactions,
            'wallet' => $this->storeCreditService->walletSummary($storeCredit->customer),
            'canAdjust' => $user->can('adjust', $storeCredit),
            'canUse' => $user->can('use', $storeCredit),
            'canRefund' => $user->can('refund', $storeCredit),
            'canDelete' => $user->can('delete', $storeCredit),
        ]);
    }

    /**
     * Customer wallet view: current balance, totals and recent ledger.
     */
    public function wallet(Request $request, Customer $customer): Response
    {
        Gate::authorize('viewCustomer', $customer);
        $this->ensureCustomerScoped($request, $customer);

        $customer->load(['company:id,name', 'branch:id,name']);

        $vouchers = $customer->storeCredits()
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        $transactions = StoreCreditTransaction::query()
            ->with(['storeCredit:id,code', 'creator:id,name'])
            ->where('customer_id', $customer->id)
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $user = $request->user();

        return Inertia::render('store-credits/wallet', [
            'customer' => $customer,
            'wallet' => $this->storeCreditService->walletSummary($customer),
            'vouchers' => $vouchers,
            'transactions' => $transactions,
            'branchOptions' => $this->branchOptions($request),
            'canCreate' => $user->can('create', StoreCredit::class),
        ]);
    }

    public function store(AddStoreCreditRequest $request): RedirectResponse
    {
        $customer = Customer::query()->whereKey((int) $request->validated()['customer_id'])->firstOrFail();
        $this->ensureCustomerScoped($request, $customer);

        $credit = $this->storeCreditService->addCredit($request->user(), $customer, $request->validated());
        FlashToast::success("Store credit {$credit->code} issued.");

        return to_route('store-credits.show', $credit);
    }

    public function use(UseStoreCreditRequest $request, Customer $customer): RedirectResponse
    {
        $this->ensureCustomerScoped($request, $customer);

        $sale = Sale::query()->whereKey((int) $request->validated()['sale_id'])->firstOrFail();
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $sale->company_id, 404);

        $this->storeCreditService->useForSale($request->user(), $customer, $sale, $request->validated());
        FlashToast::success('Store credit applied to sale.');

        return to_route('store-credits.wallet', $customer);
    }

    public function adjust(AdjustStoreCreditRequest $request, StoreCredit $storeCredit): RedirectResponse
    {
        $this->ensureScoped($request, $storeCredit);

        $this->storeCreditService->adjustCredit($request->user(), $storeCredit, $request->validated());
        FlashToast::success('Store credit adjusted.');

        return to_route('store-credits.show', $storeCredit);
    }

    public function refund(Request $request, Customer $customer): RedirectResponse
    {
        Gate::authorize('viewCustomer', $customer);
        $this->ensureCustomerScoped($request, $customer);

        $validated = $request->validate([
            'return_id' => ['required', 'integer', 'exists:sales_returns,id'],
            'amount' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $salesReturn = SalesReturn::query()->whereKey((int) $validated['return_id'])->firstOrFail();
        abort_unless($salesReturn->customer_id === $customer->id, 422, 'This return belongs to a different customer.');
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $salesReturn->company_id, 404);

        $credit = $this->storeCreditService->refundToCredit($request->user(), $salesReturn, (string) $validated['amount'], $validated['notes'] ?? null);
        FlashToast::success("Return refunded as store credit {$credit->code}.");

        return to_route('store-credits.show', $credit);
    }

    public function reverse(Request $request, StoreCreditTransaction $transaction): RedirectResponse
    {
        $storeCredit = $transaction->storeCredit()->firstOrFail();
        Gate::authorize('adjust', $storeCredit);
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $transaction->company_id, 404);

        $validated = $request->validate(['reason' => ['required', 'string', 'min:3', 'max:1000']]);

        $this->storeCreditService->reverseTransaction($request->user(), $transaction, $validated['reason']);
        FlashToast::success('Transaction reversed with a compensating entry.');

        return to_route('store-credits.show', $storeCredit);
    }

    /**
     * POS endpoint: current wallet balance for tender validation.
     */
    public function balance(Request $request, Customer $customer): JsonResponse
    {
        Gate::authorize('viewCustomer', $customer);
        $this->ensureCustomerScoped($request, $customer);

        return response()->json([
            'customer_id' => $customer->id,
            'balance' => (string) ($customer->store_credit_balance ?? '0.00'),
            'currency' => $customer->company->currency ?? 'USD',
        ]);
    }

    public function destroy(Request $request, StoreCredit $storeCredit): RedirectResponse
    {
        Gate::authorize('delete', $storeCredit);
        $this->ensureScoped($request, $storeCredit);

        abort_if($storeCredit->transactions()->whereNotIn('type', [StoreCreditTransaction::TYPE_ISSUE, StoreCreditTransaction::TYPE_CREDIT_ADDED])->exists(), 422, 'Store credit with usage history cannot be deleted.');
        $storeCredit->transactions()->delete();
        $storeCredit->delete();
        FlashToast::success('Store credit deleted.');

        return to_route('store-credits.index');
    }

    public function report(Request $request): Response
    {
        Gate::authorize('viewAny', StoreCredit::class);

        $user = $request->user();
        $branchId = $request->query('branch');
        $from = $request->query('from');
        $to = $request->query('to');

        $voucherScope = fn ($query) => $query
            ->when($user->company_id !== null, fn ($q) => $q->where('store_credits.company_id', $user->company_id))
            ->when(is_numeric($branchId), fn ($q) => $q->where('store_credits.branch_id', (int) $branchId));

        $txScope = fn ($query) => $query
            ->when($user->company_id !== null, fn ($q) => $q->where('store_credit_transactions.company_id', $user->company_id))
            ->when(is_numeric($branchId), fn ($q) => $q->where('store_credit_transactions.branch_id', (int) $branchId))
            ->when($this->isDate($from), fn ($q) => $q->whereDate('store_credit_transactions.created_at', '>=', $from))
            ->when($this->isDate($to), fn ($q) => $q->whereDate('store_credit_transactions.created_at', '<=', $to));

        $txBase = StoreCreditTransaction::query()->tap($txScope);
        $sumType = fn (array $types): string => (string) (clone $txBase)->whereIn('type', $types)->sum('amount');

        return Inertia::render('store-credits/report', [
            'filters' => ['branch' => $branchId, 'from' => $from, 'to' => $to],
            'summary' => [
                'issued' => $sumType(['issue', 'credit_added']),
                'returnCredits' => $sumType(['return_credit']),
                'adjustments' => $sumType(['adjustment']),
                'used' => ltrim($sumType(['redeem', 'credit_used']), '-') ?: '0.00',
                'outstanding' => (string) StoreCredit::query()->tap($voucherScope)->where('current_amount', '>', 0)->sum('current_amount'),
            ],
            'byCustomer' => (clone $txBase)
                ->join('customers', 'customers.id', '=', 'store_credit_transactions.customer_id')
                ->selectRaw('customers.id, customers.name, SUM(store_credit_transactions.amount) as net, COUNT(*) as entries')
                ->groupBy('customers.id', 'customers.name')
                ->orderByDesc('net')
                ->limit(50)
                ->get(),
            'byBranch' => (clone $txBase)
                ->leftJoin('branches', 'branches.id', '=', 'store_credit_transactions.branch_id')
                ->selectRaw('branches.id, branches.name, SUM(store_credit_transactions.amount) as net, COUNT(*) as entries')
                ->groupBy('branches.id', 'branches.name')
                ->orderByDesc('entries')
                ->limit(50)
                ->get(),
            'history' => (clone $txBase)
                ->with(['customer:id,name', 'creator:id,name'])
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->limit(50)
                ->get(),
            'branchOptions' => $this->branchOptions($request),
        ]);
    }

    /** @return array<int, array{id: int, name: string}> */
    private function branchOptions(Request $request): array
    {
        $user = $request->user();

        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function customerOptions(Request $request): array
    {
        $user = $request->user();

        return Customer::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Customer $customer) => ['id' => $customer->id, 'name' => $customer->name])
            ->all();
    }

    private function ensureScoped(Request $request, StoreCredit $storeCredit): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $storeCredit->company_id, 404);
    }

    private function ensureCustomerScoped(Request $request, Customer $customer): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $customer->company_id, 404);
    }
}
