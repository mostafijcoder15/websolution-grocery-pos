<?php

namespace App\Http\Requests\Commission;

use App\Models\EmployeeCommission;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class ReviewCommissionRequest extends FormRequest
{
    public function authorize(): bool
    {
        $commission = $this->route('commission');

        if (! $commission instanceof EmployeeCommission) {
            return false;
        }

        $action = $this->route()->getName() === 'expenses.commissions.pay' ? 'pay' : 'approve';

        return $this->user()?->can($action, $commission) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to review this commission.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [];
    }
}
