<?php

namespace App\Http\Requests\GiftCard;

use App\Models\GiftCard;
use Illuminate\Foundation\Http\FormRequest;

class ValidateGiftCardRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('viewAny', GiftCard::class) ?? false;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'card_number' => ['required', 'string', 'max:100'],
            'amount' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'pin' => ['nullable', 'string', 'max:20'],
        ];
    }
}
