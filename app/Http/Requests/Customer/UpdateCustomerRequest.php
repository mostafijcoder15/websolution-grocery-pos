<?php

namespace App\Http\Requests\Customer;

use App\Models\Customer;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateCustomerRequest extends StoreCustomerRequest
{
    public function authorize(): bool
    {
        $customer = $this->route('customer');

        return $customer instanceof Customer && ($this->user()?->can('update', $customer) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this customer.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();

        unset($rules['company_id']);

        return $rules;
    }
}
