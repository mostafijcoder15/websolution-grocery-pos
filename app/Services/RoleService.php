<?php

namespace App\Services;

use App\Models\Permission;
use App\Models\Role;
use App\Models\User;
use App\Rbac\PermissionCatalog;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class RoleService
{
    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<int, string>  $permissionSlugs
     */
    public function create(User $actor, array $attributes, array $permissionSlugs = []): Role
    {
        return DB::transaction(function () use ($actor, $attributes, $permissionSlugs): Role {
            $role = new Role;
            $role->fill([
                'company_id' => $attributes['company_id'],
                'name' => $attributes['name'],
                'slug' => $attributes['slug'],
                'description' => $attributes['description'] ?? null,
                'guard' => 'web',
                'is_system' => $actor->isPlatform() && (bool) ($attributes['is_system'] ?? false),
                'is_active' => (bool) ($attributes['is_active'] ?? true),
            ]);
            $role->save();

            $this->syncPermissionsBySlug($role, $permissionSlugs);

            AuditLogger::record($actor, 'role.created', 'role', $role->id, $role->company_id, $actor->branch_id, [], $this->snapshot($role));

            return $role->refresh();
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @param  array<int, string>|null  $permissionSlugs  null = leave permissions untouched
     */
    public function update(User $actor, Role $role, array $attributes, ?array $permissionSlugs = null): Role
    {
        return DB::transaction(function () use ($actor, $role, $attributes, $permissionSlugs): Role {
            $old = $this->snapshot($role);

            // System roles keep their identity: name and slug are locked
            // (the request already rejects tampering; this is the backstop).
            if (! $role->is_system) {
                $role->fill([
                    'name' => $attributes['name'] ?? $role->name,
                    'slug' => $attributes['slug'] ?? $role->slug,
                ]);
            }

            $role->fill([
                'description' => array_key_exists('description', $attributes) ? $attributes['description'] : $role->description,
                'is_active' => array_key_exists('is_active', $attributes) ? (bool) $attributes['is_active'] : $role->is_active,
            ]);
            $role->save();

            if ($permissionSlugs !== null) {
                $this->syncPermissionsBySlug($role, $permissionSlugs);
            }

            AuditLogger::record($actor, 'role.updated', 'role', $role->id, $role->company_id, $actor->branch_id, $old, $this->snapshot($role));

            return $role->refresh();
        });
    }

    public function duplicate(User $actor, Role $role): Role
    {
        return DB::transaction(function () use ($actor, $role): Role {
            $copy = new Role;
            $copy->fill([
                'company_id' => $role->company_id,
                'name' => $this->uniqueCopyName($role),
                'slug' => $this->uniqueCopySlug($role),
                'description' => $role->description,
                'guard' => $role->guard ?? 'web',
                'is_system' => false,
                'is_active' => $role->is_active,
            ]);
            $copy->save();

            $copy->permissions()->sync($role->permissions()->pluck('permissions.id')->all());

            AuditLogger::record($actor, 'role.duplicated', 'role', $copy->id, $copy->company_id, $actor->branch_id, $this->snapshot($role), $this->snapshot($copy));

            return $copy->refresh();
        });
    }

    public function delete(User $actor, Role $role): void
    {
        DB::transaction(function () use ($actor, $role): void {
            if ($role->is_system) {
                throw ValidationException::withMessages(['role' => 'System roles cannot be deleted.']);
            }

            if ($role->users()->exists()) {
                throw ValidationException::withMessages(['role' => 'Cannot delete this role because users are currently assigned to it.']);
            }

            $old = $this->snapshot($role);
            $companyId = $role->company_id;
            $role->delete();

            AuditLogger::record($actor, 'role.deleted', 'role', $role->id, $companyId, $actor->branch_id, $old, ['deleted' => true]);
        });
    }

    public function attachUser(User $actor, Role $role, User $user): void
    {
        DB::transaction(function () use ($actor, $role, $user): void {
            abort_unless($user->company_id === $role->company_id, 422, 'The user does not belong to the role’s company.');

            $role->users()->syncWithoutDetaching([$user->id => ['company_id' => $role->company_id]]);

            AuditLogger::record($actor, 'role.user_assigned', 'role', $role->id, $role->company_id, $actor->branch_id, [], [
                'user_id' => $user->id,
                'user_email' => $user->email,
            ]);
        });
    }

    public function detachUser(User $actor, Role $role, User $user): void
    {
        DB::transaction(function () use ($actor, $role, $user): void {
            if ($role->slug === 'admin' && $user->is_active && $this->isLastActiveAdmin($role, $user)) {
                throw ValidationException::withMessages(['user' => 'This user is the last active administrator. Assign another administrator first.']);
            }

            $role->users()->detach($user->id);

            AuditLogger::record($actor, 'role.user_removed', 'role', $role->id, $role->company_id, $actor->branch_id, [
                'user_id' => $user->id,
                'user_email' => $user->email,
            ], []);
        });
    }

    /** @param array<int, string> $slugs */
    private function syncPermissionsBySlug(Role $role, array $slugs): void
    {
        $valid = array_keys(PermissionCatalog::slugs());

        foreach ($slugs as $slug) {
            abort_unless(in_array($slug, $valid, true), 422, 'Invalid permission selected.');
        }

        $ids = [];

        foreach (array_unique($slugs) as $slug) {
            $meta = PermissionCatalog::describe($slug);
            $ids[] = Permission::query()->firstOrCreate(
                ['slug' => $slug],
                ['name' => $meta['name'], 'group' => $meta['group']],
            )->id;
        }

        $role->permissions()->sync($ids);
    }

    private function uniqueCopyName(Role $role): string
    {
        $base = "{$role->name} Copy";
        $name = $base;
        $counter = 2;

        while (Role::query()->where('company_id', $role->company_id)->where('name', $name)->exists()) {
            $name = "{$base} {$counter}";
            $counter++;
        }

        return $name;
    }

    private function uniqueCopySlug(Role $role): string
    {
        $base = Str::limit($role->slug.'-copy', 90, '');
        $slug = $base;
        $counter = 2;

        while (Role::query()->where('company_id', $role->company_id)->where('slug', $slug)->exists()) {
            $slug = Str::limit("{$base}-{$counter}", 100, '');
            $counter++;
        }

        return $slug;
    }

    private function isLastActiveAdmin(Role $role, User $user): bool
    {
        if ($role->slug !== 'admin' || $user->company_id === null) {
            return false;
        }

        return ! User::query()
            ->where('company_id', $user->company_id)
            ->where('is_active', true)
            ->whereKeyNot($user->id)
            ->whereHas('roles', fn ($query) => $query->where('roles.slug', 'admin')->where('roles.is_active', true))
            ->exists();
    }

    /** @return array<string, mixed> */
    private function snapshot(Role $role): array
    {
        return [
            'name' => $role->name,
            'slug' => $role->slug,
            'company_id' => $role->company_id,
            'is_system' => $role->is_system,
            'is_active' => $role->is_active,
            'permissions' => $role->permissions()->orderBy('permissions.slug')->pluck('permissions.slug')->all(),
        ];
    }
}
