<?php

namespace App\Http\Requests\Sales;

use App\Models\Quotation;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class RenewQuotationRequest extends FormRequest
{
    public function authorize(): bool
    {
        $quotation = $this->route('quotation');

        return $quotation instanceof Quotation && ($this->user()?->can('update', $quotation) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to renew this quotation.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'valid_until' => ['required', 'date', 'after:today'],
        ];
    }
}
