<?php

namespace App\Services;

use App\Models\Coupon;
use App\Models\Customer;
use App\Models\Discount;
use App\Models\Sale;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CouponService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Coupon
    {
        return DB::transaction(function () use ($actor, $attributes): Coupon {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $coupon = new Coupon;
            $coupon->company_id = $companyId;
            $coupon->fill([
                'code' => $attributes['code'],
                'discount_id' => $attributes['discount_id'],
                'is_used' => false,
            ]);

            $coupon->save();

            AuditLogger::record($actor, 'Coupon Created', 'coupon', $coupon->id, $companyId, $actor->branch_id, [], $coupon->fresh()?->toArray() ?? []);

            return $coupon->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Coupon $coupon, array $attributes): Coupon
    {
        return DB::transaction(function () use ($actor, $coupon, $attributes): Coupon {
            $old = $coupon->toArray();

            $coupon->fill(array_intersect_key($attributes, ['code' => true, 'discount_id' => true]));
            $coupon->save();

            $changes = array_diff_assoc($coupon->fresh()->toArray(), $old);

            AuditLogger::record($actor, 'Coupon Updated', 'coupon', $coupon->id, $coupon->company_id, $actor->branch_id, $old, $changes);

            return $coupon->refresh();
        });
    }

    public function delete(User $actor, Coupon $coupon): void
    {
        DB::transaction(function () use ($actor, $coupon): void {
            if ($coupon->is_used) {
                throw ValidationException::withMessages([
                    'coupon' => 'A redeemed coupon cannot be deleted.',
                ]);
            }

            $old = $coupon->toArray();
            $companyId = $coupon->company_id;
            $couponId = $coupon->id;

            $coupon->delete();

            AuditLogger::record($actor, 'Coupon Deleted', 'coupon', $couponId, $companyId, $actor->branch_id, $old, []);
        });
    }

    /**
     * Return a redeemed coupon to the pool so it can be issued again.
     */
    public function reset(User $actor, Coupon $coupon): Coupon
    {
        return DB::transaction(function () use ($actor, $coupon): Coupon {
            $old = $coupon->only(['is_used', 'used_on', 'used_by_customer_id', 'used_sale_id']);

            $coupon->is_used = false;
            $coupon->used_on = null;
            $coupon->used_by_customer_id = null;
            $coupon->used_sale_id = null;
            $coupon->save();

            AuditLogger::record($actor, 'Coupon Reset', 'coupon', $coupon->id, $coupon->company_id, $actor->branch_id, $old, $coupon->only(['is_used', 'used_on', 'used_by_customer_id', 'used_sale_id']));

            return $coupon->refresh();
        });
    }

    /**
     * Resolve a coupon code for the till. Codes are case-insensitive and
     * scoped to the company, and a coupon can only be redeemed once while its
     * discount is still active and within its own usage allowance.
     */
    public function redeemable(User $actor, string $code): Discount
    {
        $coupon = Coupon::query()
            ->where('company_id', $actor->company_id)
            ->whereRaw('UPPER(code) = ?', [strtoupper(trim($code))])
            ->first();

        if ($coupon === null) {
            throw ValidationException::withMessages(['coupon_code' => 'This coupon code is not valid.']);
        }

        if ($coupon->is_used) {
            throw ValidationException::withMessages(['coupon_code' => 'This coupon has already been used.']);
        }

        $discount = $coupon->discount;

        if ($discount === null || ! $this->discountIsRedeemable($discount)) {
            throw ValidationException::withMessages(['coupon_code' => 'The discount attached to this coupon is no longer available.']);
        }

        return $discount;
    }

    /**
     * Claim the coupon for a completed sale. The conditional update is what
     * makes a single-use coupon safe against two tills racing each other.
     */
    public function claim(User $actor, string $code, ?Customer $customer, ?Sale $sale = null): Coupon
    {
        return DB::transaction(function () use ($actor, $code, $customer, $sale): Coupon {
            $claimed = Coupon::query()
                ->where('company_id', $actor->company_id)
                ->whereRaw('UPPER(code) = ?', [strtoupper(trim($code))])
                ->where('is_used', false)
                ->update([
                    'is_used' => true,
                    'used_on' => now(),
                    'used_by_customer_id' => $customer?->id,
                    'used_sale_id' => $sale?->id,
                ]);

            if ($claimed === 0) {
                throw ValidationException::withMessages(['coupon_code' => 'This coupon has already been used.']);
            }

            $coupon = Coupon::query()
                ->where('company_id', $actor->company_id)
                ->whereRaw('UPPER(code) = ?', [strtoupper(trim($code))])
                ->firstOrFail();

            AuditLogger::record($actor, 'Coupon Redeemed', 'coupon', $coupon->id, $coupon->company_id, $actor->branch_id, [], [
                'code' => $coupon->code,
                'customer_id' => $customer?->id,
                'sale_id' => $sale?->id,
                'sale_no' => $sale?->sale_no,
            ]);

            return $coupon;
        });
    }

    private function discountIsRedeemable(Discount $discount): bool
    {
        $today = now()->startOfDay();

        return $discount->is_active
            && $discount->valid_from !== null
            && $discount->valid_until !== null
            && $discount->valid_from->startOfDay()->lte($today)
            && $discount->valid_until->startOfDay()->gte($today)
            && ($discount->max_usage_count === null || (int) $discount->usage_count < (int) $discount->max_usage_count);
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
