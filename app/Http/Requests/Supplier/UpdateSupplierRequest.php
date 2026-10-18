<?php

namespace App\Http\Requests\Supplier;

use App\Models\Supplier;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateSupplierRequest extends StoreSupplierRequest
{
    public function authorize(): bool
    {
        $supplier = $this->route('supplier');

        return $supplier instanceof Supplier && ($this->user()?->can('update', $supplier) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this supplier.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['name'] = ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()];

        // Opening balance is set once at creation; later balance moves through the ledger.
        unset($rules['opening_balance'], $rules['opening_balance_date']);

        return $rules;
    }

    protected function uniqueNameRule(): \Closure
    {
        $ignoreId = $this->supplierId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Supplier::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->where('id', '<>', $ignoreId)
                ->exists();

            if ($exists) {
                $fail('A supplier with this name already exists for your company.');
            }
        };
    }

    protected function companyId(): ?int
    {
        $supplier = $this->route('supplier');

        if ($supplier instanceof Supplier) {
            return $supplier->company_id;
        }

        return $this->user()?->company_id;
    }

    private function supplierId(): int
    {
        $supplier = $this->route('supplier');

        return $supplier instanceof Supplier ? $supplier->id : 0;
    }
}
