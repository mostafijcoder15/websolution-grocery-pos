<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\Company;
use App\Models\Product;
use App\Models\Promotion;
use App\Models\Role;
use App\Models\User;
use Illuminate\Database\Console\Seeds\WithoutModelEvents;
use Illuminate\Database\Seeder;

class DatabaseSeeder extends Seeder
{
    use WithoutModelEvents;

    /**
     * Seed the application's database.
     */
    public function run(): void
    {
        $this->call(CurrencySeeder::class);
        $this->call(ReturnReasonSeeder::class);
        $this->call(SuperAdminSeeder::class);

        // Create company
        $company = Company::factory()->create([
            'name' => 'Fresh Mart Grocery',
            'legal_name' => 'Fresh Mart Grocery LLC',
            'currency' => 'BDT',
        ]);

        // Create branches
        $mainBranch = Branch::factory()->main()->create([
            'company_id' => $company->id,
            'name' => 'Downtown Main',
        ]);

        $secondaryBranch = Branch::factory()->create([
            'company_id' => $company->id,
            'name' => 'Uptown Branch',
        ]);

        // Create roles
        $adminRole = Role::factory()->system()->create([
            'company_id' => $company->id,
            'name' => 'Admin',
            'slug' => 'admin',
        ]);

        $managerRole = Role::factory()->system()->create([
            'company_id' => $company->id,
            'name' => 'Manager',
            'slug' => 'manager',
        ]);

        $cashierRole = Role::factory()->system()->create([
            'company_id' => $company->id,
            'name' => 'Cashier',
            'slug' => 'cashier',
        ]);

        // Create admin user
        $admin = User::factory()->create([
            'name' => 'Admin User',
            'email' => 'admin@example.com',
            'password' => 'password',
            'company_id' => $company->id,
            'branch_id' => $mainBranch->id,
            'is_active' => true,
        ]);
        $admin->roles()->attach($adminRole->id, ['company_id' => $company->id]);

        // Create manager user
        $manager = User::factory()->create([
            'name' => 'Manager User',
            'email' => 'manager@example.com',
            'password' => 'password',
            'company_id' => $company->id,
            'branch_id' => $mainBranch->id,
            'is_active' => true,
        ]);
        $manager->roles()->attach($managerRole->id, ['company_id' => $company->id]);

        // Create cashier user
        $cashier = User::factory()->create([
            'name' => 'Cashier User',
            'email' => 'cashier@example.com',
            'password' => 'password',
            'company_id' => $company->id,
            'branch_id' => $secondaryBranch->id,
            'is_active' => true,
        ]);
        $cashier->roles()->attach($cashierRole->id, ['company_id' => $company->id]);

        // Create test user (for quick login)
        $testUser = User::factory()->create([
            'name' => 'Test User',
            'email' => 'test@example.com',
            'password' => 'password',
            'company_id' => $company->id,
            'branch_id' => $mainBranch->id,
            'is_active' => true,
        ]);

        // Create additional dummy users
        User::factory(5)->create([
            'company_id' => $company->id,
            'branch_id' => $mainBranch->id,
        ])->each(function ($user) use ($cashierRole, $company) {
            $user->roles()->attach($cashierRole->id, ['company_id' => $company->id]);
        });

        User::factory(3)->create([
            'company_id' => $company->id,
            'branch_id' => $secondaryBranch->id,
        ])->each(function ($user) use ($cashierRole, $company) {
            $user->roles()->attach($cashierRole->id, ['company_id' => $company->id]);
        });

        // System permission catalog + default grants for system roles.
        // Runs last so company roles already exist.
        $this->call(PermissionSeeder::class);

        // Demo grocery catalogue (units, categories, brands, taxes, products, stock).
        $this->call(DemoProductSeeder::class);

        // Demo promotions for the company.
        $products = Product::where('company_id', $company->id)->limit(6)->get();
        if ($products->count() > 0) {
            Promotion::create([
                'company_id' => $company->id,
                'branch_id' => $mainBranch->id,
                'name' => 'Summer Sale 20%',
                'description' => 'Flat 20% off on all grocery items.',
                'type' => 'percentage',
                'value' => 20.00,
                'min_quantity' => 1,
                'start_date' => now()->toDateString(),
                'end_date' => now()->addDays(30)->toDateString(),
                'stackable' => false,
                'priority' => 10,
                'is_active' => true,
                'created_by' => $admin->id,
            ]);

            Promotion::create([
                'company_id' => $company->id,
                'branch_id' => null,
                'name' => 'Buy 2 Get 1 Free',
                'description' => 'Buy any 2 products, get 1 free.',
                'type' => 'bxgy',
                'value' => 0.00,
                'buy_quantity' => 2,
                'get_quantity' => 1,
                'start_date' => now()->toDateString(),
                'end_date' => now()->addDays(15)->toDateString(),
                'stackable' => false,
                'priority' => 5,
                'is_active' => true,
                'created_by' => $admin->id,
            ]);

            Promotion::create([
                'company_id' => $company->id,
                'branch_id' => $secondaryBranch->id,
                'name' => 'Weekend Fixed Discount',
                'description' => 'Tk 50 off on purchases over Tk 500.',
                'type' => 'fixed',
                'value' => 50.00,
                'min_amount' => 500.00,
                'start_date' => now()->toDateString(),
                'end_date' => now()->addDays(7)->toDateString(),
                'stackable' => true,
                'priority' => 15,
                'is_active' => true,
                'created_by' => $manager->id,
            ]);
        }
    }
}
