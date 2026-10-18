<?php

namespace App\Http\Requests\Employee;

use App\Models\Employee;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateEmployeeRequest extends FormRequest
{
    public function authorize(): bool
    {
        $employee = $this->route('employee');

        return $employee instanceof Employee && ($this->user()?->can('update', $employee) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this employee.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'employee_code' => $this->input('employee_code') === null ? null : strtoupper(preg_replace('/\s+/', '', trim((string) $this->input('employee_code')))),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')],
            'user_id' => ['nullable', 'integer', Rule::exists('users', 'id')],
            'employee_code' => ['required', 'string', 'max:100', $this->uniqueCodeRule()],
            'designation' => ['nullable', 'string', 'max:255'],
            'department' => ['nullable', 'string', 'max:255'],
            'hire_date' => ['nullable', 'date', 'before_or_equal:today'],
            'commission_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'hire_date.before_or_equal' => 'The hire date cannot be in the future.',
            'commission_rate.max' => 'The commission rate must not exceed 100%.',
        ];
    }

    protected function uniqueCodeRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $employee = $this->route('employee');

            if (! $employee instanceof Employee) {
                return;
            }

            $exists = Employee::query()
                ->where('company_id', $employee->company_id)
                ->where('employee_code', $value)
                ->where('id', '<>', $employee->id)
                ->exists();

            if ($exists) {
                $fail('An employee with this code already exists for your company.');
            }
        };
    }
}
