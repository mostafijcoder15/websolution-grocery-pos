<?php

namespace App\Http\Controllers;

use App\Http\Requests\Commission\ReviewCommissionRequest;
use App\Http\Requests\Commission\StoreCommissionRequest;
use App\Http\Requests\Commission\UpdateCommissionRequest;
use App\Models\Branch;
use App\Models\Company;
use App\Models\Employee;
use App\Models\EmployeeCommission;
use App\Models\User;
use App\Services\EmployeeCommissionReportService;
use App\Services\EmployeeCommissionService;
use App\Support\FlashToast;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class EmployeeCommissionController extends Controller
{
    public function __construct(
        private readonly EmployeeCommissionService $commissionService,
        private readonly EmployeeCommissionReportService $reportService,
    ) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', EmployeeCommission::class);

        $user = $request->user();
        $filters = $this->filters($request);

        $commissions = $this->baseQuery($user, $filters)
            ->with([
                'employee:id,employee_code,designation,branch_id',
                'branch:id,name',
                'sale:id,sale_no',
                'approver:id,name',
            ])
            ->orderByDesc('employee_commissions.created_at')
            ->orderByDesc('employee_commissions.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('expenses/commissions/index', [
            'commissions' => $commissions,
            'filters' => $filters,
            'summary' => $this->reportService->summary($user, $this->reportFilters($filters)),
            'branchOptions' => $this->branchOptions($user),
            'employeeOptions' => $this->employeeOptions($user),
            'statuses' => EmployeeCommission::STATUSES,
            'types' => EmployeeCommission::TYPES,
            'canCreate' => $user->can('create', EmployeeCommission::class),
            'canUpdate' => $this->canGenerally($user, 'commissions.update'),
            'canDelete' => $this->canGenerally($user, 'commissions.delete'),
            'canApprove' => $this->canGenerally($user, 'commissions.approve'),
            'canPay' => $this->canGenerally($user, 'commissions.pay'),
            'canExport' => $user->can('export', EmployeeCommission::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', EmployeeCommission::class);

        return Inertia::render('expenses/commissions/create', $this->formOptions($request));
    }

    public function store(StoreCommissionRequest $request): RedirectResponse
    {
        $commission = $this->commissionService->create($request->user(), $request->validated());
        FlashToast::success('Commission recorded as pending.');

        return to_route('expenses.commissions.show', $commission);
    }

    public function show(Request $request, EmployeeCommission $commission): Response
    {
        Gate::authorize('view', $commission);
        $this->ensureScoped($request, $commission);

        $commission->load([
            'company:id,name,currency',
            'branch:id,name',
            'employee:id,employee_code,designation,commission_rate',
            'sale:id,sale_no,total',
            'approver:id,name',
        ]);

        $user = $request->user();

        return Inertia::render('expenses/commissions/show', [
            'commission' => $commission,
            'canUpdate' => $user->can('update', $commission) && $commission->isEditable(),
            'canDelete' => $user->can('delete', $commission) && $commission->isEditable(),
            'canApprove' => $user->can('approve', $commission) && $commission->status === EmployeeCommission::STATUS_PENDING,
            'canPay' => $user->can('pay', $commission) && $commission->status === EmployeeCommission::STATUS_APPROVED,
        ]);
    }

    public function edit(Request $request, EmployeeCommission $commission): Response
    {
        Gate::authorize('update', $commission);
        $this->ensureScoped($request, $commission);

        abort_if(! $commission->isEditable(), 422, 'Only pending commissions can be edited.');

        return Inertia::render('expenses/commissions/edit', [
            'commission' => $commission,
            ...$this->formOptions($request, $commission),
        ]);
    }

    public function update(UpdateCommissionRequest $request, EmployeeCommission $commission): RedirectResponse
    {
        $this->ensureScoped($request, $commission);

        $this->commissionService->update($request->user(), $commission, $request->validated());
        FlashToast::success('Commission updated successfully.');

        return to_route('expenses.commissions.show', $commission);
    }

    public function destroy(Request $request, EmployeeCommission $commission): RedirectResponse
    {
        Gate::authorize('delete', $commission);
        $this->ensureScoped($request, $commission);

        $this->commissionService->delete($request->user(), $commission);
        FlashToast::success('Commission deleted successfully.');

        return to_route('expenses.commissions.index');
    }

    public function approve(ReviewCommissionRequest $request, EmployeeCommission $commission): RedirectResponse
    {
        $this->ensureScoped($request, $commission);

        $this->commissionService->approve($request->user(), $commission);
        FlashToast::success('Commission approved.');

        return back();
    }

    public function pay(ReviewCommissionRequest $request, EmployeeCommission $commission): RedirectResponse
    {
        $this->ensureScoped($request, $commission);

        $this->commissionService->pay($request->user(), $commission);
        FlashToast::success('Commission marked as paid.');

        return back();
    }

    public function report(Request $request): Response
    {
        Gate::authorize('viewAny', EmployeeCommission::class);

        $user = $request->user();
        $filters = $this->filters($request);

        return Inertia::render('expenses/commissions/report', [
            'filters' => $filters,
            'summary' => $this->reportService->summary($user, $this->reportFilters($filters)),
            'branchOptions' => $this->branchOptions($user),
            'employeeOptions' => $this->employeeOptions($user),
            'statuses' => EmployeeCommission::STATUSES,
            'types' => EmployeeCommission::TYPES,
            'canExport' => $user->can('export', EmployeeCommission::class),
        ]);
    }

    /** Filter-respecting CSV export, streamed in chunks, company scoped. */
    public function export(Request $request): StreamedResponse
    {
        Gate::authorize('export', EmployeeCommission::class);

        $user = $request->user();
        $filters = $this->filters($request);
        $fileName = 'commissions-'.now()->format('Ymd-His').'.csv';

        return response()->streamDownload(function () use ($user, $filters): void {
            $handle = fopen('php://output', 'w');
            fputcsv($handle, ['Date', 'Employee', 'Branch', 'Sale', 'Type', 'Sale Amount', 'Rate %', 'Commission', 'Status', 'Period', 'Approved By', 'Paid At']);

            $this->baseQuery($user, $filters)
                ->with(['employee:id,employee_code', 'branch:id,name', 'sale:id,sale_no', 'approver:id,name'])
                ->orderBy('employee_commissions.created_at')
                ->orderBy('employee_commissions.id')
                ->chunk(1000, function (Collection $commissions) use ($handle): void {
                    foreach ($commissions as $commission) {
                        fputcsv($handle, [
                            $commission->created_at?->format('Y-m-d H:i'),
                            $commission->employee?->employee_code,
                            $commission->branch?->name,
                            $commission->sale?->sale_no,
                            $commission->commission_type,
                            $commission->sale_amount,
                            $commission->commission_rate,
                            $commission->commission_amount,
                            $commission->status,
                            trim(($commission->period_start?->format('Y-m-d') ?? '').' to '.($commission->period_end?->format('Y-m-d') ?? ''), ' to'),
                            $commission->approver?->name,
                            $commission->paid_at?->format('Y-m-d H:i'),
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
            'employee' => $request->query('employee'),
            'status' => $request->query('status'),
            'commission_type' => $request->query('commission_type'),
            'min_amount' => $request->query('min_amount'),
            'max_amount' => $request->query('max_amount'),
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
            'employee_id' => $filters['employee'] ?? null,
            'status' => null,
            'commission_type' => $filters['commission_type'] ?? null,
            'min_amount' => $filters['min_amount'] ?? null,
            'max_amount' => $filters['max_amount'] ?? null,
        ];
    }

    /** @param array<string, mixed> $filters @return Builder<EmployeeCommission> */
    private function baseQuery(User $user, array $filters): Builder
    {
        $search = $filters['search'] ?? '';

        return EmployeeCommission::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->whereHas('employee', fn ($q) => $q->where('employee_code', 'like', "%{$search}%")->orWhere('designation', 'like', "%{$search}%"));
            }))
            ->when($this->isDate($filters['from'] ?? null), fn ($query) => $query->whereDate('employee_commissions.created_at', '>=', $filters['from']))
            ->when($this->isDate($filters['to'] ?? null), fn ($query) => $query->whereDate('employee_commissions.created_at', '<=', $filters['to']))
            ->when(is_numeric($filters['branch'] ?? null), fn ($query) => $query->where('employee_commissions.branch_id', (int) $filters['branch']))
            ->when(is_numeric($filters['employee'] ?? null), fn ($query) => $query->where('employee_commissions.employee_id', (int) $filters['employee']))
            ->when(in_array($filters['status'] ?? null, EmployeeCommission::STATUSES, true), fn ($query) => $query->where('employee_commissions.status', $filters['status']))
            ->when(in_array($filters['commission_type'] ?? null, EmployeeCommission::TYPES, true), fn ($query) => $query->where('employee_commissions.commission_type', $filters['commission_type']))
            ->when(is_numeric($filters['min_amount'] ?? null), fn ($query) => $query->where('employee_commissions.commission_amount', '>=', $filters['min_amount']))
            ->when(is_numeric($filters['max_amount'] ?? null), fn ($query) => $query->where('employee_commissions.commission_amount', '<=', $filters['max_amount']));
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?EmployeeCommission $commission = null): array
    {
        $user = $request->user();

        return [
            'companies' => $user->company_id === null ? Company::query()->where('is_active', true)->orderBy('name')->get(['id', 'name']) : [],
            'companyName' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('name'),
            'companyCurrency' => $user->company_id === null ? null : Company::query()->whereKey($user->company_id)->value('currency'),
            'branchOptions' => $this->branchOptions($user),
            'employeeOptions' => $this->employeeOptions($user),
            'defaultRate' => $commission?->employee?->commission_rate,
        ];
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

    /** @return array<int, array{id: int, employee_code: string, designation: string|null, commission_rate: string|null}> */
    private function employeeOptions(User $user): array
    {
        return Employee::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->where('is_active', true)
            ->orderBy('employee_code')
            ->limit(500)
            ->get(['id', 'employee_code', 'designation', 'commission_rate'])
            ->map(fn (Employee $employee) => ['id' => $employee->id, 'employee_code' => $employee->employee_code, 'designation' => $employee->designation, 'commission_rate' => $employee->commission_rate !== null ? (string) $employee->commission_rate : null])
            ->all();
    }

    private function isDate(mixed $value): bool
    {
        return is_string($value) && preg_match('/^\d{4}-\d{2}-\d{2}$/', $value) === 1;
    }

    private function ensureScoped(Request $request, EmployeeCommission $commission): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $commission->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
