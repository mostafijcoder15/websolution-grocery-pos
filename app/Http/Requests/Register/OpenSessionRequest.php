<?php

namespace App\Http\Requests\Register;

use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class OpenSessionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('open', CashRegisterSession::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to open a register session.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'register_id' => ['required', 'integer', Rule::exists('cash_registers', 'id')],
            'opening_cash' => ['required', 'numeric', 'min:0', 'max:9999999999.99'],
            'note' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'opening_cash.min' => 'The opening cash cannot be negative.',
        ];
    }

    public function register(): ?CashRegister
    {
        if (! is_numeric($this->input('register_id'))) {
            return null;
        }

        return CashRegister::query()->whereKey((int) $this->input('register_id'))->first();
    }
}
