<?php

namespace App\Services;

use App\Models\ReturnReason;
use App\Models\SalesReturn;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ReturnReasonService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): ReturnReason
    {
        return DB::transaction(function () use ($actor, $attributes): ReturnReason {
            $companyId = $actor->company_id;

            if ($companyId === null) {
                $companyId = (int) ($attributes['company_id'] ?? 0);
                abort_unless($companyId > 0, 422, 'A company must be selected.');
            }

            $reason = new ReturnReason;
            $reason->company_id = $companyId;
            $reason->fill([
                'name' => trim((string) ($attributes['name'] ?? '')),
                'category' => $attributes['category'] ?? null,
                'is_active' => (bool) ($attributes['is_active'] ?? true),
            ]);
            $reason->save();

            AuditLogger::record($actor, 'Return Reason Created', 'return_reason', $reason->id, $companyId, $actor->branch_id, [], $reason->toArray());

            return $reason->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, ReturnReason $reason, array $attributes): ReturnReason
    {
        return DB::transaction(function () use ($actor, $reason, $attributes): ReturnReason {
            $old = $reason->toArray();

            if (array_key_exists('name', $attributes)) {
                $reason->name = trim((string) $attributes['name']);
            }

            if (array_key_exists('category', $attributes)) {
                $reason->category = $attributes['category'];
            }

            $reason->save();

            AuditLogger::record($actor, 'Return Reason Updated', 'return_reason', $reason->id, $reason->company_id, $actor->branch_id, $old, $reason->toArray());

            return $reason->refresh();
        });
    }

    public function updateStatus(User $actor, ReturnReason $reason, bool $active): ReturnReason
    {
        return DB::transaction(function () use ($actor, $reason, $active): ReturnReason {
            $old = $reason->only('is_active');
            $reason->is_active = $active;
            $reason->save();

            AuditLogger::record($actor, 'Return Reason Status Changed', 'return_reason', $reason->id, $reason->company_id, $actor->branch_id, $old, $reason->only('is_active'));

            return $reason->refresh();
        });
    }

    /**
     * Delete a reason outright only when nothing references it — sales
     * returns are soft-deleted, so usages include trashed rows. Prefer
     * deactivating a reason that was ever used.
     */
    public function delete(User $actor, ReturnReason $reason): void
    {
        DB::transaction(function () use ($actor, $reason): void {
            $usages = SalesReturn::withTrashed()
                ->where('return_reason_id', $reason->id)
                ->count();

            if ($usages > 0) {
                throw ValidationException::withMessages([
                    'reason' => "This reason is used by {$usages} return(s) and cannot be deleted. Deactivate it instead.",
                ]);
            }

            $old = $reason->toArray();
            $companyId = $reason->company_id;
            $reasonId = $reason->id;

            $reason->delete();

            AuditLogger::record($actor, 'Return Reason Deleted', 'return_reason', $reasonId, $companyId, $actor->branch_id, $old, []);
        });
    }
}
