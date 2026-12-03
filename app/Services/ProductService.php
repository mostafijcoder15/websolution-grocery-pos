<?php

namespace App\Services;

use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\Manufacturer;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\ProductVariant;
use App\Models\Tax;
use App\Models\Unit;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ProductService
{
    public const CODE_PREFIX = 'IT02';

    /**
     * Next auto-generated product code for a company, e.g. IT020001.
     *
     * Soft-deleted products are included, so an archived product's code is never handed out again.
     */
    public function nextCode(int $companyId): string
    {
        $lastSequence = Product::query()
            ->withTrashed()
            ->where('company_id', $companyId)
            ->where('code', 'like', self::CODE_PREFIX.'%')
            ->pluck('code')
            ->reduce(function (int $maximum, string $code): int {
                return preg_match('/^'.self::CODE_PREFIX.'(\d{4,})$/', $code, $matches) === 1
                    ? max($maximum, (int) $matches[1])
                    : $maximum;
            }, 0);

        return sprintf('%s%04d', self::CODE_PREFIX, $lastSequence + 1);
    }

    /**
     * Generate a URL-safe slug that is unique within the company.
     */
    public function uniqueSlug(int $companyId, string $seed, ?int $ignoreId = null): string
    {
        $base = Str::slug($seed, '-', 'en');

        if ($base === '') {
            $base = 'product';
        }

        $base = substr($base, 0, 200);
        $slug = $base;
        $suffix = 2;

        while ($this->slugExists($companyId, $slug, $ignoreId)) {
            $candidate = "{$base}-{$suffix}";
            $slug = substr($candidate, 0, 255);
            $suffix++;
        }

        return $slug;
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<int, UploadedFile|mixed>  $gallery
     */
    public function create(User $actor, array $attributes, ?UploadedFile $image = null, array $gallery = []): Product
    {
        return DB::transaction(function () use ($actor, $attributes, $image, $gallery): Product {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            // Serialises product creation per company so two saves cannot take the same code.
            Company::query()->whereKey($companyId)->lockForUpdate()->firstOrFail();

            $product = new Product;
            $product->company_id = $companyId;
            $product->fill($this->sanitized($attributes));
            $product->code = $this->nextCode($companyId);

            $product->category_id = $this->resolveCategory($companyId, $attributes['category_id'] ?? null)->id;
            $product->brand_id = $this->resolveOptional($attributes['brand_id'] ?? null, fn ($id) => Brand::query()->where('company_id', $companyId)->whereKey($id)->first(), 'brand_id');
            $product->manufacturer_id = $this->resolveOptional($attributes['manufacturer_id'] ?? null, fn ($id) => Manufacturer::query()->where('company_id', $companyId)->whereKey($id)->first(), 'manufacturer_id');
            $product->unit_id = $this->resolveUnit($companyId, $attributes['unit_id'] ?? null, 'unit_id')->id;
            $product->purchase_unit_id = $this->resolveOptional($attributes['purchase_unit_id'] ?? null, fn ($id) => Unit::query()->where('company_id', $companyId)->whereKey($id)->first(), 'purchase_unit_id');
            $product->tax_id = $this->resolveOptional($attributes['tax_id'] ?? null, fn ($id) => Tax::query()->where('company_id', $companyId)->whereKey($id)->first(), 'tax_id');
            $product->slug = $this->uniqueSlug($companyId, (string) ($attributes['slug'] ?? $product->name ?? 'product'));
            $product->created_by = $actor->id;
            $product->updated_by = $actor->id;

            if ($image !== null) {
                $product->image = $image->store("products/{$companyId}", 'public');
            }

            $product->gallery = $this->storeGallery($companyId, $gallery);

            $product->save();

            $this->syncTaxes($companyId, $product, $attributes['tax_ids'] ?? null);

            AuditLogger::record($actor, 'Product Created', 'product', $product->id, $companyId, $actor->branch_id, [], $product->fresh()?->toArray() ?? []);

            return $product->refresh();
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<int, UploadedFile|mixed>  $gallery
     * @param  array<int, string>  $removeGallery
     */
    public function update(User $actor, Product $product, array $attributes, ?UploadedFile $image = null, bool $removeImage = false, array $gallery = [], array $removeGallery = []): Product
    {
        return DB::transaction(function () use ($actor, $product, $attributes, $image, $removeImage, $gallery, $removeGallery): Product {
            $old = $product->toArray();
            $oldImage = $product->getOriginal('image');
            $companyId = $product->company_id;

            $product->fill($this->sanitized($attributes, $product));

            if (array_key_exists('category_id', $attributes) && $attributes['category_id'] !== null) {
                $product->category_id = $this->resolveCategory($companyId, $attributes['category_id'])->id;
            }

            foreach (['brand_id' => Brand::class, 'manufacturer_id' => Manufacturer::class] as $field => $model) {
                if (array_key_exists($field, $attributes)) {
                    $product->{$field} = $this->resolveOptional(
                        $attributes[$field],
                        fn ($id) => $model::query()->where('company_id', $companyId)->whereKey($id)->first(),
                        $field
                    );
                }
            }

            if (array_key_exists('unit_id', $attributes) && $attributes['unit_id'] !== null) {
                $product->unit_id = $this->resolveUnit($companyId, $attributes['unit_id'], 'unit_id')->id;
            }

            if (array_key_exists('purchase_unit_id', $attributes)) {
                $product->purchase_unit_id = $this->resolveOptional(
                    $attributes['purchase_unit_id'],
                    fn ($id) => Unit::query()->where('company_id', $companyId)->whereKey($id)->first(),
                    'purchase_unit_id'
                );
            }

            if (array_key_exists('tax_id', $attributes)) {
                $product->tax_id = $this->resolveOptional(
                    $attributes['tax_id'],
                    fn ($id) => Tax::query()->where('company_id', $companyId)->whereKey($id)->first(),
                    'tax_id'
                );
            }

            $slugSeed = array_key_exists('slug', $attributes) && filled($attributes['slug'])
                ? (string) $attributes['slug']
                : ((array_key_exists('name', $attributes) && $attributes['name'] !== $old['name'])
                    ? (string) $attributes['name']
                    : (string) $product->getOriginal('slug'));
            $product->slug = $this->uniqueSlug($companyId, $slugSeed, $product->id);
            $product->updated_by = $actor->id;

            if ($image !== null) {
                $product->image = $image->store("products/{$companyId}", 'public');
            } elseif ($removeImage) {
                $product->image = null;
            }

            $product->gallery = $this->mergeGallery($companyId, $product->getOriginal('gallery'), $gallery, $removeGallery);

            $product->save();

            if ($image !== null && $oldImage !== null && $oldImage !== $product->image) {
                Storage::disk('public')->delete($oldImage);
            } elseif ($removeImage && $oldImage !== null) {
                Storage::disk('public')->delete($oldImage);
            }

            if (array_key_exists('tax_ids', $attributes)) {
                $this->syncTaxes($companyId, $product, $attributes['tax_ids']);
            }

            $changes = $this->changes($old, $product->fresh()->toArray());
            AuditLogger::record($actor, 'Product Updated', 'product', $product->id, $companyId, $actor->branch_id, $old, $changes);

            return $product->refresh();
        });
    }

    public function delete(User $actor, Product $product): void
    {
        DB::transaction(function () use ($actor, $product): void {
            if ($product->saleItems()->exists()) {
                throw ValidationException::withMessages([
                    'product' => 'This product cannot be archived because it has sales history.',
                ]);
            }

            $old = $product->toArray();
            $productId = $product->id;
            $companyId = $product->company_id;
            $product->delete();

            AuditLogger::record($actor, 'Product Archived', 'product', $productId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function restore(User $actor, Product $product): Product
    {
        return DB::transaction(function () use ($actor, $product): Product {
            $conflict = Product::query()
                ->where('company_id', $product->company_id)
                ->where('id', '!=', $product->id)
                ->where('code', $product->code)
                ->exists();

            if ($conflict) {
                throw ValidationException::withMessages([
                    'product' => 'This product cannot be restored because another active product uses the same code.',
                ]);
            }

            // Mirrors uq_products_company_sku_active: a trashed SKU may have
            // been reused by an active product, which would violate the
            // unique index on restore.
            if ($product->sku !== null && $product->sku !== '') {
                $skuConflict = Product::query()
                    ->where('company_id', $product->company_id)
                    ->where('id', '!=', $product->id)
                    ->where('sku', $product->sku)
                    ->whereNull('deleted_at')
                    ->exists();

                if ($skuConflict) {
                    throw ValidationException::withMessages([
                        'product' => 'This product cannot be restored because another active product uses the same SKU.',
                    ]);
                }
            }

            $product->restore();
            $product->updated_by = $actor->id;
            $product->save();

            AuditLogger::record($actor, 'Product Restored', 'product', $product->id, $product->company_id, $actor->branch_id, [], $product->fresh()?->toArray() ?? []);

            return $product->refresh();
        });
    }

    public function updateStatus(User $actor, Product $product, bool $active): Product
    {
        return DB::transaction(function () use ($actor, $product, $active): Product {
            $old = $product->only('is_active');
            $product->is_active = $active;
            $product->updated_by = $actor->id;
            $product->save();

            AuditLogger::record($actor, 'Product Status Changed', 'product', $product->id, $product->company_id, $actor->branch_id, $old, $product->only('is_active'));

            return $product->refresh();
        });
    }

    /**
     * Full variant SKU following the product convention: {product sku|code}-{suffix}.
     */
    public function variantSku(Product $product, ProductVariant $variant): ?string
    {
        $base = $product->sku ?: $product->code;

        if ($base === null || $base === '' || $variant->sku_suffix === null || $variant->sku_suffix === '') {
            return null;
        }

        return "{$base}-{$variant->sku_suffix}";
    }

    /** @param array<string, mixed> $attributes */
    public function createVariant(User $actor, Product $product, array $attributes): ProductVariant
    {
        return DB::transaction(function () use ($actor, $product, $attributes): ProductVariant {
            $this->assertUniqueSuffix($product, $attributes['sku_suffix'] ?? null);

            $variant = new ProductVariant;
            $variant->product_id = $product->id;
            $variant->fill($this->sanitizedVariant($attributes));
            $variant->save();

            AuditLogger::record($actor, 'Product Variant Created', 'product_variant', $variant->id, $product->company_id, $actor->branch_id, [], $variant->fresh()?->toArray() ?? []);

            return $variant->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function updateVariant(User $actor, Product $product, ProductVariant $variant, array $attributes): ProductVariant
    {
        return DB::transaction(function () use ($actor, $product, $variant, $attributes): ProductVariant {
            abort_unless($variant->product_id === $product->id, 404);

            if (array_key_exists('sku_suffix', $attributes)) {
                $this->assertUniqueSuffix($product, $attributes['sku_suffix'], $variant->id);
            }

            $old = $variant->toArray();
            $variant->fill($this->sanitizedVariant($attributes, $variant));
            $variant->save();

            AuditLogger::record($actor, 'Product Variant Updated', 'product_variant', $variant->id, $product->company_id, $actor->branch_id, $old, $this->changes($old, $variant->fresh()->toArray()));

            return $variant->refresh();
        });
    }

    public function deleteVariant(User $actor, Product $product, ProductVariant $variant): void
    {
        DB::transaction(function () use ($actor, $product, $variant): void {
            abort_unless($variant->product_id === $product->id, 404);

            $old = $variant->toArray();
            $variantId = $variant->id;
            $variant->delete();

            AuditLogger::record($actor, 'Product Variant Deleted', 'product_variant', $variantId, $product->company_id, $actor->branch_id, $old, []);
        });
    }

    /** @param array<string, mixed> $attributes */
    public function createBarcode(User $actor, Product $product, array $attributes): ProductBarcode
    {
        return DB::transaction(function () use ($actor, $product, $attributes): ProductBarcode {
            $this->assertBarcodeAvailable($attributes['code'], (bool) ($attributes['is_active'] ?? true));

            $barcode = new ProductBarcode;
            $barcode->product_id = $product->id;
            $barcode->fill($this->sanitizedBarcode($product, $attributes));

            $wantsPrimary = (bool) ($attributes['is_primary'] ?? false);
            $hasPrimary = $product->barcodes()->where('is_primary', true)->exists();

            if ($wantsPrimary || (! $hasPrimary && $barcode->is_active)) {
                $product->barcodes()->where('is_primary', true)->update(['is_primary' => false]);
                $barcode->is_primary = true;
            }

            try {
                $barcode->save();
            } catch (UniqueConstraintViolationException $e) {
                throw ValidationException::withMessages(['code' => 'This barcode is already assigned to another active product.']);
            }

            AuditLogger::record($actor, 'Product Barcode Added', 'product_barcode', $barcode->id, $product->company_id, $actor->branch_id, [], $barcode->fresh()?->toArray() ?? []);

            return $barcode->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function updateBarcode(User $actor, Product $product, ProductBarcode $barcode, array $attributes): ProductBarcode
    {
        return DB::transaction(function () use ($actor, $product, $barcode, $attributes): ProductBarcode {
            abort_unless($barcode->product_id === $product->id, 404);

            $old = $barcode->toArray();

            $nextActive = array_key_exists('is_active', $attributes) ? (bool) $attributes['is_active'] : $barcode->is_active;
            $nextCode = array_key_exists('code', $attributes) ? (string) $attributes['code'] : $barcode->code;

            if ($nextCode !== $old['code'] || $nextActive) {
                $this->assertBarcodeAvailable($nextCode, $nextActive, $barcode->id);
            }

            $barcode->fill($this->sanitizedBarcode($product, $attributes, $barcode));

            if (array_key_exists('is_primary', $attributes)) {
                if ((bool) $attributes['is_primary']) {
                    abort_unless($barcode->is_active, 422, 'Only an active barcode can be primary.');
                    $product->barcodes()->where('id', '!=', $barcode->id)->where('is_primary', true)->update(['is_primary' => false]);
                    $barcode->is_primary = true;
                } elseif ($barcode->getOriginal('is_primary')) {
                    $this->promoteOldestSibling($product, $barcode->id);
                    $barcode->is_primary = false;
                }
            }

            if (! $barcode->is_active && $barcode->getOriginal('is_primary') && $barcode->is_primary) {
                $this->promoteOldestSibling($product, $barcode->id);
                $barcode->is_primary = false;
            }

            try {
                $barcode->save();
            } catch (UniqueConstraintViolationException $e) {
                throw ValidationException::withMessages(['code' => 'This barcode is already assigned to another active product.']);
            }

            AuditLogger::record($actor, 'Product Barcode Updated', 'product_barcode', $barcode->id, $product->company_id, $actor->branch_id, $old, $this->changes($old, $barcode->fresh()->toArray()));

            return $barcode->refresh();
        });
    }

    public function setBarcodePrimary(User $actor, Product $product, ProductBarcode $barcode): ProductBarcode
    {
        return DB::transaction(function () use ($actor, $product, $barcode): ProductBarcode {
            abort_unless($barcode->product_id === $product->id, 404);
            abort_unless($barcode->is_active, 422, 'Only an active barcode can be primary.');

            $product->barcodes()->where('id', '!=', $barcode->id)->where('is_primary', true)->update(['is_primary' => false]);
            $barcode->is_primary = true;
            $barcode->save();

            AuditLogger::record($actor, 'Product Barcode Set Primary', 'product_barcode', $barcode->id, $product->company_id, $actor->branch_id, [], $barcode->only('is_primary'));

            return $barcode->refresh();
        });
    }

    public function deleteBarcode(User $actor, Product $product, ProductBarcode $barcode): void
    {
        DB::transaction(function () use ($actor, $product, $barcode): void {
            abort_unless($barcode->product_id === $product->id, 404);

            $wasPrimary = (bool) $barcode->is_primary;
            $old = $barcode->toArray();
            $barcodeId = $barcode->id;
            $barcode->delete();

            if ($wasPrimary) {
                $this->promoteOldestSibling($product, $barcodeId);
            }

            AuditLogger::record($actor, 'Product Barcode Removed', 'product_barcode', $barcodeId, $product->company_id, $actor->branch_id, $old, []);
        });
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

    private function resolveCategory(int $companyId, mixed $id): Category
    {
        $category = Category::query()->where('company_id', $companyId)->whereKey((int) ($id ?? 0))->first();

        if ($category === null) {
            throw ValidationException::withMessages(['category_id' => 'The selected category is not available for this company.']);
        }

        return $category;
    }

    private function resolveUnit(int $companyId, mixed $id, string $field): Unit
    {
        $unit = Unit::query()->where('company_id', $companyId)->whereKey((int) ($id ?? 0))->first();

        if ($unit === null) {
            throw ValidationException::withMessages([$field => 'The selected unit is not available for this company.']);
        }

        return $unit;
    }

    /**
     * @param  callable(int): object|null  $resolver
     */
    private function resolveOptional(mixed $id, callable $resolver, string $field): ?int
    {
        if ($id === null || $id === '') {
            return null;
        }

        if ($resolver((int) $id) === null) {
            throw ValidationException::withMessages([$field => 'The selected value is not available for this company.']);
        }

        return (int) $id;
    }

    /**
     * Sync the multi-tax pivot. The primary tax_id is always included so the
     * single-tax column and the pivot never disagree.
     */
    private function syncTaxes(int $companyId, Product $product, mixed $requested): void
    {
        $ids = $requested === null ? ($product->tax_id !== null ? [$product->tax_id] : []) : (is_array($requested) ? $requested : [$requested]);
        $ids = array_values(array_unique(array_map('intval', array_filter($ids, fn ($id) => $id !== null && $id !== ''))));

        if ($product->tax_id !== null && ! in_array($product->tax_id, $ids, true)) {
            $ids[] = $product->tax_id;
        }

        if ($ids !== []) {
            $count = Tax::query()->where('company_id', $companyId)->whereKey($ids)->count();

            if ($count !== count($ids)) {
                throw ValidationException::withMessages(['tax_ids' => 'One or more selected taxes do not belong to this company.']);
            }
        }

        $product->taxes()->sync($ids);
    }

    /**
     * @param  array<int, mixed>  $files
     * @return array<int, string>|null
     */
    private function storeGallery(int $companyId, array $files): ?array
    {
        $paths = [];

        foreach (array_slice($files, 0, 8) as $file) {
            if ($file instanceof UploadedFile) {
                $paths[] = $file->store("products/{$companyId}/gallery", 'public');
            }
        }

        return $paths === [] ? null : $paths;
    }

    /**
     * @param  array<int, mixed>  $files
     * @param  array<int, string>  $remove
     * @return array<int, string>|null
     */
    private function mergeGallery(int $companyId, mixed $existing, array $files, array $remove): ?array
    {
        $kept = is_array($existing) ? array_values($existing) : [];

        if ($remove !== []) {
            $kept = array_values(array_diff($kept, $remove));

            foreach ($remove as $path) {
                if (is_string($path) && $path !== '') {
                    Storage::disk('public')->delete($path);
                }
            }
        }

        foreach ($files as $file) {
            if ($file instanceof UploadedFile && count($kept) < 8) {
                $kept[] = $file->store("products/{$companyId}/gallery", 'public');
            }
        }

        return $kept === [] ? null : array_values($kept);
    }

    private function slugExists(int $companyId, string $slug, ?int $ignoreId = null): bool
    {
        return Product::query()
            ->where('company_id', $companyId)
            ->where('slug', $slug)
            ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->exists();
    }

    /**
     * Array-safe change set for audit logging. array_diff_assoc cannot be
     * used here: models carry JSON-cast arrays (gallery, allergens,
     * nutrition_info) that trigger "Array to string conversion" and would
     * roll back the surrounding transaction.
     *
     * @param  array<string, mixed>  $old
     * @param  array<string, mixed>  $fresh
     * @return array<string, mixed>
     */
    private function changes(array $old, array $fresh): array
    {
        $changes = [];

        foreach ($fresh as $key => $value) {
            $previous = $old[$key] ?? null;

            if (is_array($value) || is_array($previous)) {
                if (json_encode($value) !== json_encode($previous)) {
                    $changes[$key] = $value;
                }
            } elseif ($value != $previous) {
                $changes[$key] = $value;
            }
        }

        return $changes;
    }

    private function assertUniqueSuffix(Product $product, mixed $suffix, ?int $ignoreId = null): void
    {
        if ($suffix === null || $suffix === '') {
            return;
        }

        $exists = ProductVariant::query()
            ->where('product_id', $product->id)
            ->where('sku_suffix', $suffix)
            ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages(['sku_suffix' => 'This SKU suffix is already used by another variant of this product.']);
        }
    }

    private function assertBarcodeAvailable(string $code, bool $active, ?int $ignoreId = null): void
    {
        if (! $active) {
            return;
        }

        $exists = ProductBarcode::query()
            ->where('code', $code)
            ->where('is_active', true)
            ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages(['code' => 'This barcode is already assigned to another active product.']);
        }
    }

    /**
     * Promote the oldest remaining active sibling to primary so a product
     * with active barcodes never ends up without one.
     */
    private function promoteOldestSibling(Product $product, int $excludeId): void
    {
        $sibling = $product->barcodes()
            ->where('id', '!=', $excludeId)
            ->where('is_active', true)
            ->orderBy('id')
            ->first();

        if ($sibling !== null) {
            $sibling->is_primary = true;
            $sibling->save();
        }
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function sanitizedVariant(array $attributes, ?ProductVariant $existing = null): array
    {
        $data = array_intersect_key($attributes, array_fill_keys(['name', 'sku_suffix', 'cost_price', 'selling_price'], true));

        if ($existing === null) {
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
        } elseif (array_key_exists('is_active', $attributes)) {
            $data['is_active'] = (bool) $attributes['is_active'];
        }

        return $data;
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function sanitizedBarcode(Product $product, array $attributes, ?ProductBarcode $existing = null): array
    {
        $data = array_intersect_key($attributes, array_fill_keys(['code', 'type'], true));

        if (array_key_exists('unit_id', $attributes)) {
            $unitId = $attributes['unit_id'];

            if ($unitId === null || $unitId === '') {
                $data['unit_id'] = null;
            } else {
                $unit = Unit::query()->where('company_id', $product->company_id)->whereKey((int) $unitId)->first();

                if ($unit === null) {
                    throw ValidationException::withMessages(['unit_id' => 'The selected unit is not available for this company.']);
                }

                $data['unit_id'] = $unit->id;
            }
        }

        if ($existing === null) {
            $data['is_primary'] = (bool) ($attributes['is_primary'] ?? false);
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
        } else {
            if (array_key_exists('is_active', $attributes)) {
                $data['is_active'] = (bool) $attributes['is_active'];
            }
        }

        return $data;
    }

    /**
     * Strip server-owned fields that must never come from the browser.
     *
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function sanitized(array $attributes, ?Product $existing = null): array
    {
        $allowed = [
            'category_id', 'brand_id', 'manufacturer_id', 'unit_id', 'purchase_unit_id', 'tax_id',
            'code', 'sku', 'name', 'cost_price', 'price', 'wholesale_price', 'discount_price', 'discount_type', 'mrp',
            'reorder_level', 'min_selling_quantity', 'max_discount_percent', 'description',
            'barcode_format', 'tax_inclusive', 'print_barcode_on_label',
            'min_age_required', 'restricted_sale_hours', 'storage_temp_min', 'storage_temp_max',
            'origin_country', 'organic_certified', 'halal_certified', 'contains_allergens',
            'nutrition_info', 'seasonal', 'season_start', 'season_end', 'featured',
        ];

        $data = array_intersect_key($attributes, array_fill_keys($allowed, true));

        foreach (['tax_inclusive', 'print_barcode_on_label', 'organic_certified', 'halal_certified', 'seasonal', 'featured'] as $flag) {
            if (array_key_exists($flag, $data)) {
                $data[$flag] = (bool) $data[$flag];
            }
        }

        if ($existing === null) {
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
        } elseif (array_key_exists('is_active', $attributes)) {
            $data['is_active'] = (bool) $attributes['is_active'];
        }

        return $data;
    }
}
