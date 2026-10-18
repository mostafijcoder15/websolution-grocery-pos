<?php

namespace App\Http\Requests\Company;

use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreCompanyDomainRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('manage', [$this->route('company')]) ?? false;
    }

    protected function prepareForValidation(): void
    {
        $this->merge(['domain' => $this->normalizeDomain((string) $this->input('domain'))]);
    }

    public function rules(): array
    {
        return [
            'domain' => ['required', 'string', 'max:255', 'regex:/^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/', Rule::unique('company_domains', 'domain')],
            'is_active' => ['sometimes', 'boolean'],
            'is_primary' => ['sometimes', 'boolean'],
        ];
    }

    public static function normalizeDomain(string $domain): string
    {
        $domain = strtolower(trim($domain));
        $domain = preg_replace('#^https?://#', '', $domain) ?? $domain;
        $domain = explode('/', $domain, 2)[0];
        $domain = explode(':', $domain, 2)[0];

        return rtrim($domain, '.');
    }
}
