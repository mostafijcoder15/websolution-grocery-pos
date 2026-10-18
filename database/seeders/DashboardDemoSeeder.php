<?php

namespace Database\Seeders;

use App\Models\Batch;
use App\Models\Branch;
use App\Models\CashRegister;
use App\Models\CashRegisterSession;
use App\Models\Category;
use App\Models\Company;
use App\Models\Customer;
use App\Models\Expense;
use App\Models\ExpenseCategory;
use App\Models\Payment;
use App\Models\PaymentAllocation;
use App\Models\Product;
use App\Models\Purchase;
use App\Models\PurchaseItem;
use App\Models\Sale;
use App\Models\SaleItem;
use App\Models\SalesReturn;
use App\Models\SalesReturnItem;
use App\Models\StockLevel;
use App\Models\Supplier;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Seeder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;

/**
 * Deterministic demo dataset so the POS dashboard renders real figures.
 *
 * Covers the last 30 days (heavier weight on recent days): masters,
 * purchases, sales + items + payments + allocations, one sales return,
 * expenses, stock levels and expiry-tracked batches.
 *
 * Safe to re-run: skips entirely when the company already has products.
 */
class DashboardDemoSeeder extends Seeder
{
    private int $companyId;

    private int $saleSeq = 0;

    private int $purchaseSeq = 0;

    /** @var array<int, array{id:int, price:float, cost:float}> */
    private array $products = [];

    public function run(): void
    {
        $company = Company::orderBy('id')->first();
        if (! $company) {
            $this->command->error('No company found. Run DatabaseSeeder first.');

            return;
        }
        $this->companyId = $company->id;

        if (Product::where('company_id', $this->companyId)->exists()) {
            $this->command->warn('Demo data already exists. Skipping DashboardDemoSeeder.');

            return;
        }

        mt_srand(20260910);

        // Allow explicit created_at/updated_at on create() for back-dated demo rows.
        Model::unguard();

        try {
            DB::transaction(function () {
                $branches = Branch::where('company_id', $this->companyId)->orderBy('id')->get();
                $users = User::where('company_id', $this->companyId)->where('is_active', true)->orderBy('id')->get();

                $units = $this->seedUnits();
                $categories = $this->seedCategories();
                $warehouses = $this->seedWarehouses($branches);
                $sessions = $this->seedRegisters($branches, $users);
                $suppliers = $this->seedSuppliers($branches);
                $expenseCategories = $this->seedExpenseCategories();
                $customers = $this->seedCustomers($branches);
                $this->seedProducts($categories, $units);
                $this->seedPurchases($branches, $warehouses, $suppliers, $users);
                $this->seedSales($branches, $warehouses, $sessions, $users, $customers);
                $this->seedSalesReturn($branches, $users, $customers);
                $this->seedExpenses($branches, $expenseCategories, $users);
                $this->seedStockLevels($branches, $warehouses);
                $this->refreshReportingViews();
            });
        } finally {
            Model::reguard();
        }

        $this->command->info('Dashboard demo data seeded.');
    }

    // ------------------------------------------------------------------
    // Masters
    // ------------------------------------------------------------------

    /** @return array<string, int> */
    private function seedUnits(): array
    {
        $ids = [];
        foreach ([
            ['Piece', 'pcs'],
            ['Kilogram', 'kg'],
            ['Gram', 'g'],
            ['Liter', 'L'],
            ['Pack', 'pack'],
        ] as [$name, $code]) {
            $ids[$code] = Unit::create([
                'company_id' => $this->companyId,
                'name' => $name,
                'short_code' => $code,
                'is_active' => true,
            ])->id;
        }

        return $ids;
    }

    /** @return array<string, int> */
    private function seedCategories(): array
    {
        $ids = [];
        foreach (['Rice & Grains', 'Cooking Oil', 'Dairy & Eggs', 'Beverages', 'Snacks', 'Spices', 'Fresh Vegetables', 'Household'] as $name) {
            $ids[$name] = Category::create([
                'company_id' => $this->companyId,
                'name' => $name,
                'is_active' => true,
            ])->id;
        }

        return $ids;
    }

    /** @return Collection<int, Warehouse> */
    private function seedWarehouses($branches)
    {
        $main = Warehouse::create([
            'company_id' => $this->companyId,
            'branch_id' => $branches[0]->id,
            'name' => 'Main Store',
            'code' => 'WH-01',
            'type' => 'store',
            'is_default' => true,
            'is_active' => true,
        ]);

        $second = Warehouse::create([
            'company_id' => $this->companyId,
            'branch_id' => $branches->get(1)?->id ?? $branches[0]->id,
            'name' => 'Uptown Storage',
            'code' => 'WH-02',
            'type' => 'central',
            'is_default' => false,
            'is_active' => true,
        ]);

        return collect([$main, $second]);
    }

    /** @return Collection<int, CashRegisterSession> */
    private function seedRegisters($branches, $users)
    {
        $sessions = collect();
        foreach (['Counter-1' => $branches[0]->id, 'Counter-2' => $branches->get(1)?->id ?? $branches[0]->id] as $name => $branchId) {
            $register = CashRegister::create([
                'company_id' => $this->companyId,
                'branch_id' => $branchId,
                'name' => $name,
                'code' => strtoupper(str_replace('-', '', $name)),
                'is_active' => true,
            ]);
            $sessions->push(CashRegisterSession::create([
                'company_id' => $this->companyId,
                'branch_id' => $branchId,
                'register_id' => $register->id,
                'opened_by' => $users[0]->id,
                'opening_cash' => 10000,
                'status' => 'open',
                'opened_at' => Carbon::today()->subDays(30),
            ]));
        }

        return $sessions;
    }

    /** @return Collection<int, Supplier> */
    private function seedSuppliers($branches)
    {
        $data = [
            ['Fresh Agro Suppliers', 0],
            ['City Wholesale Ltd', 45000],
            ['Dairy Farm Co', 12500],
            ['Spice Traders', 0],
            ['Packaging & Household Inc', 8200],
        ];

        return collect($data)->map(fn ($row, $i) => Supplier::create([
            'company_id' => $this->companyId,
            'branch_id' => $branches[0]->id,
            'name' => $row[0],
            'phone' => '01'.(700000000 + $i * 11111111),
            'current_balance' => $row[1],
            'is_active' => true,
        ]));
    }

    /** @return Collection<int, ExpenseCategory> */
    private function seedExpenseCategories()
    {
        return collect(['Rent', 'Electricity', 'Salary', 'Transport', 'Maintenance', 'Other'])
            ->map(fn ($name) => ExpenseCategory::create([
                'company_id' => $this->companyId,
                'name' => $name,
                'is_active' => true,
            ]));
    }

    /** @return Collection<int, Customer> */
    private function seedCustomers($branches)
    {
        $names = ['Rahim Uddin', 'Karim Sheikh', 'Nasrin Akter', 'Hasan Ali', 'Fatema Begum', 'Mizanur Rahman', 'Sharmin Sultana', 'Abdul Malek', 'Rina Das', 'Kamal Hossain', 'Salma Khatun', 'Jamal Uddin', 'Maya Rani', 'Faruk Ahmed', 'Walk-in Customer'];
        $today = Carbon::today();

        return collect($names)->map(function ($name, $i) use ($branches, $today) {
            $createdDaysAgo = [0, 1, 2, 3, 5, 7, 9, 12, 15, 18, 21, 24, 27, 29, 0][$i];
            $onCredit = in_array($i, [1, 4, 7, 10], true);

            return Customer::create([
                'company_id' => $this->companyId,
                'branch_id' => $branches[$i % count($branches)]->id,
                'name' => $name,
                'phone' => '01'.(800000000 + $i * 7777777),
                'current_balance' => $onCredit ? [2500, 1800, 3200, 950][$i % 4 === 0 ? 0 : array_search($i, [1, 4, 7, 10], true)] : 0,
                'total_spent' => 5000 + $i * 2300,
                'total_visits' => 3 + ($i % 9),
                'last_visit_at' => (clone $today)->subDays($i % 6)->setTime(12 + ($i % 8), 15),
                'is_active' => true,
                'created_at' => (clone $today)->subDays($createdDaysAgo)->setTime(10, 0),
            ]);
        });
    }

    private function seedProducts(array $categories, array $units): void
    {
        // [name, sku, category, unit, cost, price, reorder, min, stockHint, expiring]
        // stockHint: 'ok' | 'low' | 'out' ; expiring: days until expiry or null
        $items = [
            ['Miniket Rice 5kg', 'RICE-001', 'Rice & Grains', 'pack', 620, 690, 20, 10, 'ok', null],
            ['Basmati Rice 1kg', 'RICE-002', 'Rice & Grains', 'pack', 145, 165, 30, 15, 'ok', null],
            ['Soybean Oil 5L', 'OIL-001', 'Cooking Oil', 'L', 780, 860, 15, 8, 'ok', 300],
            ['Mustard Oil 1L', 'OIL-002', 'Cooking Oil', 'L', 240, 275, 20, 10, 'low', 200],
            ['Fresh Milk 1L', 'DAIRY-001', 'Dairy & Eggs', 'L', 85, 100, 40, 20, 'ok', 4],
            ['Farm Eggs 12pcs', 'DAIRY-002', 'Dairy & Eggs', 'pack', 130, 150, 30, 15, 'low', 12],
            ['Butter 200g', 'DAIRY-003', 'Dairy & Eggs', 'g', 180, 210, 15, 8, 'ok', 90],
            ['Cola 2L', 'BEV-001', 'Beverages', 'L', 110, 130, 25, 12, 'ok', 180],
            ['Mango Juice 1L', 'BEV-002', 'Beverages', 'L', 95, 115, 25, 12, 'ok', 20],
            ['Mineral Water 5L', 'BEV-003', 'Beverages', 'L', 55, 70, 30, 15, 'low', null],
            ['Potato Chips 150g', 'SNK-001', 'Snacks', 'pack', 45, 60, 50, 25, 'ok', 120],
            ['Chanachur 500g', 'SNK-002', 'Snacks', 'pack', 110, 135, 30, 15, 'ok', 150],
            ['Biscuits 400g', 'SNK-003', 'Snacks', 'pack', 70, 90, 40, 20, 'low', 60],
            ['Turmeric Powder 500g', 'SPC-001', 'Spices', 'pack', 150, 180, 20, 10, 'ok', 400],
            ['Chili Powder 250g', 'SPC-002', 'Spices', 'pack', 120, 145, 20, 10, 'out', null],
            ['Cumin Seeds 100g', 'SPC-003', 'Spices', 'pack', 90, 110, 15, 8, 'ok', 350],
            ['Potato 1kg', 'VEG-001', 'Fresh Vegetables', 'kg', 28, 38, 60, 30, 'ok', null],
            ['Onion 1kg', 'VEG-002', 'Fresh Vegetables', 'kg', 45, 58, 60, 30, 'low', null],
            ['Tomato 1kg', 'VEG-003', 'Fresh Vegetables', 'kg', 35, 48, 40, 20, 'out', null],
            ['Detergent Powder 1kg', 'HH-001', 'Household', 'pack', 130, 155, 25, 12, 'ok', null],
            ['Dish Soap 500ml', 'HH-002', 'Household', 'L', 75, 95, 20, 10, 'ok', null],
            ['Toilet Tissue 4 Rolls', 'HH-003', 'Household', 'pack', 140, 170, 15, 8, 'low', null],
            ['Sugar 1kg', 'RICE-003', 'Rice & Grains', 'kg', 105, 120, 40, 20, 'ok', null],
            ['Lentils (Masoor) 1kg', 'RICE-004', 'Rice & Grains', 'kg', 115, 135, 30, 15, 'ok', null],
            ['Tea Leaves 500g', 'BEV-004', 'Beverages', 'pack', 220, 260, 15, 8, 'out', 500],
            ['Coffee 200g', 'BEV-005', 'Beverages', 'pack', 380, 450, 10, 5, 'ok', 400],
            ['Noodles 8 Pack', 'SNK-004', 'Snacks', 'pack', 150, 180, 25, 12, 'ok', 200],
            ['Salt 1kg', 'SPC-004', 'Spices', 'kg', 32, 40, 50, 25, 'ok', null],
            ['Garlic 500g', 'VEG-004', 'Fresh Vegetables', 'g', 60, 78, 30, 15, 'low', null],
            ['Floor Cleaner 1L', 'HH-004', 'Household', 'L', 120, 148, 15, 8, 'out', null],
        ];

        foreach ($items as $i => [$name, $sku, $category, $unit, $cost, $price, $reorder, $min, $hint, $expiryDays]) {
            $product = Product::create([
                'company_id' => $this->companyId,
                'category_id' => $categories[$category],
                'code' => 'P-'.str_pad((string) ($i + 1), 4, '0', STR_PAD_LEFT),
                'sku' => $sku,
                'name' => $name,
                'unit_id' => $units[$unit],
                'cost_price' => $cost,
                'price' => $price,
                'reorder_level' => $reorder,
                'min_stock' => $min,
                'has_expiry' => $expiryDays !== null,
                'is_active' => true,
            ]);

            $this->products[] = [
                'id' => $product->id,
                'unit_id' => $units[$unit],
                'price' => (float) $price,
                'cost' => (float) $cost,
                'reorder' => (float) $reorder,
                'min' => (float) $min,
                'hint' => $hint,
                'expiry_days' => $expiryDays,
            ];
        }
    }

    // ------------------------------------------------------------------
    // Transactions
    // ------------------------------------------------------------------

    private function seedPurchases($branches, $warehouses, $suppliers, $users): void
    {
        $today = Carbon::today();
        $dates = [0, 1, 2, 4, 6, 8, 11, 14, 18, 22, 26, 29];

        foreach ($dates as $d => $daysAgo) {
            $supplier = $suppliers[$d % count($suppliers)];
            $branch = $branches[$d % count($branches)];
            $warehouse = $warehouses->firstWhere('branch_id', $branch->id) ?? $warehouses[0];
            $date = (clone $today)->subDays($daysAgo);

            $itemCount = 3 + ($d % 3);
            $offset = ($d * 5) % count($this->products);
            $lines = [];
            $subtotal = 0;
            for ($k = 0; $k < $itemCount; $k++) {
                $p = $this->products[($offset + $k * 3) % count($this->products)];
                $qty = 20 + (($d * 7 + $k * 13) % 80);
                $lineTotal = round($qty * $p['cost'], 2);
                $subtotal += $lineTotal;
                $lines[] = ['product' => $p, 'qty' => $qty, 'line' => $lineTotal];
            }
            $subtotal = round($subtotal, 2);
            $paid = $d % 3 === 2 ? round($subtotal * 0.6, 2) : $subtotal;

            $this->purchaseSeq++;
            $purchase = Purchase::create([
                'company_id' => $this->companyId,
                'branch_id' => $branch->id,
                'warehouse_id' => $warehouse->id,
                'supplier_id' => $supplier->id,
                'purchase_no' => 'PO-'.str_pad((string) $this->purchaseSeq, 5, '0', STR_PAD_LEFT),
                'purchase_date' => $date->toDateString(),
                'subtotal' => $subtotal,
                'total' => $subtotal,
                'paid_amount' => $paid,
                'due_amount' => round($subtotal - $paid, 2),
                'created_by' => $users[0]->id,
                'created_at' => (clone $date)->setTime(11, 0),
            ]);

            foreach ($lines as $line) {
                PurchaseItem::create([
                    'company_id' => $this->companyId,
                    'purchase_id' => $purchase->id,
                    'product_id' => $line['product']['id'],
                    'unit_id' => $line['product']['unit_id'],
                    'quantity' => $line['qty'],
                    'received_quantity' => $line['qty'],
                    'unit_cost' => $line['product']['cost'],
                    'line_total' => $line['line'],
                ]);
            }
        }
    }

    private function seedSales($branches, $warehouses, $sessions, $users, $customers): void
    {
        $today = Carbon::today();
        $cashiers = $users->values();
        $methods = ['cash', 'cash', 'cash', 'card', 'card', 'mobile', 'bank'];

        for ($daysAgo = 29; $daysAgo >= 0; $daysAgo--) {
            $date = (clone $today)->subDays($daysAgo);
            // Heavier weight on recent days + today.
            $count = $daysAgo === 0 ? 12 : ($daysAgo <= 6 ? 6 + ($daysAgo % 3) : 3 + ($daysAgo % 3));

            for ($s = 0; $s < $count; $s++) {
                $branch = $branches[($s + $daysAgo) % count($branches)];
                $warehouse = $warehouses->firstWhere('branch_id', $branch->id) ?? $warehouses[0];
                $session = $sessions->firstWhere('branch_id', $branch->id) ?? $sessions[0];
                $cashier = $cashiers[($s + $daysAgo) % count($cashiers)];
                $customer = ($s + $daysAgo) % 4 === 0 ? null : $customers[($s * 3 + $daysAgo) % count($customers)];

                $itemCount = 1 + (($s + $daysAgo * 3) % 5);
                $offset = ($s * 7 + $daysAgo * 2) % count($this->products);
                $lines = [];
                $total = 0;
                $itemsQty = 0;
                for ($k = 0; $k < $itemCount; $k++) {
                    $p = $this->products[($offset + $k * 5) % count($this->products)];
                    $qty = 1 + (($s * 5 + $k * 11 + $daysAgo) % 6);
                    $lineTotal = round($qty * $p['price'], 2);
                    $total += $lineTotal;
                    $itemsQty += $qty;
                    $lines[] = ['product' => $p, 'qty' => $qty, 'line' => $lineTotal];
                }
                $total = round($total, 2);

                $isCredit = ($s + $daysAgo) % 9 === 0;
                $paid = $isCredit ? round($total * 0.5, 2) : $total;
                $due = round($total - $paid, 2);

                $this->saleSeq++;
                $time = (clone $date)->setTime(9 + (($s * 2) % 12), ($s * 17) % 60);
                $sale = Sale::create([
                    'company_id' => $this->companyId,
                    'branch_id' => $branch->id,
                    'warehouse_id' => $warehouse->id,
                    'register_session_id' => $session->id,
                    'cashier_id' => $cashier->id,
                    'customer_id' => $customer?->id,
                    'sale_no' => 'S-'.$date->format('Ymd').'-'.str_pad((string) $this->saleSeq, 4, '0', STR_PAD_LEFT),
                    'sale_date' => $date->toDateString(),
                    'status' => 'completed',
                    'payment_status' => $due > 0 ? 'partial' : 'paid',
                    'subtotal' => $total,
                    'total' => $total,
                    'paid_amount' => $paid,
                    'due_amount' => $due,
                    'total_items_count' => $itemsQty,
                    'channel' => 'pos',
                    'created_by' => $cashier->id,
                    'created_at' => $time,
                ]);

                foreach ($lines as $line) {
                    SaleItem::create([
                        'company_id' => $this->companyId,
                        'sale_id' => $sale->id,
                        'product_id' => $line['product']['id'],
                        'unit_id' => $line['product']['unit_id'],
                        'quantity' => $line['qty'],
                        'unit_price' => $line['product']['price'],
                        'original_unit_price' => $line['product']['price'],
                        'cost_price' => $line['product']['cost'],
                        'line_total' => $line['line'],
                    ]);
                }

                // Payment split across methods for realism (single method mostly).
                $method = $isCredit && $s % 2 === 0 ? 'cash' : $methods[($s + $daysAgo) % count($methods)];
                $payment = Payment::create([
                    'company_id' => $this->companyId,
                    'branch_id' => $branch->id,
                    'register_session_id' => $session->id,
                    'party_type' => 'customer',
                    'party_id' => $customer?->id,
                    'payment_method' => $method,
                    'amount' => $paid,
                    'direction' => 'in',
                    'status' => 'completed',
                    'paid_by' => $cashier->id,
                    'paid_at' => $time,
                ]);
                PaymentAllocation::create([
                    'company_id' => $this->companyId,
                    'branch_id' => $branch->id,
                    'payment_id' => $payment->id,
                    'allocatable_type' => Sale::class,
                    'allocatable_id' => $sale->id,
                    'amount' => $paid,
                ]);
            }
        }
    }

    private function seedSalesReturn($branches, $users, $customers): void
    {
        $sale = Sale::where('company_id', $this->companyId)
            ->where('status', 'completed')
            ->whereDate('sale_date', Carbon::today())
            ->orderBy('id')
            ->first();

        if (! $sale) {
            return;
        }

        $item = SaleItem::where('sale_id', $sale->id)->orderBy('id')->first();
        if (! $item) {
            return;
        }

        $refund = round((float) $item->line_total, 2);
        $return = SalesReturn::create([
            'company_id' => $this->companyId,
            'branch_id' => $sale->branch_id,
            'sale_id' => $sale->id,
            'customer_id' => $sale->customer_id,
            'return_no' => 'SR-00001',
            'return_date' => Carbon::today()->toDateString(),
            'subtotal' => $refund,
            'total' => $refund,
            'refund_amount' => $refund,
            'refund_method' => 'cash',
            'status' => 'completed',
            'created_by' => $users[0]->id,
        ]);

        SalesReturnItem::create([
            'company_id' => $this->companyId,
            'sales_return_id' => $return->id,
            'sale_item_id' => $item->id,
            'product_id' => $item->product_id,
            'quantity' => $item->quantity,
            'unit_price' => $item->unit_price,
            'line_total' => $refund,
        ]);

        $item->update(['returned_quantity' => $item->quantity, 'is_returned' => true]);
    }

    private function seedExpenses($branches, $expenseCategories, $users): void
    {
        $today = Carbon::today();
        $amounts = ['Rent' => 30000, 'Electricity' => 4500, 'Salary' => 25000, 'Transport' => 1800, 'Maintenance' => 2200, 'Other' => 900];

        foreach ($expenseCategories as $category) {
            // Big bills land earlier in the month; today only gets small daily costs.
            $dates = [1, 4, 9, 16, 23];
            foreach ($dates as $d => $daysAgo) {
                $base = $amounts[$category->name] ?? 1000;
                $amount = $d === 0 ? $base : round($base * (0.15 + (($d * 13) % 20) / 100), 2);
                Expense::create([
                    'company_id' => $this->companyId,
                    'branch_id' => $branches[$d % count($branches)]->id,
                    'category_id' => $category->id,
                    'payment_method' => 'cash',
                    'amount' => $amount,
                    'expense_date' => (clone $today)->subDays($daysAgo)->toDateString(),
                    'status' => 'approved',
                    'approved_by' => $users[0]->id,
                    'created_by' => $users[0]->id,
                ]);
            }
        }

        // Small daily running costs for today.
        foreach ([['Transport', 450], ['Other', 320]] as [$name, $amount]) {
            $category = $expenseCategories->firstWhere('name', $name);
            Expense::create([
                'company_id' => $this->companyId,
                'branch_id' => $branches[0]->id,
                'category_id' => $category->id,
                'payment_method' => 'cash',
                'amount' => $amount,
                'expense_date' => $today->toDateString(),
                'status' => 'approved',
                'approved_by' => $users[0]->id,
                'created_by' => $users[0]->id,
            ]);
        }
    }

    private function seedStockLevels($branches, $warehouses): void
    {
        $today = Carbon::today();

        foreach ($this->products as $p) {
            // 'low' items: combined stock across warehouses stays below reorder level.
            $lowTotal = $p['hint'] === 'low' ? max($p['reorder'] - 2, 2) : null;

            foreach ($warehouses as $wi => $w) {
                if ($p['hint'] === 'out') {
                    continue;
                }

                if ($lowTotal !== null) {
                    $qty = $wi === 0 ? (int) floor($lowTotal / 2) : $lowTotal - (int) floor($lowTotal / 2);
                } else {
                    $qty = $p['reorder'] + 25 + ($w->id * 7) + ($p['id'] % 11);
                }

                if ($qty <= 0) {
                    continue;
                }

                StockLevel::create([
                    'company_id' => $this->companyId,
                    'branch_id' => $w->branch_id,
                    'warehouse_id' => $w->id,
                    'product_id' => $p['id'],
                    'quantity' => $qty,
                    'reserved_quantity' => 0,
                    'avg_cost' => $p['cost'],
                    'last_received_at' => (clone $today)->subDays(2),
                    'last_sold_at' => (clone $today)->subDay(),
                ]);
            }

            // Expiry-tracked batches for perishables.
            if ($p['expiry_days'] !== null) {
                $warehouse = $warehouses[0];
                $remaining = $p['hint'] === 'out' ? 0 : 40 + ($p['id'] % 30);
                if ($remaining > 0) {
                    Batch::create([
                        'company_id' => $this->companyId,
                        'product_id' => $p['id'],
                        'warehouse_id' => $warehouse->id,
                        'batch_no' => 'B-'.str_pad((string) $p['id'], 4, '0', STR_PAD_LEFT),
                        'manufacturing_date' => (clone $today)->subDays(60)->toDateString(),
                        'expiry_date' => (clone $today)->addDays($p['expiry_days'])->toDateString(),
                        'received_qty' => $remaining + 20,
                        'remaining_qty' => $remaining,
                        'unit_cost' => $p['cost'],
                        'qc_status' => 'passed',
                        'status' => 'active',
                    ]);
                }
            }
        }

        // Dead-stock example: product with old last_sold_at and no movement.
        $dead = StockLevel::where('company_id', $this->companyId)->orderBy('id')->first();
        if ($dead) {
            $dead->update(['last_sold_at' => (clone $today)->subDays(120)]);
        }
    }

    private function refreshReportingViews(): void
    {
        // Reporting objects are regular VIEWs (see migration 000104), which
        // always reflect current data — no refresh step exists or is needed.
    }
}
