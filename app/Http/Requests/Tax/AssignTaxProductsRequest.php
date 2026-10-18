<?php

namespace App\Http\Requests\Tax;

use App\Models\Tax;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class AssignTaxProductsRequest extends FormRequest
{
    public function authorize(): bool
    {
        return $this->user()?->can('assign', $this->route('tax')) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to assign products to this tax.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        $tax = $this->route('tax');
        $companyId = $tax instanceof Tax ? $tax->company_id : $this->user()?->company_id;

        return [
            'product_ids' => ['array'],
            'product_ids.*' => [
                'integer',
                Rule::exists('products', 'id')->where(fn ($query) => $query->where('company_id', $companyId)),
            ],
        ];
    }
}
