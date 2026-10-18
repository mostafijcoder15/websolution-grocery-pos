<?php

namespace App\Http\Requests\Register;

use App\Models\CashRegister;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCashRegisterRequest extends FormRequest
{
    public function authorize(): bool
    {
        $register = $this->route('register');

        return $register instanceof CashRegister && ($this->user()?->can('update', $register) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this cash register.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'code' => $this->input('code') === null ? null : strtoupper(preg_replace('/\s+/', '', trim((string) $this->input('code')))),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')],
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'code' => ['required', 'string', 'max:100', $this->uniqueCodeRule()],
            'location' => ['nullable', 'string', 'max:255'],
            'assigned_user_id' => ['nullable', 'integer', Rule::exists('users', 'id')],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    protected function uniqueCodeRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $register = $this->route('register');
            $branchId = $this->input('branch_id');

            if (! $register instanceof CashRegister || ! is_numeric($branchId)) {
                return;
            }

            $exists = CashRegister::query()
                ->where('branch_id', (int) $branchId)
                ->where('code', $value)
                ->where('id', '<>', $register->id)
                ->exists();

            if ($exists) {
                $fail('A register with this code already exists for the branch.');
            }
        };
    }
}
