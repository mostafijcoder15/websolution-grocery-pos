<?php

namespace App\Http\Requests\Unit;

use App\Models\Unit;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateUnitRequest extends StoreUnitRequest
{
    public function authorize(): bool
    {
        $unit = $this->route('unit');

        return $unit instanceof Unit && ($this->user()?->can('update', $unit) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this unit.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        // Base type is immutable after creation: existing conversions were
        // validated against it, so changing it would corrupt quantity math.
        unset($rules['base_type']);
        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['name'] = ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()];
        $rules['short_code'] = ['nullable', 'string', 'max:50', 'regex:/^[A-Za-z0-9_-]+$/', $this->uniqueShortCodeRule()];

        return $rules;
    }

    protected function uniqueNameRule(): \Closure
    {
        $ignoreId = $this->unitId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Unit::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->where('id', '<>', $ignoreId)
                ->exists();

            if ($exists) {
                $fail('A unit with this name already exists for your company.');
            }
        };
    }

    protected function uniqueShortCodeRule(): \Closure
    {
        $ignoreId = $this->unitId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            if ($value === null || $value === '') {
                return;
            }

            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Unit::query()
                ->where('company_id', $companyId)
                ->where('short_code', $value)
                ->where('id', '<>', $ignoreId)
                ->exists();

            if ($exists) {
                $fail('This short code is already in use for your company.');
            }
        };
    }

    protected function companyId(): ?int
    {
        $unit = $this->route('unit');

        if ($unit instanceof Unit) {
            return $unit->company_id;
        }

        return $this->user()?->company_id;
    }

    private function unitId(): int
    {
        $unit = $this->route('unit');

        return $unit instanceof Unit ? $unit->id : 0;
    }
}
