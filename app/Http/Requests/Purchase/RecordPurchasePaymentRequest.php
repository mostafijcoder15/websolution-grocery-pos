<?php

namespace App\Http\Requests\Purchase;

use App\Models\Purchase;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class RecordPurchasePaymentRequest extends FormRequest
{
    public function authorize(): bool
    {
        $purchase = $this->route('purchase');

        return $purchase instanceof Purchase && ($this->user()?->can('pay', $purchase) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to record payments for this purchase.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'payment_method' => ['nullable', Rule::in(['cash', 'bank', 'mobile', 'card', 'credit'])],
            'note' => ['nullable', 'string', 'max:500'],
        ];
    }
}
