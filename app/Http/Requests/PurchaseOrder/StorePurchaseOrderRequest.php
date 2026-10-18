<?php

namespace App\Http\Requests\PurchaseOrder;

use App\Models\PurchaseOrder;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePurchaseOrderRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', PurchaseOrder::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a purchase order.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'branch_id' => $this->input('branch_id') ?: null,
            'supplier_id' => $this->input('supplier_id') ?: null,
            'po_no' => $this->filled('po_no') ? trim((string) $this->input('po_no')) : null,
            'order_date' => $this->input('order_date') ?: today()->toDateString(),
            'expected_date' => $this->input('expected_date') ?: null,
            'note' => $this->filled('note') ? trim((string) $this->input('note')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->companyId();

        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'supplier_id' => ['required', 'integer', Rule::exists('suppliers', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'po_no' => ['nullable', 'string', 'max:255', $this->uniquePoNoRule()],
            'order_date' => ['required', 'date'],
            'expected_date' => ['nullable', 'date', 'after_or_equal:order_date'],
            'discount' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'tax' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'note' => ['nullable', 'string', 'max:2000'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer', Rule::exists('products', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'items.*.note' => ['nullable', 'string', 'max:500'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'branch_id.exists' => 'The selected branch is not available for this company.',
            'supplier_id.exists' => 'The selected supplier is not available for this company.',
            'items.*.product_id.exists' => 'One of the selected products is not available for this company.',
            'items.*.quantity.regex' => 'Quantity must be a valid amount with max 3 decimals.',
            'items.*.unit_cost.regex' => 'Unit cost must be valid up to 11 digits with max 4 decimals.',
            'expected_date.after_or_equal' => 'Expected date must be on or after the order date.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }

    protected function uniquePoNoRule(): \Closure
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

            // The (company_id, branch_id, po_no) unique index covers
            // soft-deleted rows too, so deleted orders still block reuse.
            $exists = PurchaseOrder::query()
                ->withTrashed()
                ->where('company_id', $companyId)
                ->where('branch_id', $branchId)
                ->where('po_no', $value)
                ->exists();

            if ($exists) {
                $fail('This PO number is already in use for the branch.');
            }
        };
    }
}
