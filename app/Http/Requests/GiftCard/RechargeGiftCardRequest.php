<?php

namespace App\Http\Requests\GiftCard;

use App\Models\GiftCard;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class RechargeGiftCardRequest extends FormRequest
{
    public function authorize(): bool
    {
        $giftCard = $this->route('gift_card');

        return $giftCard instanceof GiftCard && ($this->user()?->can('recharge', $giftCard) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to recharge this gift card.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'branch_id' => $this->input('branch_id') ?: null,
            'reference_number' => $this->filled('reference_number') ? trim((string) $this->input('reference_number')) : null,
            'notes' => $this->filled('notes') ? trim((string) $this->input('notes')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'gt:0', 'lte:99999999.99', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'payment_method' => ['nullable', 'string', 'max:20'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'reference_number' => ['nullable', 'string', 'max:100'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
