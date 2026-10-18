<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\PriceChangeHistory;
use App\Models\Product;
use App\Models\ProductPrice;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class ProductPriceService
{
    public const TYPES = ['retail', 'wholesale', 'branch'];

    public const STATUSES = ['draft', 'pending_approval', 'approved', 'rejected'];

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): ProductPrice
    {
        return DB::transaction(function () use ($actor, $attributes): ProductPrice {
            $product = $this->resolveProduct($actor, $attributes['product_id'] ?? null);
            $branch = $this->resolveBranch($product->company_id, $attributes['price_type'], $attributes['branch_id'] ?? null);

            $this->assertNoOverlap($product->id, $attributes['price_type'], $branch?->id, $attributes['effective_from'] ?? null, $attributes['effective_to'] ?? null);

            $price = new ProductPrice;
            $price->product_id = $product->id;
            $price->price_type = $attributes['price_type'];
            $price->branch_id = $branch?->id;
            $price->effective_from = $attributes['effective_from'] ?? today()->toDateString();
            $price->effective_to = $attributes['effective_to'] ?? null;
            $price->price = $attributes['price'];
            $price->status = $attributes['status'] ?? 'pending_approval';
            $price->created_by = $actor->id;

            if ($price->status === 'approved') {
                $price->approved_by = $actor->id;
                $price->approved_at = now();
            }

            $price->save();

            $this->recordHistory($actor, $product->company_id, $product->id, $price->price_type, '0', (string) $price->price, $attributes['change_reason'] ?? null, $price->effective_from?->toDateString());
            $this->refreshProductBasePrice($product->id, $price->price_type);

            AuditLogger::record($actor, 'Product Price Created', 'product_price', $price->id, $product->company_id, $actor->branch_id, [], $price->fresh()?->toArray() ?? []);

            return $price->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, ProductPrice $price, array $attributes): ProductPrice
    {
        return DB::transaction(function () use ($actor, $price, $attributes): ProductPrice {
            $old = $price->toArray();
            $oldPrice = (string) $price->price;

            $branch = array_key_exists('branch_id', $attributes) && $attributes['branch_id']
                ? $this->resolveBranch($price->product->company_id, $price->price_type, $attributes['branch_id'])
                : $price->branch;

            $effectiveFrom = array_key_exists('effective_from', $attributes) && $attributes['effective_from']
                ? $attributes['effective_from']
                : $price->effective_from?->toDateString() ?? today()->toDateString();
            $effectiveTo = array_key_exists('effective_to', $attributes) ? $attributes['effective_to'] : $price->effective_to?->toDateString();

            $this->assertNoOverlap($price->product_id, $price->price_type, $branch?->id, $effectiveFrom, $effectiveTo, $price->id);

            $price->branch_id = $branch?->id;
            $price->effective_from = $effectiveFrom;
            $price->effective_to = $effectiveTo;

            if (array_key_exists('price', $attributes)) {
                $price->price = $attributes['price'];
            }

            if (array_key_exists('status', $attributes) && $attributes['status'] !== null && $attributes['status'] !== '') {
                $price->status = $attributes['status'];

                if ($price->status === 'approved' && $price->approved_at === null) {
                    $price->approved_by = $actor->id;
                    $price->approved_at = now();
                }
            }

            $price->save();

            if (array_key_exists('price', $attributes) && bccomp((string) $price->price, $oldPrice, 4) !== 0) {
                $this->recordHistory($actor, $price->product->company_id, $price->product_id, $price->price_type, $oldPrice, (string) $price->price, $attributes['change_reason'] ?? null, $price->effective_from?->toDateString());
            }

            $this->refreshProductBasePrice($price->product_id, $price->price_type);

            $changes = array_diff_assoc($price->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Product Price Updated', 'product_price', $price->id, $price->product->company_id, $actor->branch_id, $old, $changes);

            return $price->refresh();
        });
    }

    public function delete(User $actor, ProductPrice $price): void
    {
        if ($price->status === 'approved') {
            throw ValidationException::withMessages(['price' => 'Approved prices cannot be deleted. Reject the price first.']);
        }

        DB::transaction(function () use ($actor, $price): void {
            $old = $price->toArray();
            $priceId = $price->id;
            $companyId = $price->product->company_id;

            $price->delete();

            AuditLogger::record($actor, 'Product Price Deleted', 'product_price', $priceId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function approve(User $actor, ProductPrice $price): ProductPrice
    {
        return DB::transaction(function () use ($actor, $price): ProductPrice {
            $old = $price->toArray();

            $this->assertNoOverlap(
                $price->product_id,
                $price->price_type,
                $price->branch_id,
                $price->effective_from?->toDateString(),
                $price->effective_to?->toDateString(),
                $price->id
            );

            $price->status = 'approved';
            $price->approved_by = $actor->id;
            $price->approved_at = now();
            $price->save();

            $this->refreshProductBasePrice($price->product_id, $price->price_type);

            AuditLogger::record($actor, 'Product Price Approved', 'product_price', $price->id, $price->product->company_id, $actor->branch_id, $old, $price->fresh()->only('status'));

            return $price->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function reject(User $actor, ProductPrice $price, array $attributes = []): ProductPrice
    {
        return DB::transaction(function () use ($actor, $price, $attributes): ProductPrice {
            $old = $price->toArray();

            $price->status = 'rejected';
            $price->save();

            if (($attributes['change_reason'] ?? null) !== null) {
                $this->recordHistory($actor, $price->product->company_id, $price->product_id, $price->price_type, (string) $price->price, (string) $price->price, $attributes['change_reason'], today()->toDateString());
            }

            $this->refreshProductBasePrice($price->product_id, $price->price_type);

            AuditLogger::record($actor, 'Product Price Rejected', 'product_price', $price->id, $price->product->company_id, $actor->branch_id, $old, $price->fresh()->only('status'));

            return $price->refresh();
        });
    }

    private function resolveProduct(User $actor, mixed $productId): Product
    {
        $product = Product::query()->whereKey((int) ($productId ?? 0))->first();

        abort_unless($product !== null, 422, 'The selected product is not available.');

        abort_unless($actor->isPlatform() || $actor->company_id === $product->company_id, 403, 'The selected product belongs to another company.');

        return $product;
    }

    private function resolveBranch(int $companyId, string $priceType, mixed $branchId): ?Branch
    {
        if ($priceType === 'branch') {
            abort_unless($branchId !== null && (int) $branchId > 0, 422, 'A branch is required for branch pricing.');

            $branch = Branch::query()->where('company_id', $companyId)->whereKey((int) $branchId)->first();

            abort_unless($branch !== null, 422, 'The selected branch is not available for this company.');

            if (! $branch->is_active) {
                throw ValidationException::withMessages(['branch_id' => 'The selected branch is inactive.']);
            }

            return $branch;
        }

        if ($branchId !== null && (int) $branchId > 0) {
            throw ValidationException::withMessages(['branch_id' => 'Branch must be empty for retail and wholesale pricing.']);
        }

        return null;
    }

    /**
     * Prevent two active price rows for the same product, type and branch
     * from covering overlapping effective dates. Rejected rows are ignored.
     */
    private function assertNoOverlap(int $productId, string $priceType, ?int $branchId, mixed $from, mixed $to, ?int $ignoreId = null): void
    {
        $fromDate = $from !== null && $from !== '' ? (string) $from : null;
        $toDate = $to !== null && $to !== '' ? (string) $to : null;

        $candidates = ProductPrice::query()
            ->where('product_id', $productId)
            ->where('price_type', $priceType)
            ->when($branchId === null, fn ($query) => $query->whereNull('branch_id'), fn ($query) => $query->where('branch_id', $branchId))
            ->where('status', '<>', 'rejected')
            ->when($ignoreId !== null, fn ($query) => $query->where('id', '<>', $ignoreId))
            ->get(['effective_from', 'effective_to']);

        foreach ($candidates as $candidate) {
            $candidateFrom = $candidate->effective_from?->toDateString();
            $candidateTo = $candidate->effective_to?->toDateString();

            $overlaps = ($fromDate === null || $candidateTo === null || $fromDate <= $candidateTo)
                && ($toDate === null || $candidateFrom === null || $toDate >= $candidateFrom);

            if ($overlaps) {
                throw ValidationException::withMessages([
                    'effective_from' => 'Another price for this product, type and branch already covers these dates.',
                ]);
            }
        }
    }

    /**
     * Derive the product catalog columns from the latest approved,
     * currently-effective company-wide retail/wholesale price so the POS
     * keeps working off the product record. Deriving (instead of copying
     * the edited row) keeps the catalog correct when a price is rejected,
     * moved out of its effective window, or superseded: the newest
     * applicable row wins, and branch-specific rows never touch the
     * company-wide columns.
     */
    private function refreshProductBasePrice(int $productId, string $priceType): void
    {
        $column = match ($priceType) {
            'retail' => 'price',
            'wholesale' => 'wholesale_price',
            default => null,
        };

        if ($column === null) {
            return;
        }

        $today = today()->toDateString();

        $latest = ProductPrice::query()
            ->where('product_id', $productId)
            ->where('price_type', $priceType)
            ->whereNull('branch_id')
            ->where('status', 'approved')
            ->where('effective_from', '<=', $today)
            ->where(fn ($query) => $query->whereNull('effective_to')->orWhere('effective_to', '>=', $today))
            ->orderByDesc('effective_from')
            ->orderByDesc('id')
            ->first(['price']);

        if ($latest !== null) {
            Product::query()->whereKey($productId)->update([$column => $latest->price]);
        }
    }

    private function recordHistory(User $actor, int $companyId, int $productId, string $priceType, string $oldPrice, string $newPrice, ?string $reason, ?string $effectiveDate): void
    {
        PriceChangeHistory::query()->create([
            'company_id' => $companyId,
            'product_id' => $productId,
            'price_type' => $priceType,
            'old_price' => $oldPrice,
            'new_price' => $newPrice,
            'change_reason' => $reason,
            'effective_date' => $effectiveDate ?? today()->toDateString(),
            'changed_by' => $actor->id,
        ]);
    }
}
