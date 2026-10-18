<?php

namespace App\Http\Requests\Expense;

use App\Models\Expense;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class ReviewExpenseRequest extends FormRequest
{
    public function authorize(): bool
    {
        $expense = $this->route('expense');

        if (! $expense instanceof Expense) {
            return false;
        }

        $action = $this->route()->getName() === 'expenses.submit' ? 'submit' : 'approve';

        return $this->user()?->can($action, $expense) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to review this expense.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'rejection_reason' => ['nullable', 'string', 'max:1000'],
        ];
    }
}
