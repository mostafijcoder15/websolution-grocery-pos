<?php

namespace App\Http\Requests\Purchase;

use App\Models\PurchaseReceiving;
use App\Services\PurchaseService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StorePurchaseReceivingRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', PurchaseReceiving::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to receive purchases.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'purchase_id' => $this->input('purchase_id') ? (int) $this->input('purchase_id') : null,
            'purchase_order_id' => $this->input('purchase_order_id') ? (int) $this->input('purchase_order_id') : null,
            'warehouse_id' => $this->input('warehouse_id') ? (int) $this->input('warehouse_id') : null,
            'received_date' => $this->input('received_date') ?: today()->toDateString(),
            'note' => $this->filled('note') ? trim((string) $this->input('note')) : null,
            'paid_amount' => $this->filled('paid_amount') ? (string) $this->input('paid_amount') : '0',
            'payment_method' => $this->filled('payment_method') ? strtolower(trim((string) $this->input('payment_method'))) : null,
            'payment_note' => $this->filled('payment_note') ? trim((string) $this->input('payment_note')) : null,
        ]);

        $items = $this->input('items');

        if (is_array($items)) {
            $this->merge([
                'items' => array_map(function ($item): array {
                    $item = is_array($item) ? $item : [];

                    return [
                        ...$item,
                        'batch_no' => isset($item['batch_no']) && trim((string) $item['batch_no']) !== '' ? trim((string) $item['batch_no']) : null,
                        'storage_location' => isset($item['storage_location']) && trim((string) $item['storage_location']) !== '' ? trim((string) $item['storage_location']) : null,
                        'manufacturing_date' => $item['manufacturing_date'] ?? null,
                        'expiry_date' => $item['expiry_date'] ?? null,
                        'best_before_date' => $item['best_before_date'] ?? null,
                    ];
                }, $items),
            ]);
        }
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'purchase_id' => ['nullable', 'integer', 'required_without:purchase_order_id', Rule::exists('purchases', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId))->whereNull('deleted_at'))],
            'purchase_order_id' => ['nullable', 'integer', 'required_without:purchase_id', Rule::exists('purchase_orders', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId))->whereNull('deleted_at'))],
            'warehouse_id' => ['nullable', 'integer', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($q) => $q->where('company_id', $companyId)))],
            'received_date' => ['required', 'date', 'before_or_equal:today'],
            'note' => ['nullable', 'string', 'max:2000'],
            'paid_amount' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'payment_method' => ['nullable', Rule::in(PurchaseService::PAYMENT_METHODS)],
            'payment_note' => ['nullable', 'string', 'max:500'],
            'items' => ['required', 'array', 'min:1', 'max:200'],
            'items.*.purchase_item_id' => ['nullable', 'integer'],
            'items.*.purchase_order_item_id' => ['nullable', 'integer'],
            'items.*.received_quantity' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
            'items.*.unit_cost' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'items.*.batch_no' => ['nullable', 'string', 'max:255'],
            'items.*.manufacturing_date' => ['nullable', 'date', 'before_or_equal:today'],
            'items.*.expiry_date' => ['nullable', 'date', 'after:manufacturing_date'],
            'items.*.best_before_date' => ['nullable', 'date'],
            'items.*.storage_location' => ['nullable', 'string', 'max:255'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'purchase_id.exists' => 'The selected purchase is not available for this company.',
            'warehouse_id.exists' => 'The selected warehouse is not available for this company.',
            'items.*.expiry_date.after' => 'Expiry date must be after the manufacturing date.',
        ];
    }
}
