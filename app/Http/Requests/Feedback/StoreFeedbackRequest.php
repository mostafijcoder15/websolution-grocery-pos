<?php

namespace App\Http\Requests\Feedback;

use App\Models\CustomerFeedback;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreFeedbackRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', CustomerFeedback::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to submit feedback.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'branch_id' => $this->input('branch_id') ?: null,
            'customer_id' => $this->input('customer_id') ?: null,
            'sale_id' => $this->input('sale_id') ?: null,
            'product_id' => $this->input('product_id') ?: null,
            'feedback_type' => $this->filled('feedback_type') ? strtolower(trim((string) $this->input('feedback_type'))) : CustomerFeedback::TYPE_OVERALL,
            'subject' => $this->filled('subject') ? trim((string) $this->input('subject')) : null,
            'message' => $this->filled('message') ? trim((string) $this->input('message')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['nullable', 'integer', 'exists:companies,id'],
            'branch_id' => ['nullable', 'integer', 'exists:branches,id'],
            'customer_id' => ['nullable', 'integer', 'exists:customers,id'],
            'sale_id' => ['nullable', 'integer', 'exists:sales,id'],
            'product_id' => ['nullable', 'integer', 'exists:products,id'],
            'rating' => ['nullable', 'integer', 'min:1', 'max:5'],
            'feedback_type' => ['required', Rule::in(CustomerFeedback::types())],
            'subject' => ['nullable', 'string', 'max:255'],
            'message' => ['required', 'string', 'min:3', 'max:5000'],
        ];
    }
}
