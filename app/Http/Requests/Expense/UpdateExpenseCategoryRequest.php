<?php

namespace App\Http\Requests\Expense;

use App\Models\ExpenseCategory;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateExpenseCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        $category = $this->route('category');

        return $category instanceof ExpenseCategory && ($this->user()?->can('update', $category) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this expense category.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'type' => $this->input('type') === null ? null : strtolower(trim((string) $this->input('type'))),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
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

    protected function uniqueNameRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $category = $this->route('category');

            if (! $category instanceof ExpenseCategory) {
                return;
            }

            $exists = ExpenseCategory::query()
                ->where('company_id', $category->company_id)
                ->where('name', $value)
                ->where('id', '<>', $category->id)
                ->exists();

            if ($exists) {
                $fail('An expense category with this name already exists for your company.');
            }
        };
    }
}
