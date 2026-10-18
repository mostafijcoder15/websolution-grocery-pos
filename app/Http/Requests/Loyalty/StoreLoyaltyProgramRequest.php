<?php

namespace App\Http\Requests\Loyalty;

use App\Models\LoyaltyProgram;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreLoyaltyProgramRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', LoyaltyProgram::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a loyalty program.');
    }

    protected function prepareForValidation(): void
    {
        $name = $this->input('name');

        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => $name === null ? null : preg_replace('/\s+/', ' ', trim((string) $name)),
            'points_per_currency' => $this->decimalOrNull($this->input('points_per_currency')),
            'redemption_rate' => $this->decimalOrNull($this->input('redemption_rate')),
            'is_active' => $this->exists('is_active') ? $this->boolean('is_active') : true,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'name' => ['required', 'string', 'min:2', 'max:255', Rule::unique('loyalty_programs', 'name')->where(fn ($query) => $query->where('company_id', $this->input('company_id')))],
            // 1 point per ৳1 spent = 1.0000; 1 point per ৳10 spent = 0.1000.
            'points_per_currency' => ['required', 'numeric', 'min:0', 'max:1000'],
            // Points needed to redeem ৳1 of value.
            'redemption_rate' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.unique' => 'A loyalty program with this name already exists for your company.',
            'points_per_currency.required' => 'The earn rate is required. Use 0 to stop earning points.',
            'redemption_rate.required' => 'The redemption rate is required. It is the number of points worth ৳1.',
        ];
    }

    private function decimalOrNull(mixed $value): ?float
    {
        if ($value === null || $value === '' || is_array($value)) {
            return null;
        }

        return (float) $value;
    }
}
