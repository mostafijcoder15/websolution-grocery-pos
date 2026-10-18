<?php

namespace App\Services;

use App\Models\Expense;
use App\Models\User;
use App\Support\ReportScope;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;

class ExpenseReportService
{
    /**
     * Dashboard summary cards plus grouped breakdowns.
     *
     * Only approved expenses count as expenditure. Pending, draft and
     * rejected figures are reported separately and never mixed in.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(User $actor, array $filters = []): array
    {
        $base = $this->baseQuery($actor, $filters);
        $today = Carbon::today();
        $monthStart = Carbon::now()->startOfMonth()->toDateString();

        $cards = [
            'today' => (string) (clone $base)->where('expenses.status', Expense::STATUS_APPROVED)->whereDate('expenses.expense_date', $today)->sum('expenses.amount'),
            'month' => (string) (clone $base)->where('expenses.status', Expense::STATUS_APPROVED)->whereDate('expenses.expense_date', '>=', $monthStart)->sum('expenses.amount'),
            'pending' => (string) (clone $base)->where('expenses.status', Expense::STATUS_PENDING)->sum('expenses.amount'),
            'approved_month' => (string) (clone $base)->where('expenses.status', Expense::STATUS_APPROVED)->whereDate('expenses.expense_date', '>=', $monthStart)->sum('expenses.amount'),
            'rejected_month' => (string) (clone $base)->where('expenses.status', Expense::STATUS_REJECTED)->whereDate('expenses.expense_date', '>=', $monthStart)->sum('expenses.amount'),
            'count' => (clone $base)->where('expenses.status', Expense::STATUS_APPROVED)->count(),
            'pending_count' => (clone $base)->where('expenses.status', Expense::STATUS_PENDING)->count(),
        ];

        return [
            'cards' => $cards,
            'by_category' => $this->grouped(clone $base, 'expenses.category_id', 'expense_categories.name'),
            'by_branch' => $this->grouped(clone $base, 'expenses.branch_id', 'branches.name'),
            'by_payment_method' => $this->grouped(clone $base, 'expenses.payment_method', 'expenses.payment_method'),
            'by_creator' => $this->grouped(clone $base, 'expenses.created_by', 'users.name'),
            'by_type' => $this->grouped(clone $base, 'expense_categories.type', 'expense_categories.type'),
            'by_status' => $this->grouped(clone $base, 'expenses.status', 'expenses.status'),
        ];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<Expense>
     */
    public function baseQuery(User $actor, array $filters = [])
    {
        $query = Expense::query()
            ->leftJoin('expense_categories', 'expense_categories.id', '=', 'expenses.category_id')
            ->leftJoin('branches', 'branches.id', '=', 'expenses.branch_id')
            ->leftJoin('users', 'users.id', '=', 'expenses.created_by');

        if (ReportScope::companyId($actor) !== null) {
            $query->where('expenses.company_id', ReportScope::companyId($actor));
        } elseif (is_numeric($filters['company_id'] ?? null)) {
            $query->where('expenses.company_id', (int) $filters['company_id']);
        }

        // Branch isolation was missing entirely here: a branch-scoped user
        // saw the whole company's expenses. ReportScope forces them onto
        // their own branch and rejects a foreign branch id.
        $branchId = ReportScope::branchId($actor, $filters['branch_id'] ?? null);

        if ($branchId !== null) {
            $query->where('expenses.branch_id', $branchId);
        }

        if (is_numeric($filters['category_id'] ?? null)) {
            $query->where('expenses.category_id', (int) $filters['category_id']);
        }

        if (in_array($filters['payment_method'] ?? null, Expense::PAYMENT_METHODS, true)) {
            $query->where('expenses.payment_method', $filters['payment_method']);
        }

        if (in_array($filters['status'] ?? null, Expense::STATUSES, true)) {
            $query->where('expenses.status', $filters['status']);
        }

        if (is_numeric($filters['created_by'] ?? null)) {
            $query->where('expenses.created_by', (int) $filters['created_by']);
        }

        if (($filters['from'] ?? '') !== '') {
            $query->whereDate('expenses.expense_date', '>=', $filters['from']);
        }

        if (($filters['to'] ?? '') !== '') {
            $query->whereDate('expenses.expense_date', '<=', $filters['to']);
        }

        if (is_numeric($filters['min_amount'] ?? null)) {
            $query->where('expenses.amount', '>=', $filters['min_amount']);
        }

        if (is_numeric($filters['max_amount'] ?? null)) {
            $query->where('expenses.amount', '<=', $filters['max_amount']);
        }

        if (isset($filters['recurring']) && in_array($filters['recurring'], [true, false, 0, 1, '0', '1'], true)) {
            $query->where('expenses.recurring', (bool) $filters['recurring']);
        }

        if (($filters['search'] ?? '') !== '') {
            $search = trim((string) $filters['search']);
            $query->where(function ($query) use ($search): void {
                $query->where('expenses.reference', 'like', "%{$search}%")
                    ->orWhere('expenses.note', 'like', "%{$search}%");
            });
        }

        return $query;
    }

    /** @return array<int, array{key: string|null, label: string|null, total: string, count: int}> */
    private function grouped(mixed $query, string $key, string $label): array
    {
        return $query
            ->select([$key.' as group_key', DB::raw("MAX($label) as label"), DB::raw('COALESCE(SUM(expenses.amount),0) as total'), DB::raw('COUNT(expenses.id) as line_count')])
            ->groupBy(DB::raw($key))
            ->orderByDesc('total')
            ->limit(50)
            ->get()
            ->map(fn ($row): array => [
                'key' => $row->group_key !== null ? (string) $row->group_key : null,
                'label' => $row->label !== null ? (string) $row->label : null,
                'total' => (string) $row->total,
                'count' => (int) ($row->line_count ?? 0),
            ])
            ->all();
    }
}
