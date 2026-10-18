<?php

namespace App\Http\Requests\StoreCredit;

use App\Models\Customer;
use App\Models\StoreCredit;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class AddStoreCreditRequest extends FormRequest
{
    public function authorize(): bool
    {
        $customer = $this->route('customer');

        if ($customer instanceof Customer) {
            return $this->user()?->can('viewCustomer', $customer) ?? false;
        }

        return $this->user()?->can('create', StoreCredit::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to add store credit.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'customer_id' => $this->input('customer_id') ?: $this->route('customer')?->id,
            'branch_id' => $this->input('branch_id') ?: null,
            'reason' => $this->filled('reason') ? trim((string) $this->input('reason')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'amount' => ['required', 'numeric', 'gt:0', 'lte:99999999.99', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'reason' => ['nullable', 'string', 'max:1000'],
            'expires_at' => ['nullable', 'date', 'after:today'],
            'reference_number' => ['nullable', 'string', 'max:100'],
        ];
    }
}
