<?php

namespace App\Http\Requests\Warehouse;

use App\Models\WarehouseLocation;
use Illuminate\Validation\Rule;

class UpdateWarehouseLocationRequest extends StoreWarehouseLocationRequest
{
    public function authorize(): bool
    {
        $location = $this->route('location');

        return $location instanceof WarehouseLocation && ($this->user()?->can('update', $location) ?? false);
    }

    public function rules(): array
    {
        $rules = parent::rules();
        $rules['location_code'] = ['required', 'string', 'max:100', Rule::unique('warehouse_locations', 'location_code')->where(fn ($query) => $query->where('warehouse_id', $this->route('warehouse')->id))->ignore($this->route('location'))];

        return $rules;
    }
}
