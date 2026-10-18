<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\CashRegisterSession;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\RegisterTransaction;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;

class ExpenseService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes, ?UploadedFile $receipt = null): Expense
    {
        return DB::transaction(function () use ($actor, $attributes, $receipt): Expense {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);
            $branchId = $this->resolveBranchId($companyId, $attributes['branch_id'] ?? $actor->branch_id);
            $category = $this->resolveCategory($companyId, $branchId, $attributes['category_id'] ?? null, null, true);
            $sessionId = $this->resolveSessionId($companyId, $branchId, $attributes['register_session_id'] ?? null);

            $expense = new Expense;
            $expense->company_id = $companyId;
            $expense->branch_id = $branchId;
            $expense->category_id = $category->id;
            $expense->payment_method = (string) ($attributes['payment_method'] ?? 'cash');
            $expense->amount = (string) ($attributes['amount'] ?? 0);
            $expense->expense_date = $attributes['expense_date'];
            $expense->reference = $attributes['reference'] ?? null;
            $expense->recurring = (bool) ($attributes['recurring'] ?? false);
            $expense->register_session_id = $sessionId;
            $expense->note = $attributes['note'] ?? null;
            $expense->status = Expense::STATUS_DRAFT;
            $expense->created_by = $actor->id;

            if ($receipt !== null) {
                $expense->receipt_image = $receipt->store("receipts/{$companyId}", 'public');
            }

            $expense->save();

            AuditLogger::record($actor, 'Expense Created', 'expense', $expense->id, $companyId, $branchId, [], $expense->fresh()?->toArray() ?? []);

            return $expense->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Expense $expense, array $attributes, ?UploadedFile $receipt = null, bool $removeReceipt = false): Expense
    {
        return DB::transaction(function () use ($actor, $expense, $attributes, $receipt, $removeReceipt): Expense {
            $this->ensureEditable($expense);

            $old = $expense->toArray();
            $oldReceipt = $expense->getOriginal('receipt_image');

            $branchId = $this->resolveBranchId($expense->company_id, $attributes['branch_id'] ?? $expense->branch_id, $expense->branch_id);
            $categoryChanged = array_key_exists('category_id', $attributes) && (int) $attributes['category_id'] !== (int) $expense->category_id;
            $category = $this->resolveCategory($expense->company_id, $branchId, $attributes['category_id'] ?? $expense->category_id, $expense->category_id, $categoryChanged);
            $sessionId = $this->resolveSessionId($expense->company_id, $branchId, $attributes['register_session_id'] ?? $expense->register_session_id);

            $expense->branch_id = $branchId;
            $expense->category_id = $category->id;
            $expense->payment_method = (string) ($attributes['payment_method'] ?? $expense->payment_method);
            $expense->amount = (string) ($attributes['amount'] ?? $expense->amount);
            $expense->expense_date = $attributes['expense_date'] ?? $expense->expense_date;
            $expense->reference = array_key_exists('reference', $attributes) ? $attributes['reference'] : $expense->reference;
            $expense->recurring = array_key_exists('recurring', $attributes) ? (bool) $attributes['recurring'] : $expense->recurring;
            $expense->register_session_id = $sessionId;
            $expense->note = array_key_exists('note', $attributes) ? $attributes['note'] : $expense->note;

            if ($receipt !== null) {
                $expense->receipt_image = $receipt->store("receipts/{$expense->company_id}", 'public');
            } elseif ($removeReceipt) {
                $expense->receipt_image = null;
            }

            $expense->save();

            if (($receipt !== null || $removeReceipt) && is_string($oldReceipt) && $oldReceipt !== '' && $oldReceipt !== $expense->receipt_image) {
                Storage::disk('public')->delete($oldReceipt);
            }

            $changes = array_diff_assoc($expense->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Expense Updated', 'expense', $expense->id, $expense->company_id, $actor->branch_id, $old, $changes);

            return $expense->refresh();
        });
    }

    public function submit(User $actor, Expense $expense): Expense
    {
        return DB::transaction(function () use ($actor, $expense): Expense {
            /** @var Expense $locked */
            $locked = Expense::query()->whereKey($expense->id)->lockForUpdate()->firstOrFail();

            if (! in_array($locked->status, [Expense::STATUS_DRAFT, Expense::STATUS_REJECTED], true)) {
                throw ValidationException::withMessages([
                    'status' => 'Only draft or rejected expenses can be submitted for approval.',
                ]);
            }

            $category = $this->resolveCategory($locked->company_id, $locked->branch_id, $locked->category_id, $locked->category_id, true);

            if (! $category->is_active) {
                throw ValidationException::withMessages([
                    'category_id' => 'The expense category is inactive. Select an active category before submitting.',
                ]);
            }

            $old = ['status' => $locked->status];
            $locked->status = Expense::STATUS_PENDING;
            $locked->save();

            AuditLogger::record($actor, 'Expense Submitted', 'expense', $locked->id, $locked->company_id, $actor->branch_id, $old, ['status' => $locked->status]);

            return $locked->refresh();
        });
    }

    public function approve(User $actor, Expense $expense): Expense
    {
        return DB::transaction(function () use ($actor, $expense): Expense {
            /** @var Expense $locked */
            $locked = Expense::query()->whereKey($expense->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== Expense::STATUS_PENDING) {
                throw ValidationException::withMessages([
                    'status' => 'Only pending expenses can be approved.',
                ]);
            }

            $this->ensureNotSelfReview($actor, $locked);

            $old = ['status' => $locked->status, 'approved_by' => $locked->approved_by];
            $locked->status = Expense::STATUS_APPROVED;
            $locked->approved_by = $actor->id;
            $locked->save();

            $this->postRegisterEntry($actor, $locked);

            AuditLogger::record($actor, 'Expense Approved', 'expense', $locked->id, $locked->company_id, $actor->branch_id, $old, ['status' => $locked->status, 'approved_by' => $locked->approved_by]);

            return $locked->refresh();
        });
    }

    public function reject(User $actor, Expense $expense, ?string $reason = null): Expense
    {
        $reason = trim((string) $reason);

        if ($reason === '') {
            throw ValidationException::withMessages([
                'rejection_reason' => 'A rejection reason is required.',
            ]);
        }

        return DB::transaction(function () use ($actor, $expense, $reason): Expense {
            /** @var Expense $locked */
            $locked = Expense::query()->whereKey($expense->id)->lockForUpdate()->firstOrFail();

            if ($locked->status !== Expense::STATUS_PENDING) {
                throw ValidationException::withMessages([
                    'status' => 'Only pending expenses can be rejected.',
                ]);
            }

            $this->ensureNotSelfReview($actor, $locked);

            $old = ['status' => $locked->status, 'approved_by' => $locked->approved_by];
            $locked->status = Expense::STATUS_REJECTED;
            $locked->approved_by = $actor->id;
            $locked->save();

            AuditLogger::record($actor, 'Expense Rejected', 'expense', $locked->id, $locked->company_id, $actor->branch_id, $old, ['status' => $locked->status, 'approved_by' => $locked->approved_by, 'rejection_reason' => $reason]);

            return $locked->refresh();
        });
    }

    public function delete(User $actor, Expense $expense): void
    {
        DB::transaction(function () use ($actor, $expense): void {
            if (! in_array($expense->status, [Expense::STATUS_DRAFT, Expense::STATUS_REJECTED], true)) {
                throw ValidationException::withMessages([
                    'expense' => 'Only draft or rejected expenses can be deleted. Approved expenses require a controlled financial correction.',
                ]);
            }

            $old = $expense->toArray();
            $expenseId = $expense->id;
            $companyId = $expense->company_id;

            $expense->delete();

            AuditLogger::record($actor, 'Expense Deleted', 'expense', $expenseId, $companyId, $actor->branch_id, $old, []);
        });
    }

    private function ensureEditable(Expense $expense): void
    {
        if (! $expense->isEditable()) {
            throw ValidationException::withMessages([
                'expense' => 'Only draft or rejected expenses can be edited. Approved expenses require a controlled financial correction.',
            ]);
        }
    }

    private function ensureNotSelfReview(User $actor, Expense $expense): void
    {
        if (! $actor->isPlatform() && (int) $expense->created_by === (int) $actor->id) {
            throw ValidationException::withMessages([
                'expense' => 'You cannot approve or reject your own expense.',
            ]);
        }
    }

    /**
     * Ledger-lite posting: a single register_transactions row (type expense)
     * for cash expenses linked to an open session. Bank, card and mobile
     * expenses never touch the cash drawer. Idempotent by expense id.
     */
    private function postRegisterEntry(User $actor, Expense $expense): void
    {
        if ($expense->payment_method !== 'cash' || $expense->register_session_id === null) {
            return;
        }

        $session = CashRegisterSession::query()->whereKey($expense->register_session_id)->first();

        if ($session === null || $session->company_id !== $expense->company_id || $session->branch_id !== $expense->branch_id) {
            throw ValidationException::withMessages([
                'register_session_id' => 'The linked cash register session is invalid for this expense.',
            ]);
        }

        if ($session->status !== 'open') {
            throw ValidationException::withMessages([
                'register_session_id' => 'The linked cash register session is closed.',
            ]);
        }

        $exists = RegisterTransaction::query()
            ->where('session_id', $session->id)
            ->where('type', 'expense')
            ->where('reference_id', $expense->id)
            ->exists();

        if ($exists) {
            return;
        }

        RegisterTransaction::query()->create([
            'company_id' => $expense->company_id,
            'branch_id' => $expense->branch_id,
            'session_id' => $session->id,
            'type' => 'expense',
            'reference_id' => $expense->id,
            'amount' => (string) $expense->amount,
            'note' => 'Expense #'.$expense->id.($expense->reference ? " ({$expense->reference})" : ''),
            'created_by' => $actor->id,
        ]);
    }

    private function resolveCompanyId(User $actor, mixed $companyId): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        if (is_numeric($companyId) && (int) $companyId > 0) {
            return (int) $companyId;
        }

        throw ValidationException::withMessages([
            'company_id' => 'A company must be selected.',
        ]);
    }

    private function resolveBranchId(int $companyId, mixed $branchId, ?int $keepId = null): int
    {
        if ($branchId === null || $branchId === '') {
            throw ValidationException::withMessages([
                'branch_id' => 'A branch must be selected.',
            ]);
        }

        $branch = Branch::query()->whereKey((int) $branchId)->first();

        if ($branch === null || $branch->company_id !== $companyId) {
            throw ValidationException::withMessages([
                'branch_id' => 'The selected branch does not belong to this company.',
            ]);
        }

        if (! $branch->is_active && $branch->id !== $keepId) {
            throw ValidationException::withMessages([
                'branch_id' => 'The selected branch is inactive.',
            ]);
        }

        return $branch->id;
    }

    private function resolveCategory(int $companyId, int $branchId, mixed $categoryId, ?int $keepId = null, bool $requireActive = false): ExpenseCategory
    {
        $category = ExpenseCategory::query()->whereKey((int) $categoryId)->first();

        if ($category === null || $category->company_id !== $companyId) {
            throw ValidationException::withMessages([
                'category_id' => 'The selected category does not belong to this company.',
            ]);
        }

        if ($category->branch_id !== null && (int) $category->branch_id !== $branchId) {
            throw ValidationException::withMessages([
                'category_id' => 'The selected category is not available for this branch.',
            ]);
        }

        if ($requireActive && ! $category->is_active && (int) $category->id !== (int) $keepId) {
            throw ValidationException::withMessages([
                'category_id' => 'The selected category is inactive.',
            ]);
        }

        return $category;
    }

    private function resolveSessionId(int $companyId, int $branchId, mixed $sessionId): ?int
    {
        if ($sessionId === null || $sessionId === '') {
            return null;
        }

        $session = CashRegisterSession::query()->whereKey((int) $sessionId)->first();

        if ($session === null || $session->company_id !== $companyId || $session->branch_id !== $branchId) {
            throw ValidationException::withMessages([
                'register_session_id' => 'The selected register session does not belong to this company and branch.',
            ]);
        }

        if ($session->status !== 'open') {
            throw ValidationException::withMessages([
                'register_session_id' => 'The selected register session is closed.',
            ]);
        }

        return $session->id;
    }

    public function receiptUrl(?string $path): ?string
    {
        if (! is_string($path) || $path === '') {
            return null;
        }

        if (Str::startsWith($path, ['http://', 'https://'])) {
            return $path;
        }

        return Storage::disk('public')->url($path);
    }
}
