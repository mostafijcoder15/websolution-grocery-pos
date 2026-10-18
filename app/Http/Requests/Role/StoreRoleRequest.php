<?php

namespace App\Http\Requests\Role;

use App\Models\Company;
use App\Models\Role;
use App\Rbac\PermissionCatalog;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;

class StoreRoleRequest extends FormRequest
{
    private ?int $requestedCompanyId = null;

    public function authorize(): bool
    {
        $user = $this->user();

        if ($user === null || ! $user->can('create', Role::class)) {
            return false;
        }

        // Company users may only create roles inside their own company.
        if ($user->company_id !== null && $this->requestedCompanyId !== null && $this->requestedCompanyId !== $user->company_id) {
            return false;
        }

        return true;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a role.');
    }

    protected function prepareForValidation(): void
    {
        $rawCompanyId = $this->input('company_id');
        $this->requestedCompanyId = is_numeric($rawCompanyId) ? (int) $rawCompanyId : null;

        $name = trim((string) $this->input('name'));
        $slug = strtolower(trim((string) $this->input('slug')));

        $this->merge([
            'name' => $name,
            'slug' => $slug === '' ? (string) Str::slug($name) : $slug,
            'description' => trim((string) $this->input('description')) === '' ? null : trim((string) $this->input('description')),
            'company_id' => $this->user()?->company_id ?? $this->requestedCompanyId,
            'permissions' => $this->permissionSlugs(),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->input('company_id');

        return [
            'name' => [
                'required', 'string', 'min:2', 'max:100',
                $companyId === null
                    ? Rule::unique('roles', 'name')
                    : Rule::unique('roles', 'name')->where(fn ($query) => $query->where('company_id', $companyId)),
            ],
            'slug' => [
                'required', 'string', 'max:100', 'regex:/^[a-z0-9_-]+$/',
                $companyId === null
                    ? Rule::unique('roles', 'slug')
                    : Rule::unique('roles', 'slug')->where(fn ($query) => $query->where('company_id', $companyId)),
            ],
            'description' => ['nullable', 'string', 'max:2000'],
            'company_id' => ['required', 'integer', Rule::exists(Company::class, 'id')->where(fn ($query) => $query->where('is_active', true))],
            'permissions' => ['nullable', 'array'],
            'permissions.*' => ['string', Rule::in(array_keys(PermissionCatalog::slugs()))],
            'is_active' => ['sometimes', 'boolean'],
            'is_system' => [Rule::prohibitedIf($this->user()?->isPlatform() !== true), 'nullable', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.unique' => 'A role with this name already exists for the selected company.',
            'slug.regex' => 'Role code may only contain lowercase letters, numbers, hyphens and underscores.',
            'slug.unique' => 'This role code is already in use for the selected company.',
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
