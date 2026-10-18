<?php

namespace App\Services;

use App\Models\Branch;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BranchService
{
    /** @param array<string, mixed> $attributes */
    public function create(array $attributes): Branch
    {
        return DB::transaction(fn (): Branch => $this->save(new Branch, $attributes));
    }

    /** @param array<string, mixed> $attributes */
    public function update(Branch $branch, array $attributes): Branch
    {
        return DB::transaction(fn (): Branch => $this->save($branch, $attributes));
    }

    /** @param array<string, mixed> $attributes */
    private function save(Branch $branch, array $attributes): Branch
    {
        $isMain = (bool) ($attributes['is_main'] ?? ($branch->exists ? $branch->is_main : false));
        $isActive = (bool) ($attributes['is_active'] ?? ($branch->exists ? $branch->is_active : true));

        if ($isMain && ! $isActive) {
            throw ValidationException::withMessages(['is_active' => 'A main branch must be active.']);
        }

        if ($branch->exists && $branch->is_main && ! $isActive && ! $isMain) {
            $hasReplacement = Branch::query()
                ->where('company_id', $branch->company_id)
                ->where('id', '<>', $branch->id)
                ->where('is_main', true)
                ->where('is_active', true)
                ->exists();

            if (! $hasReplacement) {
                throw ValidationException::withMessages(['is_active' => 'Assign another active main branch before deactivating this branch.']);
            }
        }

        $attributes['is_main'] = $isMain;
        $attributes['is_active'] = $isActive;
        $branch->fill($attributes);

        if ($isMain) {
            Branch::query()->where('company_id', $branch->company_id)->where('id', '<>', $branch->id)->update(['is_main' => false]);
        }

        $branch->save();

        return $branch->refresh();
    }
}
