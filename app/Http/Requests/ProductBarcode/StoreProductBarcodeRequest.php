<?php

namespace App\Http\Requests\ProductBarcode;

use App\Models\Product;
use App\Models\ProductBarcode;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreProductBarcodeRequest extends FormRequest
{
    public function authorize(): bool
    {
        $product = $this->route('product');

        return $product instanceof Product && ($this->user()?->can('update', $product) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to manage barcodes for this product.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'code' => $this->filled('code') ? trim((string) $this->input('code')) : null,
            'type' => $this->filled('type') ? strtolower(trim((string) $this->input('type'))) : 'primary',
            'unit_id' => $this->input('unit_id') ?: null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $product = $this->route('product');

        return [
            'code' => ['required', 'string', 'max:255', $this->uniqueActiveCodeRule()],
            'type' => ['required', Rule::in(['primary', 'supplier', 'internal', 'plu', 'carton'])],
            'unit_id' => ['nullable', 'integer', Rule::exists('units', 'id')->where(fn ($query) => $query->where('company_id', $product instanceof Product ? $product->company_id : null))],
            'is_primary' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'code.required' => 'Barcode is required.',
            'type.in' => 'Invalid barcode type.',
            'unit_id.exists' => 'The selected unit is not available for this company.',
        ];
    }

    protected function uniqueActiveCodeRule(?int $ignoreId = null): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            if ($value === null || $value === '') {
                return;
            }

            // Mirrors uq_product_barcodes_active_code: active codes are globally unique.
            $exists = ProductBarcode::query()
                ->where('code', $value)
                ->where('is_active', true)
                ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
                ->exists();

            if ($exists) {
                $fail('This barcode is already assigned to another active product.');
            }
        };
    }
}
