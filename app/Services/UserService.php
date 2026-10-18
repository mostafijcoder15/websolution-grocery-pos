<?php

namespace App\Services;

use App\Models\Role;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UserService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): User
    {
        try {
            return DB::transaction(function () use ($actor, $attributes): User {
                $role = $this->resolveRole($attributes);

                $user = new User;
                $user->fill([
                    'name' => $attributes['name'],
                    'email' => $attributes['email'],
                    'phone' => $attributes['phone'] ?? null,
                    'avatar' => $attributes['avatar'] ?? null,
                    'password' => $attributes['password'],
                    'company_id' => $attributes['company_id'] ?? null,
                    'branch_id' => $attributes['branch_id'] ?? null,
                    'is_active' => (bool) ($attributes['is_active'] ?? true),
                    'created_by' => $actor->id,
                ]);
                $user->save();

                if ($role !== null) {
                    $user->roles()->sync([$role->id => ['company_id' => $user->company_id]]);
                }

                AuditLogger::userEvent($actor, 'user.created', $user->refresh(), [], $this->snapshot($user));

                return $user->refresh();
            });
        } catch (QueryException $exception) {
            $this->rethrowPhoneConflict($exception);

            throw $exception;
        }
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, User $user, array $attributes): User
    {
        try {
            return DB::transaction(function () use ($actor, $user, $attributes): User {
                $old = $this->snapshot($user->loadMissing('roles'));

                // Status changes through the edit form get the same protection
                // as the dedicated activate/deactivate action.
                $deactivating = array_key_exists('is_active', $attributes) && ! (bool) $attributes['is_active'] && $user->is_active;

                if ($deactivating && $actor->id === $user->id) {
                    throw ValidationException::withMessages(['is_active' => 'You cannot deactivate your own account.']);
                }

                if ($deactivating && $this->isLastActiveAdmin($user)) {
                    throw ValidationException::withMessages(['is_active' => 'This user is the last active administrator. Assign another administrator first.']);
                }

                $role = array_key_exists('role_id', $attributes) ? $this->resolveRole($attributes, $user) : null;
                $roleChanged = $role !== null && ! $user->roles()->whereKey($role->id)->exists();

                if ($roleChanged && $this->isLastActiveAdmin($user) && $role->slug !== 'admin') {
                    throw ValidationException::withMessages(['role_id' => 'This user is the last active administrator. Assign another administrator first.']);
                }

                $user->fill([
                    'name' => $attributes['name'] ?? $user->name,
                    'email' => $attributes['email'] ?? $user->email,
                    'phone' => array_key_exists('phone', $attributes) ? $attributes['phone'] : $user->phone,
                    'avatar' => array_key_exists('avatar', $attributes) ? $attributes['avatar'] : $user->avatar,
                    'branch_id' => array_key_exists('branch_id', $attributes) ? $attributes['branch_id'] : $user->branch_id,
                    'is_active' => array_key_exists('is_active', $attributes) ? (bool) $attributes['is_active'] : $user->is_active,
                ]);
                $user->save();

                if ($roleChanged) {
                    $user->roles()->sync([$role->id => ['company_id' => $user->company_id]]);
                }

                AuditLogger::userEvent($actor, 'user.updated', $user->refresh(), $old, $this->snapshot($user));

                return $user->refresh();
            });
        } catch (QueryException $exception) {
            $this->rethrowPhoneConflict($exception);

            throw $exception;
        }
    }

    public function toggleStatus(User $actor, User $user): User
    {
        return DB::transaction(function () use ($actor, $user): User {
            if ($actor->id === $user->id) {
                throw ValidationException::withMessages(['status' => 'You cannot deactivate your own account.']);
            }

            $activate = ! $user->is_active;

            if (! $activate && $this->isLastActiveAdmin($user)) {
                throw ValidationException::withMessages(['status' => 'This user is the last active administrator. Assign another administrator first.']);
            }

            $old = $this->snapshot($user);
            $user->update(['is_active' => $activate]);

            if (! $activate) {
                $this->revokeSessions($user);
            }

            AuditLogger::userEvent($actor, $activate ? 'user.activated' : 'user.deactivated', $user->refresh(), $old, $this->snapshot($user));

            return $user->refresh();
        });
    }

    public function resetPassword(User $actor, User $user, string $password): User
    {
        return DB::transaction(function () use ($actor, $user, $password): User {
            $old = $this->snapshot($user);
            $user->update(['password' => $password]);
            $this->revokeSessions($user);

            AuditLogger::userEvent($actor, 'user.password_reset', $user->refresh(), $old, $this->snapshot($user));

            return $user->refresh();
        });
    }

    /**
     * Soft-delete only: historical sales, payments, expenses and stock
     * records keep pointing at the user row.
     */
    public function delete(User $actor, User $user): void
    {
        DB::transaction(function () use ($actor, $user): void {
            if ($actor->id === $user->id) {
                throw ValidationException::withMessages(['user' => 'You cannot delete your own account.']);
            }

            if ($this->isLastActiveAdmin($user)) {
                throw ValidationException::withMessages(['user' => 'This user is the last active administrator. Assign another administrator first.']);
            }

            $old = $this->snapshot($user);
            $this->revokeSessions($user);
            $user->delete();

            AuditLogger::userEvent($actor, 'user.deleted', $user, $old, ['deleted' => true]);
        });
    }

    public function restore(User $actor, User $user): User
    {
        return DB::transaction(function () use ($actor, $user): User {
            $user->restore();

            AuditLogger::userEvent($actor, 'user.restored', $user->refresh(), ['deleted' => true], $this->snapshot($user));

            return $user->refresh();
        });
    }

    /**
     * @param  array<string, mixed>  $attributes
     */
    private function resolveRole(array $attributes, ?User $user = null): ?Role
    {
        $roleId = $attributes['role_id'] ?? null;

        if ($roleId === null || $roleId === '') {
            return null;
        }

        $companyId = $attributes['company_id'] ?? $user?->company_id;

        return Role::query()->whereKey($roleId)->where('company_id', $companyId)->firstOrFail();
    }

    private function isLastActiveAdmin(User $user): bool
    {
        if ($user->company_id === null || ! $user->is_active) {
            return false;
        }

        $isAdmin = $user->roles()->where('slug', 'admin')->exists();

        if (! $isAdmin) {
            return false;
        }

        return ! User::query()
            ->where('company_id', $user->company_id)
            ->where('is_active', true)
            ->whereKeyNot($user->id)
            ->whereHas('roles', fn ($query) => $query->where('slug', 'admin'))
            ->exists();
    }

    /**
     * Revoke the target user's sessions while keeping the current
     * request session alive, so an administrator is never signed out
     * by their own status or password action.
     */
    private function revokeSessions(User $user): void
    {
        DB::table('sessions')
            ->where('user_id', $user->id)
            ->where('id', '<>', (string) session()->getId())
            ->delete();
    }

    /**
     * Convert a concurrent duplicate-phone insert/update (unique
     * constraint violation that slipped past validation) into a clean
     * validation error instead of a 500 response.
     */
    private function rethrowPhoneConflict(QueryException $exception): void
    {
        $message = strtolower($exception->getMessage());

        if (str_contains($message, 'phone') && str_contains($message, 'uniq')) {
            throw ValidationException::withMessages(['phone' => 'This phone number is already registered.']);
        }

        if ($exception->getCode() === '23000' && str_contains($message, 'phone')) {
            throw ValidationException::withMessages(['phone' => 'This phone number is already registered.']);
        }
    }

    /** @return array<string, mixed> */
    private function snapshot(User $user): array
    {
        return [
            'name' => $user->name,
            'email' => $user->email,
            'phone' => $user->phone,
            'company_id' => $user->company_id,
            'branch_id' => $user->branch_id,
            'is_active' => $user->is_active,
            'roles' => $user->roles()->pluck('slug')->all(),
        ];
    }
}
