<?php

namespace App\Http\Requests\Loyalty;

use App\Models\LoyaltyProgram;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\Rule;

class UpdateLoyaltyProgramRequest extends StoreLoyaltyProgramRequest
{
    public function authorize(): bool
    {
        $program = $this->route('loyaltyProgram');

        return $program instanceof LoyaltyProgram && ($this->user()?->can('manage', $program) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this loyalty program.');
    }

    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();

        $this->merge([
            'company_id' => $this->route('loyaltyProgram')->company_id,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();

        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['name'] = ['sometimes', 'required', 'string', 'min:2', 'max:255', Rule::unique('loyalty_programs', 'name')
            ->where(fn ($query) => $query
                ->where('company_id', $this->input('company_id'))
                ->where('id', '<>', $this->route('loyaltyProgram')->id))];
        $rules['points_per_currency'] = ['sometimes', 'required', 'numeric', 'min:0', 'max:1000'];
        $rules['redemption_rate'] = ['sometimes', 'required', 'numeric', 'min:0', 'max:1000000'];

        return $rules;
    }
}
