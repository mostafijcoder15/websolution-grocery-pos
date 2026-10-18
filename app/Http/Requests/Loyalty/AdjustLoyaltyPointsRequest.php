<?php

namespace App\Http\Requests\Loyalty;

use App\Models\Customer;
use App\Models\LoyaltyProgram;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AdjustLoyaltyPointsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('adjust', LoyaltyProgram::class) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to adjust loyalty points.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'customer_id' => $this->input('customer_id') ? (int) $this->input('customer_id') : null,
            'type' => in_array($this->input('type'), ['adjust', 'expire'], true) ? $this->input('type') : 'adjust',
            'points' => (int) ($this->input('points') ?? 0),
            'note' => $this->filled('note') ? mb_substr(trim((string) $this->input('note')), 0, 1000) : null,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $companyId = $this->user()?->company_id;

        return [
            'customer_id' => ['required', 'integer', Rule::exists('customers', 'id')->where(fn ($query) => $query->when($companyId !== null, fn ($inner) => $inner->where('company_id', $companyId)))],
            'type' => ['required', Rule::in(['adjust', 'expire'])],
            // Signed on purpose: the ledger stores the delta, so a negative
            // value is how a correction is taken back off a member.
            'points' => ['required', 'integer', 'not_in:0', 'between:-10000000,10000000'],
            'note' => ['nullable', 'string', 'max:1000'],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'points.required' => 'Enter how many points to add or remove.',
            'points.not_in' => 'The adjustment must not be zero.',
            'points.between' => 'The adjustment is out of range.',
        ];
    }

    public function customer(): Customer
    {
        /** @var Customer $customer */
        $customer = Customer::query()->findOrFail($this->input('customer_id'));

        return $customer;
    }
}
