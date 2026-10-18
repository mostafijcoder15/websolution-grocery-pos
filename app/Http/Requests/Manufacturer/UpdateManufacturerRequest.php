<?php

namespace App\Http\Requests\Manufacturer;

use App\Models\Manufacturer;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateManufacturerRequest extends StoreManufacturerRequest
{
    public function authorize(): bool
    {
        $manufacturer = $this->route('manufacturer');

        return $manufacturer instanceof Manufacturer && ($this->user()?->can('update', $manufacturer) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this manufacturer.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['name'] = ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()];

        return $rules;
    }

    protected function uniqueNameRule(): \Closure
    {
        $ignoreId = $this->manufacturerId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Manufacturer::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->where('id', '<>', $ignoreId)
                ->exists();

            if ($exists) {
                $fail('A manufacturer with this name already exists for your company.');
            }
        };
    }

    protected function companyId(): ?int
    {
        $manufacturer = $this->route('manufacturer');

        if ($manufacturer instanceof Manufacturer) {
            return $manufacturer->company_id;
        }

        return $this->user()?->company_id;
    }

    private function manufacturerId(): int
    {
        $manufacturer = $this->route('manufacturer');

        return $manufacturer instanceof Manufacturer ? $manufacturer->id : 0;
    }
}
