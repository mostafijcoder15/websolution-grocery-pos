<?php

namespace App\Http\Requests\Warehouse;

use App\Models\WarehouseLocation;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreWarehouseLocationRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', WarehouseLocation::class) ?? false;
    }

    protected function prepareForValidation(): void
    {
        foreach (['zone', 'aisle', 'rack', 'shelf', 'bin', 'location_code'] as $field) {
            $this->merge([$field => $this->filled($field) ? trim((string) $this->input($field)) : null]);
        }
    }

    public function rules(): array
    {
        return [
            'zone' => ['nullable', 'string', 'max:50'],
            'aisle' => ['nullable', 'string', 'max:50'],
            'rack' => ['nullable', 'string', 'max:50'],
            'shelf' => ['nullable', 'string', 'max:50'],
            'bin' => ['nullable', 'string', 'max:50'],
            'location_code' => ['required', 'string', 'max:100', Rule::unique('warehouse_locations', 'location_code')->where(fn ($query) => $query->where('warehouse_id', $this->route('warehouse')->id))],
            'capacity' => ['nullable', 'numeric', 'min:0'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }
}
