<?php

namespace Tests\Support;

use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Permission;
use App\Models\Role;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Models\User;
use App\Models\Warehouse;

/**
 * Shared fixtures for Customer Engagement (feedback, gift cards,
 * store credits) feature tests.
 */
final class EngagementFixture
{
    /** @return array{company: Company, branch: Branch, user: User, customer: Customer} */
    public static function company(string $suffix = ''): array
    {
        $company = Company::factory()->create();
        $branch = Branch::factory()->for($company, 'company')->create(['is_main' => true]);
        $user = User::factory()->for($company, 'company')->create(['branch_id' => $branch->id]);
        $customer = Customer::query()->create([
            'company_id' => $company->id,
            'branch_id' => $branch->id,
            'name' => "Test Customer{$suffix}",
            'phone' => '017'.random_int(10000000, 99999999),
            'is_active' => true,
        ]);

        return compact('company', 'branch', 'user', 'customer');
    }

    /** @param  array<int, string>  $slugs */
    public static function grant(User $user, array $slugs): Role
    {
        $role = Role::query()->create([
            'company_id' => $user->company_id,
            'name' => 'Engagement Tester '.uniqid(),
            'slug' => 'engagement-tester-'.uniqid(),
            'guard' => 'web',
            'is_system' => false,
            'is_active' => true,
        ]);

        $ids = [];

        foreach ($slugs as $slug) {
            $permission = Permission::query()->firstOrCreate(
                ['slug' => $slug],
                ['name' => $slug, 'group' => explode('.', $slug)[0]],
            );
            $ids[] = $permission->id;
        }

        $role->permissions()->sync($ids);
        $user->roles()->syncWithPivotValues([$role->id], ['company_id' => $user->company_id]);

        return $role;
    }

    /** @return array{sale: Sale, session: CashRegisterSession} */
    public static function sale(Company $company, Branch $branch, User $cashier, ?Customer $customer = null, string $total = '2000.00'): array
    {
        $warehouse = Warehouse::factory()->for($company, 'company')->create(['branch_id' => $branch->id]);

        $register = CashRegister::query()->create([
            'company_id' => $company->id,
            'branch_id' => $branch->id,
            'name' => 'Test Register',
            'code' => 'REG-'.uniqid(),
        ]);

        $session = CashRegisterSession::query()->create([
            'company_id' => $company->id,
            'branch_id' => $branch->id,
            'register_id' => $register->id,
            'opened_by' => $cashier->id,
            'status' => 'open',
        ]);

        $sale = Sale::query()->create([
            'company_id' => $company->id,
            'branch_id' => $branch->id,
            'warehouse_id' => $warehouse->id,
            'register_session_id' => $session->id,
            'cashier_id' => $cashier->id,
            'customer_id' => $customer?->id,
            'sale_no' => 'SALE-'.uniqid(),
            'sale_date' => now()->toDateString(),
            'status' => 'completed',
            'payment_status' => 'unpaid',
            'subtotal' => $total,
            'total' => $total,
            'paid_amount' => '0.00',
            'due_amount' => $total,
            'created_by' => $cashier->id,
        ]);

        return compact('sale', 'session');
    }

    public static function salesReturn(Company $company, Branch $branch, User $user, Sale $sale, ?Customer $customer = null, string $amount = '500.00'): SalesReturn
    {
        return SalesReturn::query()->create([
            'company_id' => $company->id,
            'branch_id' => $branch->id,
            'sale_id' => $sale->id,
            'customer_id' => $customer?->id,
            'return_no' => 'RET-'.uniqid(),
            'return_date' => now()->toDateString(),
            'total' => $amount,
            'refund_amount' => $amount,
            'refund_method' => 'store_credit',
            'status' => 'completed',
            'created_by' => $user->id,
        ]);
    }
}
