<?php

namespace App\Http\Requests\CustomerGroup;

use App\Models\CustomerGroup;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateCustomerGroupRequest extends StoreCustomerGroupRequest
{
    public function authorize(): bool
    {
        $group = $this->route('group');

        return $group instanceof CustomerGroup && ($this->user()?->can('update', $group) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this customer group.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $group = $this->route('group');
        $rules['name'] = ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule($group instanceof CustomerGroup ? $group->id : null)];

        unset($rules['company_id']);

        return $rules;
    }
}
