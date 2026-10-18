<?php

namespace App\Http\Requests\Brand;

use App\Models\Brand;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateBrandRequest extends StoreBrandRequest
{
    public function authorize(): bool
    {
        $brand = $this->route('brand');

        return $brand instanceof Brand && ($this->user()?->can('update', $brand) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this brand.');
    }

    protected function prepareForValidation(): void
    {
        parent::prepareForValidation();

        $this->merge([
            'remove_logo' => $this->boolean('remove_logo'),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['name'] = ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()];
        $rules['remove_logo'] = ['sometimes', 'boolean'];

        return $rules;
    }

    protected function uniqueNameRule(): \Closure
    {
        $ignoreId = $this->brandId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Brand::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->where('id', '<>', $ignoreId)
                ->exists();

            if ($exists) {
                $fail('A brand with this name already exists for your company.');
            }
        };
    }

    protected function companyId(): ?int
    {
        $brand = $this->route('brand');

        if ($brand instanceof Brand) {
            return $brand->company_id;
        }

        return $this->user()?->company_id;
    }

    private function brandId(): int
    {
        $brand = $this->route('brand');

        return $brand instanceof Brand ? $brand->id : 0;
    }
}
