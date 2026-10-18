<?php

namespace App\Services;

use App\Models\Branch;
use App\Models\Customer;
use App\Models\CustomerGroup;
use App\Models\CustomerLedger;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CustomerService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): Customer
    {
        return DB::transaction(function () use ($actor, $attributes): Customer {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $customer = new Customer;
            $customer->company_id = $companyId;
            $customer->branch_id = $this->resolveBranchId($companyId, $attributes['branch_id'] ?? null);
            $customer->group_id = $this->resolveGroupId($companyId, $attributes['group_id'] ?? null);
            $customer->fill($this->sanitized($attributes));
            $customer->opening_balance = $attributes['opening_balance'] ?? 0;
            $customer->opening_balance_date = $attributes['opening_balance_date'] ?? null;
            $customer->current_balance = $customer->opening_balance;
            $customer->is_active = array_key_exists('is_active', $attributes) ? (bool) $attributes['is_active'] : true;
            $customer->save();

            $this->syncAddresses($customer, $attributes['addresses'] ?? []);

            if (bccomp((string) $customer->opening_balance, '0', 2) !== 0) {
                $this->recordOpening($actor, $customer);
            }

            AuditLogger::record($actor, 'Customer Created', 'customer', $customer->id, $companyId, $actor->branch_id, [], $customer->fresh()?->toArray() ?? []);

            return $customer->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, Customer $customer, array $attributes): Customer
    {
        return DB::transaction(function () use ($actor, $customer, $attributes): Customer {
            $old = $customer->toArray();
            $companyId = $customer->company_id;

            if (array_key_exists('branch_id', $attributes)) {
                $customer->branch_id = $this->resolveBranchId($companyId, $attributes['branch_id']);
            }

            if (array_key_exists('group_id', $attributes)) {
                $customer->group_id = $this->resolveGroupId($companyId, $attributes['group_id']);
            }

            $customer->fill($this->sanitized($attributes));

            if (array_key_exists('is_active', $attributes)) {
                $customer->is_active = (bool) $attributes['is_active'];
            }

            $customer->save();

            if (array_key_exists('addresses', $attributes)) {
                $this->syncAddresses($customer, $attributes['addresses'] ?? []);
            }

            $changes = array_diff_assoc($customer->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Customer Updated', 'customer', $customer->id, $companyId, $actor->branch_id, $old, $changes);

            return $customer->refresh();
        });
    }

    public function delete(User $actor, Customer $customer): void
    {
        DB::transaction(function () use ($actor, $customer): void {
            if ($customer->sales()->exists()) {
                throw ValidationException::withMessages([
                    'customer' => 'This customer cannot be deleted because sales history exists.',
                ]);
            }

            if (bccomp((string) ($customer->current_balance ?? 0), '0', 2) !== 0) {
                throw ValidationException::withMessages([
                    'customer' => 'This customer cannot be deleted while a due balance remains. Clear the dues first.',
                ]);
            }

            $old = $customer->toArray();
            $customerId = $customer->id;
            $companyId = $customer->company_id;

            $customer->delete();

            AuditLogger::record($actor, 'Customer Deleted', 'customer', $customerId, $companyId, $actor->branch_id, $old, []);
        });
    }

    public function updateStatus(User $actor, Customer $customer, bool $active): void
    {
        DB::transaction(function () use ($actor, $customer, $active): void {
            $old = $customer->is_active;
            $customer->is_active = $active;
            $customer->save();

            AuditLogger::record($actor, $active ? 'Customer Activated' : 'Customer Deactivated', 'customer', $customer->id, $customer->company_id, $actor->branch_id, ['is_active' => $old], ['is_active' => $active]);
        });
    }

    /** @param array<string, mixed> $attributes @return array<string, mixed> */
    private function sanitized(array $attributes): array
    {
        return collect($attributes)->only([
            'name', 'phone', 'email', 'credit_limit', 'date_of_birth', 'gender',
            'tax_number', 'preferred_branch_id', 'preferred_payment_method',
            'credit_terms_days', 'notes',
        ])->all();
    }

    /** @param array<int, array<string, mixed>>|mixed $addresses */
    private function syncAddresses(Customer $customer, mixed $addresses): void
    {
        $customer->addresses()->delete();

        if (! is_array($addresses) || $addresses === []) {
            return;
        }

        $defaultSet = false;

        foreach (array_values($addresses) as $index => $address) {
            if (! is_array($address) || trim((string) ($address['address_line1'] ?? '')) === '') {
                continue;
            }

            $isDefault = (bool) ($address['is_default'] ?? false) && ! $defaultSet;
            $defaultSet = $defaultSet || $isDefault;

            $customer->addresses()->create([
                'company_id' => $customer->company_id,
                'label' => $address['label'] ?? 'other',
                'address_line1' => trim((string) $address['address_line1']),
                'address_line2' => $address['address_line2'] ?? null,
                'city' => $address['city'] ?? null,
                'state' => $address['state'] ?? null,
                'postal_code' => $address['postal_code'] ?? null,
                'country' => $address['country'] ?? null,
                'phone' => $address['phone'] ?? null,
                'contact_name' => $address['contact_name'] ?? null,
                'is_default' => $isDefault,
            ]);
        }

        if (! $defaultSet && $customer->addresses()->exists()) {
            $first = $customer->addresses()->orderBy('id')->first();
            $first?->update(['is_default' => true]);
        }
    }

    private function recordOpening(User $actor, Customer $customer): void
    {
        CustomerLedger::query()->create([
            'company_id' => $customer->company_id,
            'customer_id' => $customer->id,
            'type' => 'opening',
            'amount' => $customer->opening_balance,
            'balance_before' => 0,
            'balance_after' => $customer->opening_balance,
            'note' => 'Opening balance',
            'created_by' => $actor->id,
        ]);
    }

    private function resolveCompanyId(User $actor, mixed $requested): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        $companyId = (int) ($requested ?? 0);
        abort_unless($companyId > 0, 422, 'A company must be selected.');

        return $companyId;
    }

    private function resolveBranchId(int $companyId, mixed $branchId): ?int
    {
        if ($branchId === null || (int) $branchId === 0) {
            return null;
        }

        $branch = Branch::query()->where('company_id', $companyId)->whereKey((int) $branchId)->first();

        abort_unless($branch !== null, 422, 'The selected branch is not available for this company.');

        if (! $branch->is_active) {
            throw ValidationException::withMessages(['branch_id' => 'The selected branch is inactive.']);
        }

        return $branch->id;
    }

    private function resolveGroupId(int $companyId, mixed $groupId): ?int
    {
        if ($groupId === null || (int) $groupId === 0) {
            return CustomerGroup::query()->where('company_id', $companyId)->where('is_default', true)->value('id');
        }

        $group = CustomerGroup::query()->where('company_id', $companyId)->whereKey((int) $groupId)->first();

        abort_unless($group !== null, 422, 'The selected group is not available for this company.');

        if (! $group->is_active) {
            throw ValidationException::withMessages(['group_id' => 'The selected group is inactive.']);
        }

        return $group->id;
    }
}
