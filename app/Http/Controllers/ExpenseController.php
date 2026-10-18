<?php

namespace App\Http\Controllers;

use App\Http\Requests\Expense\ReviewExpenseRequest;
use App\Http\Requests\Expense\StoreExpenseRequest;
use App\Http\Requests\Expense\UpdateExpenseRequest;
use App\Models\Branch;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\User;
use App\Services\ExpenseReportService;
use App\Services\ExpenseService;
use App\Support\FlashToast;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\BinaryFileResponse;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ExpenseController extends Controller
{
    public function __construct(
        private readonly ExpenseService $expenseService,
        private readonly ExpenseReportService $reportService,
    ) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Expense::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $expenses = $this->baseQuery($user, $filters)
            ->with([
                'category:id,name,type',
                'branch:id,name',
                'creator:id,name',
                'approver:id,name',
            ])
            ->orderByDesc('expenses.expense_date')
            ->orderByDesc('expenses.id')
            ->paginate(15)
            ->withQueryString()
            ->through(fn (Expense $expense) => [...$expense->toArray(), 'receipt_url' => $this->expenseService->receiptUrl($expense->receipt_image)]);

        return Inertia::render('expenses/index', [
            'expenses' => $expenses,
            'filters' => $filters,
            'summary' => $this->reportService->summary($user, $this->reportFilters($filters)),
            'branchOptions' => $this->branchOptions($user),
            'categoryOptions' => $this->categoryOptions($user),
            'userOptions' => $this->userOptions($user),
            'paymentMethods' => Expense::PAYMENT_METHODS,
            'statuses' => Expense::STATUSES,
            'canCreate' => $user->can('create', Expense::class),
            'canUpdate' => $this->canGenerally($user, 'expenses.update'),
            'canDelete' => $this->canGenerally($user, 'expenses.delete'),
            'canSubmit' => $this->canGenerally($user, 'expenses.submit'),
            'canApprove' => $this->canGenerally($user, 'expenses.approve'),
            'canExport' => $user->can('export', Expense::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Expense::class);

        return Inertia::render('expenses/create', $this->formOptions($request));
    }

    public function store(StoreExpenseRequest $request): RedirectResponse
    {
        $expense = $this->expenseService->create(
            $request->user(),
            $request->validated(),
            $request->file('receipt')
        );
        FlashToast::success('Expense created as draft.');

        return to_route('expenses.show', $expense);
    }

    public function show(Request $request, Expense $expense): Response
    {
        Gate::authorize('view', $expense);
        $this->ensureScoped($request, $expense);

        $expense->load([
            'company:id,name,currency',
            'branch:id,name',
            'category:id,name,type',
            'registerSession:id,status,opened_at',
            'creator:id,name',
            'approver:id,name',
        ]);

        $user = $request->user();

        return Inertia::render('expenses/show', [
            'expense' => [...$expense->toArray(), 'receipt_url' => $this->expenseService->receiptUrl($expense->receipt_image)],
            'canUpdate' => $user->can('update', $expense) && $expense->isEditable(),
            'canDelete' => $user->can('delete', $expense) && $expense->isEditable(),
            'canSubmit' => $user->can('submit', $expense) && in_array($expense->status, [Expense::STATUS_DRAFT, Expense::STATUS_REJECTED], true),
            'canApprove' => $user->can('approve', $expense) && $expense->status === Expense::STATUS_PENDING,
        ]);
    }

    public function edit(Request $request, Expense $expense): Response
    {
        Gate::authorize('update', $expense);
        $this->ensureScoped($request, $expense);

        abort_if(! $expense->isEditable(), 422, 'Only draft or rejected expenses can be edited.');

        return Inertia::render('expenses/edit', [
            'expense' => [...$expense->toArray(), 'receipt_url' => $this->expenseService->receiptUrl($expense->receipt_image)],
            ...$this->formOptions($request, $expense),
        ]);
    }

    public function update(UpdateExpenseRequest $request, Expense $expense): RedirectResponse
    {
        $this->ensureScoped($request, $expense);

        $this->expenseService->update(
            $request->user(),
            $expense,
            $request->validated(),
            $request->file('receipt'),
            $request->boolean('remove_receipt')
        );
        FlashToast::success('Expense updated successfully.');

        return to_route('expenses.show', $expense);
    }

    public function destroy(Request $request, Expense $expense): RedirectResponse
    {
        Gate::authorize('delete', $expense);
        $this->ensureScoped($request, $expense);

        $this->expenseService->delete($request->user(), $expense);
        FlashToast::success('Expense deleted successfully.');

        return to_route('expenses.index');
    }

    public function submit(ReviewExpenseRequest $request, Expense $expense): RedirectResponse
    {
        $this->ensureScoped($request, $expense);

        $this->expenseService->submit($request->user(), $expense);
        FlashToast::success('Expense submitted for approval.');

        return back();
    }

    public function approve(ReviewExpenseRequest $request, Expense $expense): RedirectResponse
    {
        $this->ensureScoped($request, $expense);

        $this->expenseService->approve($request->user(), $expense);
        FlashToast::success('Expense approved.');

        return back();
    }

    public function reject(ReviewExpenseRequest $request, Expense $expense): RedirectResponse
    {
        $this->ensureScoped($request, $expense);

        $this->expenseService->reject($request->user(), $expense, $request->input('rejection_reason'));
        FlashToast::success('Expense rejected.');

        return back();
    }

    public function receipt(Request $request, Expense $expense): BinaryFileResponse
    {
        Gate::authorize('view', $expense);
        $this->ensureScoped($request, $expense);

        abort_if(! is_string($expense->receipt_image) || $expense->receipt_image === '', 404, 'No receipt attached to this expense.');
        abort_if(! Storage::disk('public')->exists($expense->receipt_image), 404, 'Receipt file is missing.');

        return response()->file(Storage::disk('public')->path($expense->receipt_image));
    }

    public function report(Request $request): Response
    {
        Gate::authorize('viewReports', Expense::class);

        $user = $request->user();
        $filters = $this->filters($request);

        return Inertia::render('expenses/report', [
            'filters' => $filters,
            'summary' => $this->reportService->summary($user, $this->reportFilters($filters)),
            'branchOptions' => $this->branchOptions($user),
            'categoryOptions' => $this->categoryOptions($user),
            'userOptions' => $this->userOptions($user),
            'paymentMethods' => Expense::PAYMENT_METHODS,
            'statuses' => Expense::STATUSES,
            'canExport' => $user->can('export', Expense::class),
        ]);
    }

    /** Filter-respecting CSV export, streamed in chunks, company scoped. */
    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('export', Expense::class);

        $user = $request->user();
        $filters = $this->filters($request);
        $fileName = 'expenses-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['Date', 'Reference', 'Category', 'Type', 'Branch', 'Payment Method', 'Amount', 'Recurring', 'Status', 'Created By', 'Approved By', 'Note']);

            $this->baseQuery($user, $filters)
                ->with(['category:id,name,type', 'branch:id,name', 'creator:id,name', 'approver:id,name'])
                ->orderBy('expenses.expense_date')
                ->orderBy('expenses.id')
                ->chunk(1000, function (Collection $expenses) use ($handle): void {
                    foreach ($expenses as $expense) {
                        fputcsv($handle, [
                            $expense->expense_date?->format('Y-m-d'),
                            $expense->reference,
                            $expense->category?->name,
                            $expense->category?->type,
                            $expense->branch?->name,
                            $expense->payment_method,
                            $expense->amount,
                            $expense->recurring ? 'Yes' : 'No',
                            $expense->status,
                            $expense->creator?->name,
                            $expense->approver?->name,
                            $expense->note,
                        ]);
                    }
                });

            fclose($handle);
        }, $fileName, ['Content-Type' => 'text/csv']);
    }

    /** @return array<string, mixed> */
    private function filters(Request $request): array
    {
        return [
            'search' => trim((string) $request->query('search', '')),
            'from' => $request->query('from'),
            'to' => $request->query('to'),
            'branch' => $request->query('branch'),
            'category' => $request->query('category'),
            'payment_method' => $request->query('payment_method'),
            'status' => $request->query('status'),
            'created_by' => $request->query('created_by'),
            'min_amount' => $request->query('min_amount'),
            'max_amount' => $request->query('max_amount'),
            'recurring' => $request->query('recurring'),
        ];
    }

    /** @param array<string, mixed> $filters @return array<string, mixed> */
    private function reportFilters(array $filters): array
    {
        return [
            'search' => $filters['search'] ?? '',
            'from' => $filters['from'] ?? null,
            'to' => $filters['to'] ?? null,
            'branch_id' => $filters['branch'] ?? null,
            'category_id' => $filters['category'] ?? null,
            'payment_method' => $filters['payment_method'] ?? null,
            'status' => null,
            'created_by' => $filters['created_by'] ?? null,
            'min_amount' => $filters['min_amount'] ?? null,
            'max_amount' => $filters['max_amount'] ?? null,
            'recurring' => $filters['recurring'] ?? null,
        ];
    }

    /** @param array<string, mixed> $filters @return Builder<Expense> */
    private function baseQuery(User $user, array $filters): Builder
    {
        $search = $filters['search'] ?? '';

        return Expense::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('expenses.reference', 'like', "%{$search}%")
                    ->orWhere('expenses.note', 'like', "%{$search}%");
            }))
            ->when($this->isDate($filters['from'] ?? null), fn ($query) => $query->whereDate('expenses.expense_date', '>=', $filters['from']))
            ->when($this->isDate($filters['to'] ?? null), fn ($query) => $query->whereDate('expenses.expense_date', '<=', $filters['to']))
            ->when(is_numeric($filters['branch'] ?? null), fn ($query) => $query->where('expenses.branch_id', (int) $filters['branch']))
            ->when(is_numeric($filters['category'] ?? null), fn ($query) => $query->where('expenses.category_id', (int) $filters['category']))
            ->when(in_array($filters['payment_method'] ?? null, Expense::PAYMENT_METHODS, true), fn ($query) => $query->where('expenses.payment_method', $filters['payment_method']))
            ->when(in_array($filters['status'] ?? null, Expense::STATUSES, true), fn ($query) => $query->where('expenses.status', $filters['status']))
            ->when(is_numeric($filters['created_by'] ?? null), fn ($query) => $query->where('expenses.created_by', (int) $filters['created_by']))
            ->when(is_numeric($filters['min_amount'] ?? null), fn ($query) => $query->where('expenses.amount', '>=', $filters['min_amount']))
            ->when(is_numeric($filters['max_amount'] ?? null), fn ($query) => $query->where('expenses.amount', '<=', $filters['max_amount']))
            ->when(in_array($filters['recurring'] ?? null, ['0', '1', 0, 1, true, false], true), fn ($query) => $query->where('expenses.recurring', (bool) $filters['recurring']));
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?Expense $expense = null): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'companyCurrency' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('currency'),
            'branchOptions' => $this->branchOptions($user, $expense?->branch_id),
            'categoryOptions' => $this->categoryOptions($user),
            'sessionOptions' => $this->sessionOptions($user, $expense?->register_session_id),
            'paymentMethods' => Expense::PAYMENT_METHODS,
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

    /** @return array<int, array{id: int, name: string, type: string|null, branch_id: int|null}> */
    private function categoryOptions(User $user): array
    {
        return ExpenseCategory::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'type', 'branch_id'])
            ->map(fn (ExpenseCategory $category) => ['id' => $category->id, 'name' => $category->name, 'type' => $category->type, 'branch_id' => $category->branch_id])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function userOptions(User $user): array
    {
        return User::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (User $staff) => ['id' => $staff->id, 'name' => $staff->name])
            ->all();
    }

    /** @return array<int, array{id: int, label: string}> */
    private function sessionOptions(User $user, ?int $keepId = null): array
    {
        return CashRegisterSession::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where(fn ($query) => $query->where('status', 'open')->when($keepId !== null, fn ($q) => $q->orWhere('id', $keepId)))
            ->orderByDesc('opened_at')
            ->limit(100)
            ->get(['id', 'branch_id', 'register_id', 'opened_at'])
            ->map(fn (CashRegisterSession $session) => [
                'id' => $session->id,
                'label' => '#'.$session->id.' · Register '.$session->register_id.' · '.($session->opened_at?->format('Y-m-d H:i') ?? ''),
            ])
            ->all();
    }

    private function isDate(mixed $value): bool
    {
        return is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1;
    }

    private function ensureScoped(Request $request, Expense $expense): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $expense->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
