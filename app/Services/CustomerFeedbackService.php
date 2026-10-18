<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\CustomerFeedback;
use App\Models\Product;
use App\Models\Sale;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CustomerFeedbackService
{
    /**
     * Submit customer feedback with server-side relationship validation.
     *
     * @param  array<string, mixed>  $attributes
     */
    public function createFeedback(User $actor, array $attributes): CustomerFeedback
    {
        return DB::transaction(function () use ($actor, $attributes): CustomerFeedback {
            $companyId = $this->resolveCompanyId($actor, $attributes);
            $branch = $this->resolveBranch($companyId, $attributes['branch_id'] ?? null);

            $customer = $this->resolveCustomer($companyId, $attributes['customer_id'] ?? null);
            $sale = $this->resolveSale($companyId, $attributes['sale_id'] ?? null, $customer);
            $product = $this->resolveProduct($companyId, $attributes['product_id'] ?? null);

            $message = trim((string) ($attributes['message'] ?? ''));

            if ($message === '') {
                throw ValidationException::withMessages(['message' => 'Feedback message is required.']);
            }

            $feedback = CustomerFeedback::query()->create([
                'company_id' => $companyId,
                'branch_id' => $branch->id,
                'sale_id' => $sale?->id,
                'customer_id' => $customer?->id,
                'product_id' => $product?->id,
                'rating' => $attributes['rating'] ?? null,
                'feedback_type' => $attributes['feedback_type'] ?? CustomerFeedback::TYPE_OVERALL,
                'subject' => isset($attributes['subject']) && trim((string) $attributes['subject']) !== '' ? trim((string) $attributes['subject']) : null,
                'comment' => $message,
                'message' => $message,
                'status' => CustomerFeedback::STATUS_PENDING,
            ]);

            AuditLogger::record($actor, 'Feedback Submitted', 'customer_feedback', $feedback->id, $companyId, $branch->id, [], [
                'rating' => $feedback->rating,
                'feedback_type' => $feedback->feedback_type,
                'customer_id' => $feedback->customer_id,
            ]);

            return $feedback->refresh();
        });
    }

    /**
     * Reply to feedback and optionally resolve it in one audited step.
     */
    public function reply(User $actor, CustomerFeedback $feedback, string $response, ?string $status = null): CustomerFeedback
    {
        return DB::transaction(function () use ($actor, $feedback, $response, $status): CustomerFeedback {
            $locked = CustomerFeedback::query()->whereKey($feedback->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $locked->company_id);

            $clean = trim($response);

            if ($clean === '') {
                throw ValidationException::withMessages(['response' => 'Reply message is required.']);
            }

            $before = ['status' => $locked->status, 'response' => $locked->response];

            $locked->response = $clean;
            $locked->responded_by = $actor->id;
            $locked->responded_at = now();
            $locked->status = $status ?? CustomerFeedback::STATUS_RESPONDED;
            $locked->save();

            AuditLogger::record($actor, 'Feedback Replied', 'customer_feedback', $locked->id, $locked->company_id, $locked->branch_id, $before, [
                'status' => $locked->status,
                'responded_by' => $actor->id,
            ]);

            return $locked->refresh();
        });
    }

    /**
     * Change feedback status with audit history.
     */
    public function updateStatus(User $actor, CustomerFeedback $feedback, string $status): CustomerFeedback
    {
        return DB::transaction(function () use ($actor, $feedback, $status): CustomerFeedback {
            $locked = CustomerFeedback::query()->whereKey($feedback->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $locked->company_id);

            $before = $locked->status;
            $locked->status = $status;
            $locked->save();

            AuditLogger::record($actor, 'Feedback Status Changed', 'customer_feedback', $locked->id, $locked->company_id, $locked->branch_id, ['status' => $before], ['status' => $status]);

            return $locked->refresh();
        });
    }

    /**
     * Delete feedback where authorization allows. Financial ledgers are
     * untouched — feedback carries no money movement.
     */
    public function delete(User $actor, CustomerFeedback $feedback): void
    {
        DB::transaction(function () use ($actor, $feedback): void {
            $locked = CustomerFeedback::query()->whereKey($feedback->id)->lockForUpdate()->firstOrFail();
            $this->assertActorScope($actor, $locked->company_id);

            AuditLogger::record($actor, 'Feedback Deleted', 'customer_feedback', $locked->id, $locked->company_id, $locked->branch_id, ['status' => $locked->status], []);

            $locked->delete();
        });
    }

    private function resolveCompanyId(User $actor, array $attributes): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        $companyId = (int) ($attributes['company_id'] ?? 0);
        abort_unless($companyId !== 0, 422, 'A company must be selected.');

        return $companyId;
    }

    private function resolveBranch(int $companyId, mixed $branchId): Branch
    {
        $branch = Branch::query()
            ->where('company_id', $companyId)
            ->when($branchId !== null, fn ($query) => $query->whereKey((int) $branchId))
            ->where('is_active', true)
            ->orderByDesc('is_main')
            ->orderBy('id')
            ->first();

        abort_unless($branch !== null, 422, 'The selected branch is not available for this company.');

        return $branch;
    }

    private function resolveCustomer(int $companyId, mixed $customerId): ?Customer
    {
        if ($customerId === null || (int) $customerId === 0) {
            return null;
        }

        $customer = Customer::query()->whereKey((int) $customerId)->first();
        abort_unless($customer !== null && $customer->company_id === $companyId, 422, 'The selected customer does not belong to this company.');

        return $customer;
    }

    private function resolveSale(int $companyId, mixed $saleId, ?Customer $customer): ?Sale
    {
        if ($saleId === null || (int) $saleId === 0) {
            return null;
        }

        $sale = Sale::query()->whereKey((int) $saleId)->first();
        abort_unless($sale !== null && $sale->company_id === $companyId, 422, 'The selected sale does not belong to this company.');

        if ($customer !== null && $sale->customer_id !== null && $sale->customer_id !== $customer->id) {
            throw ValidationException::withMessages(['sale_id' => 'The selected sale does not belong to the selected customer.']);
        }

        return $sale;
    }

    private function resolveProduct(int $companyId, mixed $productId): ?Product
    {
        if ($productId === null || (int) $productId === 0) {
            return null;
        }

        $product = Product::query()->whereKey((int) $productId)->first();
        abort_unless($product !== null && $product->company_id === $companyId, 422, 'The selected product does not belong to this company.');

        return $product;
    }

    private function assertActorScope(User $actor, int $companyId): void
    {
        abort_unless($actor->company_id === null || $actor->company_id === $companyId, 403, 'You do not have access to this company.');
    }
}
