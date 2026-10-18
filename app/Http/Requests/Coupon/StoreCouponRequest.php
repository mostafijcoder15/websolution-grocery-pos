<?php

namespace App\Http\Requests\Coupon;

use App\Models\Coupon;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCouponRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Coupon::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a coupon.');
    }

    protected function prepareForValidation(): void
    {
        $code = $this->input('code');

        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'code' => is_string($code) ? strtoupper(trim($code)) : $code,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'code' => ['required', 'string', 'min:3', 'max:50', 'regex:/^[A-Z0-9_-]+$/', $this->uniqueCodeRule()],
            // A coupon without a discount could never redeem anything.
            'discount_id' => [
                'required',
                'integer',
                Rule::exists('discounts', 'id')->where(fn ($query) => $query
                    ->where('company_id', $this->input('company_id'))
                    ->where('is_active', true)
                    ->where(fn ($inner) => $inner
                        ->whereNull('max_usage_count')
                        ->orWhereColumn('usage_count', '<', 'max_usage_count'))),
            ],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'code.regex' => 'Coupon codes may only contain letters, numbers, dashes and underscores.',
            'discount_id.required' => 'A coupon must be linked to a discount.',
            'discount_id.exists' => 'The selected discount is unavailable or has no redemptions left.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }

    protected function uniqueCodeRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            if (Coupon::query()->where('company_id', $companyId)->where('code', $value)->exists()) {
                $fail('This coupon code already exists for your company.');
            }
        };
    }
}
