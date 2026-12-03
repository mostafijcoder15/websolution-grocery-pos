<?php

namespace App\Http\Requests\Product;

use App\Models\Product;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Validator;

class StoreProductRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Product::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a product.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'sku' => $this->filled('sku') ? trim((string) $this->input('sku')) : null,
            'slug' => $this->filled('slug') ? Str::slug((string) $this->input('slug')) : null,
            'category_id' => $this->input('category_id') ?: null,
            'brand_id' => $this->input('brand_id') ?: null,
            'manufacturer_id' => $this->input('manufacturer_id') ?: null,
            'unit_id' => $this->input('unit_id') ?: null,
            'purchase_unit_id' => $this->input('purchase_unit_id') ?: null,
            'tax_id' => $this->input('tax_id') ?: null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'sku' => ['nullable', 'string', 'max:100', $this->uniqueSkuRule()],
            'slug' => ['nullable', 'string', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $this->uniqueSlugRule()],
            'category_id' => ['required', 'integer', Rule::exists('categories', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'brand_id' => ['nullable', 'integer', Rule::exists('brands', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'manufacturer_id' => ['nullable', 'integer', Rule::exists('manufacturers', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'unit_id' => ['required', 'integer', Rule::exists('units', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'purchase_unit_id' => ['nullable', 'integer', Rule::exists('units', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'tax_id' => ['nullable', 'integer', Rule::exists('taxes', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'tax_ids' => ['nullable', 'array'],
            'tax_ids.*' => ['integer', Rule::exists('taxes', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'cost_price' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'price' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'wholesale_price' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'discount_price' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'discount_type' => ['nullable', Rule::in(['fixed', 'percentage'])],
            'mrp' => ['nullable', 'numeric', 'min:0', 'regex:/^\d{1,11}(\.\d{1,4})?$/'],
            'warehouse_id' => ['nullable', 'integer', Rule::exists('warehouses', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'opening_stock' => ['nullable', 'numeric', 'min:0'],
            'reorder_level' => ['nullable', 'numeric', 'min:0'],
            'min_selling_quantity' => ['nullable', 'numeric', 'min:0'],
            'max_discount_percent' => ['nullable', 'numeric', 'min:0', 'max:100'],
            'min_age_required' => ['nullable', 'integer', 'min:0', 'max:120'],
            'tax_inclusive' => ['sometimes', 'boolean'],
            'print_barcode_on_label' => ['sometimes', 'boolean'],
            'organic_certified' => ['sometimes', 'boolean'],
            'halal_certified' => ['sometimes', 'boolean'],
            'seasonal' => ['sometimes', 'boolean'],
            'featured' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            'description' => ['nullable', 'string', 'max:5000'],
            'barcode_format' => ['nullable', 'string', 'max:20'],
            'restricted_sale_hours' => ['nullable', 'string', 'max:50'],
            'origin_country' => ['nullable', 'string', 'max:100'],
            'storage_temp_min' => ['nullable', 'numeric', 'min:-50', 'max:100'],
            'storage_temp_max' => ['nullable', 'numeric', 'min:-50', 'max:100'],
            'season_start' => ['nullable', 'date'],
            'season_end' => ['nullable', 'date'],
            'contains_allergens' => ['nullable', 'array'],
            'contains_allergens.*' => ['string', 'max:100'],
            'nutrition_info' => ['nullable', 'array'],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'gallery' => ['nullable', 'array', 'max:8'],
            'gallery.*' => ['image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
        ];
    }

    public function withValidator(Validator $validator): void
    {
        $validator->after(function (Validator $validator): void {
            $data = $validator->getData();

            if (isset($data['discount_price']) && $data['discount_price'] !== null && isset($data['price']) && $data['price'] !== null) {
                if ((float) $data['discount_price'] >= (float) $data['price']) {
                    $validator->errors()->add('discount_price', 'Discount price must be less than the selling price.');
                }
            }

            if (isset($data['wholesale_price']) && $data['wholesale_price'] !== null && $data['wholesale_price'] !== '' && isset($data['price']) && $data['price'] !== null && $data['price'] !== '') {
                if ((float) $data['wholesale_price'] > (float) $data['price']) {
                    $validator->errors()->add('wholesale_price', 'Wholesale price must not exceed the selling price.');
                }
            }

            if ($this->routeIs('products.store') && (float) ($data['opening_stock'] ?? 0) > 0) {
                if (empty($data['warehouse_id'])) {
                    $validator->errors()->add('warehouse_id', 'Select a warehouse for the opening stock.');
                }
            }

            if (isset($data['season_start']) && isset($data['season_end']) && $data['season_start'] && $data['season_end']) {
                if ($data['season_end'] < $data['season_start']) {
                    $validator->errors()->add('season_end', 'Season end must be on or after season start.');
                }
            }

            if (isset($data['storage_temp_min']) && isset($data['storage_temp_max']) && $data['storage_temp_min'] !== null && $data['storage_temp_max'] !== null) {
                if ((float) $data['storage_temp_max'] < (float) $data['storage_temp_min']) {
                    $validator->errors()->add('storage_temp_max', 'Maximum storage temperature must be at or above the minimum.');
                }
            }
        });
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'code.required' => 'Product code is required.',
            'category_id.exists' => 'The selected category is not available for this company.',
            'brand_id.exists' => 'The selected brand is not available for this company.',
            'manufacturer_id.exists' => 'The selected manufacturer is not available for this company.',
            'unit_id.exists' => 'The selected unit is not available for this company.',
            'purchase_unit_id.exists' => 'The selected purchase unit is not available for this company.',
            'tax_id.exists' => 'The selected tax is not available for this company.',
            'tax_ids.*.exists' => 'One of the selected taxes is not available for this company.',
            'slug.regex' => 'Slug may only contain lowercase letters, numbers and hyphens.',
            'image.image' => 'Product image must be a valid image file.',
            'image.mimes' => 'Product image must be a JPG, PNG or WebP file.',
            'image.max' => 'Product image must not exceed 2 MB.',
            'gallery.max' => 'A maximum of 8 gallery images is allowed.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }

    protected function uniqueCodeRule(?int $ignoreId = null): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $companyId = $this->companyId();

            if ($companyId === null || $value === null || $value === '') {
                return;
            }

            // The (company_id, code) unique index covers soft-deleted rows too,
            // so archived products still block reuse.
            $exists = Product::query()
                ->withTrashed()
                ->where('company_id', $companyId)
                ->where('code', $value)
                ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
                ->exists();

            if ($exists) {
                $fail('This product code is already in use.');
            }
        };
    }

    protected function uniqueSkuRule(?int $ignoreId = null): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            if ($value === null || $value === '') {
                return;
            }

            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            // Mirrors uq_products_company_sku_active: only non-deleted rows compete.
            $exists = Product::query()
                ->where('company_id', $companyId)
                ->where('sku', $value)
                ->whereNull('deleted_at')
                ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
                ->exists();

            if ($exists) {
                $fail('This SKU is already in use by an active product.');
            }
        };
    }

    protected function uniqueSlugRule(?int $ignoreId = null): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            if ($value === null || $value === '') {
                return;
            }

            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Product::query()
                ->where('company_id', $companyId)
                ->where('slug', $value)
                ->when($ignoreId !== null, fn ($query) => $query->where('id', '!=', $ignoreId))
                ->exists();

            if ($exists) {
                $fail('This slug is already in use. It will be adjusted automatically if left empty.');
            }
        };
    }
}
