<?php

namespace App\Http\Requests\Stock;

use App\Models\StockTake;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreStockTakeRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', StockTake::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to start stock takes.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'warehouse_id' => $this->input('warehouse_id') ? (int) $this->input('warehouse_id') : null,
            'category_id' => $this->input('category_id') ? (int) $this->input('category_id') : null,
            'brand_id' => $this->input('brand_id') ? (int) $this->input('brand_id') : null,
            'product_ids' => is_array($this->input('product_ids'))
                ? array_values(array_unique(array_map(intval(...), $this->input('product_ids'))))
                : null,
            'take_date' => $this->input('take_date') !== '' ? $this->input('take_date') : null,
            'notes' => $this->filled('notes') ? trim((string) $this->input('notes')) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'warehouse_id' => ['required', 'integer', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'category_id' => ['nullable', 'integer', Rule::exists('categories', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'brand_id' => ['nullable', 'integer', Rule::exists('brands', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'product_ids' => ['nullable', 'array', 'max:500'],
            'product_ids.*' => ['integer', Rule::exists('products', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'take_date' => ['nullable', 'date'],
            'notes' => ['nullable', 'string', 'max:2000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'warehouse_id.exists' => 'The selected warehouse is not available for this company.',
            'category_id.exists' => 'The selected category is not available for this company.',
            'brand_id.exists' => 'The selected brand is not available for this company.',
            'product_ids.*.exists' => 'One of the selected products is not available for this company.',
        ];
    }
}
