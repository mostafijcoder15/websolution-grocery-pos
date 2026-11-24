<?php

use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\Company;
use App\Models\Role;
use App\Models\User;
use App\Models\Warehouse;
use Database\Seeders\SuperAdminSeeder;

test('super admin is seeded as a platform user by default', function () {
    putenv('SUPER_ADMIN_COMPANY_ID');
    unset($_ENV['SUPER_ADMIN_COMPANY_ID'], $_SERVER['SUPER_ADMIN_COMPANY_ID']);

    $this->seed(SuperAdminSeeder::class);

    $user = User::query()->where('email', 'it@webbiz.com')->firstOrFail();

    expect($user->company_id)->toBeNull();
});

test('super admin is pinned to the configured company and its admin role', function () {
    $company = Company::factory()->create(['is_active' => true]);
    $adminRole = Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin', 'is_system' => true]);

    putenv('SUPER_ADMIN_COMPANY_ID='.$company->id);
    $_ENV['SUPER_ADMIN_COMPANY_ID'] = (string) $company->id;
    $_SERVER['SUPER_ADMIN_COMPANY_ID'] = (string) $company->id;

    try {
        $this->seed(SuperAdminSeeder::class);
    } finally {
        putenv('SUPER_ADMIN_COMPANY_ID');
        unset($_ENV['SUPER_ADMIN_COMPANY_ID'], $_SERVER['SUPER_ADMIN_COMPANY_ID']);
    }

    $user = User::query()->where('email', 'it@webbiz.com')->firstOrFail();

    expect($user->company_id)->toBe($company->id)
        ->and($user->roles()->whereKey($adminRole->id)->exists())->toBeTrue()
        ->and($user->roles()->first()->pivot->company_id)->toBe($company->id);
});

test('super admin stays platform-level when the configured company does not exist', function () {
    putenv('SUPER_ADMIN_COMPANY_ID=999999');
    $_ENV['SUPER_ADMIN_COMPANY_ID'] = '999999';
    $_SERVER['SUPER_ADMIN_COMPANY_ID'] = '999999';

    try {
        $this->seed(SuperAdminSeeder::class);
    } finally {
        putenv('SUPER_ADMIN_COMPANY_ID');
        unset($_ENV['SUPER_ADMIN_COMPANY_ID'], $_SERVER['SUPER_ADMIN_COMPANY_ID']);
    }

    $user = User::query()->where('email', 'it@webbiz.com')->firstOrFail();

    expect($user->company_id)->toBeNull();
});

test('pinned super admin can open the POS', function () {
    $company = Company::factory()->create(['is_active' => true]);
    Role::factory()->create(['company_id' => $company->id, 'slug' => 'admin', 'is_system' => true]);
    $branch = Branch::factory()->main()->create(['company_id' => $company->id, 'is_active' => true]);
    Warehouse::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'is_active' => true]);
    CashRegister::factory()->create(['company_id' => $company->id, 'branch_id' => $branch->id, 'is_active' => true]);

    putenv('SUPER_ADMIN_COMPANY_ID='.$company->id);
    $_ENV['SUPER_ADMIN_COMPANY_ID'] = (string) $company->id;
    $_SERVER['SUPER_ADMIN_COMPANY_ID'] = (string) $company->id;

    try {
        $this->seed(SuperAdminSeeder::class);
    } finally {
        putenv('SUPER_ADMIN_COMPANY_ID');
        unset($_ENV['SUPER_ADMIN_COMPANY_ID'], $_SERVER['SUPER_ADMIN_COMPANY_ID']);
    }

    $user = User::query()->where('email', 'it@webbiz.com')->firstOrFail();

    $this->actingAs($user)->get(route('pos.index'))->assertOk();
});
