<?php

namespace App\Http\Requests\Unit;

use App\Models\Unit;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreUnitRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Unit::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a unit.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'short_code' => $this->filled('short_code') ? trim((string) $this->input('short_code')) : null,
            'base_type' => $this->filled('base_type') ? strtolower(trim((string) $this->input('base_type'))) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'name' => ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()],
            'short_code' => ['nullable', 'string', 'max:50', 'regex:/^[A-Za-z0-9_-]+$/', $this->uniqueShortCodeRule()],
            'base_type' => ['required', Rule::in(Unit::BASE_TYPES)],
            'decimal_places' => ['required', 'integer', 'min:0', 'max:6'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'Unit name must be at least 2 characters.',
            'short_code.regex' => 'Short code may only contain letters, numbers, hyphens and underscores.',
            'base_type.in' => 'Please select a valid base type.',
            'decimal_places.min' => 'Decimal places cannot be negative.',
            'decimal_places.max' => 'Decimal places must not exceed 6.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }

    protected function uniqueNameRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Unit::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->exists();

            if ($exists) {
                $fail('A unit with this name already exists for your company.');
            }
        };
    }

    protected function uniqueShortCodeRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            if ($value === null || $value === '') {
                return;
            }

            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Unit::query()
                ->where('company_id', $companyId)
                ->where('short_code', $value)
                ->exists();

            if ($exists) {
                $fail('This short code is already in use for your company.');
            }
        };
    }
}
