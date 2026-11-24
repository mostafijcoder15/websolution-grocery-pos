<?php

namespace App\Http\Requests\Sales;

use App\Models\SalesReturn;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateSalesReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        $salesReturn = $this->route('salesReturn');

        return $salesReturn instanceof SalesReturn && ($this->user()?->can('update', $salesReturn) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to edit this return.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'refund_method' => $this->filled('refund_method') ? strtolower(trim((string) $this->input('refund_method'))) : 'original',
            'reason' => $this->filled('reason') ? trim((string) $this->input('reason')) : null,
            'return_date' => $this->input('return_date') ?: null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.sale_item_id' => ['required', 'integer', 'min:1'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.reason' => ['nullable', 'string', 'max:500'],
            'items.*.condition' => ['nullable', Rule::in(['resalable', 'damaged', 'expired', 'opened', 'defective', 'other'])],
            'refund_method' => ['required', Rule::in(['cash', 'bank', 'card', 'mobile', 'store_credit', 'gift_card', 'original', 'none'])],
            'refund_now' => ['nullable', 'numeric', 'gte:0', 'regex:/^\d{1,12}(\.\d{1,2})?$/'],
            'restocking_fee_rate' => ['nullable', 'numeric', 'gte:0', 'lte:100', 'regex:/^\d{1,3}(\.\d{1,2})?$/'],
            'wallet_provider' => ['nullable', 'string', 'max:50'],
            'return_reason_id' => ['nullable', 'integer', Rule::exists('return_reasons', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'return_date' => ['nullable', 'date', 'before_or_equal:today'],
            'reason' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'items.required' => 'Select at least one sale line to return.',
            'items.*.quantity.gt' => 'Return quantity must be greater than zero.',
        ];
    }
}
