<?php

namespace App\Http\Requests\Category;

use App\Models\Category;
use App\Services\CategoryService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\Rule;

class UpdateCategoryRequest extends StoreCategoryRequest
{
    public function authorize(): bool
    {
        $category = $this->route('category');

        return $category instanceof Category && ($this->user()?->can('update', $category) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this category.');
    }

    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();

        $this->merge([
            'remove_image' => $this->boolean('remove_image'),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['parent_id'] = ['nullable', 'integer', Rule::exists('categories', 'id')->where(fn ($query) => $query->where('company_id', $this->companyId())), $this->hierarchyRule()];
        $rules['name'] = ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()];
        $rules['slug'] = ['nullable', 'string', 'max:255', 'regex:/^[a-z0-9]+(?:-[a-z0-9]+)*$/', $this->uniqueSlugRule()];
        $rules['remove_image'] = ['sometimes', 'boolean'];

        return $rules;
    }

    protected function uniqueNameRule(): \Closure
    {
        $ignoreId = $this->categoryId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $query = Category::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->where('id', '<>', $ignoreId);

            $parentId = $this->input('parent_id', $this->currentParentId());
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
        $ignoreId = $this->categoryId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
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
                ->where('id', '<>', $ignoreId)
                ->exists();

            if ($exists) {
                $fail('This slug is already in use.');
            }
        };
    }

    protected function hierarchyRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            if ($value === null || $value === '' || (int) $value === 0) {
                return;
            }

            $category = $this->route('category');

            if (! $category instanceof Category) {
                return;
            }

            if ((int) $value === $category->id) {
                $fail('A category cannot be its own parent.');

                return;
            }

            $descendants = app(CategoryService::class)->descendantIds($category);

            if (in_array((int) $value, $descendants, true)) {
                $fail('A category cannot be moved under one of its own descendants.');
            }
        };
    }

    protected function companyId(): ?int
    {
        $category = $this->route('category');

        if ($category instanceof Category) {
            return $category->company_id;
        }

        return $this->user()?->company_id;
    }

    private function categoryId(): int
    {
        $category = $this->route('category');

        return $category instanceof Category ? $category->id : 0;
    }

    private function currentParentId(): mixed
    {
        $category = $this->route('category');

        return $category instanceof Category ? $category->parent_id : null;
    }
}
