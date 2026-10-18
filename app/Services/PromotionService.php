<?php

namespace App\Services;

use App\Models\Promotion;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class PromotionService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Promotion
    {
        return DB::transaction(function () use ($actor, $attributes): Promotion {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $promotion = new Promotion;
            $promotion->company_id = $companyId;
            $promotion->branch_id = $attributes['branch_id'] ?? null;
            $promotion->fill($this->sanitized($attributes));

            $promotion->save();

            AuditLogger::record($actor, 'Promotion Created', 'promotion', $promotion->id, $companyId, $actor->branch_id, [], $promotion->fresh()?->toArray() ?? []);

            return $promotion->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Promotion $promotion, array $attributes): Promotion
    {
        return DB::transaction(function () use ($actor, $promotion, $attributes): Promotion {
            $old = $promotion->toArray();

            $promotion->branch_id = $attributes['branch_id'] ?? null;
            $promotion->fill($this->sanitized($attributes, $promotion));

            $promotion->save();

            $fresh = $promotion->fresh()->toArray();
            $changes = array_diff_assoc($fresh, $old);

            AuditLogger::record($actor, 'Promotion Updated', 'promotion', $promotion->id, $promotion->company_id, $actor->branch_id, $old, $changes);

            return $promotion->refresh();
        });
    }

    public function delete(User $actor, Promotion $promotion): void
    {
        DB::transaction(function () use ($actor, $promotion): void {
            if ($promotion->products()->exists()) {
                throw ValidationException::withMessages([
                    'promotion' => 'This promotion cannot be deleted because it is associated with one or more products.',
                ]);
            }

            $old = $promotion->toArray();
            $companyId = $promotion->company_id;
            $promotionId = $promotion->id;

            $promotion->delete();

            AuditLogger::record($actor, 'Promotion Deleted', 'promotion', $promotionId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function updateStatus(User $actor, Promotion $promotion, bool $active): Promotion
    {
        return DB::transaction(function () use ($actor, $promotion, $active): Promotion {
            $old = $promotion->only('is_active');
            $promotion->is_active = $active;
            $promotion->save();

            AuditLogger::record($actor, 'Promotion Status Changed', 'promotion', $promotion->id, $promotion->company_id, $actor->branch_id, $old, $promotion->only('is_active'));

            return $promotion->refresh();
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
    private function sanitized(array $attributes, ?Promotion $existing = null): array
    {
        $allowed = [
            'name' => true,
            'description' => true,
            'type' => true,
            'value' => true,
            'buy_quantity' => true,
            'get_quantity' => true,
            'get_discount_percent' => true,
            'min_quantity' => true,
            'min_amount' => true,
            'start_date' => true,
            'end_date' => true,
            'stackable' => true,
            'priority' => true,
            'max_uses_total' => true,
            'max_uses_per_customer' => true,
            'current_uses' => true,
            'is_active' => true,
        ];

        $data = array_intersect_key($attributes, $allowed);

        if ($existing === null) {
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
            $data['stackable'] = (bool) ($attributes['stackable'] ?? false);
            $data['priority'] = (int) ($attributes['priority'] ?? 0);
            $data['current_uses'] = (int) ($attributes['current_uses'] ?? 0);
        } elseif (array_key_exists('is_active', $attributes)) {
            $data['is_active'] = (bool) $attributes['is_active'];
        }

        return $data;
    }
}
