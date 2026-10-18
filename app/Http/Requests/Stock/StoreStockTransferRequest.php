<?php

namespace App\Http\Requests\Stock;

use App\Models\StockTransfer;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreStockTransferRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', StockTransfer::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create stock transfers.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'from_warehouse_id' => $this->input('from_warehouse_id') ? (int) $this->input('from_warehouse_id') : null,
            'to_warehouse_id' => $this->input('to_warehouse_id') ? (int) $this->input('to_warehouse_id') : null,
            'transfer_date' => $this->input('transfer_date') ?: today()->toDateString(),
            'expected_receive_date' => $this->input('expected_receive_date') ?: null,
            'note' => $this->filled('note') ? trim((string) $this->input('note')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'from_warehouse_id' => ['required', 'integer', 'different:to_warehouse_id', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'to_warehouse_id' => ['required', 'integer', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'transfer_date' => ['required', 'date'],
            'expected_receive_date' => ['nullable', 'date', 'after_or_equal:transfer_date'],
            'note' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer', Rule::exists('products', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'items.*.batch_id' => ['nullable', 'integer', Rule::exists('batches', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.note' => ['nullable', 'string', 'max:500'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'from_warehouse_id.different' => 'Source and destination warehouses must be different.',
            'from_warehouse_id.exists' => 'The selected source warehouse is not available for this company.',
            'to_warehouse_id.exists' => 'The selected destination warehouse is not available for this company.',
            'items.*.product_id.exists' => 'One of the selected products is not available for this company.',
            'expected_receive_date.after_or_equal' => 'Expected receive date must be on or after the transfer date.',
        ];
    }
}
