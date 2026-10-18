<?php

namespace App\Http\Requests\DeadStock;

use App\Models\DeadStockReport;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class GenerateDeadStockRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('generate', DeadStockReport::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to generate dead stock reports.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'slow_days' => $this->input('slow_days') !== null && $this->input('slow_days') !== '' ? (int) $this->input('slow_days') : 30,
            'obsolete_days' => $this->input('obsolete_days') !== null && $this->input('obsolete_days') !== '' ? (int) $this->input('obsolete_days') : 90,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'slow_days' => ['required', 'integer', 'min:7', 'max:365'],
            'obsolete_days' => ['required', 'integer', 'min:30', 'max:730', 'gt:slow_days'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'obsolete_days.gt' => 'Obsolete threshold must be greater than the slow-moving threshold.',
        ];
    }
}
