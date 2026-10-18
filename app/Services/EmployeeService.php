<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Employee;
use App\Models\EmployeeCommission;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class EmployeeService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Employee
    {
        return DB::transaction(function () use ($actor, $attributes): Employee {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $employee = new Employee;
            $employee->company_id = $companyId;
            $employee->branch_id = $this->resolveBranchId($companyId, $attributes['branch_id'] ?? $actor->branch_id);
            $employee->user_id = $this->resolveUserId($companyId, $attributes['user_id'] ?? null);
            $employee->employee_code = (string) ($attributes['employee_code'] ?? '');
            $employee->designation = $attributes['designation'] ?? null;
            $employee->department = $attributes['department'] ?? null;
            $employee->hire_date = $attributes['hire_date'] ?? null;
            $employee->commission_rate = array_key_exists('commission_rate', $attributes) && $attributes['commission_rate'] !== null
                ? (string) $attributes['commission_rate']
                : '0';
            $employee->is_active = (bool) ($attributes['is_active'] ?? true);
            $employee->save();

            AuditLogger::record($actor, 'Employee Created', 'employee', $employee->id, $companyId, $employee->branch_id, [], $employee->fresh()?->toArray() ?? []);

            return $employee->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Employee $employee, array $attributes): Employee
    {
        return DB::transaction(function () use ($actor, $employee, $attributes): Employee {
            $old = $employee->toArray();

            $employee->branch_id = $this->resolveBranchId($employee->company_id, $attributes['branch_id'] ?? $employee->branch_id, $employee->branch_id);
            $employee->user_id = $this->resolveUserId($employee->company_id, $attributes['user_id'] ?? $employee->user_id, $employee->id);
            $employee->employee_code = (string) ($attributes['employee_code'] ?? $employee->employee_code);
            $employee->designation = array_key_exists('designation', $attributes) ? $attributes['designation'] : $employee->designation;
            $employee->department = array_key_exists('department', $attributes) ? $attributes['department'] : $employee->department;
            $employee->hire_date = array_key_exists('hire_date', $attributes) ? $attributes['hire_date'] : $employee->hire_date;

            if (array_key_exists('commission_rate', $attributes) && $attributes['commission_rate'] !== null) {
                $employee->commission_rate = (string) $attributes['commission_rate'];
            }

            if (array_key_exists('is_active', $attributes)) {
                $employee->is_active = (bool) $attributes['is_active'];
            }

            $employee->save();

            $changes = array_diff_assoc($employee->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Employee Updated', 'employee', $employee->id, $employee->company_id, $actor->branch_id, $old, $changes);

            return $employee->refresh();
        });
    }

    public function updateStatus(User $actor, Employee $employee, bool $active): Employee
    {
        return DB::transaction(function () use ($actor, $employee, $active): Employee {
            $old = $employee->only('is_active');
            $employee->is_active = $active;
            $employee->save();

            AuditLogger::record($actor, $active ? 'Employee Activated' : 'Employee Deactivated', 'employee', $employee->id, $employee->company_id, $actor->branch_id, $old, $employee->only('is_active'));

            return $employee->refresh();
        });
    }

    public function delete(User $actor, Employee $employee): void
    {
        DB::transaction(function () use ($actor, $employee): void {
            $hasUnpaid = $employee->commissions()
                ->whereIn('status', [EmployeeCommission::STATUS_PENDING, EmployeeCommission::STATUS_APPROVED])
                ->exists();

            if ($hasUnpaid) {
                throw ValidationException::withMessages([
                    'employee' => 'This employee cannot be deleted while unpaid commissions exist. Pay or remove them first.',
                ]);
            }

            $old = $employee->toArray();
            $employeeId = $employee->id;
            $companyId = $employee->company_id;

            $employee->delete();

            AuditLogger::record($actor, 'Employee Deleted', 'employee', $employeeId, $companyId, $actor->branch_id, $old, []);
        });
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

    private function resolveUserId(int $companyId, mixed $userId, ?int $ignoreEmployeeId = null): ?int
    {
        if ($userId === null || $userId === '') {
            return null;
        }

        $user = User::query()->whereKey((int) $userId)->first();

        if ($user === null || $user->company_id !== $companyId) {
            throw ValidationException::withMessages([
                'user_id' => 'The selected user does not belong to this company.',
            ]);
        }

        $taken = Employee::query()
            ->where('company_id', $companyId)
            ->where('user_id', $user->id)
            ->when($ignoreEmployeeId !== null, fn ($query) => $query->where('id', '<>', $ignoreEmployeeId))
            ->exists();

        if ($taken) {
            throw ValidationException::withMessages([
                'user_id' => 'This user is already linked to another employee.',
            ]);
        }

        return $user->id;
    }
}
