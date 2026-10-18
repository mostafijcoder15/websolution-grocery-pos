<?php

namespace App\Http\Requests\Register;

use App\Models\CashRegisterSession;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class CashMovementRequest extends FormRequest
{
    public const TYPES = ['cash_in', 'cash_out', 'cash_drop', 'cash_replenishment'];

    public function authorize(): bool
    {
        $session = $this->route('session');

        return $session instanceof CashRegisterSession && ($this->user()?->can('move', $session) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to record cash movements.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'type' => ['required', 'string', Rule::in(self::TYPES)],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:9999999999.99'],
            'note' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'amount.min' => 'The movement amount must be greater than zero.',
        ];
    }
}
