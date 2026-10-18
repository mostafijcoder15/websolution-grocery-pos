<?php

namespace App\Http\Requests\Warehouse;

use App\Models\Warehouse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreWarehouseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Warehouse::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a warehouse.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'code' => strtoupper(trim((string) $this->input('code'))),
            'phone' => $this->filled('phone') ? trim((string) $this->input('phone')) : null,
            'type' => strtolower(trim((string) $this->input('type'))),
            'temperature_zone' => strtolower(trim((string) $this->input('temperature_zone'))),
        ]);
    }

    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'code' => ['required', 'string', 'max:50', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('warehouses', 'code')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'type' => ['required', Rule::in(['store', 'cold', 'central'])],
            'temperature_zone' => ['required', Rule::in(['ambient', 'refrigerated', 'frozen'])],
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'manager_id' => ['nullable', 'integer', Rule::exists('users', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId())->where('is_active', true))],
            'capacity' => ['nullable', 'numeric', 'min:0'],
            'phone' => ['nullable', 'string', 'min:6', 'max:50'],
            'address' => ['nullable', 'string'],
            'is_default' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    public function messages(): array
    {
        return [
            'name.min' => 'Warehouse name must be at least 2 characters.',
            'code.regex' => 'Warehouse code may only contain uppercase letters, numbers, hyphens and underscores.',
            'code.unique' => 'This warehouse code is already in use.',
            'type.in' => 'Please select a valid warehouse type.',
            'temperature_zone.in' => 'Please select a valid temperature zone.',
            'capacity.min' => 'Storage capacity cannot be negative.',
            'phone.min' => 'Please enter a valid phone number.',
            'branch_id.exists' => 'The selected branch is not available for this company.',
            'manager_id.exists' => 'The selected warehouse manager is not available.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }
}
