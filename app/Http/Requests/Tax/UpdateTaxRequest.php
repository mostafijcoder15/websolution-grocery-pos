<?php

namespace App\Http\Requests\Tax;

use App\Models\Tax;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateTaxRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('update', $this->route('tax')) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this tax.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'code' => $this->filled('code') ? trim((string) $this->input('code')) : null,
            'type' => $this->filled('type') ? strtolower(trim((string) $this->input('type'))) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'name' => ['required', 'string', 'max:255'],
            'code' => ['nullable', 'string', 'max:50'],
            'rate' => ['required', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'type' => ['required', Rule::in(Tax::TYPES)],
            'is_compound' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
