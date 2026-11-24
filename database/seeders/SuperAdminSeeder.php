<?php

namespace Database\Seeders;

use App\Models\Company;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;

/**
 * Platform super-admin for the software IT firm (WebBiz).
 *
 * Not tied to any company (company_id = null). Used to provision
 * companies, branches and per-company role/permission packs.
 * Default credentials are for local development only — override with
 * SUPER_ADMIN_EMAIL / SUPER_ADMIN_NAME / SUPER_ADMIN_PASSWORD in .env
 * for any real deployment.
 *
 * Set SUPER_ADMIN_COMPANY_ID to pin the account to one company instead:
 * the account then operates as that company's admin (role attached) and
 * loses cross-tenant platform access. Use when the IT operator must run
 * the POS for a single company (the till requires a tenant context).
 */
class SuperAdminSeeder extends Seeder
{
    public function run(): void
    {
        $companyId = (int) env('SUPER_ADMIN_COMPANY_ID', 0);

        $user = User::query()->firstOrCreate(
            ['email' => env('SUPER_ADMIN_EMAIL', 'it@webbiz.com')],
            [
                'name' => env('SUPER_ADMIN_NAME', 'WebBiz IT Super Admin'),
                'password' => Hash::make(env('SUPER_ADMIN_PASSWORD', 'password')),
                'company_id' => null,
                'branch_id' => null,
                'is_active' => true,
            ],
        );

        if ($companyId <= 0) {
            return;
        }

        $company = Company::query()->whereKey($companyId)->where('is_active', true)->first();

        if ($company === null) {
            $this->command?->warn("SUPER_ADMIN_COMPANY_ID={$companyId} does not match an active company; the super admin remains platform-level (POS will not work until one is assigned).");

            return;
        }

        if ((int) $user->company_id !== (int) $company->id) {
            $user->company_id = $company->id;
            $user->branch_id = null;
            $user->save();
        }

        $adminRole = Role::query()
            ->where('company_id', $company->id)
            ->where('slug', 'admin')
            ->where('is_active', true)
            ->first();

        if ($adminRole !== null) {
            $user->roles()->syncWithoutDetaching([$adminRole->id => ['company_id' => $company->id]]);
        }
    }
}
