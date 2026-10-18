<?php

namespace App\Services;

use App\Models\CustomerGroup;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CustomerGroupService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): CustomerGroup
    {
        return DB::transaction(function () use ($actor, $attributes): CustomerGroup {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $group = new CustomerGroup;
            $group->company_id = $companyId;
            $group->name = trim((string) ($attributes['name'] ?? ''));
            $group->discount_percent = (string) ($attributes['discount_percent'] ?? 0);
            $group->is_default = (bool) ($attributes['is_default'] ?? false);
            $group->is_active = array_key_exists('is_active', $attributes) ? (bool) $attributes['is_active'] : true;
            $group->save();

            if ($group->is_default) {
                $this->markDefault($group);
            }

            AuditLogger::record($actor, 'Customer Group Created', 'customer_group', $group->id, $companyId, $actor->branch_id, [], $group->fresh()?->toArray() ?? []);

            return $group->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, CustomerGroup $group, array $attributes): CustomerGroup
    {
        return DB::transaction(function () use ($actor, $group, $attributes): CustomerGroup {
            $old = $group->toArray();

            if (array_key_exists('name', $attributes)) {
                $group->name = trim((string) $attributes['name']);
            }

            if (array_key_exists('discount_percent', $attributes)) {
                $group->discount_percent = (string) ($attributes['discount_percent'] ?? 0);
            }

            if (array_key_exists('is_active', $attributes)) {
                $group->is_active = (bool) $attributes['is_active'];
            }

            if (array_key_exists('is_default', $attributes)) {
                $group->is_default = (bool) $attributes['is_default'];
            }

            $group->save();

            if ($group->is_default) {
                $this->markDefault($group);
            }

            AuditLogger::record($actor, 'Customer Group Updated', 'customer_group', $group->id, $group->company_id, $actor->branch_id, $old, $group->fresh()?->toArray() ?? []);

            return $group->refresh();
        });
    }

    public function delete(User $actor, CustomerGroup $group): void
    {
        DB::transaction(function () use ($actor, $group): void {
            if ($group->customers()->exists()) {
                throw ValidationException::withMessages(['group' => 'Groups with assigned customers cannot be deleted. Reassign them first.']);
            }

            if ($group->is_default) {
                throw ValidationException::withMessages(['group' => 'The default group cannot be deleted. Assign another default first.']);
            }

            $groupId = $group->id;
            $companyId = $group->company_id;

            $group->delete();

            AuditLogger::record($actor, 'Customer Group Deleted', 'customer_group', $groupId, $companyId, $actor->branch_id, ['name' => $group->name], []);
        });
    }

    public function updateStatus(User $actor, CustomerGroup $group, bool $active): void
    {
        DB::transaction(function () use ($actor, $group, $active): void {
            if (! $active && $group->is_default) {
                throw ValidationException::withMessages(['group' => 'The default group cannot be deactivated. Assign another default first.']);
            }

            $old = $group->is_active;
            $group->is_active = $active;
            $group->save();

            AuditLogger::record($actor, $active ? 'Customer Group Activated' : 'Customer Group Deactivated', 'customer_group', $group->id, $group->company_id, $actor->branch_id, ['is_active' => $old], ['is_active' => $active]);
        });
    }

    private function markDefault(CustomerGroup $group): void
    {
        CustomerGroup::query()
            ->where('company_id', $group->company_id)
            ->where('id', '<>', $group->id)
            ->where('is_default', true)
            ->update(['is_default' => false]);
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
}
