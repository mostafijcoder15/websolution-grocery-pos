<?php

namespace App\Http\Requests\Company;

use App\Models\Company;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StoreCompanyRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Company::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a company.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'slug' => $this->filled('slug') ? Str::slug((string) $this->input('slug')) : Str::slug((string) $this->input('name')),
            'address' => $this->addressInput(),
        ]);
    }

    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'slug' => ['required', 'string', 'max:100', 'alpha_dash', Rule::unique('companies', 'slug')],
            'legal_name' => ['nullable', 'string', 'max:255'],
            'tax_id' => ['nullable', 'string', 'max:100'],
            'email' => ['nullable', 'email', 'max:255'],
            'phone' => ['nullable', 'string', 'min:6', 'max:50'],
            'phone_2' => ['nullable', 'string', 'min:6', 'max:50'],
            'website' => ['nullable', 'url', 'max:500'],
            'address' => ['nullable', 'array'],
            'address.*' => ['nullable', 'string', 'max:255'],
            'currency' => ['required', 'string', 'size:3', 'exists:currencies,code'],
            'logo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'registration_number' => ['nullable', 'string', 'max:100'],
            'vat_number' => ['nullable', 'string', 'max:100'],
            'timezone' => ['required', 'timezone'],
            'date_format' => ['required', Rule::in(['YYYY-MM-DD', 'DD-MM-YYYY', 'MM-DD-YYYY', 'DD/MM/YYYY', 'MM/DD/YYYY'])],
            'fiscal_year_start_month' => ['required', 'integer', 'between:1,12'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.min' => 'Company name must be at least 2 characters.',
            'slug.unique' => 'This company code is already in use.',
            'slug.alpha_dash' => 'Company code may only contain letters, numbers, dashes and underscores.',
            'phone.min' => 'Please enter a valid phone number.',
            'phone_2.min' => 'Please enter a valid phone number.',
        ];
    }

    private function addressInput(): ?array
    {
        $address = collect([
            'address_line_1' => $this->input('address_line_1'),
            'address_line_2' => $this->input('address_line_2'),
            'city' => $this->input('city'),
            'state' => $this->input('state'),
            'postal_code' => $this->input('postal_code'),
            'country' => $this->input('country'),
        ])->filter(fn (mixed $value): bool => filled($value))->all();

        return $address === [] ? null : $address;
    }
}
