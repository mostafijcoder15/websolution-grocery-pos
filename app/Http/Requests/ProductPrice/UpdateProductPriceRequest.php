<?php

namespace App\Http\Requests\ProductPrice;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class UpdateProductPriceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('price')) ?? false;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'branch_id' => $this->input('branch_id') ?: null,
            'status' => $this->filled('status') ? strtolower(trim((string) $this->input('status'))) : null,
            'effective_from' => $this->input('effective_from') ?: null,
            'effective_to' => $this->input('effective_to') ?: null,
            'change_reason' => $this->filled('change_reason') ? trim((string) $this->input('change_reason')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'branch_id' => [
                'nullable', 'integer',
                Rule::exists('branches', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query),
            ],
            'price' => ['sometimes', 'required', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'effective_from' => ['nullable', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
            'status' => ['nullable', Rule::in(['draft', 'pending_approval', 'approved', 'rejected'])],
            'change_reason' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** @param Validator $validator */
    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if (in_array($this->input('status'), ['approved', 'rejected'], true) && ! $this->user()?->hasPermission('product_prices.approve')) {
                $validator->errors()->add('status', 'You do not have permission to approve or reject product prices.');
            }
        });
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'branch_id.exists' => 'The selected branch is not available for this company.',
            'price.regex' => 'Enter a valid price up to 11 digits with max 4 decimals.',
            'effective_to.after_or_equal' => 'The end date must be on or after the start date.',
        ];
    }
}
