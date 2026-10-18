<?php

namespace App\Http\Requests\StoreCredit;

use App\Models\StoreCredit;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class AdjustStoreCreditRequest extends FormRequest
{
    public function authorize(): bool
    {
        $storeCredit = $this->route('store_credit');

        return $storeCredit instanceof StoreCredit && ($this->user()?->can('adjust', $storeCredit) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to adjust store credit.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'regex:/^-?\d{1,10}(\.\d{1,2})?$/'],
            'reason' => ['required', 'string', 'min:3', 'max:1000'],
            'reference_number' => ['nullable', 'string', 'max:100'],
        ];
    }
}
