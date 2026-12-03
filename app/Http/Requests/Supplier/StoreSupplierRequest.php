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
