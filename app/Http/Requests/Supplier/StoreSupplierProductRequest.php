<?php

namespace App\Http\Requests\Supplier;

use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreSupplierProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        $supplier = $this->route('supplier');

        return $supplier !== null && ($this->user()?->can('assignProducts', $supplier) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to manage supplier products.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'product_id' => $this->input('product_id') ?: null,
            'pack_unit_id' => $this->input('pack_unit_id') ?: null,
            'supplier_product_code' => $this->filled('supplier_product_code') ? trim((string) $this->input('supplier_product_code')) : null,
            'supplier_product_name' => $this->filled('supplier_product_name') ? trim((string) $this->input('supplier_product_name')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'product_id' => ['required', 'integer', Rule::exists('products', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'supplier_product_code' => ['nullable', 'string', 'max:255'],
            'supplier_product_name' => ['nullable', 'string', 'max:255'],
            'pack_size' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'pack_unit_id' => ['nullable', 'integer', Rule::exists('units', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'unit_cost' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'lead_time_days' => ['nullable', 'integer', 'min:0', 'max:3650'],
            'min_order_qty' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'is_preferred' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'product_id.exists' => 'The selected product is not available for this company.',
            'pack_unit_id.exists' => 'The selected pack unit is not available for this company.',
            'unit_cost.regex' => 'Enter a valid unit cost up to 11 digits with max 4 decimals.',
        ];
    }
}
