<?php

namespace App\Http\Requests\Product;

use App\Models\Product;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Str;

class UpdateProductRequest extends StoreProductRequest
{
    public function authorize(): bool
    {
        $product = $this->route('product');

        return $product instanceof Product && ($this->user()?->can('update', $product) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this product.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'code' => $this->filled('code') ? trim((string) $this->input('code')) : null,
            'sku' => $this->filled('sku') ? trim((string) $this->input('sku')) : null,
            'slug' => $this->filled('slug') ? Str::slug((string) $this->input('slug')) : null,
            'remove_gallery' => $this->input('remove_gallery', []),
        ]);

        foreach (['category_id', 'brand_id', 'manufacturer_id', 'unit_id', 'purchase_unit_id', 'tax_id'] as $field) {
            if ($this->input($field) === '') {
                $this->merge([$field => null]);
            }
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $product = $this->route('product');
        $ignoreId = $product instanceof Product ? $product->id : null;

        unset($rules['company_id']);
        $rules['code'] = ['required', 'string', 'max:255', $this->uniqueCodeRule($ignoreId)];
        $rules['sku'] = ['nullable', 'string', 'max:100', $this->uniqueSkuRule($ignoreId)];
        $rules['slug'] = ['nullable', 'string', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $this->uniqueSlugRule($ignoreId)];
        $rules['remove_gallery'] = ['nullable', 'array'];
        $rules['remove_gallery.*'] = ['string', 'max:500'];

        return $rules;
    }

    protected function companyId(): ?int
    {
        $product = $this->route('product');

        if ($product instanceof Product) {
            return $product->company_id;
        }

        return parent::companyId();
    }
}
