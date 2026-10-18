<?php

namespace App\Rules;

use App\Support\BangladeshPhoneNumber;
use Closure;
use Illuminate\Contracts\Validation\ValidationRule;

/**
 * Validates a Bangladesh mobile number.
 *
 * Expects the value to already be normalized (see
 * BangladeshPhoneNumber::normalize(), applied in
 * FormRequest::prepareForValidation()), but normalizes again
 * defensively so the rule stays correct when used standalone.
 */
class BangladeshMobileNumber implements ValidationRule
{
    public function validate(string $attribute, mixed $value, Closure $fail): void
    {
        $normalized = BangladeshPhoneNumber::normalize($value);

        if ($normalized === null || $normalized === '') {
            $fail('Please enter a valid Bangladesh mobile number.');

            return;
        }

        if (! preg_match('/^\d+$/', $normalized)) {
            $fail('Please enter a valid Bangladesh mobile number.');

            return;
        }

        if (strlen($normalized) !== 11) {
            $fail('Phone number must contain 11 digits.');

            return;
        }

        if (! preg_match('/^01[3-9]\d{8}$/', $normalized)) {
            $fail('Please enter a valid Bangladesh mobile number.');
        }
    }
}
