<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Employee;
use App\Models\EmployeeCommission;
use App\Models\Sale;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class EmployeeCommissionService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): EmployeeCommission
    {
        return DB::transaction(function () use ($actor, $attributes): EmployeeCommission {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);
            $branchId = $this->resolveBranchId($companyId, $attributes['branch_id'] ?? $actor->branch_id);
            $employee = $this->resolveEmployee($companyId, $attributes['employee_id'] ?? null, true);
            $saleId = $this->resolveSaleId($companyId, $branchId, $attributes['sale_id'] ?? null);
            $amounts = $this->resolveAmounts($attributes);

            $commission = new EmployeeCommission;
            $commission->company_id = $companyId;
            $commission->branch_id = $branchId;
            $commission->employee_id = $employee->id;
            $commission->sale_id = $saleId;
            $commission->commission_type = $amounts['type'];
            $commission->sale_amount = $amounts['sale_amount'];
            $commission->commission_rate = $amounts['rate'];
            $commission->commission_amount = $amounts['amount'];
            $commission->status = EmployeeCommission::STATUS_PENDING;
            $commission->period_start = $attributes['period_start'] ?? null;
            $commission->period_end = $attributes['period_end'] ?? null;
            $commission->save();

            AuditLogger::record($actor, 'Commission Created', 'employee_commission', $commission->id, $companyId, $branchId, [], $commission->fresh()?->toArray() ?? []);

            return $commission->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, EmployeeCommission $commission, array $attributes): EmployeeCommission
    {
        return DB::transaction(function () use ($actor, $commission, $attributes): EmployeeCommission {
            $this->ensureEditable($commission);

            $old = $commission->toArray();

            $branchId = $this->resolveBranchId($commission->company_id, $attributes['branch_id'] ?? $commission->branch_id, $commission->branch_id);
            $employeeChanged = array_key_exists('employee_id', $attributes) && (int) $attributes['employee_id'] !== (int) $commission->employee_id;
            $employee = $this->resolveEmployee($commission->company_id, $attributes['employee_id'] ?? $commission->employee_id, $employeeChanged);
            $saleId = $this->resolveSaleId($commission->company_id, $branchId, $attributes['sale_id'] ?? $commission->sale_id);
            $amounts = $this->resolveAmounts($attributes, $commission);

            $commission->branch_id = $branchId;
            $commission->employee_id = $employee->id;
            $commission->sale_id = $saleId;
            $commission->commission_type = $amounts['type'];
            $commission->sale_amount = $amounts['sale_amount'];
            $commission->commission_rate = $amounts['rate'];
            $commission->commission_amount = $amounts['amount'];
            $commission->period_start = array_key_exists('period_start', $attributes) ? $attributes['period_start'] : $commission->period_start;
            $commission->period_end = array_key_exists('period_end', $attributes) ? $attributes['period_end'] : $commission->period_end;
            $commission->save();

            $changes = array_diff_assoc($commission->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Commission Updated', 'employee_commission', $commission->id, $commission->company_id, $actor->branch_id, $old, $changes);

            return $commission->refresh();
        });
    }

    public function approve(User $actor, EmployeeCommission $commission): EmployeeCommission
    {
        return DB::transaction(function () use ($actor, $commission): EmployeeCommission {
            /** @var EmployeeCommission $locked */
            $locked = EmployeeCommission::query()->whereKey($commission->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== EmployeeCommission::STATUS_PENDING) {
                throw ValidationException::withMessages([
                    'status' => 'Only pending commissions can be approved.',
                ]);
            }

            $this->ensureNotSelfReview($actor, $locked);

            $old = ['status' => $locked->status, 'approved_by' => $locked->approved_by];
            $locked->status = EmployeeCommission::STATUS_APPROVED;
            $locked->approved_by = $actor->id;
            $locked->save();

            AuditLogger::record($actor, 'Commission Approved', 'employee_commission', $locked->id, $locked->company_id, $actor->branch_id, $old, ['status' => $locked->status, 'approved_by' => $locked->approved_by]);

            return $locked->refresh();
        });
    }

    public function pay(User $actor, EmployeeCommission $commission): EmployeeCommission
    {
        return DB::transaction(function () use ($actor, $commission): EmployeeCommission {
            /** @var EmployeeCommission $locked */
            $locked = EmployeeCommission::query()->whereKey($commission->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== EmployeeCommission::STATUS_APPROVED) {
                throw ValidationException::withMessages([
                    'status' => 'Only approved commissions can be marked as paid.',
                ]);
            }

            $old = ['status' => $locked->status, 'paid_at' => $locked->paid_at?->toDateTimeString()];
            $locked->status = EmployeeCommission::STATUS_PAID;
            $locked->paid_at = now();
            $locked->save();

            AuditLogger::record($actor, 'Commission Paid', 'employee_commission', $locked->id, $locked->company_id, $actor->branch_id, $old, ['status' => $locked->status, 'paid_at' => $locked->paid_at?->toDateTimeString()]);

            return $locked->refresh();
        });
    }

    public function delete(User $actor, EmployeeCommission $commission): void
    {
        DB::transaction(function () use ($actor, $commission): void {
            if ($commission->status !== EmployeeCommission::STATUS_PENDING) {
                throw ValidationException::withMessages([
                    'commission' => 'Only pending commissions can be deleted. Approved and paid entries are locked for payroll history.',
                ]);
            }

            $old = $commission->toArray();
            $commissionId = $commission->id;
            $companyId = $commission->company_id;

            $commission->delete();

            AuditLogger::record($actor, 'Commission Deleted', 'employee_commission', $commissionId, $companyId, $actor->branch_id, $old, []);
        });
    }

    private function ensureEditable(EmployeeCommission $commission): void
    {
        if (! $commission->isEditable()) {
            throw ValidationException::withMessages([
                'commission' => 'Only pending commissions can be edited. Approved and paid entries are locked for payroll history.',
            ]);
        }
    }

    private function ensureNotSelfReview(User $actor, EmployeeCommission $commission): void
    {
        // employee_commissions has no created_by column, so self-review is
        // detected through the linked employee's user account when one exists.
        $employeeUserId = $commission->employee?->user_id;

        if (! $actor->isPlatform() && $employeeUserId !== null && (int) $employeeUserId === (int) $actor->id) {
            throw ValidationException::withMessages([
                'commission' => 'You cannot approve your own commission.',
            ]);
        }
    }

    /**
     * Server-side amount resolution. Percentage amounts are always computed
     * from the sale amount and rate — client-supplied totals are ignored.
     *
     * @param  array<string, mixed>  $attributes
     * @return array{type: string, sale_amount: string, rate: string, amount: string}
     */
    private function resolveAmounts(array $attributes, ?EmployeeCommission $existing = null): array
    {
        $type = (string) ($attributes['commission_type'] ?? $existing?->commission_type ?? EmployeeCommission::TYPE_PERCENTAGE);

        if ($type === EmployeeCommission::TYPE_FIXED) {
            $amount = $attributes['commission_amount'] ?? $existing?->commission_amount;

            if (! is_numeric($amount) || (float) $amount <= 0) {
                throw ValidationException::withMessages([
                    'commission_amount' => 'A fixed commission requires an amount greater than zero.',
                ]);
            }

            return [
                'type' => $type,
                'sale_amount' => (string) ($attributes['sale_amount'] ?? $existing?->sale_amount ?? 0),
                'rate' => '0',
                'amount' => number_format((float) $amount, 2, '.', ''),
            ];
        }

        $saleAmount = $attributes['sale_amount'] ?? $existing?->sale_amount;
        $rate = $attributes['commission_rate'] ?? $existing?->commission_rate;

        if (! is_numeric($saleAmount) || (float) $saleAmount <= 0) {
            throw ValidationException::withMessages([
                'sale_amount' => 'A percentage commission requires a sale amount greater than zero.',
            ]);
        }

        if (! is_numeric($rate) || (float) $rate <= 0 || (float) $rate > 100) {
            throw ValidationException::withMessages([
                'commission_rate' => 'The commission rate must be between 0 and 100%.',
            ]);
        }

        $amount = bcmul((string) $saleAmount, bcdiv((string) $rate, '100', 6), 2);

        return [
            'type' => $type,
            'sale_amount' => number_format((float) $saleAmount, 2, '.', ''),
            'rate' => number_format((float) $rate, 2, '.', ''),
            'amount' => $amount,
        ];
    }

    private function resolveCompanyId(User $actor, mixed $companyId): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        if (is_numeric($companyId) && (int) $companyId > 0) {
            return (int) $companyId;
        }

        throw ValidationException::withMessages([
            'company_id' => 'A company must be selected.',
        ]);
    }

    private function resolveBranchId(int $companyId, mixed $branchId, ?int $keepId = null): int
    {
        if ($branchId === null || $branchId === '') {
            throw ValidationException::withMessages([
                'branch_id' => 'A branch must be selected.',
            ]);
        }

        $branch = Branch::query()->whereKey((int) $branchId)->first();

        if ($branch === null || $branch->company_id !== $companyId) {
            throw ValidationException::withMessages([
                'branch_id' => 'The selected branch does not belong to this company.',
            ]);
        }

        if (! $branch->is_active && $branch->id !== $keepId) {
            throw ValidationException::withMessages([
                'branch_id' => 'The selected branch is inactive.',
            ]);
        }

        return $branch->id;
    }

    private function resolveEmployee(int $companyId, mixed $employeeId, bool $requireActive = false): Employee
    {
        $employee = Employee::query()->whereKey((int) $employeeId)->first();

        if ($employee === null || $employee->company_id !== $companyId) {
            throw ValidationException::withMessages([
                'employee_id' => 'The selected employee does not belong to this company.',
            ]);
        }

        if ($requireActive && ! $employee->is_active) {
            throw ValidationException::withMessages([
                'employee_id' => 'The selected employee is inactive.',
            ]);
        }

        return $employee;
    }

    private function resolveSaleId(int $companyId, int $branchId, mixed $saleId): ?int
    {
        if ($saleId === null || $saleId === '') {
            return null;
        }

        $sale = Sale::query()->whereKey((int) $saleId)->first();

        if ($sale === null || $sale->company_id !== $companyId || $sale->branch_id !== $branchId) {
            throw ValidationException::withMessages([
                'sale_id' => 'The selected sale does not belong to this company and branch.',
            ]);
        }

        return $sale->id;
    }
}
