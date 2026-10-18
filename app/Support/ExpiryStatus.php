<?php

namespace App\Support;

use Carbon\Carbon;

/**
 * Centralized expiry taxonomy for batch inventory.
 *
 * Thresholds live here (not scattered across controllers) so every module
 * classifies the same batch the same way. All math uses the application
 * timezone via today(); the browser timezone is never involved.
 *
 * No settings module exists for company preferences, so the warning windows
 * are class constants: change them in one place.
 */
final class ExpiryStatus
{
    public const CRITICAL_DAYS = 3;

    public const WARNING_DAYS = 30;

    public const STATUSES = ['expired', 'today', 'critical', 'soon', 'upcoming'];

    /** @return array<string, string> status => label */
    public static function labels(): array
    {
        return [
            'expired' => 'Expired',
            'today' => 'Expiring Today',
            'critical' => 'Critical',
            'soon' => 'Expiring Soon',
            'upcoming' => 'Upcoming',
        ];
    }

    public static function label(string $status): string
    {
        return self::labels()[$status] ?? ucwords(str_replace('_', ' ', $status));
    }

    /**
     * Classify one expiry date.
     *
     * @return array{key: string, days: int} days is signed (negative = past)
     */
    public static function classify(string $expiryDate, ?Carbon $today = null): array
    {
        $today ??= today();
        $days = (int) $today->copy()->startOfDay()->diffInDays(Carbon::parse($expiryDate)->startOfDay(), false);

        $key = match (true) {
            $days < 0 => 'expired',
            $days === 0 => 'today',
            $days <= self::CRITICAL_DAYS => 'critical',
            $days <= self::WARNING_DAYS => 'soon',
            default => 'upcoming',
        };

        return ['key' => $key, 'days' => $days];
    }

    public static function remainingText(int $days): string
    {
        return match (true) {
            $days < 0 => abs($days) === 1 ? 'Expired 1 day ago' : 'Expired '.abs($days).' days ago',
            $days === 0 => 'Expires today',
            $days === 1 => '1 day remaining',
            default => $days.' days remaining',
        };
    }
}
