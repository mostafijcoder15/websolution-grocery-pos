<?php

namespace App\Http\Requests\Discount;

use App\Models\Discount;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AssignDiscountTargetsRequest extends FormRequest
{
    private const TARGET_TABLES = [
        'product' => 'products',
        'category' => 'categories',
        'customer' => 'customers',
    ];

    public function authorize(): bool
    {
        $discount = $this->route('discount');

        return $discount instanceof Discount && ($this->user()?->can('assign', $discount) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to assign discount targets.');
    }

    protected function prepareForValidation(): void
    {
        $this->merge([
            'target_ids' => is_array($this->input('target_ids'))
                ? array_values(array_unique(array_map(intval(...), $this->input('target_ids'))))
                : [],
        ]);
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $type = $this->targetType();

        if ($type === '') {
            return [
                'target_ids' => ['present', 'array', 'max:500', Rule::in([])],
            ];
        }

        return [
            'target_ids' => ['present', 'array', 'max:500'],
            'target_ids.*' => [
                'integer',
                'min:1',
                Rule::exists(self::TARGET_TABLES[$type], 'id')
                    ->where(fn ($query) => $query->where('company_id', $this->discount()->company_id)),
            ],
        ];
    }

    /** @return array<string, string> */
    public function messages(): array
    {
        return [
            'target_ids.max' => 'A discount can be limited to 500 targets at a time.',
            'target_ids.in' => 'This discount applies to every item, so individual targets cannot be assigned.',
            'target_ids.*.exists' => 'One or more selected targets do not belong to this company.',
        ];
    }

    public function discount(): Discount
    {
        /** @var Discount $discount */
        $discount = $this->route('discount');

        return $discount;
    }

    /**
     * Morph alias the targets must be stored under.
     */
    public function targetType(): string
    {
        return match ($this->discount()->applicable_on) {
            'products' => 'product',
            'categories' => 'category',
            'customers' => 'customer',
            default => '',
        };
    }

    /** @return array<int, int> */
    public function targetIds(): array
    {
        /** @var array<int, int> $ids */
        $ids = $this->validated('target_ids', []);

        return $ids;
    }
}
