<?php

namespace App\Http\Requests\Discount;

use App\Models\Discount;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreDiscountRequest extends FormRequest
{
    public const TYPES = ['percentage', 'fixed_amount', 'buy_x_get_y', 'bundle'];

    public const APPLICABLE_ON = ['products', 'categories', 'customers', 'all'];

    public function authorize(): bool
    {
        return $this->user()?->can('create', Discount::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a discount.');
    }

    protected function prepareForValidation(): void
    {
        $normalized = [
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'discount_type' => $this->input('discount_type') ?? 'percentage',
            'applicable_on' => $this->input('applicable_on') ?? 'all',
        ];

        // Optional fields are only normalized when the client actually sent
        // them, so a partial update never wipes a stored limit.
        foreach (['max_usage_count', 'min_purchase_amount', 'max_discount_amount'] as $field) {
            if ($this->exists($field)) {
                $normalized[$field] = $field === 'max_usage_count'
                    ? $this->integerOrNull($this->input($field))
                    : $this->decimalOrNull($this->input($field));
            }
        }

        if ($this->exists('is_active')) {
            $normalized['is_active'] = $this->boolean('is_active');
        }

        $this->merge($normalized);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'name' => ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()],
            'description' => ['nullable', 'string', 'max:1000'],
            'discount_type' => ['required', 'string', Rule::in(self::TYPES)],
            'applicable_on' => ['required', 'string', Rule::in(self::APPLICABLE_ON)],
            'min_purchase_amount' => ['nullable', 'numeric', 'min:0'],
            'max_discount_amount' => ['nullable', 'numeric', 'min:0'],
            'valid_from' => ['required', 'date'],
            'valid_until' => ['required', 'date', 'after_or_equal:valid_from'],
            'max_usage_count' => ['nullable', 'integer', 'min:1'],
            'is_active' => ['sometimes', 'boolean'],
            ...$this->percentageCapRule(),
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'Discount name must be at least 2 characters.',
            'discount_type.in' => 'Discount type must be percentage, fixed amount, buy X get Y or bundle.',
            'discount_value.required' => 'Discount value is required.',
            'valid_until.after_or_equal' => 'Valid until must be on or after the valid from date.',
            'discount_value.max' => 'A percentage discount cannot be greater than 100.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }

    protected function uniqueNameRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Discount::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->exists();

            if ($exists) {
                $fail('A discount with this name already exists for your company.');
            }
        };
    }

    /**
     * Percentage discounts are capped at 100; other types may exceed it.
     *
     * @return array<string, mixed>
     */
    protected function percentageCapRule(): array
    {
        return [
            'discount_value' => [
                'required',
                'numeric',
                'min:0',
                'max:1000000',
                Rule::when(
                    $this->input('discount_type') === 'percentage',
                    ['max:100'],
                ),
            ],
        ];
    }

    private function integerOrNull(mixed $value): ?int
    {
        if ($value === null || $value === '' || is_array($value)) {
            return null;
        }

        return (int) $value;
    }

    private function decimalOrNull(mixed $value): ?float
    {
        if ($value === null || $value === '' || is_array($value)) {
            return null;
        }

        return (float) $value;
    }
}
