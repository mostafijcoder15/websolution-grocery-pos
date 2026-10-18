<?php

namespace App\Http\Requests\Company;

use Illuminate\Validation\Rule;

class UpdateCompanyDomainRequest extends StoreCompanyDomainRequest
{
    protected function prepareForValidation(): void
    {
        $this->merge(['domain' => self::normalizeDomain((string) $this->input('domain'))]);
    }

    public function rules(): array
    {
        $rules = parent::rules();
        $rules['domain'] = ['required', 'string', 'max:255', 'regex:/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', Rule::unique('company_domains', 'domain')->ignore($this->route('domain'))];

        return $rules;
    }
}
