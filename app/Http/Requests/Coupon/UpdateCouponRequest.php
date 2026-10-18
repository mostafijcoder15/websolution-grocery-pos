<?php

namespace App\Http\Requests\Coupon;

use App\Models\Coupon;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\Rule;

class UpdateCouponRequest extends StoreCouponRequest
{
    public function authorize(): bool
    {
        $coupon = $this->route('coupon');

        return $coupon instanceof Coupon && ($this->user()?->can('update', $coupon) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this coupon.');
    }

    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();

        $this->merge([
            'company_id' => $this->route('coupon')->company_id,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();

        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['discount_id'] = ['sometimes', 'required', 'integer', Rule::exists('discounts', 'id')->where(fn ($query) => $query
            ->where('company_id', $this->input('company_id'))
            ->where('is_active', true)
            ->where(fn ($inner) => $inner
                ->whereNull('max_usage_count')
                ->orWhereColumn('usage_count', '<', 'max_usage_count')))];
        $rules['code'] = ['sometimes', 'required', 'string', 'min:3', 'max:50', 'regex:/^[A-Z0-9_-]+$/', $this->uniqueCodeRule()];

        return $rules;
    }

    protected function uniqueCodeRule(): \Closure
    {
        $ignoreId = $this->couponId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Coupon::query()
                ->where('company_id', $companyId)
                ->where('code', $value)
                ->where('id', '<>', $ignoreId)
                ->exists();

            if ($exists) {
                $fail('This coupon code already exists for your company.');
            }
        };
    }

    protected function companyId(): ?int
    {
        $coupon = $this->route('coupon');

        if ($coupon instanceof Coupon) {
            return $coupon->company_id;
        }

        return $this->user()?->company_id;
    }

    private function couponId(): int
    {
        $coupon = $this->route('coupon');

        return $coupon instanceof Coupon ? $coupon->id : 0;
    }
}
