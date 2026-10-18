<?php

namespace App\Http\Requests\Supplier;

use App\Models\Supplier;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreSupplierRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Supplier::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a supplier.');
    }

    protected function prepareForValidation(): void
    {
        $website = $this->filled('website') ? trim((string) $this->input('website')) : null;

        if ($website !== null && $website !== '' && ! preg_match('#^https?://#i', $website)) {
            $website = 'https://'.$website;
        }

        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'branch_id' => $this->input('branch_id') ?: null,
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'contact_name' => $this->filled('contact_name') ? preg_replace('/\s+/', ' ', trim((string) $this->input('contact_name'))) : null,
            'phone' => $this->filled('phone') ? trim((string) $this->input('phone')) : null,
            'email' => $this->filled('email') ? strtolower(trim((string) $this->input('email'))) : null,
            'tax_id' => $this->filled('tax_id') ? trim((string) $this->input('tax_id')) : null,
            'website' => $website === '' ? null : $website,
            'address_line' => $this->filled('address_line') ? trim((string) $this->input('address_line')) : null,
            'address_city' => $this->filled('address_city') ? trim((string) $this->input('address_city')) : null,
            'address_state' => $this->filled('address_state') ? trim((string) $this->input('address_state')) : null,
            'address_postal_code' => $this->filled('address_postal_code') ? trim((string) $this->input('address_postal_code')) : null,
            'address_country' => $this->filled('address_country') ? trim((string) $this->input('address_country')) : null,
            'notes' => $this->filled('notes') ? trim((string) $this->input('notes')) : null,
            'bank_name' => $this->filled('bank_name') ? trim((string) $this->input('bank_name')) : null,
            'bank_account_number' => $this->filled('bank_account_number') ? trim((string) $this->input('bank_account_number')) : null,
            'bank_routing_number' => $this->filled('bank_routing_number') ? trim((string) $this->input('bank_routing_number')) : null,
            'payment_method_preference' => $this->filled('payment_method_preference') ? strtolower(trim((string) $this->input('payment_method_preference'))) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->companyId();

        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($query) => $companyId !== null ? $query->where('company_id', $companyId) : $query)],
            'name' => ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()],
            'contact_name' => ['nullable', 'string', 'min:2', 'max:255'],
            'phone' => ['nullable', 'string', 'min:6', 'max:50'],
            'email' => ['nullable', 'email:rfc', 'max:255'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'website' => ['nullable', 'url', 'max:500'],
            'address_line' => ['nullable', 'string', 'max:500'],
            'address_city' => ['nullable', 'string', 'max:100'],
            'address_state' => ['nullable', 'string', 'max:100'],
            'address_postal_code' => ['nullable', 'string', 'max:20'],
            'address_country' => ['nullable', 'string', 'max:100'],
            'opening_balance' => ['nullable', 'numeric', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'opening_balance_date' => ['nullable', 'date'],
            'credit_limit' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'payment_terms_days' => ['nullable', 'integer', 'min:0', 'max:3650'],
            'lead_time_days' => ['nullable', 'integer', 'min:0', 'max:3650'],
            'minimum_order_amount' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'bank_name' => ['nullable', 'string', 'max:255'],
            'bank_account_number' => ['nullable', 'string', 'max:100'],
            'bank_routing_number' => ['nullable', 'string', 'max:100'],
            'payment_method_preference' => ['nullable', Rule::in(['cash', 'bank', 'mobile', 'card', 'credit'])],
            'notes' => ['nullable', 'string', 'max:2000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'Supplier name must be at least 2 characters.',
            'branch_id.exists' => 'The selected branch is not available for this company.',
            'phone.min' => 'Please enter a valid phone number.',
            'email.email' => 'Please enter a valid email address.',
            'website.url' => 'Please enter a valid website URL.',
            'opening_balance.regex' => 'Enter a valid opening balance with max 2 decimals.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }

    protected function uniqueNameRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Supplier::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->exists();

            if ($exists) {
                $fail('A supplier with this name already exists for your company.');
            }
        };
    }
}
