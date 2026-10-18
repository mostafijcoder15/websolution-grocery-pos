<?php

namespace App\Http\Requests\Branch;

use App\Models\Branch;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\Rule;

class UpdateBranchRequest extends StoreBranchRequest
{
    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();
        $this->merge(['company_id' => $this->route('branch')->company_id]);
    }

    public function authorize(): bool
    {
        $branch = $this->route('branch');

        return $branch instanceof Branch && ($this->user()?->can('update', $branch) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this branch.');
    }

    public function rules(): array
    {
        $rules = parent::rules();
        $rules['code'] = ['required', 'string', 'max:100', Rule::unique('branches', 'code')->where(fn ($query) => $query->where('company_id', $this->input('company_id')))->ignore($this->route('branch'))];

        return $rules;
    }
}
