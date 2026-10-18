<?php

namespace App\Services;

use App\Models\EmployeeCommission;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Facades\DB;

class EmployeeCommissionReportService
{
    /**
     * Payroll summary cards plus grouped breakdowns, all server-aggregated.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function summary(User $actor, array $filters = []): array
    {
        $base = $this->baseQuery($actor, $filters);

        $cards = [
            'pending' => (string) (clone $base)->where('employee_commissions.status', EmployeeCommission::STATUS_PENDING)->sum('employee_commissions.commission_amount'),
            'approved' => (string) (clone $base)->where('employee_commissions.status', EmployeeCommission::STATUS_APPROVED)->sum('employee_commissions.commission_amount'),
            'paid' => (string) (clone $base)->where('employee_commissions.status', EmployeeCommission::STATUS_PAID)->sum('employee_commissions.commission_amount'),
            'pending_count' => (clone $base)->where('employee_commissions.status', EmployeeCommission::STATUS_PENDING)->count(),
            'approved_count' => (clone $base)->where('employee_commissions.status', EmployeeCommission::STATUS_APPROVED)->count(),
            'paid_count' => (clone $base)->where('employee_commissions.status', EmployeeCommission::STATUS_PAID)->count(),
        ];

        return [
            'cards' => $cards,
            'by_employee' => $this->grouped(clone $base, 'employee_commissions.employee_id', 'employees.employee_code'),
            'by_branch' => $this->grouped(clone $base, 'employee_commissions.branch_id', 'branches.name'),
            'by_status' => $this->grouped(clone $base, 'employee_commissions.status', 'employee_commissions.status'),
            'by_type' => $this->grouped(clone $base, 'employee_commissions.commission_type', 'employee_commissions.commission_type'),
        ];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return Builder<EmployeeCommission>
     */
    public function baseQuery(User $actor, array $filters = [])
    {
        $query = EmployeeCommission::query()
            ->leftJoin('employees', 'employees.id', '=', 'employee_commissions.employee_id')
            ->leftJoin('branches', 'branches.id', '=', 'employee_commissions.branch_id');

        if ($actor->company_id !== null) {
            $query->where('employee_commissions.company_id', $actor->company_id);
        } elseif (is_numeric($filters['company_id'] ?? null)) {
            $query->where('employee_commissions.company_id', (int) $filters['company_id']);
        }

        if (is_numeric($filters['branch_id'] ?? null)) {
            $query->where('employee_commissions.branch_id', (int) $filters['branch_id']);
        }

        if (is_numeric($filters['employee_id'] ?? null)) {
            $query->where('employee_commissions.employee_id', (int) $filters['employee_id']);
        }

        if (in_array($filters['status'] ?? null, EmployeeCommission::STATUSES, true)) {
            $query->where('employee_commissions.status', $filters['status']);
        }

        if (in_array($filters['commission_type'] ?? null, EmployeeCommission::TYPES, true)) {
            $query->where('employee_commissions.commission_type', $filters['commission_type']);
        }

        if (($filters['from'] ?? '') !== '') {
            $query->whereDate('employee_commissions.created_at', '>=', $filters['from']);
        }

        if (($filters['to'] ?? '') !== '') {
            $query->whereDate('employee_commissions.created_at', '<=', $filters['to']);
        }

        if (is_numeric($filters['min_amount'] ?? null)) {
            $query->where('employee_commissions.commission_amount', '>=', $filters['min_amount']);
        }

        if (is_numeric($filters['max_amount'] ?? null)) {
            $query->where('employee_commissions.commission_amount', '<=', $filters['max_amount']);
        }

        if (($filters['search'] ?? '') !== '') {
            $search = trim((string) $filters['search']);
            $query->where(function ($query) use ($search): void {
                $query->where('employees.employee_code', 'like', "%{$search}%")
                    ->orWhere('employees.designation', 'like', "%{$search}%");
            });
        }

        return $query;
    }

    /** @return array<int, array{key: string|null, label: string|null, total: string, count: int}> */
    private function grouped(mixed $query, string $key, string $label): array
    {
        return $query
            ->select([$key.' as group_key', DB::raw("MAX($label) as label"), DB::raw('COALESCE(SUM(employee_commissions.commission_amount),0) as total'), DB::raw('COUNT(employee_commissions.id) as line_count')])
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
