/**
 * Single source of truth for Bangladesh mobile numbers on the client.
 *
 * Mirrors `App\Support\BangladeshPhoneNumber` on the backend so every
 * module (Users, Customers, Suppliers, Employees, Company/Branch
 * contacts) enforces identical rules. Backend validation remains
 * authoritative; this only drives real-time UX.
 *
 * Accepted inputs:
 * - Local: 01XXXXXXXXX (exactly 11 digits, valid operator prefix)
 * - International: +8801XXXXXXXXX (normalized to 01XXXXXXXXX)
 *
 * Valid operator prefixes: 013, 014, 015, 016, 017, 018, 019.
 */

export const BD_MOBILE_PREFIXES = [
    '013',
    '014',
    '015',
    '016',
    '017',
    '018',
    '019',
] as const;

/**
 * Normalize raw input to the canonical 11-digit local format.
 * Trims whitespace, drops internal spaces/dashes and converts
 * +880 / 880 / 00880 prefixes to the leading 0.
 */
export function normalizeBdPhone(value: string): string {
    const compact = value.trim().replace(/[\s\u00a0-]+/g, '');

    if (compact === '') {
        return '';
    }

    if (compact.startsWith('+880')) {
        return `0${compact.slice(4)}`;
    }

    if (compact.startsWith('00880')) {
        return `0${compact.slice(5)}`;
    }

    if (compact.startsWith('880')) {
        return `0${compact.slice(3)}`;
    }

    return compact;
}

/**
 * Validate a Bangladesh mobile number. Returns the inline error message
 * or undefined when valid. Empty input only errors when the field is
 * required, so untouched optional fields stay visually clean.
 */
export function validateBdPhone(
    value: string,
    options: { required?: boolean } = {},
): string | undefined {
    const { required = true } = options;

    if (value.trim() === '') {
        return required ? 'Phone number is required.' : undefined;
    }

    const normalized = normalizeBdPhone(value);

    if (!/^\d+$/.test(normalized)) {
        return 'Please enter a valid Bangladesh mobile number.';
    }

    if (normalized.length !== 11) {
        return 'Phone number must contain 11 digits.';
    }

    if (!/^01[3-9]\d{8}$/.test(normalized)) {
        return 'Please enter a valid Bangladesh mobile number.';
    }

    return undefined;
}

/**
 * Strip obviously invalid characters while typing (letters, symbols)
 * without getting in the user's way: digits, a leading +, spaces and
 * dashes stay editable so international input feels natural.
 */
export function sanitizeBdPhoneInput(value: string): string {
    const cleaned = value.replace(/[^\d+\s-]/g, '').slice(0, 18);

    if (!cleaned.includes('+')) {
        return cleaned;
    }

    const leadingPlus = cleaned.startsWith('+') ? '+' : '';

    return `${leadingPlus}${cleaned.replaceAll('+', '')}`;
}
