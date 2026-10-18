<?php

namespace App\Http\Requests\Stock;

use App\Models\StockIn;
use App\Services\StockInService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreStockInRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', StockIn::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create stock in entries.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'warehouse_id' => $this->input('warehouse_id') ? (int) $this->input('warehouse_id') : null,
            'supplier_id' => $this->input('supplier_id') !== null && $this->input('supplier_id') !== '' ? (int) $this->input('supplier_id') : null,
            'source_type' => $this->filled('source_type') ? strtolower(trim((string) $this->input('source_type'))) : null,
            'entry_date' => $this->input('entry_date') !== '' ? $this->input('entry_date') : null,
            'reference_number' => $this->filled('reference_number') ? trim((string) $this->input('reference_number')) : null,
            'note' => $this->filled('note') ? trim((string) $this->input('note')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'warehouse_id' => ['required', 'integer', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'supplier_id' => ['nullable', 'integer', Rule::exists('suppliers', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'source_type' => ['required', Rule::in(StockInService::SOURCES)],
            'entry_date' => ['nullable', 'date'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'note' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer', Rule::exists('products', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'items.*.batch_no' => ['required', 'string', 'max:255'],
            'items.*.manufacturing_date' => ['nullable', 'date'],
            'items.*.expiry_date' => ['nullable', 'date', 'after_or_equal:items.*.manufacturing_date'],
            'items.*.best_before_date' => ['nullable', 'date'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.free_quantity' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'items.*.discount_amount' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,2})?$/'],
            'items.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100', 'regex:/^\d{1,3}(\.\d{1,2})?$/'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'warehouse_id.exists' => 'The selected warehouse is not available for this company.',
            'items.*.product_id.exists' => 'One of the selected products is not available for this company.',
            'items.*.expiry_date.after_or_equal' => 'Expiry date must be after the manufacturing date.',
        ];
    }
}
