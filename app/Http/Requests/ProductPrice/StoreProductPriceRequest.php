<?php

namespace App\Http\Requests\ProductPrice;

use App\Models\ProductPrice;
use App\Services\ProductPriceService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreProductPriceRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', ProductPrice::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a product price.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'product_id' => $this->input('product_id') ?: null,
            'branch_id' => $this->input('branch_id') ?: null,
            'price_type' => $this->filled('price_type') ? strtolower(trim((string) $this->input('price_type'))) : null,
            'status' => $this->filled('status') ? strtolower(trim((string) $this->input('status'))) : 'pending_approval',
            'effective_from' => $this->input('effective_from') ?: today()->toDateString(),
            'effective_to' => $this->input('effective_to') ?: null,
            'change_reason' => $this->filled('change_reason') ? trim((string) $this->input('change_reason')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'product_id' => ['required', 'integer', Rule::exists('products', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'price_type' => ['required', Rule::in(ProductPriceService::TYPES)],
            'branch_id' => [
                Rule::requiredIf($this->input('price_type') === 'branch'),
                'nullable', 'integer',
                Rule::exists('branches', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query),
            ],
            'price' => ['required', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'effective_from' => ['required', 'date'],
            'effective_to' => ['nullable', 'date', 'after_or_equal:effective_from'],
            'status' => ['required', Rule::in(['draft', 'pending_approval', 'approved'])],
            'change_reason' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** @param Validator $validator */
    public function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            if ($this->input('status') === 'approved' && ! $this->user()?->hasPermission('product_prices.approve')) {
                $validator->errors()->add('status', 'You do not have permission to approve product prices.');
            }
        });
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'product_id.exists' => 'The selected product is not available for this company.',
            'branch_id.exists' => 'The selected branch is not available for this company.',
            'branch_id.required' => 'A branch is required for branch pricing.',
            'price.regex' => 'Enter a valid price up to 11 digits with max 4 decimals.',
            'effective_to.after_or_equal' => 'The end date must be on or after the start date.',
        ];
    }
}
