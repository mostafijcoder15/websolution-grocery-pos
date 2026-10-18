<?php

namespace App\Http\Requests\Category;

use App\Models\Category;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StoreCategoryRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Category::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a category.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
            'slug' => $this->filled('slug') ? Str::slug((string) $this->input('slug')) : null,
            'icon' => $this->filled('icon') ? strtolower(trim((string) $this->input('icon'))) : null,
            'tax_profile' => $this->filled('tax_profile') ? trim((string) $this->input('tax_profile')) : null,
            'parent_id' => $this->input('parent_id') ?: null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'name' => ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()],
            'parent_id' => ['nullable', 'integer', Rule::exists('categories', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId()))],
            'slug' => ['nullable', 'string', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $this->uniqueSlugRule()],
            'image' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'icon' => ['nullable', 'string', 'max:100', 'regex:/^[a-z0-9-]+$/'],
            'sort_order' => ['nullable', 'integer', 'min:0', 'max:999999'],
            'tax_profile' => ['nullable', 'string', 'max:50'],
            'require_expiry_entry' => ['sometimes', 'boolean'],
            'require_batch_entry' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'Category name must be at least 2 characters.',
            'parent_id.exists' => 'The selected parent category is not available for this company.',
            'slug.regex' => 'Slug may only contain lowercase letters, numbers and hyphens.',
            'image.image' => 'Category image must be a valid image file.',
            'image.mimes' => 'Category image must be a JPG, PNG or WebP file.',
            'image.max' => 'Category image must not exceed 2 MB.',
            'icon.regex' => 'Icon must be a valid icon identifier (lowercase letters, numbers and hyphens).',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }

    protected function uniqueNameRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $query = Category::query()
                ->where('company_id', $companyId)
                ->where('name', $value);

            $parentId = $this->input('parent_id');
            if ($parentId) {
                $query->where('parent_id', (int) $parentId);
            } else {
                $query->whereNull('parent_id');
            }

            if ($query->exists()) {
                $fail('A category with this name already exists under the selected parent.');
            }
        };
    }

    protected function uniqueSlugRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            if ($value === null || $value === '') {
                return;
            }

            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Category::query()
                ->where('company_id', $companyId)
                ->where('slug', $value)
                ->exists();

            if ($exists) {
                $fail('This slug is already in use. It will be adjusted automatically if left empty.');
            }
        };
    }
}
