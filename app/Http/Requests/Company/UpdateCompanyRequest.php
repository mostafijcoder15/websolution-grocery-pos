<?php

namespace App\Http\Requests\Company;

use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class UpdateCompanyRequest extends StoreCompanyRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('company')) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this company.');
    }

    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();
        $company = $this->route('company');
        $this->merge([
            'slug' => $this->filled('slug') ? Str::slug((string) $this->input('slug')) : $company->slug,
        ]);
    }

    public function rules(): array
    {
        $rules = parent::rules();
        $rules['slug'] = ['required', 'string', 'max:100', 'alpha_dash', Rule::unique('companies', 'slug')->ignore($this->route('company'))];

        return $rules;
    }
}
