<?php

namespace App\Http\Requests\UnitConversion;

use App\Models\UnitConversion;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateUnitConversionRequest extends StoreUnitConversionRequest
{
    public function authorize(): bool
    {
        $conversion = $this->route('conversion');

        return $conversion instanceof UnitConversion && ($this->user()?->can('update', $conversion) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this unit conversion.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['company_id'] = ['sometimes', 'integer'];

        return $rules;
    }

    protected function companyId(): ?int
    {
        $conversion = $this->route('conversion');

        if ($conversion instanceof UnitConversion) {
            return $conversion->company_id;
        }

        return $this->user()?->company_id;
    }
}
