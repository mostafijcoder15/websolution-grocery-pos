<?php

namespace App\Http\Requests\User;

use App\Models\Branch;
use App\Models\Role;
use App\Models\User;
use App\Rules\BangladeshMobileNumber;
use App\Support\BangladeshPhoneNumber;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateUserRequest extends FormRequest
{
    public function authorize(): bool
    {
        $target = $this->route('user');

        return $target instanceof User && ($this->user()?->can('update', $target) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this user.');
    }

    protected function prepareForValidation(): void
    {
        /** @var User $target */
        $target = $this->route('user');

        $this->merge([
            'name' => trim((string) $this->input('name', $target->name)),
            'email' => strtolower(trim((string) $this->input('email', $target->email))),
            'phone' => BangladeshPhoneNumber::normalize($this->input('phone', $target->phone)),
            'avatar' => trim((string) $this->input('avatar', $target->avatar ?? '')) === '' ? null : trim((string) $this->input('avatar')),
            // Company association is immutable after creation: moving a
            // user across tenants would break role tenant-consistency.
            'company_id' => $target->company_id,
            'branch_id' => is_numeric($this->input('branch_id')) ? (int) $this->input('branch_id') : ($this->exists('branch_id') ? null : $target->branch_id),
            'role_id' => is_numeric($this->input('role_id')) ? (int) $this->input('role_id') : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        /** @var User $target */
        $target = $this->route('user');

        return [
            'name' => ['required', 'string', 'min:2', 'max:255'],
            'email' => [
                'required', 'string', 'email', 'max:255',
                $target->company_id === null
                    ? Rule::unique('users', 'email')->whereNull('company_id')->ignore($target->id)
                    : Rule::unique('users', 'email')->where(fn ($query) => $query->where('company_id', $target->company_id))->ignore($target->id),
            ],
            'phone' => [
                'required', 'string', new BangladeshMobileNumber,
                $target->company_id === null
                    ? Rule::unique('users', 'phone')->whereNull('company_id')->ignore($target->id)
                    : Rule::unique('users', 'phone')->where(fn ($query) => $query->where('company_id', $target->company_id))->ignore($target->id),
            ],
            'avatar' => ['nullable', 'string', 'max:500'],
            'branch_id' => [
                'nullable', 'integer',
                $target->company_id === null
                    ? Rule::exists(Branch::class, 'id')
                    : Rule::exists(Branch::class, 'id')->where(fn ($query) => $query->where('company_id', $target->company_id)),
            ],
            'role_id' => [
                'nullable', 'integer',
                $target->company_id === null
                    ? Rule::exists(Role::class, 'id')
                    : Rule::exists(Role::class, 'id')->where(fn ($query) => $query->where('company_id', $target->company_id)),
            ],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'email.unique' => 'This email address is already in use for this company.',
            'phone.required' => 'Phone number is required.',
            'phone.unique' => 'This phone number is already registered.',
            'branch_id.exists' => 'The selected branch does not belong to the user’s company.',
            'role_id.exists' => 'The selected role does not belong to the user’s company.',
        ];
    }
}
