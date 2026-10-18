<?php

namespace App\Http\Requests\UnitConversion;

use App\Models\UnitConversion;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreUnitConversionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', UnitConversion::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a unit conversion.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'product_id' => $this->input('product_id') ?: null,
            'from_unit_id' => $this->input('from_unit_id') ?: null,
            'to_unit_id' => $this->input('to_unit_id') ?: null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'product_id' => ['nullable', 'integer', Rule::exists('products', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'from_unit_id' => ['required', 'integer', 'different:to_unit_id', Rule::exists('units', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'to_unit_id' => ['required', 'integer', 'different:from_unit_id', Rule::exists('units', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'factor' => ['required', 'numeric', 'min:0.0001', 'max:9999999999'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'product_id.exists' => 'The selected product is not available for this company.',
            'from_unit_id.exists' => 'The selected from-unit is not available for this company.',
            'from_unit_id.different' => 'From Unit and To Unit must be different.',
            'to_unit_id.exists' => 'The selected to-unit is not available for this company.',
            'to_unit_id.different' => 'From Unit and To Unit must be different.',
            'factor.min' => 'Conversion factor must be greater than zero.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }
}
