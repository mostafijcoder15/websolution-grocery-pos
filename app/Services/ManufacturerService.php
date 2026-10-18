<?php

namespace App\Services;

use App\Models\Manufacturer;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ManufacturerService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Manufacturer
    {
        return DB::transaction(function () use ($actor, $attributes): Manufacturer {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $manufacturer = new Manufacturer;
            $manufacturer->company_id = $companyId;
            $manufacturer->fill($this->sanitized($attributes));
            $manufacturer->save();

            AuditLogger::record($actor, 'Manufacturer Created', 'manufacturer', $manufacturer->id, $companyId, $actor->branch_id, [], $manufacturer->fresh()?->toArray() ?? []);

            return $manufacturer->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Manufacturer $manufacturer, array $attributes): Manufacturer
    {
        return DB::transaction(function () use ($actor, $manufacturer, $attributes): Manufacturer {
            $old = $manufacturer->toArray();

            $manufacturer->fill($this->sanitized($attributes, $manufacturer));
            $manufacturer->save();

            $changes = array_diff_assoc($manufacturer->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Manufacturer Updated', 'manufacturer', $manufacturer->id, $manufacturer->company_id, $actor->branch_id, $old, $changes);

            return $manufacturer->refresh();
        });
    }

    public function delete(User $actor, Manufacturer $manufacturer): void
    {
        DB::transaction(function () use ($actor, $manufacturer): void {
            if ($manufacturer->products()->exists()) {
                throw ValidationException::withMessages([
                    'manufacturer' => 'This manufacturer cannot be deleted because it is associated with existing business records.',
                ]);
            }

            $old = $manufacturer->toArray();
            $companyId = $manufacturer->company_id;
            $manufacturerId = $manufacturer->id;

            $manufacturer->delete();

            AuditLogger::record($actor, 'Manufacturer Deleted', 'manufacturer', $manufacturerId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function updateStatus(User $actor, Manufacturer $manufacturer, bool $active): Manufacturer
    {
        return DB::transaction(function () use ($actor, $manufacturer, $active): Manufacturer {
            $old = $manufacturer->only('is_active');
            $manufacturer->is_active = $active;
            $manufacturer->save();

            AuditLogger::record($actor, 'Manufacturer Status Changed', 'manufacturer', $manufacturer->id, $manufacturer->company_id, $actor->branch_id, $old, $manufacturer->only('is_active'));

            return $manufacturer->refresh();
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
    private function sanitized(array $attributes, ?Manufacturer $existing = null): array
    {
        $data = array_intersect_key($attributes, [
            'name' => true,
            'contact_person' => true,
            'phone' => true,
            'email' => true,
            'website' => true,
            'address' => true,
            'city' => true,
            'state' => true,
            'postal_code' => true,
            'country' => true,
        ]);

        if ($existing === null) {
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
        } elseif (array_key_exists('is_active', $attributes)) {
            $data['is_active'] = (bool) $attributes['is_active'];
        }

        return $data;
    }
}
