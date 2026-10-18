<?php

namespace App\Http\Requests\Stock;

use App\Models\StockAdjustment;
use App\Services\StockAdjustmentService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreStockAdjustmentRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', StockAdjustment::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create stock adjustments.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'warehouse_id' => $this->input('warehouse_id') ? (int) $this->input('warehouse_id') : null,
            'reference_type' => $this->filled('reference_type') ? strtolower(trim((string) $this->input('reference_type'))) : 'manual',
            'adjustment_date' => $this->input('adjustment_date') !== '' ? $this->input('adjustment_date') : null,
            'reference_number' => $this->filled('reference_number') ? trim((string) $this->input('reference_number')) : null,
            'reason' => $this->filled('reason') ? trim((string) $this->input('reason')) : null,
            'notes' => $this->filled('notes') ? trim((string) $this->input('notes')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'warehouse_id' => ['required', 'integer', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'reference_type' => ['required', Rule::in(StockAdjustmentService::TYPES)],
            'adjustment_date' => ['nullable', 'date'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'reason' => ['required', 'string', 'max:2000'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer', Rule::exists('products', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'items.*.batch_id' => ['nullable', 'integer', Rule::exists('batches', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'items.*.unit_id' => ['nullable', 'integer', Rule::exists('units', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'items.*.quantity' => ['nullable', 'required_without:items.*.physical_quantity', 'numeric', 'not_in:0', 'regex:/^-?\d{1,12}(\.\d{1,3})?$/'],
            'items.*.physical_quantity' => ['nullable', 'required_without:items.*.quantity', 'numeric', 'min:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'items.*.reason' => ['nullable', 'string', 'max:500'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'warehouse_id.exists' => 'The selected warehouse is not available for this company.',
            'items.*.product_id.exists' => 'One of the selected products is not available for this company.',
            'items.*.batch_id.exists' => 'One of the selected batches is not available for this company.',
            'items.*.unit_id.exists' => 'One of the selected units is not available for this company.',
            'items.*.quantity.not_in' => 'Adjustment quantity cannot be zero. Enter the counted physical quantity instead.',
            'items.*.physical_quantity.min' => 'Physical quantity cannot be negative.',
            'reason.required' => 'A reason is required for every adjustment.',
        ];
    }
}
