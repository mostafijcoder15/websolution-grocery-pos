<?php

namespace App\Http\Requests\Sales;

use App\Models\Quotation;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        $quotation = $this->route('quotation');

        return $quotation instanceof Quotation && ($this->user()?->can('update', $quotation) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this quotation.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'customer_id' => ['nullable', 'integer', Rule::exists('customers', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'warehouse_id' => ['nullable', 'integer', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'quote_date' => ['nullable', 'date'],
            'valid_until' => ['nullable', 'date', 'after_or_equal:quote_date'],
            'reference' => ['nullable', 'string', 'max:255'],
            'terms' => ['nullable', 'string', 'max:5000'],
            'other_charges' => ['nullable', 'numeric', 'gte:0', 'regex:/^\d{1,12}(\.\d{1,2})?$/'],
            'items' => ['sometimes', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer', 'min:1'],
            'items.*.variant_id' => ['nullable', 'integer', 'min:1'],
            'items.*.unit_id' => ['nullable', 'integer', 'min:1'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.unit_price' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,2})?$/'],
            'items.*.discount' => ['nullable', 'numeric', 'gte:0'],
            'items.*.discount_type' => ['nullable', Rule::in(['percent', 'fixed'])],
            'items.*.tax_rate' => ['nullable', 'numeric', 'gte:0', 'lte:100'],
            'note' => ['nullable', 'string', 'max:2000'],
        ];
    }
}
