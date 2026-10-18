<?php

namespace App\Http\Requests\Discount;

use App\Models\Discount;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\Rule;

class UpdateDiscountRequest extends StoreDiscountRequest
{
    public function authorize(): bool
    {
        $discount = $this->route('discount');

        return $discount instanceof Discount && ($this->user()?->can('update', $discount) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this discount.');
    }

    protected function prepareForValidation(): void
    {
        $type = $this->input('discount_type');
        $applicableOn = $this->input('applicable_on');

        parent::prepareForValidation();

        $this->merge([
            'company_id' => $this->route('discount')->company_id,
            'discount_type' => $type ?? $this->route('discount')->discount_type,
            'applicable_on' => $applicableOn ?? $this->route('discount')->applicable_on,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();

        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['name'] = ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()];
        $rules['discount_type'] = ['sometimes', 'required', 'string', Rule::in(self::TYPES)];
        $rules['discount_value'] = [
            'sometimes',
            'required',
            'numeric',
            'min:0',
            'max:1000000',
            Rule::when($this->input('discount_type') === 'percentage', ['max:100']),
        ];
        $rules['applicable_on'] = ['sometimes', 'required', 'string', Rule::in(self::APPLICABLE_ON)];
        $rules['valid_from'] = ['sometimes', 'required', 'date'];
        $rules['valid_until'] = ['sometimes', 'required', 'date', 'after_or_equal:valid_from'];

        return $rules;
    }

    protected function uniqueNameRule(): \Closure
    {
        $ignoreId = $this->discountId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Discount::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->where('id', '<>', $ignoreId)
                ->exists();

            if ($exists) {
                $fail('A discount with this name already exists for your company.');
            }
        };
    }

    protected function companyId(): ?int
    {
        $discount = $this->route('discount');

        if ($discount instanceof Discount) {
            return $discount->company_id;
        }

        return $this->user()?->company_id;
    }

    private function discountId(): int
    {
        $discount = $this->route('discount');

        return $discount instanceof Discount ? $discount->id : 0;
    }
}
