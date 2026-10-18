<?php

namespace App\Http\Requests\Pos;

use App\Models\Sale;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class HoldPosSaleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Sale::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to hold POS sales.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($q) => $q->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'warehouse_id' => ['nullable', 'integer', Rule::exists('warehouses', 'id')->where(fn ($q) => $q->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'customer_id' => ['nullable', 'integer', Rule::exists('customers', 'id')->where(fn ($q) => $q->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.variant_id' => ['nullable', 'integer'],
            'items.*.batch_id' => ['nullable', 'integer'],
            'items.*.unit_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0'],
            'items.*.unit_price' => ['nullable', 'numeric', 'gt:0'],
            'items.*.discount_type' => ['nullable', Rule::in(['percent', 'fixed'])],
            'items.*.discount_value' => ['nullable', 'numeric', 'gte:0'],
            'order_discount' => ['nullable', 'numeric', 'gte:0'],
            'order_discount_type' => ['nullable', Rule::in(['fixed', 'percent'])],
            'hold_reason' => ['nullable', 'string', 'max:500'],
            'note' => ['nullable', 'string', 'max:2000'],
            'price_list' => ['nullable', Rule::in(['retail', 'wholesale'])],
        ];
    }
}
