<?php

namespace App\Http\Requests\Customer;

use App\Models\Customer;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCustomerRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Customer::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create customers.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'branch_id' => $this->input('branch_id') ?: null,
            'group_id' => $this->input('group_id') ?: null,
            'name' => $this->filled('name') ? trim((string) $this->input('name')) : null,
            'phone' => $this->filled('phone') ? trim((string) $this->input('phone')) : null,
            'email' => $this->filled('email') ? trim((string) $this->input('email')) : null,
            'date_of_birth' => $this->input('date_of_birth') ?: null,
            'opening_balance_date' => $this->input('opening_balance_date') ?: null,
            'preferred_branch_id' => $this->input('preferred_branch_id') ?: null,
            'preferred_payment_method' => $this->filled('preferred_payment_method') ? strtolower(trim((string) $this->input('preferred_payment_method'))) : null,
            'notes' => $this->filled('notes') ? trim((string) $this->input('notes')) : null,
            'is_active' => $this->has('is_active') ? $this->boolean('is_active') : true,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->companyId();

        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'group_id' => ['nullable', 'integer', Rule::exists('customer_groups', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'phone' => ['nullable', 'string', 'min:6', 'max:50'],
            'email' => ['nullable', 'email', 'max:255'],
            'credit_limit' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'opening_balance' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'opening_balance_date' => ['nullable', 'date'],
            'date_of_birth' => ['nullable', 'date', 'before:today'],
            'gender' => ['nullable', Rule::in(['male', 'female', 'other'])],
            'tax_number' => ['nullable', 'string', 'max:100'],
            'preferred_branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'preferred_payment_method' => ['nullable', Rule::in(['cash', 'bank', 'mobile', 'card'])],
            'credit_terms_days' => ['nullable', 'integer', 'min:0', 'max:365'],
            'notes' => ['nullable', 'string', 'max:2000'],
            'is_active' => ['sometimes', 'boolean'],
            'addresses' => ['nullable', 'array', 'max:10'],
            'addresses.*.label' => ['required', Rule::in(['home', 'office', 'other'])],
            'addresses.*.address_line1' => ['required', 'string', 'max:255'],
            'addresses.*.address_line2' => ['nullable', 'string', 'max:255'],
            'addresses.*.city' => ['nullable', 'string', 'max:100'],
            'addresses.*.state' => ['nullable', 'string', 'max:100'],
            'addresses.*.postal_code' => ['nullable', 'string', 'max:20'],
            'addresses.*.country' => ['nullable', 'string', 'max:100'],
            'addresses.*.phone' => ['nullable', 'string', 'max:50'],
            'addresses.*.contact_name' => ['nullable', 'string', 'max:255'],
            'addresses.*.is_default' => ['nullable', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'Customer name must be at least 2 characters.',
            'phone.min' => 'Please enter a valid phone number.',
            'branch_id.exists' => 'The selected branch is not available for this company.',
            'group_id.exists' => 'The selected group is not available for this company.',
            'date_of_birth.before' => 'Date of birth must be in the past.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }
}
