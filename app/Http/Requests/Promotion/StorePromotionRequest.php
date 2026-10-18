<?php

namespace App\Http\Requests\Promotion;

use App\Models\Promotion;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePromotionRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Promotion::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a promotion.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'type' => $this->input('type') ?? 'percentage',
            'buy_quantity' => $this->integerOrNull($this->input('buy_quantity')),
            'get_quantity' => $this->integerOrNull($this->input('get_quantity')),
            'get_discount_percent' => $this->decimalOrNull($this->input('get_discount_percent')),
            'min_quantity' => $this->integerOrNull($this->input('min_quantity')),
            'min_amount' => $this->decimalOrNull($this->input('min_amount')),
            'max_uses_total' => $this->integerOrNull($this->input('max_uses_total')),
            'max_uses_per_customer' => $this->integerOrNull($this->input('max_uses_per_customer')),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($query) => $query->where('company_id', $this->input('company_id')))],
            'name' => ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()],
            'description' => ['nullable', 'string', 'max:1000'],
            'type' => ['required', 'string', Rule::in(['percentage', 'fixed', 'bxgy', 'promotional_price'])],
            'value' => ['required', 'numeric', 'min:0', 'max:1000000'],
            'buy_quantity' => ['nullable', 'integer', 'min:1'],
            'get_quantity' => ['nullable', 'integer', 'min:1'],
            'get_discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'min_quantity' => ['nullable', 'integer', 'min:1'],
            'min_amount' => ['nullable', 'numeric', 'min:0'],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'stackable' => ['sometimes', 'boolean'],
            'priority' => ['sometimes', 'integer', 'min:0'],
            'max_uses_total' => ['nullable', 'integer', 'min:1'],
            'max_uses_per_customer' => ['nullable', 'integer', 'min:1'],
            'current_uses' => ['sometimes', 'integer', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'Promotion name must be at least 2 characters.',
            'type.in' => 'Promotion type must be percentage, fixed, buy X get Y, or promotional price.',
            'value.required' => 'Promotion value is required.',
            'end_date.after_or_equal' => 'End date must be on or after the start date.',
            'branch_id.exists' => 'The selected branch does not belong to this company.',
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

            $exists = Promotion::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->exists();

            if ($exists) {
                $fail('A promotion with this name already exists for your company.');
            }
        };
    }

    private function integerOrNull(mixed $value): ?int
    {
        if ($value === null || $value === '' || is_array($value)) {
            return null;
        }

        return (int) $value;
    }

    private function decimalOrNull(mixed $value): ?float
    {
        if ($value === null || $value === '' || is_array($value)) {
            return null;
        }

        return (float) $value;
    }
}
