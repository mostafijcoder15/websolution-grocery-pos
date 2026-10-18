<?php

namespace App\Http\Requests\Sales;

use App\Models\Quotation;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ConvertQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        $quotation = $this->route('quotation');

        return $quotation instanceof Quotation && ($this->user()?->can('convert', $quotation) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to convert this quotation.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'branch_id' => $this->input('branch_id') ? (int) $this->input('branch_id') : null,
            'warehouse_id' => $this->input('warehouse_id') ? (int) $this->input('warehouse_id') : null,
            'note' => $this->filled('note') ? trim((string) $this->input('note')) : null,
            'idempotency_key' => $this->filled('idempotency_key') ? trim((string) $this->input('idempotency_key')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'warehouse_id' => ['nullable', 'integer', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'payments' => ['required', 'array', 'min:1', 'max:10'],
            'payments.*.method' => ['required', Rule::in(['cash', 'card', 'mobile', 'bank', 'gift_card', 'store_credit', 'other'])],
            'payments.*.amount' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,2})?$/'],
            'payments.*.wallet_provider' => ['nullable', 'string', 'max:50'],
            'payments.*.reference_no' => ['nullable', 'string', 'max:255'],
            'tendered' => ['nullable', 'numeric', 'gte:0'],
            'note' => ['nullable', 'string', 'max:2000'],
            'idempotency_key' => ['nullable', 'string', 'max:64'],
        ];
    }
}
