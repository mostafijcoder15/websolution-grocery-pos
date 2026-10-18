<?php

namespace App\Http\Requests\Role;

use App\Models\Role;
use App\Rbac\PermissionCatalog;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateRoleRequest extends FormRequest
{
    public function authorize(): bool
    {
        $role = $this->route('role');

        return $role instanceof Role && ($this->user()?->can('update', $role) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this role.');
    }

    protected function prepareForValidation(): void
    {
        /** @var Role $role */
        $role = $this->route('role');

        $merge = [
            'name' => trim((string) $this->input('name', $role->name)),
            'slug' => strtolower(trim((string) $this->input('slug', $role->slug))),
            'description' => trim((string) $this->input('description', $role->description ?? '')) === '' ? null : trim((string) $this->input('description')),
            // Company association and system flag are immutable after creation.
            'company_id' => $role->company_id,
        ];

        // Only normalize permissions when the key was submitted: an absent
        // key leaves assignments untouched, an empty array clears them.
        if ($this->exists('permissions')) {
            $merge['permissions'] = $this->permissionSlugs();
        }

        $this->merge($merge);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        /** @var Role $role */
        $role = $this->route('role');

        // System roles keep their identity: the name and code must be
        // submitted unchanged (the UI locks these fields).
        $nameRule = $role->is_system
            ? Rule::in([$role->name])
            : ['required', 'string', 'min:2', 'max:100', Rule::unique('roles', 'name')->where(fn ($query) => $query->where('company_id', $role->company_id))->ignore($role->id)];

        $slugRule = $role->is_system
            ? Rule::in([$role->slug])
            : ['required', 'string', 'max:100', 'regex:/^[a-z0-9_-]+$/', Rule::unique('roles', 'slug')->where(fn ($query) => $query->where('company_id', $role->company_id))->ignore($role->id)];

        return [
            'name' => is_array($nameRule) ? $nameRule : ['required', $nameRule],
            'slug' => is_array($slugRule) ? $slugRule : ['required', $slugRule],
            'description' => ['nullable', 'string', 'max:2000'],
            'permissions' => ['nullable', 'array'],
            'permissions.*' => ['string', Rule::in(array_keys(PermissionCatalog::slugs()))],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.in' => 'System roles cannot be renamed.',
            'slug.in' => 'The code of a system role cannot be changed.',
            'name.unique' => 'A role with this name already exists for this company.',
            'slug.regex' => 'Role code may only contain lowercase letters, numbers, hyphens and underscores.',
            'slug.unique' => 'This role code is already in use for this company.',
            'permissions.*.in' => 'An invalid permission was selected.',
        ];
    }

    /** @return array<int, string> */
    private function permissionSlugs(): array
    {
        $permissions = $this->input('permissions');

        if (! is_array($permissions)) {
            return [];
        }

        return array_values(array_unique(array_filter(array_map(
            fn (mixed $slug): string => strtolower(trim((string) $slug)),
            $permissions,
        ))));
    }
}
