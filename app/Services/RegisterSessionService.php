<?php

namespace App\Services;

use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Payment;
use App\Models\RegisterTransaction;
use App\Models\Sale;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class RegisterSessionService
{
    /** @param array<string, mixed> $attributes */
    public function open(User $actor, CashRegister $register, array $attributes): CashRegisterSession
    {
        return DB::transaction(function () use ($actor, $register, $attributes): CashRegisterSession {
            if (! $register->is_active) {
                throw ValidationException::withMessages([
                    'register_id' => 'Sessions cannot be opened on an inactive register.',
                ]);
            }

            $open = CashRegisterSession::query()
                ->where('register_id', $register->id)
                ->where('status', 'open')
                ->lockForUpdate()
                ->first();

            if ($open !== null) {
                throw ValidationException::withMessages([
                    'register_id' => 'This register already has an open session. Close it before opening a new one.',
                ]);
            }

            $session = new CashRegisterSession;
            $session->company_id = $register->company_id;
            $session->branch_id = $register->branch_id;
            $session->register_id = $register->id;
            $session->opened_by = $actor->id;
            $session->opened_at = now();
            $session->opening_cash = number_format((float) ($attributes['opening_cash'] ?? 0), 2, '.', '');
            $session->status = 'open';
            $session->note = $attributes['note'] ?? null;
            $session->save();

            AuditLogger::record($actor, 'Register Session Opened', 'cash_register_session', $session->id, $session->company_id, $session->branch_id, [], $session->fresh()?->toArray() ?? []);

            return $session->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function movement(User $actor, CashRegisterSession $session, array $attributes): RegisterTransaction
    {
        return DB::transaction(function () use ($actor, $session, $attributes): RegisterTransaction {
            /** @var CashRegisterSession $locked */
            $locked = CashRegisterSession::query()->whereKey($session->id)->lockForUpdate()->firstOrFail();

            if (! $locked->isOpen()) {
                throw ValidationException::withMessages([
                    'session' => 'Cash movements can only be recorded on an open session.',
                ]);
            }

            $transaction = new RegisterTransaction;
            $transaction->company_id = $locked->company_id;
            $transaction->branch_id = $locked->branch_id;
            $transaction->session_id = $locked->id;
            $transaction->type = (string) $attributes['type'];
            $transaction->amount = number_format((float) $attributes['amount'], 2, '.', '');
            $transaction->note = $attributes['note'] ?? null;
            $transaction->created_by = $actor->id;
            $transaction->save();

            AuditLogger::record($actor, 'Register Cash Movement', 'register_transaction', $transaction->id, $locked->company_id, $locked->branch_id, [], $transaction->fresh()?->toArray() ?? []);

            return $transaction->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function close(User $actor, CashRegisterSession $session, array $attributes): CashRegisterSession
    {
        return DB::transaction(function () use ($actor, $session, $attributes): CashRegisterSession {
            /** @var CashRegisterSession $locked */
            $locked = CashRegisterSession::query()->whereKey($session->id)->lockForUpdate()->firstOrFail();

            if (! $locked->isOpen()) {
                throw ValidationException::withMessages([
                    'session' => 'Only open sessions can be closed.',
                ]);
            }

            $breakdown = $this->breakdown($locked);
            $actual = number_format((float) $attributes['actual_cash'], 2, '.', '');

            $locked->expected_cash = $breakdown['expected_cash'];
            $locked->actual_cash = $actual;
            $locked->closing_cash = $actual;
            $locked->difference = bcsub($actual, $breakdown['expected_cash'], 2);
            $locked->total_card_sales = $breakdown['card_sales'];
            $locked->total_mobile_sales = $breakdown['mobile_sales'];
            $locked->total_bank_transfer = $breakdown['bank_sales'];
            $locked->total_sales_count = $breakdown['sales_count'];
            $locked->status = 'closed';
            $locked->closed_at = now();
            $locked->closed_by = $actor->id;

            if (array_key_exists('note', $attributes) && $attributes['note'] !== null) {
                $locked->note = trim($locked->note.' | Close: '.$attributes['note'], ' |');
            }

            $locked->save();

            AuditLogger::record($actor, 'Register Session Closed', 'cash_register_session', $locked->id, $locked->company_id, $locked->branch_id, ['status' => 'open'], $locked->only(['status', 'expected_cash', 'actual_cash', 'difference']));

            return $locked->refresh();
        });
    }

    /**
     * Live Z-report breakdown for a session. Session aggregate columns are
     * not maintained by POS checkout, so every figure is computed from
     * source rows: completed payments for sales, register_transactions for
     * manual movements and approved cash expenses (posted exactly once as
     * type expense by the expense approval flow — the expenses table itself
     * is never counted here to avoid double deduction).
     *
     * @return array<string, mixed>
     */
    public function breakdown(CashRegisterSession $session): array
    {
        $payments = fn (string $direction, string $method): string => (string) Payment::query()
            ->where('register_session_id', $session->id)
            ->where('direction', $direction)
            ->where('payment_method', $method)
            ->where('status', 'completed')
            ->sum('amount');

        $movement = fn (string $type): string => (string) RegisterTransaction::query()
            ->where('session_id', $session->id)
            ->where('type', $type)
            ->sum('amount');

        $cashIn = $payments('in', 'cash');
        $cashOut = $payments('out', 'cash');
        $cashMovIn = $movement('cash_in');
        $cashMovOut = $movement('cash_out');
        $replenishment = $movement('cash_replenishment');
        $drop = $movement('cash_drop');
        $expenses = $movement('expense');

        $expected = bcsub(
            bcadd(bcadd((string) ($session->opening_cash ?? 0), $cashIn, 2), bcadd($cashMovIn, $replenishment, 2), 2),
            bcadd(bcadd($cashOut, bcadd($cashMovOut, $drop, 2), 2), $expenses, 2),
            2
        );

        $salesCount = Sale::query()
            ->where('register_session_id', $session->id)
            ->where('status', '<>', 'cancelled')
            ->count();

        return [
            'opening_cash' => (string) ($session->opening_cash ?? 0),
            'cash_sales' => $cashIn,
            'cash_refunds' => $cashOut,
            'cash_in' => $cashMovIn,
            'cash_out' => $cashMovOut,
            'cash_replenishment' => $replenishment,
            'cash_drop' => $drop,
            'expenses' => $expenses,
            'expected_cash' => $expected,
            'card_sales' => $payments('in', 'card'),
            'mobile_sales' => $payments('in', 'mobile'),
            'bank_sales' => $payments('in', 'bank'),
            'sales_count' => $salesCount,
        ];
    }
}
