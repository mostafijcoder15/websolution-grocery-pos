<?php

namespace App\Http\Requests\PurchaseOrder;

use App\Models\PurchaseOrder;
use Illuminate\Auth\Access\AuthorizationException;

class UpdatePurchaseOrderRequest extends StorePurchaseOrderRequest
{
    public function authorize(): bool
    {
        $order = $this->route('order');

        return $order instanceof PurchaseOrder && ($this->user()?->can('update', $order) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this purchase order.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['branch_id'] = ['sometimes', 'nullable', 'integer'];
        $rules['supplier_id'] = ['sometimes', 'nullable', 'integer'];
        $rules['items'] = ['sometimes', 'required', 'array', 'min:1', 'max:200'];
        unset($rules['po_no']);

        return $rules;
    }

    protected function companyId(): ?int
    {
        $order = $this->route('order');

        if ($order instanceof PurchaseOrder) {
            return $order->company_id;
        }

        return $this->user()?->company_id;
    }
}
