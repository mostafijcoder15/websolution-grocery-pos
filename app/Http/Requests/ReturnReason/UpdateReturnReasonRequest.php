<?php

namespace App\Http\Requests\ReturnReason;

use App\Models\ReturnReason;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateReturnReasonRequest extends FormRequest
{
    public function authorize(): bool
    {
        $reason = $this->route('returnReason');

        return $reason instanceof ReturnReason && ($this->user()?->can('update', $reason) ?? false);
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'category' => $this->filled('category') ? strtolower(trim((string) $this->input('category'))) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        /** @var ReturnReason $reason */
        $reason = $this->route('returnReason');

        return [
            'name' => [
                'required',
                'string',
                'max:255',
                Rule::unique('return_reasons', 'name')
                    ->where('company_id', $reason->company_id)
                    ->ignore($reason->id),
            ],
            'category' => ['nullable', 'string', Rule::in(ReturnReason::CATEGORIES)],
        ];
    }
}
