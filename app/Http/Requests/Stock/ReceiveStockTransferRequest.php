<?php

namespace App\Http\Requests\Stock;

use App\Models\StockTransfer;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class ReceiveStockTransferRequest extends FormRequest
{
    public function authorize(): bool
    {
        $transfer = $this->route('transfer');

        return $transfer instanceof StockTransfer && ($this->user()?->can('receive', $transfer) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to receive this transfer.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.transfer_item_id' => ['required', 'integer'],
            'items.*.received_quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.damaged_quantity' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
        ];
    }
}
