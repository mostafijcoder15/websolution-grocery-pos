<?php

namespace App\Services;

use App\Models\Brand;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class BrandService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes, ?UploadedFile $logo = null): Brand
    {
        return DB::transaction(function () use ($actor, $attributes, $logo): Brand {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $brand = new Brand;
            $brand->company_id = $companyId;
            $brand->fill($this->sanitized($attributes));

            if ($logo !== null) {
                $brand->logo = $logo->store("brands/{$companyId}", 'public');
            }

            $brand->save();

            AuditLogger::record($actor, 'Brand Created', 'brand', $brand->id, $companyId, $actor->branch_id, [], $brand->fresh()?->toArray() ?? []);

            return $brand->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Brand $brand, array $attributes, ?UploadedFile $logo = null, bool $removeLogo = false): Brand
    {
        return DB::transaction(function () use ($actor, $brand, $attributes, $logo, $removeLogo): Brand {
            $old = $brand->toArray();
            $oldLogo = $brand->getOriginal('logo');

            $brand->fill($this->sanitized($attributes, $brand));

            if ($logo !== null) {
                $brand->logo = $logo->store("brands/{$brand->company_id}", 'public');
            } elseif ($removeLogo) {
                $brand->logo = null;
            }

            $brand->save();

            if ($logo !== null && $oldLogo !== null && $oldLogo !== $brand->logo) {
                Storage::disk('public')->delete($oldLogo);
            } elseif ($removeLogo && $oldLogo !== null) {
                Storage::disk('public')->delete($oldLogo);
            }

            $fresh = $brand->fresh()->toArray();
            $changes = array_diff_assoc($fresh, $old);
            $action = ($oldLogo !== ($fresh['logo'] ?? null)) ? 'Brand Logo Changed' : 'Brand Updated';

            if ($removeLogo && $oldLogo !== null) {
                $action = 'Brand Logo Removed';
            }

            AuditLogger::record($actor, $action, 'brand', $brand->id, $brand->company_id, $actor->branch_id, $old, $changes);

            return $brand->refresh();
        });
    }

    public function delete(User $actor, Brand $brand): void
    {
        DB::transaction(function () use ($actor, $brand): void {
            if ($brand->products()->exists()) {
                throw ValidationException::withMessages([
                    'brand' => 'This brand cannot be deleted because it is associated with one or more products.',
                ]);
            }

            $old = $brand->toArray();
            $logo = $brand->logo;
            $companyId = $brand->company_id;
            $brandId = $brand->id;

            $brand->delete();

            if ($logo !== null) {
                Storage::disk('public')->delete($logo);
            }

            AuditLogger::record($actor, 'Brand Deleted', 'brand', $brandId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function updateStatus(User $actor, Brand $brand, bool $active): Brand
    {
        return DB::transaction(function () use ($actor, $brand, $active): Brand {
            $old = $brand->only('is_active');
            $brand->is_active = $active;
            $brand->save();

            AuditLogger::record($actor, 'Brand Status Changed', 'brand', $brand->id, $brand->company_id, $actor->branch_id, $old, $brand->only('is_active'));

            return $brand->refresh();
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

    /**
     * Strip server-owned fields that must never come from the browser.
     *
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function sanitized(array $attributes, ?Brand $existing = null): array
    {
        $data = array_intersect_key($attributes, ['name' => true]);

        if ($existing === null) {
            $data['is_active'] = (bool) ($attributes['is_active'] ?? true);
        } elseif (array_key_exists('is_active', $attributes)) {
            $data['is_active'] = (bool) $attributes['is_active'];
        }

        return $data;
    }
}
