<?php

namespace App\Http\Requests\ProductVariant;

use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class StoreProductVariantRequest extends FormRequest
{
    public function authorize(): bool
    {
        $product = $this->route('product');

        return $product instanceof Product && ($this->user()?->can('update', $product) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to manage variants for this product.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'sku_suffix' => $this->filled('sku_suffix') ? trim((string) $this->input('sku_suffix')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['nullable', 'string', 'max:100'],
            'sku_suffix' => ['nullable', 'string', 'max:50', $this->uniqueSuffixRule()],
            'cost_price' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'selling_price' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'sku_suffix.max' => 'SKU suffix must not exceed 50 characters.',
        ];
    }

    protected function uniqueSuffixRule(?int $ignoreId = null): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            if ($value === null || $value === '') {
                return;
            }

            $product = $this->route('product');

            if (! $product instanceof Product) {
                return;
            }

            $exists = ProductVariant::query()
                ->where('product_id', $product->id)
                ->where('sku_suffix', $value)
                ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
                ->exists();

            if ($exists) {
                $fail('This SKU suffix is already used by another variant of this product.');
            }
        };
    }
}
