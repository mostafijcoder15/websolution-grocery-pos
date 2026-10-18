<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Product;
use App\Models\Supplier;
use App\Models\SupplierLedger;
use App\Models\SupplierProduct;
use App\Models\Unit;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class SupplierService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Supplier
    {
        return DB::transaction(function () use ($actor, $attributes): Supplier {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $supplier = new Supplier;
            $supplier->company_id = $companyId;
            $supplier->branch_id = $this->resolveBranchId($companyId, $attributes['branch_id'] ?? null);
            $supplier->fill($this->sanitized($attributes));
            $supplier->address = $this->addressBlock($attributes);
            $supplier->opening_balance = $attributes['opening_balance'] ?? 0;
            $supplier->opening_balance_date = $attributes['opening_balance_date'] ?? null;
            $supplier->current_balance = $supplier->opening_balance;
            $supplier->created_by = $actor->id;
            $supplier->save();

            if (bccomp((string) $supplier->opening_balance, '0', 2) !== 0) {
                $this->recordOpening($actor, $supplier);
            }

            AuditLogger::record($actor, 'Supplier Created', 'supplier', $supplier->id, $companyId, $actor->branch_id, [], $supplier->fresh()?->toArray() ?? []);

            return $supplier->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Supplier $supplier, array $attributes): Supplier
    {
        return DB::transaction(function () use ($actor, $supplier, $attributes): Supplier {
            $old = $supplier->toArray();

            $supplier->branch_id = $this->resolveBranchId($supplier->company_id, $attributes['branch_id'] ?? null);
            $supplier->fill($this->sanitized($attributes, $supplier));

            if ($this->hasAddressInput($attributes)) {
                $supplier->address = $this->addressBlock($attributes);
            }

            $supplier->save();

            $changes = array_diff_assoc($supplier->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Supplier Updated', 'supplier', $supplier->id, $supplier->company_id, $actor->branch_id, $old, $changes);

            return $supplier->refresh();
        });
    }

    public function delete(User $actor, Supplier $supplier): void
    {
        DB::transaction(function () use ($actor, $supplier): void {
            if ($supplier->products()->exists() || $supplier->purchases()->exists()) {
                throw ValidationException::withMessages([
                    'supplier' => 'This supplier cannot be deleted because it is associated with existing business records.',
                ]);
            }

            $old = $supplier->toArray();
            $supplierId = $supplier->id;
            $companyId = $supplier->company_id;

            $supplier->delete();

            AuditLogger::record($actor, 'Supplier Deleted', 'supplier', $supplierId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function updateStatus(User $actor, Supplier $supplier, bool $active): Supplier
    {
        return DB::transaction(function () use ($actor, $supplier, $active): Supplier {
            $old = $supplier->only('is_active');
            $supplier->is_active = $active;
            $supplier->save();

            AuditLogger::record($actor, 'Supplier Status Changed', 'supplier', $supplier->id, $supplier->company_id, $actor->branch_id, $old, $supplier->only('is_active'));

            return $supplier->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function attachProduct(User $actor, Supplier $supplier, array $attributes): SupplierProduct
    {
        return DB::transaction(function () use ($actor, $supplier, $attributes): SupplierProduct {
            $product = $this->resolveProduct($supplier->company_id, $attributes['product_id'] ?? null);
            $packUnit = $this->resolvePackUnit($supplier->company_id, $attributes['pack_unit_id'] ?? null);

            if ($supplier->products()->where('product_id', $product->id)->exists()) {
                throw ValidationException::withMessages([
                    'product_id' => 'This product is already linked to the supplier.',
                ]);
            }

            $link = new SupplierProduct;
            $link->company_id = $supplier->company_id;
            $link->supplier_id = $supplier->id;
            $link->product_id = $product->id;
            $link->fill($this->sanitizedLink($attributes));
            $link->pack_unit_id = $packUnit?->id;
            $link->save();

            if ($link->is_preferred) {
                $this->applyPreferred($supplier, $link);
            }

            AuditLogger::record($actor, 'Supplier Product Linked', 'supplier_product', $link->id, $supplier->company_id, $actor->branch_id, [], $link->fresh()?->toArray() ?? []);

            return $link->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function updateProductLink(User $actor, Supplier $supplier, SupplierProduct $link, array $attributes): SupplierProduct
    {
        return DB::transaction(function () use ($actor, $supplier, $link, $attributes): SupplierProduct {
            abort_unless($link->supplier_id === $supplier->id, 404);

            $old = $link->toArray();
            $packUnit = array_key_exists('pack_unit_id', $attributes)
                ? $this->resolvePackUnit($supplier->company_id, $attributes['pack_unit_id'])
                : $link->packUnit;

            $link->fill($this->sanitizedLink($attributes));
            $link->pack_unit_id = $packUnit?->id;
            $link->save();

            if (($attributes['is_preferred'] ?? false) === true) {
                $this->applyPreferred($supplier, $link->refresh());
            }

            AuditLogger::record($actor, 'Supplier Product Updated', 'supplier_product', $link->id, $supplier->company_id, $actor->branch_id, $old, array_diff_assoc($link->fresh()->toArray(), $old));

            return $link->refresh();
        });
    }

    public function detachProduct(User $actor, Supplier $supplier, SupplierProduct $link): void
    {
        DB::transaction(function () use ($actor, $supplier, $link): void {
            abort_unless($link->supplier_id === $supplier->id, 404);

            $old = $link->toArray();
            $linkId = $link->id;

            $link->delete();

            AuditLogger::record($actor, 'Supplier Product Unlinked', 'supplier_product', $linkId, $supplier->company_id, $actor->branch_id, $old, []);
        });
    }

    public function markPreferred(User $actor, Supplier $supplier, SupplierProduct $link): SupplierProduct
    {
        return DB::transaction(function () use ($actor, $supplier, $link): SupplierProduct {
            abort_unless($link->supplier_id === $supplier->id, 404);

            $this->applyPreferred($supplier, $link);

            AuditLogger::record($actor, 'Supplier Preferred Product Changed', 'supplier', $supplier->id, $supplier->company_id, $actor->branch_id, [], ['preferred_product_id' => $link->product_id]);

            return $link->refresh();
        });
    }

    private function applyPreferred(Supplier $supplier, SupplierProduct $link): void
    {
        SupplierProduct::query()->where('supplier_id', $supplier->id)->where('id', '<>', $link->id)->update(['is_preferred' => false]);
        $link->is_preferred = true;
        $link->save();
    }

    private function recordOpening(User $actor, Supplier $supplier): void
    {
        SupplierLedger::query()->create([
            'company_id' => $supplier->company_id,
            'supplier_id' => $supplier->id,
            'type' => 'opening',
            'amount' => $supplier->opening_balance,
            'balance_before' => 0,
            'balance_after' => $supplier->opening_balance,
            'note' => 'Opening balance',
            'created_by' => $actor->id,
        ]);
    }

    private function resolveCompanyId(User $actor, mixed $requested): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        $companyId = (int) ($requested ?? 0);
        abort_unless($companyId > 0, 422, 'A company must be selected.');

        return $companyId;
    }

    private function resolveBranchId(int $companyId, mixed $branchId): ?int
    {
        if ($branchId === null || (int) $branchId === 0) {
            return null;
        }

        $branch = Branch::query()->where('company_id', $companyId)->whereKey((int) $branchId)->first();

        abort_unless($branch !== null, 422, 'The selected branch is not available for this company.');

        return $branch->id;
    }

    private function resolveProduct(int $companyId, mixed $productId): Product
    {
        $product = Product::query()->where('company_id', $companyId)->whereKey((int) ($productId ?? 0))->first();

        abort_unless($product !== null, 422, 'The selected product is not available for this company.');

        return $product;
    }

    private function resolvePackUnit(int $companyId, mixed $unitId): ?Unit
    {
        if ($unitId === null || (int) $unitId === 0) {
            return null;
        }

        $unit = Unit::query()->where('company_id', $companyId)->whereKey((int) $unitId)->first();

        abort_unless($unit !== null, 422, 'The selected pack unit is not available for this company.');

        return $unit;
    }

    /** @param array<string, mixed> $attributes @return array<string, mixed> */
    private function sanitized(array $attributes, ?Supplier $existing = null): array
    {
        $data = array_intersect_key($attributes, [
            'name' => true,
            'contact_name' => true,
            'email' => true,
            'phone' => true,
            'tax_id' => true,
            'credit_limit' => true,
            'payment_terms_days' => true,
            'lead_time_days' => true,
            'minimum_order_amount' => true,
            'bank_name' => true,
            'bank_account_number' => true,
            'bank_routing_number' => true,
            'payment_method_preference' => true,
            'website' => true,
            'notes' => true,
        ]);

        if ($existing === null) {
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
        } elseif (array_key_exists('is_active', $attributes)) {
            $data['is_active'] = (bool) $attributes['is_active'];
        }

        return $data;
    }

    /** @param array<string, mixed> $attributes */
    private function hasAddressInput(array $attributes): bool
    {
        foreach (['address_line', 'address_city', 'address_state', 'address_postal_code', 'address_country'] as $key) {
            if (array_key_exists($key, $attributes)) {
                return true;
            }
        }

        return false;
    }

    /** @param array<string, mixed> $attributes @return array<string, string|null>|null */
    private function addressBlock(array $attributes): ?array
    {
        $block = [
            'line' => $attributes['address_line'] ?? null,
            'city' => $attributes['address_city'] ?? null,
            'state' => $attributes['address_state'] ?? null,
            'postal_code' => $attributes['address_postal_code'] ?? null,
            'country' => $attributes['address_country'] ?? null,
        ];

        foreach ($block as $value) {
            if ($value !== null && $value !== '') {
                return $block;
            }
        }

        return null;
    }

    /** @param array<string, mixed> $attributes @return array<string, mixed> */
    private function sanitizedLink(array $attributes): array
    {
        $data = array_intersect_key($attributes, [
            'supplier_product_code' => true,
            'supplier_product_name' => true,
            'pack_size' => true,
            'unit_cost' => true,
            'lead_time_days' => true,
            'min_order_qty' => true,
        ]);

        if (array_key_exists('is_preferred', $attributes)) {
            $data['is_preferred'] = (bool) $attributes['is_preferred'];
        }

        return $data;
    }
}
