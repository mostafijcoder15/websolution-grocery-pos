<?php

namespace App\Http\Requests\Feedback;

use App\Models\CustomerFeedback;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class ReplyFeedbackRequest extends FormRequest
{
    public function authorize(): bool
    {
        $feedback = $this->route('feedback');

        return $feedback instanceof CustomerFeedback && ($this->user()?->can('reply', $feedback) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to reply to this feedback.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'response' => ['required', 'string', 'min:3', 'max:5000'],
            'status' => ['nullable', Rule::in([CustomerFeedback::STATUS_RESPONDED, CustomerFeedback::STATUS_RESOLVED, CustomerFeedback::STATUS_REVIEWED])],
        ];
    }
}
