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

    /**
     * Store normalisation must not leak into PATCH: filling absent fields with
     * defaults silently reset the transfer date, the expected receive date and
     * the note on every partial update.
     */
    protected function prepareForValidation(): void
    {
        $normalised = [];

        foreach (['from_warehouse_id', 'to_warehouse_id'] as $field) {
            if ($this->has($field)) {
                $normalised[$field] = $this->input($field) ? (int) $this->input($field) : null;
            }
        }

        if ($this->has('transfer_date')) {
            $normalised['transfer_date'] = $this->input('transfer_date') ?: today()->toDateString();
        }

        if ($this->has('expected_receive_date')) {
            $normalised['expected_receive_date'] = $this->input('expected_receive_date') ?: null;
        }

        if ($this->has('note')) {
            $normalised['note'] = $this->filled('note') ? trim((string) $this->input('note')) : null;
        }

        $this->merge($normalised);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $transfer = $this->route('transfer');
        $transferDate = $transfer instanceof StockTransfer ? $transfer->transfer_date?->toDateString() : null;

        return [
            ...parent::rules(),
            'from_warehouse_id' => ['nullable', 'integer', 'exists:warehouses,id'],
            'to_warehouse_id' => ['nullable', 'integer', 'exists:warehouses,id'],
            'transfer_date' => ['nullable', 'date'],
            // Compare against the stored date when only the expected date is
            // patched; the store rule would otherwise compare against nothing.
            'expected_receive_date' => ['nullable', 'date', $transferDate !== null ? 'after_or_equal:'.$transferDate : 'date'],
            'items' => ['nullable', 'array', 'min:1', 'max:200'],
        ];
    }
}
