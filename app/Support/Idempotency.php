<?php

namespace App\Support;

use App\Models\User;
use Closure;
use Illuminate\Database\QueryException;
use Illuminate\Support\Facades\DB;
use Symfony\Component\HttpKernel\Exception\ConflictHttpException;

/**
 * Duplicate-submission guard for stock-changing endpoints.
 *
 * The client sends a UUID in the X-Idempotency-Key header (one per form
 * mount). The first request executes; a retry with the same key is
 * rejected with 409 instead of applying the stock change twice. Failed
 * attempts release the key so legitimate retries can proceed.
 */
final class Idempotency
{
    /**
     * @template T
     *
     * @param  Closure(): T  $work
     * @return T
     */
    public static function once(User $actor, string $action, ?string $key, Closure $work): mixed
    {
        $key = is_string($key) ? trim($key) : '';

        if ($key === '' || $actor->company_id === null) {
            return $work();
        }

        if (strlen($key) > 64) {
            $key = substr($key, 0, 64);
        }

        self::prune();

        try {
            DB::table('idempotency_keys')->insert([
                'company_id' => $actor->company_id,
                'actor_id' => $actor->id,
                'action' => $action,
                'key' => $key,
                'status' => 'pending',
                'expires_at' => now()->addDay(),
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        } catch (QueryException) {
            $existing = DB::table('idempotency_keys')
                ->where('company_id', $actor->company_id)
                ->where('action', $action)
                ->where('key', $key)
                ->first();

            if ($existing !== null && $existing->status === 'completed') {
                throw new ConflictHttpException('Duplicate request ignored: this operation was already processed.');
            }

            throw new ConflictHttpException('An identical request is already being processed.');
        }

        try {
            $result = $work();
        } catch (\Throwable $exception) {
            self::release($actor->company_id, $action, $key);

            throw $exception;
        }

        DB::table('idempotency_keys')
            ->where('company_id', $actor->company_id)
            ->where('action', $action)
            ->where('key', $key)
            ->update(['status' => 'completed', 'updated_at' => now()]);

        return $result;
    }

    private static function release(int $companyId, string $action, string $key): void
    {
        try {
            DB::table('idempotency_keys')
                ->where('company_id', $companyId)
                ->where('action', $action)
                ->where('key', $key)
                ->where('status', 'pending')
                ->delete();
        } catch (\Throwable) {
            // Releasing must never mask the original failure.
        }
    }

    private static function prune(): void
    {
        try {
            DB::table('idempotency_keys')->where('expires_at', '<', now())->delete();
        } catch (\Throwable) {
            // Best effort only.
        }
    }
}
