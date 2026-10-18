<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Tax;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class TaxService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Tax
    {
        return DB::transaction(function () use ($actor, $attributes): Tax {
            $tax = new Tax;
            $tax->company_id = $this->companyId($actor);
            $tax->fill($this->sanitized($attributes));
            $tax->save();

            AuditLogger::record($actor, 'Tax Created', 'tax', $tax->id, $tax->company_id, $actor->branch_id, [], $tax->fresh()?->toArray() ?? []);

            return $tax->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Tax $tax, array $attributes): Tax
    {
        return DB::transaction(function () use ($actor, $tax, $attributes): Tax {
            $old = $tax->toArray();
            $tax->fill($this->sanitized($attributes));
            $tax->save();

            AuditLogger::record($actor, 'Tax Updated', 'tax', $tax->id, $tax->company_id, $actor->branch_id, $old, array_diff_assoc($tax->fresh()->toArray(), $old));

            return $tax->refresh();
        });
    }

    public function delete(User $actor, Tax $tax): void
    {
        DB::transaction(function () use ($actor, $tax): void {
            $old = $tax->toArray();
            $taxId = $tax->id;
            $companyId = $tax->company_id;
            $tax->delete();
            AuditLogger::record($actor, 'Tax Deleted', 'tax', $taxId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function updateStatus(User $actor, Tax $tax, bool $active): Tax
    {
        $tax->is_active = $active;
        $tax->save();
        AuditLogger::record($actor, 'Tax Status Changed', 'tax', $tax->id, $tax->company_id, $actor->branch_id, [], $tax->only('is_active'));

        return $tax->refresh();
    }

    /** @param array<int, int> $productIds */
    public function syncProducts(User $actor, Tax $tax, array $productIds): void
    {
        $count = Product::query()->where('company_id', $tax->company_id)->whereKey($productIds)->count();

        if ($count !== count(array_unique($productIds))) {
            throw ValidationException::withMessages(['product_ids' => 'One or more selected products do not belong to this company.']);
        }

        $tax->products()->sync(array_values(array_unique($productIds)));
        AuditLogger::record($actor, 'Tax Products Assigned', 'tax', $tax->id, $tax->company_id, $actor->branch_id, [], ['product_ids' => $productIds]);
    }

    private function companyId(User $actor): int
    {
        abort_unless($actor->company_id !== null, 422, 'A company must be selected.');

        return $actor->company_id;
    }

    /** @param array<string, mixed> $attributes */
    private function sanitized(array $attributes): array
    {
        return [
            'name' => $attributes['name'],
            'code' => $attributes['code'] ?? null,
            'rate' => $attributes['rate'],
            'type' => $attributes['type'] ?? 'percentage',
            'is_compound' => (bool) ($attributes['is_compound'] ?? false),
            'is_active' => (bool) ($attributes['is_active'] ?? true),
        ];
    }
}
