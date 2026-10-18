<?php

namespace App\Services;

use App\Models\Warehouse;
use App\Models\WarehouseLocation;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class WarehouseService
{
    /** @param array<string, mixed> $attributes */
    public function create(array $attributes): Warehouse
    {
        return DB::transaction(fn (): Warehouse => $this->save(new Warehouse, $attributes));
    }

    /** @param array<string, mixed> $attributes */
    public function update(Warehouse $warehouse, array $attributes): Warehouse
    {
        return DB::transaction(fn (): Warehouse => $this->save($warehouse, $attributes));
    }

    /** @param array<string, mixed> $attributes */
    public function saveLocation(Warehouse $warehouse, ?WarehouseLocation $location, array $attributes): WarehouseLocation
    {
        return DB::transaction(function () use ($warehouse, $location, $attributes): WarehouseLocation {
            $model = $location ?? new WarehouseLocation;
            $model->fill([...$attributes, 'company_id' => $warehouse->company_id, 'warehouse_id' => $warehouse->id]);
            $model->save();

            return $model->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    private function save(Warehouse $warehouse, array $attributes): Warehouse
    {
        $isDefault = (bool) ($attributes['is_default'] ?? ($warehouse->exists ? $warehouse->is_default : false));
        $isActive = (bool) ($attributes['is_active'] ?? ($warehouse->exists ? $warehouse->is_active : true));

        if ($isDefault && ! $isActive) {
            throw ValidationException::withMessages(['is_default' => 'A default warehouse must be active.']);
        }

        if ($warehouse->exists && $warehouse->is_default && ! $isActive) {
            throw ValidationException::withMessages(['is_active' => 'Assign another active warehouse as default before deactivating this warehouse.']);
        }

        $attributes['is_default'] = $isDefault;
        $attributes['is_active'] = $isActive;
        $warehouse->fill($attributes);

        if ($isDefault) {
            Warehouse::query()->where('company_id', $warehouse->company_id)->where('id', '<>', $warehouse->id)->update(['is_default' => false]);
        }

        $warehouse->save();

        return $warehouse->refresh();
    }
}
