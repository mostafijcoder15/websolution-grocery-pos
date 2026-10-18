<?php

namespace App\Http\Requests\Stock;

use App\Models\StockTransfer;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateStockTransferRequest extends StoreStockTransferRequest
{
    public function authorize(): bool
    {
        $transfer = $this->route('transfer');

        return $transfer instanceof StockTransfer && ($this->user()?->can('update', $transfer) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this transfer.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            ...parent::rules(),
            'from_warehouse_id' => ['nullable', 'integer', 'exists:warehouses,id'],
            'to_warehouse_id' => ['nullable', 'integer', 'exists:warehouses,id'],
            'transfer_date' => ['nullable', 'date'],
            'items' => ['nullable', 'array', 'min:1', 'max:200'],
        ];
    }
}
