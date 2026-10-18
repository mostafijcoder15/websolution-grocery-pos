<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CashRegisterService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): CashRegister
    {
        return DB::transaction(function () use ($actor, $attributes): CashRegister {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $register = new CashRegister;
            $register->company_id = $companyId;
            $register->branch_id = $this->resolveBranchId($companyId, $attributes['branch_id'] ?? $actor->branch_id);
            $register->name = (string) ($attributes['name'] ?? '');
            $register->code = (string) ($attributes['code'] ?? '');
            $register->location = $attributes['location'] ?? null;
            $register->assigned_user_id = $this->resolveUserId($companyId, $attributes['assigned_user_id'] ?? null);
            $register->is_active = (bool) ($attributes['is_active'] ?? true);
            $register->save();

            AuditLogger::record($actor, 'Cash Register Created', 'cash_register', $register->id, $companyId, $register->branch_id, [], $register->fresh()?->toArray() ?? []);

            return $register->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, CashRegister $register, array $attributes): CashRegister
    {
        return DB::transaction(function () use ($actor, $register, $attributes): CashRegister {
            $old = $register->toArray();

            $register->branch_id = $this->resolveBranchId($register->company_id, $attributes['branch_id'] ?? $register->branch_id, $register->branch_id);
            $register->name = (string) ($attributes['name'] ?? $register->name);
            $register->code = (string) ($attributes['code'] ?? $register->code);
            $register->location = array_key_exists('location', $attributes) ? $attributes['location'] : $register->location;
            $register->assigned_user_id = $this->resolveUserId($register->company_id, $attributes['assigned_user_id'] ?? $register->assigned_user_id);

            if (array_key_exists('is_active', $attributes)) {
                $register->is_active = (bool) $attributes['is_active'];
            }

            $register->save();

            $changes = array_diff_assoc($register->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Cash Register Updated', 'cash_register', $register->id, $register->company_id, $actor->branch_id, $old, $changes);

            return $register->refresh();
        });
    }

    public function updateStatus(User $actor, CashRegister $register, bool $active): CashRegister
    {
        return DB::transaction(function () use ($actor, $register, $active): CashRegister {
            if (! $active && $register->sessions()->where('status', 'open')->exists()) {
                throw ValidationException::withMessages([
                    'register' => 'This register cannot be deactivated while a session is open. Close the session first.',
                ]);
            }

            $old = $register->only('is_active');
            $register->is_active = $active;
            $register->save();

            AuditLogger::record($actor, $active ? 'Cash Register Activated' : 'Cash Register Deactivated', 'cash_register', $register->id, $register->company_id, $actor->branch_id, $old, $register->only('is_active'));

            return $register->refresh();
        });
    }

    public function delete(User $actor, CashRegister $register): void
    {
        DB::transaction(function () use ($actor, $register): void {
            if ($register->sessions()->exists()) {
                throw ValidationException::withMessages([
                    'register' => 'This register cannot be deleted because sessions were recorded on it. Deactivate it instead to preserve history.',
                ]);
            }

            $old = $register->toArray();
            $registerId = $register->id;
            $companyId = $register->company_id;

            $register->delete();

            AuditLogger::record($actor, 'Cash Register Deleted', 'cash_register', $registerId, $companyId, $actor->branch_id, $old, []);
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

    private function resolveUserId(int $companyId, mixed $userId): ?int
    {
        if ($userId === null || $userId === '') {
            return null;
        }

        $user = User::query()->whereKey((int) $userId)->first();

        if ($user === null || $user->company_id !== $companyId) {
            throw ValidationException::withMessages([
                'assigned_user_id' => 'The assigned cashier does not belong to this company.',
            ]);
        }

        return $user->id;
    }
}
