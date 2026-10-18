<?php

namespace App\Http\Controllers;

use App\Http\Requests\Customer\StoreCustomerRequest;
use App\Http\Requests\Customer\UpdateCustomerRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\StoreCreditTransaction;
use App\Models\User;
use App\Services\CustomerService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CustomerController extends Controller
{
    public function __construct(private readonly CustomerService $customerService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Customer::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $groupId = $request->query('group');
        $branchId = $request->query('branch');

        $customers = Customer::query()
            ->with(['group:id,name', 'branch:id,name'])
            ->when($user->company_id !== null, fn ($query) => $query->where('customers.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('customers.name', 'like', "%{$search}%")
                    ->orWhere('customers.phone', 'like', "%{$search}%")
                    ->orWhere('customers.email', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('customers.is_active', $status === 'active'))
            ->when($status === 'due', fn ($query) => $query->where('customers.current_balance', '>', 0))
            ->when(is_numeric($groupId), fn ($query) => $query->where('customers.group_id', (int) $groupId))
            ->when(is_numeric($branchId), fn ($query) => $query->where('customers.branch_id', (int) $branchId))
            ->orderBy('customers.name')
            ->paginate(15)
            ->withQueryString();

        $statsBase = Customer::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id));

        return Inertia::render('customers/index', [
            'customers' => $customers,
            'filters' => ['search' => $search, 'status' => $status, 'group' => $groupId, 'branch' => $branchId],
            'summary' => [
                'total' => (clone $statsBase)->count(),
                'active' => (clone $statsBase)->where('is_active', true)->count(),
                'withDue' => (clone $statsBase)->where('current_balance', '>', 0)->count(),
                'totalDue' => (string) (clone $statsBase)->sum('current_balance'),
            ],
            'groupOptions' => $this->groupOptions($user),
            'branchOptions' => $this->branchOptions($user),
            'canCreate' => $user->can('create', Customer::class),
            'canUpdate' => $this->canGenerally($user, 'customers.update'),
            'canDelete' => $this->canGenerally($user, 'customers.delete'),
            'canStatus' => $this->canGenerally($user, 'customers.status'),
            'canPay' => $this->canGenerally($user, 'customers.pay'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Customer::class);

        return Inertia::render('customers/create', $this->formOptions($request));
    }

    public function store(StoreCustomerRequest $request): RedirectResponse
    {
        $customer = $this->customerService->create($request->user(), $request->validated());
        FlashToast::success('Customer created successfully.');

        return to_route('customers.show', $customer);
    }

    public function show(Request $request, Customer $customer): Response
    {
        Gate::authorize('view', $customer);
        $this->ensureScoped($request, $customer);

        $customer->load(['company:id,name', 'branch:id,name', 'group:id,name,discount_percent', 'preferredBranch:id,name', 'addresses']);

        $ledger = $customer->ledgerEntries()
            ->with('creator:id,name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(20)
            ->get();

        $sales = $customer->sales()
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(10)
            ->get(['id', 'sale_no', 'total', 'paid_amount', 'due_amount', 'created_at']);

        $user = $request->user();

        $quotations = $customer->quotations()
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->limit(10)
            ->get(['id', 'quote_no', 'quote_date', 'valid_until', 'total', 'status', 'converted_sale_id']);

        return Inertia::render('customers/show', [
            'customer' => $customer,
            'ledger' => $ledger,
            'sales' => $sales,
            'quotations' => $quotations,
            'wallet' => $this->walletSummary($customer),
            'walletTransactions' => $customer->storeCreditTransactions()
                ->with('creator:id,name')
                ->orderByDesc('created_at')
                ->orderByDesc('id')
                ->limit(5)
                ->get(),
            'canUpdate' => $user->can('update', $customer),
            'canDelete' => $user->can('delete', $customer),
            'canStatus' => $user->can('manageStatus', $customer),
            'canPay' => $user->can('pay', $customer) && bccomp((string) $customer->current_balance, '0', 2) === 1,
            'canViewWallet' => $user->can('viewCustomer', $customer),
        ]);
    }

    public function edit(Request $request, Customer $customer): Response
    {
        Gate::authorize('update', $customer);
        $this->ensureScoped($request, $customer);

        $customer->load('addresses');

        return Inertia::render('customers/edit', [
            'customer' => $customer,
            ...$this->formOptions($request),
        ]);
    }

    public function update(UpdateCustomerRequest $request, Customer $customer): RedirectResponse
    {
        $this->ensureScoped($request, $customer);

        $this->customerService->update($request->user(), $customer, $request->validated());
        FlashToast::success('Customer updated successfully.');

        return to_route('customers.show', $customer);
    }

    public function destroy(Request $request, Customer $customer): RedirectResponse
    {
        Gate::authorize('delete', $customer);
        $this->ensureScoped($request, $customer);

        $this->customerService->delete($request->user(), $customer);
        FlashToast::success('Customer deleted successfully.');

        return to_route('customers.index');
    }

    public function updateStatus(Request $request, Customer $customer): RedirectResponse
    {
        Gate::authorize('manageStatus', $customer);
        $this->ensureScoped($request, $customer);

        $active = $request->has('is_active') ? $request->boolean('is_active') : ! $customer->is_active;
        $this->customerService->updateStatus($request->user(), $customer, $active);
        FlashToast::success($active ? 'Customer activated successfully.' : 'Customer deactivated successfully.');

        return back();
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'groupOptions' => $this->groupOptions($user),
            'branchOptions' => $this->branchOptions($user),
        ];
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

    /** @return array{balance: string, total_credited: string, total_used: string} */
    private function walletSummary(Customer $customer): array
    {
        $credited = (string) StoreCreditTransaction::query()
            ->where('customer_id', $customer->id)
            ->whereIn('type', [StoreCreditTransaction::TYPE_ISSUE, StoreCreditTransaction::TYPE_CREDIT_ADDED, StoreCreditTransaction::TYPE_RETURN_CREDIT])
            ->sum('amount');

        $adjustments = (string) StoreCreditTransaction::query()
            ->where('customer_id', $customer->id)
            ->where('type', StoreCreditTransaction::TYPE_ADJUSTMENT)
            ->sum('amount');

        $used = (string) StoreCreditTransaction::query()
            ->where('customer_id', $customer->id)
            ->whereIn('type', [StoreCreditTransaction::TYPE_REDEEM, StoreCreditTransaction::TYPE_CREDIT_USED])
            ->sum('amount');

        return [
            'balance' => (string) ($customer->store_credit_balance ?? '0.00'),
            'total_credited' => bcadd($credited, $adjustments, 2),
            'total_used' => bccomp((string) $used, '0', 2) === -1 ? bcsub('0', (string) $used, 2) : (string) $used,
        ];
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
