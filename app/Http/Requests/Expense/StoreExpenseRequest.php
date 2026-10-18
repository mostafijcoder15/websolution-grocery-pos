<?php

namespace App\Http\Requests\Expense;

use App\Models\Expense;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Expense::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create an expense.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'branch_id' => $this->input('branch_id') === null ? $this->user()?->branch_id : $this->input('branch_id'),
            'payment_method' => $this->filled('payment_method') ? strtolower(trim((string) $this->input('payment_method'))) : null,
            'reference' => $this->input('reference') === null ? null : trim((string) $this->input('reference')),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'branch_id' => ['required', 'integer', Rule::exists('branches', 'id')],
            'category_id' => ['required', 'integer', Rule::exists('expense_categories', 'id')],
            'payment_method' => ['required', 'string', Rule::in(Expense::PAYMENT_METHODS)],
            'amount' => ['required', 'numeric', 'min:0.01', 'max:9999999999.99'],
            'expense_date' => ['required', 'date', 'before_or_equal:today'],
            'reference' => ['nullable', 'string', 'max:255'],
            'receipt' => ['nullable', 'file', 'mimes:jpg,jpeg,png,webp,pdf', 'max:5120'],
            'recurring' => ['sometimes', 'boolean'],
            'register_session_id' => ['nullable', 'integer', Rule::exists('cash_register_sessions', 'id')],
            'note' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'amount.min' => 'The expense amount must be greater than zero.',
            'expense_date.before_or_equal' => 'The expense date cannot be in the future.',
            'receipt.mimes' => 'The receipt must be a JPG, PNG, WebP or PDF file.',
            'receipt.max' => 'The receipt must not exceed 5 MB.',
        ];
    }
}
