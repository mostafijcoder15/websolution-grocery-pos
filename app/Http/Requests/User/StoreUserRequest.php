<?php

namespace App\Http\Requests\User;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Role;
use App\Models\User;
use App\Rules\BangladeshMobileNumber;
use App\Support\BangladeshPhoneNumber;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;
use Illuminate\Validation\Rules\Password;

class StoreUserRequest extends FormRequest
{
    private ?int $requestedCompanyId = null;

    public function authorize(): bool
    {
        $user = $this->user();

        if ($user === null || ! $user->can('create', User::class)) {
            return false;
        }

        // Company users may only create users inside their own company.
        // An explicit company_id for another company is rejected with 403
        // instead of being silently rewritten.
        if ($user->company_id !== null && $this->requestedCompanyId !== null && $this->requestedCompanyId !== $user->company_id) {
            return false;
        }

        return true;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a user.');
    }

    protected function prepareForValidation(): void
    {
        $rawCompanyId = $this->input('company_id');
        $this->requestedCompanyId = is_numeric($rawCompanyId) ? (int) $rawCompanyId : null;

        $this->merge([
            'name' => trim((string) $this->input('name')),
            'email' => strtolower(trim((string) $this->input('email'))),
            'phone' => BangladeshPhoneNumber::normalize($this->input('phone')),
            'avatar' => trim((string) $this->input('avatar')) === '' ? null : trim((string) $this->input('avatar')),
            'company_id' => $this->user()?->company_id ?? $this->requestedCompanyId,
            'branch_id' => is_numeric($this->input('branch_id')) ? (int) $this->input('branch_id') : null,
            'role_id' => is_numeric($this->input('role_id')) ? (int) $this->input('role_id') : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->input('company_id');

        return [
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'email' => [
                'required', 'string', 'email', 'max:255',
                $companyId === null
                    ? Rule::unique('users', 'email')->whereNull('company_id')
                    : Rule::unique('users', 'email')->where(fn ($query) => $query->where('company_id', $companyId)),
            ],
            'phone' => [
                'required', 'string', new BangladeshMobileNumber,
                $companyId === null
                    ? Rule::unique('users', 'phone')->whereNull('company_id')
                    : Rule::unique('users', 'phone')->where(fn ($query) => $query->where('company_id', $companyId)),
            ],
            'avatar' => ['nullable', 'string', 'max:500'],
            'password' => ['required', 'string', 'confirmed', Password::defaults() ?? Password::min(8)],
            'company_id' => ['nullable', 'integer', Rule::exists(Company::class, 'id')->where(fn ($query) => $query->where('is_active', true))],
            'branch_id' => [
                'nullable', 'integer',
                $companyId === null
                    ? Rule::exists(Branch::class, 'id')
                    : Rule::exists(Branch::class, 'id')->where(fn ($query) => $query->where('company_id', $companyId)),
            ],
            'role_id' => [
                Rule::requiredIf($companyId !== null),
                'nullable', 'integer',
                $companyId === null ? Rule::exists(Role::class, 'id') : Rule::exists(Role::class, 'id')->where(fn ($query) => $query->where('company_id', $companyId)),
            ],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'Please enter the full name (at least 2 characters).',
            'email.unique' => 'This email address is already in use for the selected company.',
            'phone.required' => 'Phone number is required.',
            'phone.unique' => 'This phone number is already registered.',
            'branch_id.exists' => 'The selected branch does not belong to the selected company.',
            'role_id.exists' => 'The selected role does not belong to the selected company.',
            'role_id.required' => 'Please select a role for this user.',
        ];
    }
}
