<?php

namespace App\Http\Requests\Purchase;

use App\Models\Purchase;
use Illuminate\Auth\Access\AuthorizationException;

class UpdatePurchaseRequest extends StorePurchaseRequest
{
    public function authorize(): bool
    {
        $purchase = $this->route('purchase');

        return $purchase instanceof Purchase && ($this->user()?->can('update', $purchase) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this purchase.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['branch_id'] = ['sometimes', 'nullable', 'integer'];
        $rules['warehouse_id'] = ['sometimes', 'nullable', 'integer'];
        $rules['supplier_id'] = ['sometimes', 'nullable', 'integer'];
        $rules['items'] = ['sometimes', 'required', 'array', 'min:1', 'max:200'];
        unset($rules['purchase_no'], $rules['paid_amount'], $rules['payment_method']);

        return $rules;
    }

    protected function companyId(): ?int
    {
        $purchase = $this->route('purchase');

        if ($purchase instanceof Purchase) {
            return $purchase->company_id;
        }

        return $this->user()?->company_id;
    }

    protected function branchId(): ?int
    {
        $branchId = (int) ($this->input('branch_id') ?? 0);

        if ($branchId > 0) {
            return $branchId;
        }

        $purchase = $this->route('purchase');

        return $purchase instanceof Purchase ? $purchase->branch_id : null;
    }
}
