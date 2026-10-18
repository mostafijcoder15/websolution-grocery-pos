<?php

namespace App\Http\Requests\Batch;

use App\Models\Batch;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateBatchRequest extends FormRequest
{
    public function authorize(): bool
    {
        $batch = $this->route('batch');

        return $batch instanceof Batch && ($this->user()?->can('update', $batch) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update batches.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'supplier_id' => $this->input('supplier_id') !== null && $this->input('supplier_id') !== '' ? (int) $this->input('supplier_id') : null,
            'manufacturing_date' => $this->input('manufacturing_date') !== '' ? $this->input('manufacturing_date') : null,
            'expiry_date' => $this->input('expiry_date') !== '' ? $this->input('expiry_date') : null,
            'best_before_date' => $this->input('best_before_date') !== '' ? $this->input('best_before_date') : null,
            'storage_location' => $this->filled('storage_location') ? trim((string) $this->input('storage_location')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'supplier_id' => ['nullable', 'integer', Rule::exists('suppliers', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'manufacturing_date' => ['nullable', 'date'],
            'expiry_date' => ['nullable', 'date', 'after_or_equal:manufacturing_date'],
            'best_before_date' => ['nullable', 'date'],
            'storage_location' => ['nullable', 'string', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'supplier_id.exists' => 'The selected supplier is not available for this company.',
            'expiry_date.after_or_equal' => 'Expiry date must be after the manufacturing date.',
        ];
    }
}
