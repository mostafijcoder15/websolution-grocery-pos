<?php

namespace App\Http\Requests\Expense;

use App\Models\ExpenseCategory;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreExpenseCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', ExpenseCategory::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create an expense category.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'type' => $this->input('type') === null ? null : strtolower(trim((string) $this->input('type'))),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')],
            'name' => ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()],
            'type' => ['required', 'string', Rule::in(ExpenseCategory::TYPES)],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'Category name must be at least 2 characters.',
            'branch_id.exists' => 'The selected branch is invalid.',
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

            $exists = ExpenseCategory::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->exists();

            if ($exists) {
                $fail('An expense category with this name already exists for your company.');
            }
        };
    }
}
