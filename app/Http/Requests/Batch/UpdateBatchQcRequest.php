<?php

namespace App\Http\Requests\Batch;

use App\Models\Batch;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class UpdateBatchQcRequest extends FormRequest
{
    public function authorize(): bool
    {
        $batch = $this->route('batch');

        return $batch instanceof Batch && ($this->user()?->can('updateQc', $batch) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to manage batch QC.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'qc_status' => ['required', Rule::in(['pending', 'passed', 'failed'])],
        ];
    }
}
