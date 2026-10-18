<?php

namespace App\Services;

use App\Models\Category;
use App\Models\Customer;
use App\Models\Discount;
use App\Models\DiscountApplicable;
use App\Models\Product;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class DiscountService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Discount
    {
        return DB::transaction(function () use ($actor, $attributes): Discount {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $discount = new Discount;
            $discount->company_id = $companyId;
            $discount->created_by = $actor->id;
            $discount->fill($this->sanitized($attributes));

            $discount->save();

            AuditLogger::record($actor, 'Discount Created', 'discount', $discount->id, $companyId, $actor->branch_id, [], $discount->fresh()?->toArray() ?? []);

            return $discount->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Discount $discount, array $attributes): Discount
    {
        return DB::transaction(function () use ($actor, $discount, $attributes): Discount {
            $old = $discount->toArray();

            $discount->fill($this->sanitized($attributes, $discount));
            $discount->save();

            $fresh = $discount->fresh()->toArray();
            $changes = array_diff_assoc($fresh, $old);

            if ($this->applicableOnChanged($old, $attributes)) {
                $this->clearOrphanedTargets($discount);
            }

            AuditLogger::record($actor, 'Discount Updated', 'discount', $discount->id, $discount->company_id, $actor->branch_id, $old, $changes);

            return $discount->refresh();
        });
    }

    public function delete(User $actor, Discount $discount): void
    {
        DB::transaction(function () use ($actor, $discount): void {
            if ($discount->usage_count > 0) {
                throw ValidationException::withMessages([
                    'discount' => 'This discount cannot be deleted because it has already been used.',
                ]);
            }

            // coupons.discount_id cascades on delete, so removing a discount
            // would silently destroy issued codes. Force that choice instead.
            if ($discount->coupons()->exists()) {
                throw ValidationException::withMessages([
                    'discount' => 'This discount cannot be deleted because coupon codes are still linked to it. Remove the coupons first.',
                ]);
            }

            $old = $discount->toArray();
            $companyId = $discount->company_id;
            $discountId = $discount->id;

            $discount->applicables()->delete();
            $discount->delete();

            AuditLogger::record($actor, 'Discount Deleted', 'discount', $discountId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function updateStatus(User $actor, Discount $discount, bool $active): Discount
    {
        return DB::transaction(function () use ($actor, $discount, $active): Discount {
            $old = $discount->only('is_active');

            $discount->is_active = $active;
            $discount->save();

            AuditLogger::record($actor, 'Discount Status Changed', 'discount', $discount->id, $discount->company_id, $actor->branch_id, $old, $discount->only('is_active'));

            return $discount->refresh();
        });
    }

    /**
     * Replace the discount's target list, discarding targets that no longer
     * match the selected applicable_on type.
     *
     * @param  array<int, int>  $targetIds
     */
    public function syncTargets(User $actor, Discount $discount, string $targetType, array $targetIds): Discount
    {
        return DB::transaction(function () use ($actor, $discount, $targetType, $targetIds): Discount {
            $discount->applicables()->delete();

            $rows = array_map(
                fn (int $id): array => [
                    'discount_id' => $discount->id,
                    'applicable_id' => $id,
                    'applicable_type' => $targetType,
                ],
                $targetIds,
            );

            foreach (array_chunk($rows, 200) as $chunk) {
                DiscountApplicable::query()->insert($chunk);
            }

            // Targets that were deleted while the discount sat untouched are
            // swept away here so the target list always matches reality.
            $this->pruneMissingTargets($discount->id);

            AuditLogger::record(
                $actor,
                'Discount Targets Assigned',
                'discount',
                $discount->id,
                $discount->company_id,
                $actor->branch_id,
                [],
                ['applicable_type' => $targetType, 'target_ids' => $targetIds],
            );

            return $discount->refresh();
        });
    }

    /**
     * Drop target rows whose product, category or customer no longer exists.
     *
     * `discount_applicables.applicable_id` is a morph id with no foreign key,
     * so a deleted target would otherwise leave a dangling row behind that
     * still counts towards a discount's target total.
     */
    public function pruneMissingTargets(?int $discountId = null): int
    {
        $existing = [
            'product' => Product::query()->pluck('id')->map(fn ($id): int => (int) $id)->all(),
            'category' => Category::query()->pluck('id')->map(fn ($id): int => (int) $id)->all(),
            'customer' => Customer::query()->pluck('id')->map(fn ($id): int => (int) $id)->all(),
        ];

        $orphans = [];

        DiscountApplicable::query()
            ->when($discountId !== null, fn ($query) => $query->where('discount_id', $discountId))
            ->get(['id', 'applicable_id', 'applicable_type'])
            ->each(function (DiscountApplicable $row) use ($existing, &$orphans): void {
                $type = (string) $row->applicable_type;

                if (! in_array($type, ['product', 'category', 'customer'], true)) {
                    $orphans[] = $row->id;

                    return;
                }

                if (! in_array((int) $row->applicable_id, $existing[$type] ?? [], true)) {
                    $orphans[] = $row->id;
                }
            });

        if ($orphans === []) {
            return 0;
        }

        DiscountApplicable::query()->whereIn('id', $orphans)->delete();

        return count($orphans);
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
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $attributes
     */
    private function applicableOnChanged(array $old, array $attributes): bool
    {
        return array_key_exists('applicable_on', $attributes)
            && $old['applicable_on'] !== ($attributes['applicable_on'] ?? null);
    }

    /**
     * Switching the target type must not leave rows of the previous type behind.
     */
    private function clearOrphanedTargets(Discount $discount): void
    {
        $expected = match ($discount->applicable_on) {
            'products' => 'product',
            'categories' => 'category',
            'customers' => 'customer',
            default => null,
        };

        if ($expected === null) {
            $discount->applicables()->delete();

            return;
        }

        $discount->applicables()->where('applicable_type', '!=', $expected)->delete();
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function sanitized(array $attributes, ?Discount $existing = null): array
    {
        $allowed = [
            'name' => true,
            'description' => true,
            'discount_type' => true,
            'discount_value' => true,
            'applicable_on' => true,
            'min_purchase_amount' => true,
            'max_discount_amount' => true,
            'valid_from' => true,
            'valid_until' => true,
            'max_usage_count' => true,
            'is_active' => true,
        ];

        $data = array_intersect_key($attributes, $allowed);

        if ($existing === null) {
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
            $data['usage_count'] = 0;
        } elseif (array_key_exists('is_active', $attributes)) {
            $data['is_active'] = (bool) $attributes['is_active'];
        }

        return $data;
    }
}
