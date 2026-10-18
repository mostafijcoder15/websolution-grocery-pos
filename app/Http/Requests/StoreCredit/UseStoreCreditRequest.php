<?php

namespace App\Http\Requests\StoreCredit;

use App\Models\Customer;
use App\Models\StoreCredit;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class UseStoreCreditRequest extends FormRequest
{
    public function authorize(): bool
    {
        $customer = $this->route('customer');

        if ($customer instanceof Customer) {
            return $this->user()?->can('viewCustomer', $customer) ?? false;
        }

        return $this->user()?->can('viewCustomer', StoreCredit::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to use store credit.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'customer_id' => $this->input('customer_id') ?: $this->route('customer')?->id,
            'branch_id' => $this->input('branch_id') ?: null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'customer_id' => ['required', 'integer', 'exists:customers,id'],
            'sale_id' => ['required', 'integer', 'exists:sales,id'],
            'amount' => ['nullable', 'numeric', 'gt:0', 'lte:99999999.99', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    protected function withValidator($validator): void
    {
        $validator->after(function ($validator): void {
            $customer = $this->route('customer');

            if ($customer instanceof Customer && (int) $this->input('customer_id') !== 0 && (int) $this->input('customer_id') !== $customer->id) {
                $validator->errors()->add('customer_id', 'Customer mismatch.');
            }
        });
    }
}
