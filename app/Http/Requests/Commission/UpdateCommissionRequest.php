<?php

namespace App\Http\Requests\Commission;

use App\Models\EmployeeCommission;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateCommissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $commission = $this->route('commission');

        return $commission instanceof EmployeeCommission && ($this->user()?->can('update', $commission) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this commission.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'commission_type' => $this->filled('commission_type') ? strtolower(trim((string) $this->input('commission_type'))) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')],
            'employee_id' => ['required', 'integer', Rule::exists('employees', 'id')],
            'sale_id' => ['nullable', 'integer', Rule::exists('sales', 'id')],
            'commission_type' => ['required', 'string', Rule::in(EmployeeCommission::TYPES)],
            'sale_amount' => ['nullable', 'numeric', 'min:0', 'max:9999999999.99'],
            'commission_rate' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'commission_amount' => ['nullable', 'numeric', 'min:0.01', 'max:9999999999.99'],
            'period_start' => ['nullable', 'date'],
            'period_end' => ['nullable', 'date', 'after_or_equal:period_start'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'commission_amount.min' => 'The commission amount must be greater than zero.',
            'period_end.after_or_equal' => 'The period end must be on or after the period start.',
        ];
    }
}
