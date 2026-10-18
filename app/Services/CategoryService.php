<?php

namespace App\Services;

use App\Models\Category;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class CategoryService
{
    /**
     * Generate a URL-safe slug that is unique within the company.
     */
    public function uniqueSlug(int $companyId, string $seed, ?int $ignoreId = null): string
    {
        $base = Str::slug($seed, '-', 'en');

        if ($base === '') {
            $base = 'category';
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

    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes, ?UploadedFile $image = null): Category
    {
        return DB::transaction(function () use ($actor, $attributes, $image): Category {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $category = new Category;
            $category->company_id = $companyId;
            $category->fill($this->sanitized($attributes));

            $parent = $this->resolveParent($companyId, $attributes['parent_id'] ?? null);
            $category->parent_id = $parent?->id;
            $category->level = $parent ? $parent->level + 1 : 0;
            $category->slug = $this->uniqueSlug($companyId, (string) ($attributes['slug'] ?? $category->name ?? 'category'));

            if ($image !== null) {
                $category->image = $image->store("categories/{$companyId}", 'public');
            }

            $category->save();

            AuditLogger::record($actor, 'Category Created', 'category', $category->id, $companyId, $actor->branch_id, [], $category->fresh()?->toArray() ?? []);

            return $category->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Category $category, array $attributes, ?UploadedFile $image = null, bool $removeImage = false): Category
    {
        return DB::transaction(function () use ($actor, $category, $attributes, $image, $removeImage): Category {
            $old = $category->toArray();
            $oldParentId = $category->parent_id;

            $category->fill($this->sanitized($attributes, $category));

            $parent = $this->resolveParent($category->company_id, array_key_exists('parent_id', $attributes) ? $attributes['parent_id'] : $category->parent_id, $category);
            $category->parent_id = $parent?->id;

            $newLevel = $parent ? $parent->level + 1 : 0;
            $levelShift = $newLevel - (int) $category->level;
            $category->level = $newLevel;

            $slugSeed = array_key_exists('slug', $attributes) && filled($attributes['slug'])
                ? (string) $attributes['slug']
                : ((array_key_exists('name', $attributes) && $attributes['name'] !== $old['name'])
                    ? (string) $attributes['name']
                    : (string) $category->getOriginal('slug'));
            $category->slug = $this->uniqueSlug($category->company_id, $slugSeed, $category->id);

            $oldImage = $category->getOriginal('image');

            if ($image !== null) {
                $category->image = $image->store("categories/{$category->company_id}", 'public');
            } elseif ($removeImage) {
                $category->image = null;
            }

            $category->save();

            if ($image !== null && $oldImage !== null && $oldImage !== $category->image) {
                Storage::disk('public')->delete($oldImage);
            } elseif ($removeImage && $oldImage !== null) {
                Storage::disk('public')->delete($oldImage);
            }

            if ($levelShift !== 0) {
                $this->shiftDescendantLevels($category, $levelShift);
            }

            $changes = array_diff_assoc($category->fresh()->toArray(), $old);
            $action = $oldParentId !== $category->parent_id ? 'Category Parent Changed' : 'Category Updated';
            AuditLogger::record($actor, $action, 'category', $category->id, $category->company_id, $actor->branch_id, $old, $changes);

            return $category->refresh();
        });
    }

    public function delete(User $actor, Category $category): void
    {
        DB::transaction(function () use ($actor, $category): void {
            if ($category->children()->exists()) {
                throw ValidationException::withMessages([
                    'category' => 'This category cannot be deleted because it contains child categories. Please move or delete the child categories first.',
                ]);
            }

            if ($category->products()->exists()) {
                throw ValidationException::withMessages([
                    'category' => 'This category cannot be deleted because products are associated with it.',
                ]);
            }

            $old = $category->toArray();
            $image = $category->image;
            $companyId = $category->company_id;
            $categoryId = $category->id;

            $category->delete();

            if ($image !== null) {
                Storage::disk('public')->delete($image);
            }

            AuditLogger::record($actor, 'Category Deleted', 'category', $categoryId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function updateStatus(User $actor, Category $category, bool $active): Category
    {
        return DB::transaction(function () use ($actor, $category, $active): Category {
            $old = $category->only('is_active');
            $category->is_active = $active;
            $category->save();

            AuditLogger::record($actor, 'Category Status Changed', 'category', $category->id, $category->company_id, $actor->branch_id, $old, $category->only('is_active'));

            return $category->refresh();
        });
    }

    /**
     * All descendant IDs of the given category (same company), used to
     * prevent circular parent assignments.
     *
     * @return array<int>
     */
    public function descendantIds(Category $category): array
    {
        $ids = [];
        $queue = [$category->id];

        while ($queue !== []) {
            $current = array_pop($queue);
            $children = Category::query()
                ->where('company_id', $category->company_id)
                ->where('parent_id', $current)
                ->pluck('id')
                ->all();

            foreach ($children as $childId) {
                $ids[] = $childId;
                $queue[] = $childId;
            }
        }

        return $ids;
    }

    /**
     * Ordered ancestor chain (root first) for hierarchy display.
     *
     * @return array<int, Category>
     */
    public function ancestors(Category $category): array
    {
        $chain = [];
        $current = $category->parent;

        $guard = 0;
        while ($current !== null && $guard++ < 50) {
            array_unshift($chain, $current);
            $current = $current->parent;
        }

        return $chain;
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

    private function resolveParent(int $companyId, mixed $parentId, ?Category $self = null): ?Category
    {
        if ($parentId === null || $parentId === '' || (int) $parentId === 0) {
            return null;
        }

        $parent = Category::query()
            ->where('company_id', $companyId)
            ->whereKey((int) $parentId)
            ->first();

        abort_unless($parent !== null, 422, 'The selected parent category is invalid.');

        if ($self !== null) {
            abort_if($parent->id === $self->id, 422, 'A category cannot be its own parent.');
            abort_if(in_array($parent->id, $this->descendantIds($self), true), 422, 'A category cannot be moved under one of its own descendants.');
        }

        return $parent;
    }

    private function shiftDescendantLevels(Category $category, int $shift): void
    {
        $queue = Category::query()
            ->where('company_id', $category->company_id)
            ->where('parent_id', $category->id)
            ->pluck('id')
            ->all();

        while ($queue !== []) {
            $current = array_pop($queue);

            Category::query()->whereKey($current)->update([
                'level' => DB::raw("GREATEST(0, level + {$shift})"),
            ]);

            $children = Category::query()
                ->where('company_id', $category->company_id)
                ->where('parent_id', $current)
                ->pluck('id')
                ->all();

            foreach ($children as $childId) {
                $queue[] = $childId;
            }
        }
    }

    private function slugExists(int $companyId, string $slug, ?int $ignoreId): bool
    {
        return Category::query()
            ->where('company_id', $companyId)
            ->where('slug', $slug)
            ->when($ignoreId !== null, fn ($query) => $query->where('id', '<>', $ignoreId))
            ->exists();
    }

    /**
     * Strip server-owned fields that must never come from the browser.
     *
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function sanitized(array $attributes, ?Category $existing = null): array
    {
        $allowed = [
            'name',
            'icon',
            'sort_order',
            'tax_profile',
            'require_expiry_entry',
            'require_batch_entry',
            'is_active',
        ];

        $data = array_intersect_key($attributes, array_flip($allowed));

        if ($existing === null) {
            $data['sort_order'] = (int) ($attributes['sort_order'] ?? 0);
            $data['require_expiry_entry'] = (bool) ($attributes['require_expiry_entry'] ?? false);
            $data['require_batch_entry'] = (bool) ($attributes['require_batch_entry'] ?? false);
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
        }

        return $data;
    }
}
