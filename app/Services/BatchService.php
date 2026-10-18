<?php

namespace App\Services;

use App\Models\Batch;
use App\Models\Supplier;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BatchService
{
    public const QC_STATUSES = ['pending', 'passed', 'failed'];

    public const MANUAL_STATUSES = ['active', 'expired', 'written_off'];

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Batch $batch, array $attributes): Batch
    {
        return DB::transaction(function () use ($actor, $batch, $attributes): Batch {
            if (($attributes['supplier_id'] ?? null) !== null) {
                $supplier = Supplier::query()
                    ->where('company_id', $batch->company_id)
                    ->whereKey((int) $attributes['supplier_id'])
                    ->first();

                abort_unless($supplier !== null, 422, 'The selected supplier is not available for this company.');
            }

            $manufacturing = $attributes['manufacturing_date'] ?? $batch->manufacturing_date?->toDateString();
            $expiry = $attributes['expiry_date'] ?? $batch->expiry_date?->toDateString();

            if ($manufacturing !== null && $expiry !== null && $expiry < $manufacturing) {
                throw ValidationException::withMessages(['expiry_date' => 'Expiry date must be after the manufacturing date.']);
            }

            $batch->fill([
                'supplier_id' => array_key_exists('supplier_id', $attributes) ? $attributes['supplier_id'] : $batch->supplier_id,
                'manufacturing_date' => $attributes['manufacturing_date'] ?? $batch->manufacturing_date,
                'expiry_date' => $attributes['expiry_date'] ?? $batch->expiry_date,
                'best_before_date' => $attributes['best_before_date'] ?? $batch->best_before_date,
                'storage_location' => array_key_exists('storage_location', $attributes) ? $attributes['storage_location'] : $batch->storage_location,
            ]);
            $old = $batch->getOriginal();
            $batch->save();

            AuditLogger::record($actor, 'Batch Updated', 'batch', $batch->id, $batch->company_id, $actor->branch_id, $old, $batch->fresh()?->toArray() ?? []);

            return $batch->refresh();
        });
    }

    public function updateQc(User $actor, Batch $batch, string $qcStatus): Batch
    {
        return DB::transaction(function () use ($actor, $batch, $qcStatus): Batch {
            abort_unless(in_array($qcStatus, self::QC_STATUSES, true), 422, 'Invalid QC status.');

            $old = $batch->only('qc_status');
            $batch->qc_status = $qcStatus;
            $batch->qc_checked_by = $actor->id;
            $batch->qc_checked_at = now();
            $batch->save();

            AuditLogger::record($actor, 'Batch QC Updated', 'batch', $batch->id, $batch->company_id, $actor->branch_id, $old, $batch->only('qc_status'));

            return $batch->refresh();
        });
    }

    public function updateStatus(User $actor, Batch $batch, string $status): Batch
    {
        return DB::transaction(function () use ($actor, $batch, $status): Batch {
            abort_unless(in_array($status, self::MANUAL_STATUSES, true), 422, 'Invalid batch status.');

            if ($batch->status === 'written_off' && $status !== 'written_off') {
                throw ValidationException::withMessages(['status' => 'Written-off batches are terminal and cannot be reopened. Adjust stock instead.']);
            }

            if ($batch->status === 'exhausted' && $status === 'active' && bccomp((string) ($batch->remaining_qty ?? 0), '0', 3) !== 1) {
                throw ValidationException::withMessages(['status' => 'Exhausted batches with no remaining quantity cannot be reactivated.']);
            }

            if ($status === 'active' && bccomp((string) ($batch->remaining_qty ?? 0), '0', 3) !== 1) {
                throw ValidationException::withMessages(['status' => 'Only batches with remaining quantity can be marked active.']);
            }

            $old = $batch->only('status');
            $batch->status = $status;
            $batch->save();

            AuditLogger::record($actor, 'Batch Status Changed', 'batch', $batch->id, $batch->company_id, $actor->branch_id, $old, $batch->only('status'));

            return $batch->refresh();
        });
    }
}
