<?php

namespace App\Http\Requests\Currency;

use App\Models\Currency;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\Rule;

class UpdateCurrencyRequest extends StoreCurrencyRequest
{
    public function authorize(): bool
    {
        $currency = $this->route('currency');

        return $currency instanceof Currency && ($this->user()?->can('update', $currency) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to perform this action.');
    }

    public function rules(): array
    {
        $rules = parent::rules();
        $rules['code'] = ['required', 'string', 'size:3', 'regex:/^[A-Z]{3}$/', Rule::unique('currencies', 'code')->ignore($this->route('currency'))];

        return $rules;
    }
}
