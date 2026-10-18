<?php

namespace App\Services;

use App\Models\Unit;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UnitService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Unit
    {
        return DB::transaction(function () use ($actor, $attributes): Unit {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $unit = new Unit;
            $unit->company_id = $companyId;
            $unit->fill($this->sanitized($attributes));
            $unit->save();

            AuditLogger::record($actor, 'Unit Created', 'unit', $unit->id, $companyId, $actor->branch_id, [], $unit->fresh()?->toArray() ?? []);

            return $unit->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Unit $unit, array $attributes): Unit
    {
        return DB::transaction(function () use ($actor, $unit, $attributes): Unit {
            $old = $unit->toArray();

            $unit->fill($this->sanitized($attributes, $unit));
            $unit->save();

            $changes = array_diff_assoc($unit->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Unit Updated', 'unit', $unit->id, $unit->company_id, $actor->branch_id, $old, $changes);

            return $unit->refresh();
        });
    }

    public function delete(User $actor, Unit $unit): void
    {
        DB::transaction(function () use ($actor, $unit): void {
            if ($unit->products()->exists() || $unit->purchaseProducts()->exists()) {
                throw ValidationException::withMessages([
                    'unit' => 'This unit cannot be deleted because it is being used by existing products.',
                ]);
            }

            if ($unit->outgoingConversions()->exists() || $unit->incomingConversions()->exists()) {
                throw ValidationException::withMessages([
                    'unit' => 'This unit cannot be deleted because it is used in one or more unit conversions. Delete the conversions first or deactivate the unit instead.',
                ]);
            }

            $old = $unit->toArray();
            $companyId = $unit->company_id;
            $unitId = $unit->id;

            $unit->delete();

            AuditLogger::record($actor, 'Unit Deleted', 'unit', $unitId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function updateStatus(User $actor, Unit $unit, bool $active): Unit
    {
        return DB::transaction(function () use ($actor, $unit, $active): Unit {
            $old = $unit->only('is_active');
            $unit->is_active = $active;
            $unit->save();

            AuditLogger::record($actor, 'Unit Status Changed', 'unit', $unit->id, $unit->company_id, $actor->branch_id, $old, $unit->only('is_active'));

            return $unit->refresh();
        });
    }

    private function resolveCompanyId(User $actor, mixed $requested): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        $companyId = (int) ($requested ?? 0);
        abort_unless($companyId > 0, 422, 'A company must be selected.');

        return $companyId;
    }

    /**
     * Strip server-owned fields that must never come from the browser.
     *
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function sanitized(array $attributes, ?Unit $existing = null): array
    {
        $data = array_intersect_key($attributes, [
            'name' => true,
            'short_code' => true,
            'base_type' => true,
            'decimal_places' => true,
        ]);

        if ($existing === null) {
            $data['base_type'] = $attributes['base_type'] ?? 'discrete';
            $data['decimal_places'] = (int) ($attributes['decimal_places'] ?? 0);
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
        } else {
            if (array_key_exists('decimal_places', $attributes)) {
                $data['decimal_places'] = (int) $attributes['decimal_places'];
            }
            if (array_key_exists('is_active', $attributes)) {
                $data['is_active'] = (bool) $attributes['is_active'];
            }
        }

        return $data;
    }
}
