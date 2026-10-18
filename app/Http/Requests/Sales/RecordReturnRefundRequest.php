<?php

namespace App\Http\Requests\Sales;

use App\Models\SalesReturn;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class RecordReturnRefundRequest extends FormRequest
{
    public function authorize(): bool
    {
        $salesReturn = $this->route('salesReturn');

        return $salesReturn instanceof SalesReturn && ($this->user()?->can('refund', $salesReturn) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to record refunds for this return.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'amount' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,12}(\.\d{1,2})?$/'],
        ];
    }
}
