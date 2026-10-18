<?php

namespace App\Http\Requests\Supplier;

class UpdateSupplierProductRequest extends StoreSupplierProductRequest
{
    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        unset($rules['product_id']);

        return $rules;
    }
}
