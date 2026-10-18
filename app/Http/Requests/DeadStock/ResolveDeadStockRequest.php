<?php

namespace App\Http\Requests\DeadStock;

use App\Models\DeadStockReport;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class ResolveDeadStockRequest extends FormRequest
{
    public function authorize(): bool
    {
        $report = $this->route('report');

        return $report instanceof DeadStockReport && ($this->user()?->can('resolve', $report) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to resolve dead stock.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'action_taken' => $this->filled('action_taken') ? trim((string) $this->input('action_taken')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'action_taken' => ['required', 'string', 'max:2000'],
        ];
    }
}
