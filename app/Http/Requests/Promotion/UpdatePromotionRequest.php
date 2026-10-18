<?php

namespace App\Http\Requests\Promotion;

use App\Models\Promotion;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Validation\Rule;

class UpdatePromotionRequest extends StorePromotionRequest
{
    public function authorize(): bool
    {
        $promotion = $this->route('promotion');

        return $promotion instanceof Promotion && ($this->user()?->can('update', $promotion) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to update this promotion.');
    }

    protected function prepareForValidation(): void
    {
        $type = $this->input('type');

        parent::prepareForValidation();

        $this->merge([
            'company_id' => $this->route('promotion')->company_id,
            'type' => $type ?? $this->route('promotion')->type,
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $rules = parent::rules();
        $rules['company_id'] = ['sometimes', 'integer'];
        $rules['branch_id'] = ['nullable', 'integer', Rule::exists('branches', 'id')->where(fn ($query) => $query->where('company_id', $this->route('promotion')->company_id))];
        $rules['name'] = ['required', 'string', 'min:2', 'max:255', $this->uniqueNameRule()];
        $rules['type'] = ['sometimes', 'required', 'string', Rule::in(['percentage', 'fixed', 'bxgy', 'promotional_price'])];
        $rules['value'] = ['sometimes', 'required', 'numeric', 'min:0', 'max:1000000'];
        $rules['start_date'] = ['sometimes', 'required', 'date'];
        $rules['end_date'] = ['sometimes', 'required', 'date', 'after_or_equal:start_date'];

        return $rules;
    }

    protected function uniqueNameRule(): \Closure
    {
        $ignoreId = $this->promotionId();

        return function (string $attribute, mixed $value, \Closure $fail) use ($ignoreId): void {
            $companyId = $this->companyId();

            if ($companyId === null) {
                return;
            }

            $exists = Promotion::query()
                ->where('company_id', $companyId)
                ->where('name', $value)
                ->where('id', '<>', $ignoreId)
                ->exists();

            if ($exists) {
                $fail('A promotion with this name already exists for your company.');
            }
        };
    }

    protected function companyId(): ?int
    {
        $promotion = $this->route('promotion');

        if ($promotion instanceof Promotion) {
            return $promotion->company_id;
        }

        return $this->user()?->company_id;
    }

    private function promotionId(): int
    {
        $promotion = $this->route('promotion');

        return $promotion instanceof Promotion ? $promotion->id : 0;
    }
}
