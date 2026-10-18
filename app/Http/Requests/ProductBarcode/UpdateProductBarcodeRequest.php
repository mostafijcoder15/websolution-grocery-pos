<?php

namespace App\Http\Requests\ProductBarcode;

use App\Models\Product;
use App\Models\ProductBarcode;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateProductBarcodeRequest extends StoreProductBarcodeRequest
{
    public function authorize(): bool
    {
        $product = $this->route('product');
        $barcode = $this->route('barcode');

        return $product instanceof Product
            && $barcode instanceof ProductBarcode
            && $barcode->product_id === $product->id
            && ($this->user()?->can('update', $product) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to manage barcodes for this product.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $barcode = $this->route('barcode');
        $ignoreId = $barcode instanceof ProductBarcode ? $barcode->id : null;
        $rules['code'] = ['required', 'string', 'max:255', $this->uniqueActiveCodeRule($ignoreId)];

        return $rules;
    }
}
