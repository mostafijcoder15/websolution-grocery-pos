<?php

namespace App\Support;

use App\Models\AuditLog;
use App\Models\Branch;
use App\Models\User;
use Illuminate\Support\Facades\Request;
use Throwable;

final class AuditLogger
{
    /**
     * Record a user lifecycle event in the existing audit_logs table.
     *
     * Best-effort: audit_logs requires non-null company/branch references,
     * so events that cannot be scoped to a tenant (e.g. platform users
     * without any company branch) are skipped instead of failing the
     * business operation.
     *
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $new
     */
    public static function userEvent(User $actor, string $action, User $target, array $old = [], array $new = []): void
    {
        self::record(
            $actor,
            $action,
            'user',
            $target->id,
            $target->company_id ?? $actor->company_id,
            $target->branch_id ?? $actor->branch_id,
            $old,
            $new,
        );
    }

    /**
     * Generic audit record for any entity type (roles, etc.).
     *
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $new
     */
    public static function record(User $actor, string $action, string $entityType, ?int $entityId, ?int $companyId, ?int $branchId = null, array $old = [], array $new = []): void
    {
        try {
            if ($companyId === null) {
                return;
            }

            if ($branchId === null) {
                $branchId = Branch::query()->where('company_id', $companyId)->orderByDesc('is_main')->orderBy('id')->value('id');
            }

            if ($branchId === null) {
                return;
            }

            AuditLog::query()->create([
                'company_id' => $companyId,
                'branch_id' => $branchId,
                'user_id' => $actor->id,
                'action' => $action,
                'entity_type' => $entityType,
                'entity_id' => $entityId,
                'old_data' => $old === [] ? null : $old,
                'new_data' => $new === [] ? null : $new,
                'ip_address' => Request::ip(),
                'user_agent' => (string) Request::userAgent(),
            ]);
        } catch (Throwable) {
            // Audit logging must never break business operations.
        }
    }
}
