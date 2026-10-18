<?php

namespace App\Http\Requests\Brand;

use App\Models\Brand;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreBrandRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('create', Brand::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a brand.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'name' => $this->input('name') === null ? null : preg_replace('/\s+/', ' ', trim((string) $this->input('name'))),
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists('companies', 'id')->where(fn ($query) => $query->where('is_active', true))],
            'name' => ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()],
            'logo' => ['nullable', 'image', 'mimes:jpg,jpeg,png,webp', 'max:2048'],
            'is_active' => ['sometimes', 'boolean'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'name.min' => 'Brand name must be at least 2 characters.',
            'logo.image' => 'Brand logo must be a valid image file.',
            'logo.mimes' => 'Brand logo must be a JPG, PNG or WebP file.',
            'logo.max' => 'Brand logo must not exceed 2 MB.',
        ];
    }

    protected function companyId(): ?int
    {
        return $this->user()?->company_id ?? ($this->input('company_id') ?: null);
    }

    protected function uniqueNameRule(): \Closure
    {
        return function (string $attribute, mixed $value, \Closure $fail): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            // The brands.name column uses a case-insensitive collation, so
            // `Nestlé`, `nestlé` and ` Nestlé ` (trimmed on input) collide here
            // as well as at the database unique constraint.
            $exists = Brand::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->exists();

            if ($exists) {
                $fail('A brand with this name already exists for your company.');
            }
        };
    }
}
