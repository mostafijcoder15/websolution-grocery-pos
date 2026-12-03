<?php

namespace App\Http\Requests\Pos;

use App\Models\Company;
use App\Models\Sale;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePosSaleRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Sale::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to complete POS sales.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'branch_id' => $this->input('branch_id') ? (int) $this->input('branch_id') : null,
            'warehouse_id' => $this->input('warehouse_id') ? (int) $this->input('warehouse_id') : null,
            'customer_id' => $this->input('customer_id') ? (int) $this->input('customer_id') : null,
            'order_discount' => $this->input('order_discount') !== null && $this->input('order_discount') !== '' ? (string) $this->input('order_discount') : '0',
            'order_discount_type' => $this->input('order_discount_type') === 'percent' ? 'percent' : 'fixed',
            'note' => $this->filled('note') ? trim((string) $this->input('note')) : null,
            'idempotency_key' => $this->filled('idempotency_key') ? trim((string) $this->input('idempotency_key')) : null,
            'price_list' => $this->input('price_list') === 'wholesale' ? 'wholesale' : 'retail',
            'coupon_code' => $this->filled('coupon_code') ? strtoupper(trim((string) $this->input('coupon_code'))) : null,
            'redeem_points' => (int) ($this->input('redeem_points') ?? 0),
            'company_id' => $this->input('company_id') ? (int) $this->input('company_id') : null,
        ]);
    }

    /**
     * Effective tenant for this request: the caller's own company, or the
     * company a platform actor deliberately picked (validated active).
     */
    private function effectiveCompanyId(): ?int
    {
        $companyId = $this->user()?->company_id;

        if ($companyId !== null) {
            return (int) $companyId;
        }

        $requested = (int) $this->input('company_id', 0);

        if ($requested > 0 && Company::query()->whereKey($requested)->where('is_active', true)->exists()) {
            return $requested;
        }

        return null;
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->effectiveCompanyId();

        return [
            'company_id' => ['nullable', 'integer', Rule::exists('companies', 'id')->where('is_active', true)],
            'branch_id' => ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($q) => $q->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'warehouse_id' => ['nullable', 'integer', Rule::exists('warehouses', 'id')->where(fn ($q) => $q->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'customer_id' => ['nullable', 'integer', Rule::exists('customers', 'id')->where(fn ($q) => $q->when($companyId !== null, fn ($qq) => $qq->where('company_id', $companyId)))],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.product_id' => ['required', 'integer'],
            'items.*.variant_id' => ['nullable', 'integer'],
            'items.*.batch_id' => ['nullable', 'integer'],
            'items.*.unit_id' => ['nullable', 'integer'],
            'items.*.quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.unit_price' => ['nullable', 'numeric', 'gt:0'],
            'items.*.discount_type' => ['nullable', Rule::in(['percent', 'fixed'])],
            'items.*.discount_value' => ['nullable', 'numeric', 'gte:0'],
            'items.*.tax_rate' => ['nullable', 'numeric', 'gte:0', 'lte:100'],
            'order_discount' => ['nullable', 'numeric', 'gte:0'],
            'order_discount_type' => ['nullable', Rule::in(['fixed', 'percent'])],
            'payments' => ['required', 'array', 'min:1', 'max:10'],
            'payments.*.method' => ['required', Rule::in(['cash', 'card', 'mobile', 'bank', 'gift_card', 'store_credit', 'other'])],
            'payments.*.amount' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,2})?$/'],
            'payments.*.wallet_provider' => ['nullable', 'string', 'max:50'],
            'payments.*.reference_no' => ['nullable', 'string', 'max:255'],
            'tendered' => ['nullable', 'numeric', 'gte:0'],
            'note' => ['nullable', 'string', 'max:2000'],
            'idempotency_key' => ['nullable', 'string', 'max:64'],
            'price_list' => ['nullable', Rule::in(['retail', 'wholesale'])],
            'hold_id' => ['nullable', 'integer', 'min:1'],
            'coupon_code' => ['nullable', 'string', 'max:50', 'regex:/^[A-Z0-9_-]+$/'],
            'redeem_points' => ['nullable', 'integer', 'min:0', 'max:100000000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'items.required' => 'Add at least one product to complete the sale.',
            'payments.required' => 'Add at least one payment to complete the sale.',
            'payments.*.method.in' => 'One of the payment methods is invalid.',
        ];
    }
}
