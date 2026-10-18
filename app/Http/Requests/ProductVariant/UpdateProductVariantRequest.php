<?php

namespace App\Http\Requests\ProductVariant;

use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateProductVariantRequest extends StoreProductVariantRequest
{
    public function authorize(): bool
    {
        $product = $this->route('product');
        $variant = $this->route('variant');

        return $product instanceof Product
            && $variant instanceof ProductVariant
            && $variant->product_id === $product->id
            && ($this->user()?->can('update', $product) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to manage variants for this product.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $variant = $this->route('variant');
        $ignoreId = $variant instanceof ProductVariant ? $variant->id : null;
        $rules['sku_suffix'] = ['nullable', 'string', 'max:50', $this->uniqueSuffixRule($ignoreId)];

        return $rules;
    }
}
