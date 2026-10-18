<?php

namespace App\Http\Requests\GiftCard;

use App\Models\GiftCard;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class RedeemGiftCardRequest extends FormRequest
{
    public function authorize(): bool
    {
        $giftCard = $this->route('gift_card');

        return $giftCard instanceof GiftCard && ($this->user()?->can('redeem', $giftCard) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to redeem this gift card.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'branch_id' => $this->input('branch_id') ?: null,
            'pin' => $this->filled('pin') ? trim((string) $this->input('pin')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'sale_id' => ['required', 'integer', 'exists:sales,id'],
            'amount' => ['nullable', 'numeric', 'gt:0', 'lte:99999999.99', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'pin' => ['nullable', 'string', 'max:20'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
