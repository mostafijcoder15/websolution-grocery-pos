<?php

namespace App\Support;

/**
 * Single source of truth for Bangladesh mobile numbers.
 *
 * Reusable across Users, Customers, Suppliers, Employees and
 * Company/Branch contacts so every module enforces identical rules.
 *
 * Accepted inputs:
 * - Local: 01XXXXXXXXX (exactly 11 digits, valid operator prefix)
 * - International: +8801XXXXXXXXX (normalized to 01XXXXXXXXX)
 *
 * Valid operator prefixes: 013, 014, 015, 016, 017, 018, 019.
 */
final class BangladeshPhoneNumber
{
    /** @var list<string> */
    public const PREFIXES = ['013', '014', '015', '016', '017', '018', '019'];

    /**
     * Normalize raw input to the canonical 11-digit local format.
     *
     * Trims surrounding whitespace, drops internal spaces and dashes
     * (typing conveniences), and converts +880 / 880 / 00880 prefixes
     * to the leading 0. Returns null for empty input. Anything that is
     * not convertible is returned as-is (still compacted) so the
     * validation rule can reject it with a precise message.
     */
    public static function normalize(mixed $value): ?string
    {
        if (! is_string($value) && ! is_numeric($value)) {
            return null;
        }

        $compact = preg_replace('/[\s\x{00A0}\-]+/u', '', trim((string) $value));

        if ($compact === null || $compact === '') {
            return null;
        }

        if (str_starts_with($compact, '+880')) {
            return '0'.substr($compact, 4);
        }

        if (str_starts_with($compact, '00880')) {
            return '0'.substr($compact, 5);
        }

        if (str_starts_with($compact, '880')) {
            return '0'.substr($compact, 3);
        }

        return $compact;
    }

    public static function isValid(mixed $value): bool
    {
        $normalized = self::normalize($value);

        if ($normalized === null) {
            return false;
        }

        return (bool) preg_match('/^01[3-9]\d{8}$/', $normalized);
    }
}
