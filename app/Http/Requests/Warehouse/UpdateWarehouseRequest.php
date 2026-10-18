<?php

namespace App\Http\Requests\Warehouse;

use App\Models\Warehouse;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\Rule;

class UpdateWarehouseRequest extends StoreWarehouseRequest
{
    public function authorize(): bool
    {
        $warehouse = $this->route('warehouse');

        return $warehouse instanceof Warehouse && ($this->user()?->can('update', $warehouse) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this warehouse.');
    }

    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();
        $this->merge(['company_id' => $this->route('warehouse')->company_id]);
    }

    protected function companyId(): ?int
    {
        return $this->route('warehouse')->company_id;
    }

    public function rules(): array
    {
        $rules = parent::rules();
        $rules['code'] = ['required', 'string', 'max:50', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('warehouses', 'code')->where(fn ($query) => $query->where('company_id', $this->companyId()))->ignore($this->route('warehouse'))];

        return $rules;
    }
}
