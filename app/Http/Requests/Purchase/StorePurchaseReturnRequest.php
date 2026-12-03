<?php

namespace App\Http\Requests\Purchase;

use App\Models\Purchase;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePurchaseReturnRequest extends FormRequest
{
    public function authorize(): bool
    {
        $purchase = $this->route('purchase');

        return $purchase instanceof Purchase && ($this->user()?->can('returns', $purchase) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to manage purchase returns.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'return_no' => $this->filled('return_no') ? trim((string) $this->input('return_no')) : null,
            'return_date' => $this->input('return_date') ?: today()->toDateString(),
            'reason' => $this->filled('reason') ? trim((string) $this->input('reason')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'return_no' => ['nullable', 'string', 'max:255'],
            'return_date' => ['required', 'date'],
            'status' => ['nullable', Rule::in(['completed', 'cancelled'])],
            'reason' => ['nullable', 'string', 'max:2000'],
            'tax' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'refund_amount' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.purchase_item_id' => ['required', 'integer'],
            'items.*.batch_id' => ['nullable', 'integer', Rule::exists('batches', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'items.*.discount' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,2})?$/'],
            'items.*.tax_rate' => ['nullable', 'numeric', 'min:0', 'max:100', 'regex:/^\d{1,3}(\.\d{1,4})?$/'],
            'items.*.reason' => ['nullable', 'string', 'max:500'],
        ];
    }
}
