<?php

namespace App\Http\Requests\ReturnReason;

use App\Models\ReturnReason;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreReturnReasonRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', ReturnReason::class) ?? false;
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'category' => $this->filled('category') ? strtolower(trim((string) $this->input('category'))) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = (int) ($this->input('company_id') ?? 0);

        return [
            'name' => [
                'required',
                'string',
                'max:255',
                Rule::unique('return_reasons', 'name')->where('company_id', $companyId),
            ],
            'category' => ['nullable', 'string', Rule::in(ReturnReason::CATEGORIES)],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
