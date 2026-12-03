<?php

namespace App\Http\Requests\Purchase;

use App\Models\Purchase;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePurchaseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Purchase::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a purchase.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'branch_id' => $this->input('branch_id') ?: null,
            'warehouse_id' => $this->input('warehouse_id') ?: null,
            'supplier_id' => $this->input('supplier_id') ?: null,
            'purchase_order_id' => $this->input('purchase_order_id') ?: null,
            'purchase_no' => $this->filled('purchase_no') ? trim((string) $this->input('purchase_no')) : null,
            'reference_no' => $this->filled('reference_no') ? trim((string) $this->input('reference_no')) : null,
            'purchase_date' => $this->input('purchase_date') ?: today()->toDateString(),
            'received_date' => $this->input('received_date') ?: null,
            'currency_code' => $this->filled('currency_code') ? strtoupper(trim((string) $this->input('currency_code'))) : null,
            'due_date' => $this->input('due_date') ?: null,
            'note' => $this->filled('note') ? trim((string) $this->input('note')) : null,
            'payment_method' => $this->filled('payment_method') ? strtolower(trim((string) $this->input('payment_method'))) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->companyId();

        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'warehouse_id' => ['required', 'integer', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId))->when($this->branchId() !== null, fn ($q) => $q->where('branch_id', $this->branchId())))],
            'supplier_id' => ['required', 'integer', Rule::exists('suppliers', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'purchase_order_id' => ['nullable', 'integer', Rule::exists('purchase_orders', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'purchase_no' => ['nullable', 'string', 'max:255', $this->uniquePurchaseNoRule()],
            'reference_no' => ['nullable', 'string', 'max:255'],
            'purchase_date' => ['required', 'date'],
            'received_date' => ['nullable', 'date'],
            'currency_code' => ['nullable', 'string', 'size:3'],
            'currency_rate' => ['nullable', 'numeric', 'gt:0', 'regex:/^\d{1,9}(\.\d{1,6})?$/'],
            'discount' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'tax' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'shipping_cost' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'other_charges' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'paid_amount' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'payment_method' => ['nullable', Rule::in(['cash', 'bank', 'mobile', 'card', 'credit'])],
            'due_date' => ['nullable', 'date', 'after_or_equal:purchase_date'],
            'note' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer', Rule::exists('products', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'items.*.unit_id' => ['required', 'integer', Rule::exists('units', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'items.*.discount' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'items.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100', 'regex:/^\d{1,3}(\.\d{1,4})?$/'],
            'items.*.expiry_date' => ['nullable', 'date'],
            'items.*.manufacturing_date' => ['nullable', 'date'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'branch_id.exists' => 'The selected branch is not available for this company.',
            'warehouse_id.exists' => 'The selected warehouse is not available for this company.',
            'supplier_id.exists' => 'The selected supplier is not available for this company.',
            'purchase_order_id.exists' => 'The selected purchase order is not available for this company.',
            'items.*.product_id.exists' => 'One of the selected products is not available for this company.',
            'items.*.unit_id.exists' => 'One of the selected units is not available for this company.',
            'due_date.after_or_equal' => 'Due date must be on or after the purchase date.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }

    protected function branchId(): ?int
    {
        $branchId = (int) ($this->input('branch_id') ?? 0);

        return $branchId > 0 ? $branchId : null;
    }

    protected function uniquePurchaseNoRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            if ($value === null || $value === '') {
                return;
            }

            $companyId = $this->companyId();
            $branchId = (int) ($this->input('branch_id') ?? 0);

            if ($companyId === null || $branchId === 0) {
                return;
            }

            $exists = Purchase::query()
                ->withTrashed()
                ->where('company_id', $companyId)
                ->where('branch_id', $branchId)
                ->where('purchase_no', $value)
                ->when($this->route('purchase') instanceof Purchase, fn ($query) => $query->whereKeyNot($this->route('purchase')->getKey()))
                ->exists();

            if ($exists) {
                $fail('This purchase number is already in use for the branch.');
            }
        };
    }
}
