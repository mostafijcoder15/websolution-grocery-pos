<?php

namespace App\Http\Requests\GiftCard;

use App\Models\GiftCard;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class IssueGiftCardRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', GiftCard::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to issue gift cards.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'customer_id' => $this->input('customer_id') ?: null,
            'branch_id' => $this->input('branch_id') ?: null,
            'card_number' => $this->filled('card_number') ? trim((string) $this->input('card_number')) : null,
            'notes' => $this->filled('notes') ? trim((string) $this->input('notes')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['nullable', 'integer', 'exists:companies,id'],
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'card_number' => ['nullable', 'string', 'max:100', 'unique:gift_cards,card_number'],
            'amount' => ['required', 'numeric', 'gt:0', 'lte:99999999.99', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'currency' => ['nullable', 'string', 'size:3'],
            'expiry_date' => ['nullable', 'date', 'after:today'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'amount.gt' => 'Gift card amount must be greater than zero.',
        ];
    }
}
