<?php

namespace App\Http\Requests\Branch;

use App\Models\Branch;
use App\Models\Company;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreBranchRequest extends FormRequest
{
    private ?int $requestedCompanyId = null;

    public function authorize(): bool
    {
        $user = $this->user();

        if ($user === null || ! $user->can('create', Branch::class)) {
            return false;
        }

        // Company users may only create branches inside their own company.
        // An explicit company_id for another company is rejected with 403
        // instead of being silently rewritten.
        if ($user->company_id !== null && $this->requestedCompanyId !== null && $this->requestedCompanyId !== $user->company_id) {
            return false;
        }

        return true;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to create a branch.');
    }

    protected function prepareForValidation(): void
    {
        $rawCompanyId = $this->input('company_id');
        $this->requestedCompanyId = is_numeric($rawCompanyId) ? (int) $rawCompanyId : null;

        $this->merge([
            'code' => strtoupper(trim((string) $this->input('code'))),
            'name' => trim((string) $this->input('name')),
            'phone' => trim((string) $this->input('phone')) === '' ? null : trim((string) $this->input('phone')),
            'company_id' => $this->user()?->company_id ?? $this->input('company_id'),
            'opening_hours' => $this->normalizedOpeningHours(),
        ]);
    }

    public function rules(): array
    {
        return [
            'company_id' => ['required', 'integer', Rule::exists(Company::class, 'id')->where(fn ($query) => $query->where('is_active', true))],
            'name' => ['required', 'string', 'min:2', 'max:150'],
            'code' => ['required', 'string', 'max:50', 'regex:/^[A-Z0-9_-]+$/', Rule::unique('branches', 'code')->where(fn ($query) => $query->where('company_id', $this->input('company_id')))],
            'address' => ['nullable', 'string', 'max:2000'],
            'phone' => ['nullable', 'string', 'min:6', 'max:30'],
            'tax_registration_number' => ['nullable', 'string', 'max:100'],
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'manager_id' => ['nullable', 'integer', Rule::exists('users', 'id')->where(fn ($query) => $query->where('company_id', $this->input('company_id')))],
            'is_main' => ['sometimes', 'boolean'],
            'is_active' => ['sometimes', 'boolean'],
            ...$this->openingHoursRules(),
        ];
    }

    public function messages(): array
    {
        return [
            'name.min' => 'Branch name must be at least 2 characters.',
            'code.regex' => 'Branch code may only contain uppercase letters, numbers, hyphens and underscores.',
            'code.unique' => 'This branch code is already in use.',
            'phone.min' => 'Please enter a valid phone number.',
            'manager_id.exists' => 'The selected branch manager is not available for this company.',
        ];
    }

    /** @return array<string, mixed> */
    private function normalizedOpeningHours(): ?array
    {
        $hours = $this->input('opening_hours');
        if (! is_array($hours)) {
            return null;
        }

        return collect($hours)->map(fn (mixed $day): mixed => is_array($day) ? [
            'is_open' => filter_var($day['is_open'] ?? false, FILTER_VALIDATE_BOOLEAN),
            'open' => filled($day['open'] ?? null) ? trim((string) $day['open']) : null,
            'close' => filled($day['close'] ?? null) ? trim((string) $day['close']) : null,
        ] : $day)->all();
    }

    /** @return array<string, array<int, string|Rule>> */
    private function openingHoursRules(): array
    {
        $rules = ['opening_hours' => ['nullable', 'array:'.implode(',', array_keys($this->days()))]];
        foreach (array_keys($this->days()) as $day) {
            $rules["opening_hours.{$day}"] = ['nullable', 'array:is_open,open,close'];
            $rules["opening_hours.{$day}.is_open"] = ['required_with:opening_hours', 'boolean'];
            $rules["opening_hours.{$day}.open"] = ['nullable', 'date_format:H:i', "required_if:opening_hours.{$day}.is_open,1"];
            $rules["opening_hours.{$day}.close"] = ['nullable', 'date_format:H:i', "required_if:opening_hours.{$day}.is_open,1", "after:opening_hours.{$day}.open"];
        }

        return $rules;
    }

    /** @return array<string, string> */
    private function days(): array
    {
        return ['monday' => 'Monday', 'tuesday' => 'Tuesday', 'wednesday' => 'Wednesday', 'thursday' => 'Thursday', 'friday' => 'Friday', 'saturday' => 'Saturday', 'sunday' => 'Sunday'];
    }
}
