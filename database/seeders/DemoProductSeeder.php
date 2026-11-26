<?php

namespace Database\Seeders;

use App\Models\Branch;
use App\Models\Brand;
use App\Models\Category;
use App\Models\Company;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Models\StockLevel;
use App\Models\Tax;
use App\Models\Unit;
use App\Models\User;
use App\Models\Warehouse;
use Illuminate\Database\Seeder;
use Illuminate\Support\Str;

/**
 * Seed a realistic grocery catalogue for the Fresh Mart Grocery company.
 *
 * Creates the masters a product depends on (units, categories, brands,
 * taxes), one selling warehouse per branch, the products themselves, a
 * primary EAN-13 barcode and opening stock. Re-running only fills gaps:
 * products are matched on (company, code) and masters on their natural
 * keys, so existing quantities are never overwritten.
 */
class DemoProductSeeder extends Seeder
{
    private const FEATURED = ['FM-FV-001', 'FM-DE-001', 'FM-BV-001', 'FM-RF-001', 'FM-MF-001'];

    private int $companyId;

    private ?int $actorId = null;

    /** @var array<string, int> */
    private array $unitIds = [];

    /** @var array<string, int> */
    private array $categoryIds = [];

    /** @var array<string, int> */
    private array $brandIds = [];

    /** @var array<string, int> */
    private array $taxIds = [];

    /** @var array<int, array{branch_id:int, warehouse_id:int}> */
    private array $stockLocations = [];

    public function run(): void
    {
        $company = Company::query()
            ->where('name', 'Fresh Mart Grocery')
            ->orderBy('id')
            ->first()
            ?? Company::query()->orderBy('id')->first();

        if ($company === null) {
            $this->command?->warn('No company found. Run DatabaseSeeder first.');

            return;
        }

        $this->companyId = $company->id;
        $this->actorId = User::query()
            ->where('company_id', $this->companyId)
            ->orderBy('id')
            ->value('id');

        $this->seedUnits();
        $this->seedCategories();
        $this->seedBrands();
        $this->seedTaxes();
        $this->seedWarehouses();

        foreach ($this->catalogue() as $row) {
            $this->seedProduct($row);
        }

        $this->command?->info(sprintf(
            'Demo catalogue ready for %s: %d products.',
            $company->name,
            Product::query()->where('company_id', $this->companyId)->count(),
        ));
    }

    private function seedUnits(): void
    {
        $units = [
            ['Piece', 'pcs', 'quantity', 0],
            ['Kilogram', 'kg', 'weight', 3],
            ['Gram', 'g', 'weight', 0],
            ['Liter', 'L', 'volume', 3],
            ['Milliliter', 'ml', 'volume', 0],
            ['Pack', 'pack', 'packaging', 0],
            ['Bottle', 'bottle', 'packaging', 0],
            ['Dozen', 'dozen', 'quantity', 0],
            ['Sachet', 'sachet', 'packaging', 0],
        ];

        foreach ($units as [$name, $shortCode, $baseType, $decimalPlaces]) {
            $unit = Unit::query()->firstOrCreate(
                ['company_id' => $this->companyId, 'short_code' => $shortCode],
                [
                    'name' => $name,
                    'base_type' => $baseType,
                    'decimal_places' => $decimalPlaces,
                    'is_active' => true,
                ],
            );

            $this->unitIds[$shortCode] = $unit->id;
        }
    }

    private function seedCategories(): void
    {
        $categories = [
            ['Fruits & Vegetables', true],
            ['Dairy & Eggs', true],
            ['Bakery & Snacks', false],
            ['Beverages', false],
            ['Rice, Flour & Lentils', false],
            ['Cooking Essentials', false],
            ['Meat & Fish', true],
            ['Frozen Foods', true],
            ['Personal Care', false],
            ['Household Cleaning', false],
        ];

        foreach ($categories as $index => [$name, $requiresExpiry]) {
            $category = Category::query()->firstOrCreate(
                ['company_id' => $this->companyId, 'parent_id' => null, 'name' => $name],
                [
                    'slug' => Str::slug($name),
                    'level' => 0,
                    'sort_order' => $index,
                    'require_expiry_entry' => $requiresExpiry,
                    'require_batch_entry' => false,
                    'is_active' => true,
                ],
            );

            $this->categoryIds[$name] = $category->id;
        }
    }

    private function seedBrands(): void
    {
        $brands = [
            'Fresh Mart',
            'Deshi Fresh',
            'Pran',
            'Aarong',
            'Teer',
            'ACI',
            'Ispahani',
            'Nestlé',
            'Unilever',
            'Coca-Cola',
            'PepsiCo',
        ];

        foreach ($brands as $name) {
            $brand = Brand::query()->firstOrCreate(
                ['company_id' => $this->companyId, 'name' => $name],
                ['is_active' => true],
            );

            $this->brandIds[$name] = $brand->id;
        }
    }

    private function seedTaxes(): void
    {
        $taxes = [
            ['Zero Rated', 'VAT-0', 0],
            ['VAT 5%', 'VAT-5', 5],
            ['VAT 15%', 'VAT-15', 15],
        ];

        foreach ($taxes as [$name, $code, $rate]) {
            $tax = Tax::query()->firstOrCreate(
                ['company_id' => $this->companyId, 'code' => $code],
                [
                    'name' => $name,
                    'rate' => $rate,
                    'type' => 'percentage',
                    'is_compound' => false,
                    'is_active' => true,
                ],
            );

            $this->taxIds[$code] = $tax->id;
        }
    }

    private function seedWarehouses(): void
    {
        $branches = Branch::query()
            ->where('company_id', $this->companyId)
            ->where('is_active', true)
            ->orderByDesc('is_main')
            ->orderBy('id')
            ->get();

        if ($branches->isEmpty()) {
            $branches->push(Branch::query()->firstOrCreate(
                ['company_id' => $this->companyId, 'code' => 'MAIN'],
                ['name' => 'Main Branch', 'is_main' => true, 'is_active' => true],
            ));
        }

        foreach ($branches as $index => $branch) {
            $warehouse = Warehouse::query()
                ->where('company_id', $this->companyId)
                ->where('branch_id', $branch->id)
                ->orderByDesc('is_default')
                ->orderBy('id')
                ->first();

            $warehouse ??= Warehouse::query()->create([
                'company_id' => $this->companyId,
                'branch_id' => $branch->id,
                'name' => $branch->name.' Store',
                'code' => 'WH-'.$branch->id,
                'type' => 'store',
                'temperature_zone' => 'ambient',
                'is_default' => $index === 0,
                'is_active' => true,
            ]);

            $this->stockLocations[] = [
                'branch_id' => $branch->id,
                'warehouse_id' => $warehouse->id,
            ];
        }
    }

    /**
     * @param  array{0:string, 1:string, 2:string, 3:string, 4:string, 5:float, 6:float, 7:float, 8:int, 9:string, 10?:string}  $row
     */
    private function seedProduct(array $row): void
    {
        [$code, $name, $categoryName, $brandName, $unitCode, $cost, $price, $wholesale, $stock, $description] = $row;

        $existing = Product::query()
            ->withTrashed()
            ->where('company_id', $this->companyId)
            ->where('code', $code)
            ->first();

        if ($existing !== null) {
            return;
        }

        $rules = $this->categoryRules()[$categoryName];
        $taxId = $this->taxIds[$rules['tax']] ?? null;

        $product = Product::query()->create([
            'company_id' => $this->companyId,
            'category_id' => $this->categoryIds[$categoryName],
            'brand_id' => $this->brandIds[$brandName] ?? null,
            'unit_id' => $this->unitIds[$unitCode],
            'purchase_unit_id' => $this->unitIds[$unitCode],
            'tax_id' => $taxId,
            'code' => $code,
            'sku' => $code,
            'name' => $name,
            'slug' => $this->uniqueSlug($name, $code),
            'cost_price' => $cost,
            'price' => $price,
            'wholesale_price' => $wholesale,
            'min_stock' => max(5, (int) round($stock * 0.15)),
            'reorder_level' => max(10, (int) round($stock * 0.25)),
            'track_batch' => false,
            'has_expiry' => $rules['shelf_life'] !== null,
            'shelf_life_days' => $rules['shelf_life'],
            'is_weighable' => $rules['weighable'],
            'min_selling_quantity' => $rules['weighable'] ? 0.25 : 1,
            'barcode_format' => 'EAN-13',
            'tax_inclusive' => false,
            'print_barcode_on_label' => true,
            'storage_temp_min' => $rules['storage'][0] ?? null,
            'storage_temp_max' => $rules['storage'][1] ?? null,
            'origin_country' => $row[10] ?? 'Bangladesh',
            'halal_certified' => $rules['halal'],
            'is_active' => true,
            'featured' => in_array($code, self::FEATURED, true),
            'description' => $description,
            'created_by' => $this->actorId,
            'updated_by' => $this->actorId,
        ]);

        if ($product->tax_id !== null) {
            $product->taxes()->syncWithoutDetaching([$product->tax_id]);
        }

        ProductBarcode::query()->firstOrCreate(
            ['product_id' => $product->id, 'code' => $this->barcodeFor($product->id)],
            [
                'type' => 'primary',
                'unit_id' => $product->unit_id,
                'is_primary' => true,
                'is_active' => true,
            ],
        );

        foreach ($this->stockLocations as $index => $location) {
            $quantity = $index === 0 ? $stock : max(5, (int) round($stock * 0.4));

            StockLevel::query()->firstOrCreate(
                [
                    'company_id' => $this->companyId,
                    'warehouse_id' => $location['warehouse_id'],
                    'product_id' => $product->id,
                    'variant_id' => null,
                    'batch_id' => null,
                ],
                [
                    'branch_id' => $location['branch_id'],
                    'quantity' => $quantity,
                    'reserved_quantity' => 0,
                    'avg_cost' => $cost,
                    'last_received_at' => now()->subDays(2),
                    'reorder_suggested' => $quantity <= $product->reorder_level,
                ],
            );
        }
    }

    private function uniqueSlug(string $name, string $code): string
    {
        $base = Str::slug($name) ?: Str::slug($code);
        $base = $base === '' ? 'product' : substr($base, 0, 200);
        $slug = $base;
        $suffix = 2;

        while (Product::query()->withTrashed()->where('company_id', $this->companyId)->where('slug', $slug)->exists()) {
            $slug = substr($base.'-'.$suffix, 0, 255);
            $suffix++;
        }

        return $slug;
    }

    /** Build a deterministic, valid EAN-13 barcode from the product id. */
    private function barcodeFor(int $productId): string
    {
        $base = '8801'.str_pad((string) $productId, 8, '0', STR_PAD_LEFT);
        $sum = 0;

        foreach (str_split($base) as $index => $digit) {
            $sum += $index % 2 === 0 ? (int) $digit : (int) $digit * 3;
        }

        return $base.(string) ((10 - ($sum % 10)) % 10);
    }

    /**
     * Per-category defaults so every product gets sensible grocery flags.
     *
     * @return array<string, array{tax:string, shelf_life:?int, storage:?array{0:float, 1:float}, weighable:bool, halal:bool}>
     */
    private function categoryRules(): array
    {
        return [
            'Fruits & Vegetables' => ['tax' => 'VAT-0', 'shelf_life' => 7, 'storage' => null, 'weighable' => true, 'halal' => true],
            'Dairy & Eggs' => ['tax' => 'VAT-5', 'shelf_life' => 14, 'storage' => [2.0, 8.0], 'weighable' => false, 'halal' => true],
            'Bakery & Snacks' => ['tax' => 'VAT-15', 'shelf_life' => 45, 'storage' => null, 'weighable' => false, 'halal' => true],
            'Beverages' => ['tax' => 'VAT-15', 'shelf_life' => 180, 'storage' => null, 'weighable' => false, 'halal' => true],
            'Rice, Flour & Lentils' => ['tax' => 'VAT-0', 'shelf_life' => 365, 'storage' => null, 'weighable' => false, 'halal' => true],
            'Cooking Essentials' => ['tax' => 'VAT-5', 'shelf_life' => 365, 'storage' => null, 'weighable' => false, 'halal' => true],
            'Meat & Fish' => ['tax' => 'VAT-0', 'shelf_life' => 2, 'storage' => [2.0, 8.0], 'weighable' => true, 'halal' => true],
            'Frozen Foods' => ['tax' => 'VAT-5', 'shelf_life' => 180, 'storage' => [-18.0, -16.0], 'weighable' => false, 'halal' => true],
            'Personal Care' => ['tax' => 'VAT-15', 'shelf_life' => null, 'storage' => null, 'weighable' => false, 'halal' => false],
            'Household Cleaning' => ['tax' => 'VAT-15', 'shelf_life' => null, 'storage' => null, 'weighable' => false, 'halal' => false],
        ];
    }

    /**
     * Each row: code, name, category, brand, unit, cost, price, wholesale, opening stock, description[, origin country].
     *
     * @return array<int, array{0:string, 1:string, 2:string, 3:string, 4:string, 5:float, 6:float, 7:float, 8:int, 9:string, 10?:string}>
     */
    private function catalogue(): array
    {
        return [
            // Fruits & Vegetables
            ['FM-FV-001', 'Fresh Banana (Sagor)', 'Fruits & Vegetables', 'Fresh Mart', 'kg', 35, 60, 52, 140, 'Ripe sagor bananas, sold loose by weight.'],
            ['FM-FV-002', 'Tomato (Local)', 'Fruits & Vegetables', 'Deshi Fresh', 'kg', 28, 45, 38, 90, 'Farm-fresh local tomatoes.'],
            ['FM-FV-003', 'Red Apple (Imported)', 'Fruits & Vegetables', 'Fresh Mart', 'kg', 180, 240, 220, 60, 'Crisp imported red apples.', 'United States'],
            ['FM-FV-004', 'Potato (Diamond)', 'Fruits & Vegetables', 'Deshi Fresh', 'kg', 22, 32, 28, 320, 'Everyday cooking potatoes.'],
            ['FM-FV-005', 'Onion (Local)', 'Fruits & Vegetables', 'Deshi Fresh', 'kg', 38, 55, 48, 240, 'Local onions for curries and salads.'],
            ['FM-FV-006', 'Green Chili', 'Fruits & Vegetables', 'Deshi Fresh', 'kg', 60, 90, 80, 45, 'Fresh green chilies.'],

            // Dairy & Eggs
            ['FM-DE-001', 'Fresh Milk 1L', 'Dairy & Eggs', 'Fresh Mart', 'L', 75, 95, 88, 60, 'Pasteurized full-cream milk in a 1 litre bottle.'],
            ['FM-DE-002', 'Farm Eggs (12 pcs)', 'Dairy & Eggs', 'Deshi Fresh', 'dozen', 105, 130, 120, 45, 'A dozen farm-fresh eggs.'],
            ['FM-DE-003', 'Butter 200g', 'Dairy & Eggs', 'Aarong', 'pcs', 220, 265, 250, 25, 'Creamy salted table butter.'],
            ['FM-DE-004', 'Plain Yogurt 500g', 'Dairy & Eggs', 'Fresh Mart', 'pcs', 90, 120, 110, 35, 'Thick set yogurt made from fresh milk.'],
            ['FM-DE-005', 'Mozzarella Cheese 200g', 'Dairy & Eggs', 'Aarong', 'pcs', 320, 390, 370, 18, 'Shredded mozzarella for pizza and pasta.'],

            // Bakery & Snacks
            ['FM-BS-001', 'Sandwich Bread 400g', 'Bakery & Snacks', 'Fresh Mart', 'pcs', 45, 60, 55, 50, 'Soft white sandwich bread, baked daily.'],
            ['FM-BS-002', 'Butter Cookies 250g', 'Bakery & Snacks', 'Pran', 'pack', 95, 125, 115, 40, 'Crunchy butter cookies in a family pack.'],
            ['FM-BS-003', 'Potato Crackers 100g', 'Bakery & Snacks', 'Pran', 'pack', 25, 35, 30, 120, 'Light and crispy potato crackers.'],
            ['FM-BS-004', 'Chanachur 200g', 'Bakery & Snacks', 'Pran', 'pack', 45, 65, 58, 75, 'Spicy lentil and peanut mix.'],

            // Beverages
            ['FM-BV-001', 'Coca-Cola 1.25L', 'Beverages', 'Coca-Cola', 'bottle', 75, 95, 88, 48, 'Chilled carbonated soft drink.'],
            ['FM-BV-002', 'Pepsi 1L', 'Beverages', 'PepsiCo', 'bottle', 65, 85, 78, 36, 'Chilled carbonated soft drink.'],
            ['FM-BV-003', 'Orange Juice 1L', 'Beverages', 'Pran', 'bottle', 140, 180, 165, 24, 'No-added-sugar orange juice.'],
            ['FM-BV-004', 'Mineral Water 1.5L', 'Beverages', 'Fresh Mart', 'bottle', 15, 25, 20, 144, 'Purified drinking water.'],
            ['FM-BV-005', 'Instant Coffee 100g', 'Beverages', 'Nestlé', 'pcs', 380, 450, 430, 20, 'Classic instant coffee jar.'],
            ['FM-BV-006', 'Black Tea 400g', 'Beverages', 'Ispahani', 'pack', 180, 230, 210, 30, 'Strong black tea blend.'],

            // Rice, Flour & Lentils
            ['FM-RF-001', 'Miniket Rice 5kg', 'Rice, Flour & Lentils', 'Fresh Mart', 'pack', 380, 450, 430, 60, 'Polished miniket rice, 5 kg bag.'],
            ['FM-RF-002', 'Basmati Rice 1kg', 'Rice, Flour & Lentils', 'Aarong', 'pack', 260, 320, 305, 40, 'Long-grain aromatic basmati rice.'],
            ['FM-RF-003', 'Red Lentil (Masoor Dal) 1kg', 'Rice, Flour & Lentils', 'Teer', 'pack', 130, 165, 155, 80, 'Cleaned red lentils.'],
            ['FM-RF-004', 'Chickpea (Chola) 1kg', 'Rice, Flour & Lentils', 'Teer', 'pack', 110, 140, 132, 55, 'Dried chickpeas for curries and snacks.'],
            ['FM-RF-005', 'Wheat Flour (Atta) 2kg', 'Rice, Flour & Lentils', 'Teer', 'pack', 130, 160, 150, 50, 'Stone-ground whole wheat flour.'],

            // Cooking Essentials
            ['FM-CE-001', 'Soybean Oil 5L', 'Cooking Essentials', 'Teer', 'bottle', 850, 980, 950, 30, 'Refined soybean cooking oil, 5 litre jug.'],
            ['FM-CE-002', 'Mustard Oil 1L', 'Cooking Essentials', 'Fresh Mart', 'bottle', 320, 400, 385, 25, 'Cold-pressed mustard oil.'],
            ['FM-CE-003', 'Sugar 1kg', 'Cooking Essentials', 'Fresh Mart', 'pack', 120, 140, 132, 110, 'Refined white cane sugar.'],
            ['FM-CE-004', 'Iodized Salt 1kg', 'Cooking Essentials', 'ACI', 'pack', 35, 45, 40, 130, 'Iodized table salt.'],
            ['FM-CE-005', 'Turmeric Powder 200g', 'Cooking Essentials', 'Pran', 'pack', 55, 75, 68, 60, 'Ground turmeric for everyday cooking.'],
            ['FM-CE-006', 'Red Chili Powder 200g', 'Cooking Essentials', 'Pran', 'pack', 65, 90, 82, 55, 'Ground red chili powder.'],

            // Meat & Fish
            ['FM-MF-001', 'Chicken Broiler 1kg', 'Meat & Fish', 'Deshi Fresh', 'kg', 160, 210, 195, 40, 'Fresh broiler chicken, cleaned and cut.'],
            ['FM-MF-002', 'Beef (Boneless) 1kg', 'Meat & Fish', 'Deshi Fresh', 'kg', 750, 900, 860, 20, 'Fresh boneless beef.'],
            ['FM-MF-003', 'Rohu Fish 1kg', 'Meat & Fish', 'Deshi Fresh', 'kg', 260, 330, 310, 25, 'Fresh river rohu, cleaned.'],

            // Frozen Foods
            ['FM-FZ-001', 'Frozen Paratha (5 pcs)', 'Frozen Foods', 'Fresh Mart', 'pack', 90, 120, 110, 40, 'Ready-to-cook layered parathas.'],
            ['FM-FZ-002', 'Chicken Nuggets 400g', 'Frozen Foods', 'Fresh Mart', 'pack', 280, 350, 330, 30, 'Breaded chicken nuggets, frozen.'],

            // Personal Care
            ['FM-PC-001', 'Bath Soap 100g', 'Personal Care', 'Unilever', 'pcs', 45, 60, 55, 100, 'Moisturising bath soap.'],
            ['FM-PC-002', 'Shampoo 340ml', 'Personal Care', 'Unilever', 'bottle', 260, 320, 305, 35, 'Everyday anti-dandruff shampoo.'],
            ['FM-PC-003', 'Toothpaste 140g', 'Personal Care', 'Unilever', 'pcs', 95, 120, 112, 50, 'Fluoride toothpaste for daily care.'],

            // Household Cleaning
            ['FM-HC-001', 'Detergent Powder 1kg', 'Household Cleaning', 'Unilever', 'pack', 180, 220, 210, 45, 'Machine and hand-wash detergent powder.'],
            ['FM-HC-002', 'Dishwashing Liquid 500ml', 'Household Cleaning', 'Unilever', 'bottle', 140, 175, 165, 30, 'Lemon-scented dishwashing liquid.'],
        ];
    }
}
