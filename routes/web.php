<?php

use App\Http\Controllers\AuditLogController;
use App\Http\Controllers\Auth\LoginController;
use App\Http\Controllers\BatchController;
use App\Http\Controllers\BranchController;
use App\Http\Controllers\BrandController;
use App\Http\Controllers\CashRegisterController;
use App\Http\Controllers\CategoryController;
use App\Http\Controllers\CompanyController;
use App\Http\Controllers\CouponController;
use App\Http\Controllers\CurrencyController;
use App\Http\Controllers\CustomerController;
use App\Http\Controllers\CustomerGroupController;
use App\Http\Controllers\CustomerPaymentController;
use App\Http\Controllers\CustomersReportController;
use App\Http\Controllers\DashboardController;
use App\Http\Controllers\DeadStockController;
use App\Http\Controllers\DeadStockReportController;
use App\Http\Controllers\DiscountController;
use App\Http\Controllers\EmployeeCommissionController;
use App\Http\Controllers\EmployeeController;
use App\Http\Controllers\ExpenseCategoryController;
use App\Http\Controllers\ExpenseController;
use App\Http\Controllers\ExpiryController;
use App\Http\Controllers\FeedbackController;
use App\Http\Controllers\GiftCardController;
use App\Http\Controllers\LoyaltyProgramController;
use App\Http\Controllers\ManufacturerController;
use App\Http\Controllers\MediaController;
use App\Http\Controllers\PaymentsReportController;
use App\Http\Controllers\PosController;
use App\Http\Controllers\ProductBarcodeController;
use App\Http\Controllers\ProductController;
use App\Http\Controllers\ProductLabelController;
use App\Http\Controllers\ProductPriceController;
use App\Http\Controllers\ProductsReportController;
use App\Http\Controllers\ProductVariantController;
use App\Http\Controllers\ProfitLossReportController;
use App\Http\Controllers\PromotionController;
use App\Http\Controllers\PurchaseController;
use App\Http\Controllers\PurchaseOrderController;
use App\Http\Controllers\PurchaseReceivingController;
use App\Http\Controllers\PurchaseReturnController;
use App\Http\Controllers\PurchasesReportController;
use App\Http\Controllers\QuotationController;
use App\Http\Controllers\RegisterSessionController;
use App\Http\Controllers\ReturnReasonController;
use App\Http\Controllers\RoleController;
use App\Http\Controllers\SaleController;
use App\Http\Controllers\SalesReportController;
use App\Http\Controllers\SalesReturnController;
use App\Http\Controllers\StockAdjustmentController;
use App\Http\Controllers\StockAlertController;
use App\Http\Controllers\StockInController;
use App\Http\Controllers\StockMovementController;
use App\Http\Controllers\StockOutController;
use App\Http\Controllers\StockOverviewController;
use App\Http\Controllers\StockTakeController;
use App\Http\Controllers\StockTransferController;
use App\Http\Controllers\StoreCreditController;
use App\Http\Controllers\SupplierController;
use App\Http\Controllers\SupplierProductController;
use App\Http\Controllers\SuppliersReportController;
use App\Http\Controllers\TaxController;
use App\Http\Controllers\UnitController;
use App\Http\Controllers\UnitConversionController;
use App\Http\Controllers\UserController;
use App\Http\Controllers\WarehouseController;
use App\Http\Middleware\EnsureUserIsNotAuthenticated;
use Illuminate\Support\Facades\Route;

Route::get('/', function () {
    return auth()->check()
        ? redirect()->route('dashboard')
        : redirect()->route('login');
})->name('home');

Route::get('login', [LoginController::class, 'create'])
    ->middleware(EnsureUserIsNotAuthenticated::class)
    ->name('login');

// Public-disk files served without the public/storage symlink (no shell needed)
Route::get('media/{path}', MediaController::class)
    ->where('path', '.*')
    ->name('media.show');

Route::middleware(['auth', 'verified'])->group(function () {
    Route::get('dashboard', [DashboardController::class, 'index'])->name('dashboard');

    Route::prefix('admin/company')->name('admin.company.')->group(function () {
        Route::get('/', [CompanyController::class, 'index'])->name('index')->middleware('permission:companies.view');
        Route::get('/create', [CompanyController::class, 'create'])->name('create')->middleware('permission:companies.create');
        Route::post('/', [CompanyController::class, 'store'])->name('store')->middleware('permission:companies.create');
        Route::get('/{company}', [CompanyController::class, 'show'])->name('show')->middleware('permission:companies.view');
        Route::get('/{company}/edit', [CompanyController::class, 'edit'])->name('edit')->middleware('permission:companies.update');
        Route::patch('/{company}', [CompanyController::class, 'update'])->name('update')->middleware('permission:companies.update');
        Route::post('/{company}/toggle-status', [CompanyController::class, 'toggleStatus'])->name('toggle-status')->middleware('permission:companies.update');
        Route::post('/{company}/domains', [CompanyController::class, 'storeDomain'])->name('domains.store')->middleware('permission:companies.update');
        Route::patch('/{company}/domains/{domain}', [CompanyController::class, 'updateDomain'])->name('domains.update')->middleware('permission:companies.update');
        Route::delete('/{company}/domains/{domain}', [CompanyController::class, 'destroyDomain'])->name('domains.destroy')->middleware('permission:companies.update');
        Route::post('/{company}/domains/{domain}/primary', [CompanyController::class, 'setPrimaryDomain'])->name('domains.primary')->middleware('permission:companies.update');
        Route::post('/{company}/domains/{domain}/toggle-status', [CompanyController::class, 'toggleDomainStatus'])->name('domains.toggle-status')->middleware('permission:companies.update');
    });

    Route::prefix('admin/currencies')->name('admin.currencies.')->controller(CurrencyController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:currencies.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:currencies.create');
        Route::post('/', 'store')->name('store')->middleware('permission:currencies.create');
        Route::get('/{currency}', 'show')->name('show')->middleware('permission:currencies.view');
        Route::get('/{currency}/edit', 'edit')->name('edit')->middleware('permission:currencies.update');
        Route::patch('/{currency}', 'update')->name('update')->middleware('permission:currencies.update');
        Route::delete('/{currency}', 'destroy')->name('destroy')->middleware('permission:currencies.delete');
        Route::patch('/{currency}/status', 'updateStatus')->name('status')->middleware('permission:currencies.update');
        Route::patch('/{currency}/set-base', 'setBase')->name('set-base')->middleware('permission:currencies.update');
    });

    Route::prefix('admin/branches')->name('admin.branches.')->controller(BranchController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:branches.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:branches.create');
        Route::post('/', 'store')->name('store')->middleware('permission:branches.create');
        Route::get('/{branch}', 'show')->name('show')->middleware('permission:branches.view');
        Route::get('/{branch}/edit', 'edit')->name('edit')->middleware('permission:branches.update');
        Route::patch('/{branch}', 'update')->name('update')->middleware('permission:branches.update');
        Route::delete('/{branch}', 'destroy')->name('destroy')->middleware('permission:branches.view');
    });

    Route::prefix('admin/users')->name('admin.users.')->controller(UserController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:users.view');
        Route::get('/options', 'options')->name('options')->middleware('permission:users.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:users.create');
        Route::post('/', 'store')->name('store')->middleware('permission:users.create');
        Route::get('/{user}', 'show')->name('show')->withTrashed()->middleware('permission:users.view');
        Route::get('/{user}/edit', 'edit')->name('edit')->middleware('permission:users.update');
        Route::patch('/{user}', 'update')->name('update')->middleware('permission:users.update');
        Route::post('/{user}/toggle-status', 'toggleStatus')->name('toggle-status')->middleware('permission:users.status');
        Route::post('/{user}/reset-password', 'resetPassword')->name('reset-password')->middleware('permission:users.reset_password');
        Route::post('/{user}/restore', 'restore')->name('restore')->withTrashed()->middleware('permission:users.status');
        Route::delete('/{user}', 'destroy')->name('destroy')->middleware('permission:users.delete');
    });

    Route::prefix('admin/audit-logs')->name('admin.audit-logs.')->controller(AuditLogController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:audit_logs.view');
        Route::get('/{auditLog}', 'show')->name('show')->middleware('permission:audit_logs.view');
    });

    Route::prefix('admin/roles')->name('admin.roles.')->controller(RoleController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:roles.view');
        Route::get('/permissions', 'permissions')->name('permissions')->middleware('permission:roles.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:roles.create');
        Route::post('/', 'store')->name('store')->middleware('permission:roles.create');
        Route::get('/{role}', 'show')->name('show')->middleware('permission:roles.view');
        Route::get('/{role}/edit', 'edit')->name('edit')->middleware('permission:roles.update');
        Route::patch('/{role}', 'update')->name('update')->middleware('permission:roles.update');
        Route::post('/{role}/duplicate', 'duplicate')->name('duplicate')->middleware('permission:roles.create');
        Route::post('/{role}/users', 'attachUser')->name('users.store')->middleware('permission:roles.assign_users');
        Route::delete('/{role}/users/{user}', 'detachUser')->name('users.destroy')->middleware('permission:roles.assign_users')->withTrashed();
        Route::delete('/{role}', 'destroy')->name('destroy')->middleware('permission:roles.delete');
    });

    Route::prefix('categories')->name('categories.')->controller(CategoryController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:categories.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:categories.create');
        Route::post('/', 'store')->name('store')->middleware('permission:categories.create');
        Route::get('/{category}', 'show')->name('show')->middleware('permission:categories.view');
        Route::get('/{category}/edit', 'edit')->name('edit')->middleware('permission:categories.update');
        Route::patch('/{category}', 'update')->name('update')->middleware('permission:categories.update');
        Route::delete('/{category}', 'destroy')->name('destroy')->middleware('permission:categories.delete');
        Route::patch('/{category}/status', 'updateStatus')->name('status')->middleware('permission:categories.status');
    });

    Route::prefix('brands')->name('brands.')->controller(BrandController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:brands.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:brands.create');
        Route::post('/', 'store')->name('store')->middleware('permission:brands.create');
        Route::get('/{brand}', 'show')->name('show')->middleware('permission:brands.view');
        Route::get('/{brand}/edit', 'edit')->name('edit')->middleware('permission:brands.update');
        Route::patch('/{brand}', 'update')->name('update')->middleware('permission:brands.update');
        Route::delete('/{brand}', 'destroy')->name('destroy')->middleware('permission:brands.delete');
        Route::patch('/{brand}/status', 'updateStatus')->name('status')->middleware('permission:brands.status');
    });

    Route::prefix('manufacturers')->name('manufacturers.')->controller(ManufacturerController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:manufacturers.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:manufacturers.create');
        Route::post('/', 'store')->name('store')->middleware('permission:manufacturers.create');
        Route::get('/{manufacturer}', 'show')->name('show')->middleware('permission:manufacturers.view');
        Route::get('/{manufacturer}/edit', 'edit')->name('edit')->middleware('permission:manufacturers.update');
        Route::patch('/{manufacturer}', 'update')->name('update')->middleware('permission:manufacturers.update');
        Route::delete('/{manufacturer}', 'destroy')->name('destroy')->middleware('permission:manufacturers.delete');
        Route::patch('/{manufacturer}/status', 'updateStatus')->name('status')->middleware('permission:manufacturers.status');
    });

    Route::prefix('units')->name('units.')->controller(UnitController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:units.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:units.create');
        Route::post('/', 'store')->name('store')->middleware('permission:units.create');
        Route::get('/{unit}', 'show')->name('show')->middleware('permission:units.view');
        Route::get('/{unit}/edit', 'edit')->name('edit')->middleware('permission:units.update');
        Route::patch('/{unit}', 'update')->name('update')->middleware('permission:units.update');
        Route::delete('/{unit}', 'destroy')->name('destroy')->middleware('permission:units.delete');
        Route::patch('/{unit}/status', 'updateStatus')->name('status')->middleware('permission:units.status');
    });

    Route::prefix('taxes')->name('taxes.')->controller(TaxController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:taxes.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:taxes.create');
        Route::post('/', 'store')->name('store')->middleware('permission:taxes.create');
        Route::get('/{tax}', 'show')->name('show')->middleware('permission:taxes.view');
        Route::get('/{tax}/edit', 'edit')->name('edit')->middleware('permission:taxes.update');
        Route::patch('/{tax}', 'update')->name('update')->middleware('permission:taxes.update');
        Route::delete('/{tax}', 'destroy')->name('destroy')->middleware('permission:taxes.delete');
        Route::patch('/{tax}/status', 'updateStatus')->name('status')->middleware('permission:taxes.status');
        Route::put('/{tax}/products', 'assign')->name('assign')->middleware('permission:taxes.assign');
    });

    Route::prefix('products')->name('products.')->controller(ProductLabelController::class)->group(function () {
        Route::get('/print-labels', 'index')->name('print-labels')->middleware('permission:products.view');
        Route::get('/print-labels/search', 'search')->name('print-labels.search')->middleware('permission:products.view');
    });

    Route::prefix('products')->name('products.')->controller(ProductController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:products.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:products.create');
        Route::post('/', 'store')->name('store')->middleware('permission:products.create');
        Route::get('/{product}', 'show')->name('show')->middleware('permission:products.view');
        Route::get('/{product}/edit', 'edit')->name('edit')->middleware('permission:products.update');
        Route::patch('/{product}', 'update')->name('update')->middleware('permission:products.update');
        Route::delete('/{product}', 'destroy')->name('destroy')->middleware('permission:products.delete');
        Route::patch('/{product}/status', 'updateStatus')->name('status')->middleware('permission:products.status');
        Route::patch('/{product}/restore', 'restore')->name('restore')->middleware('permission:products.restore');
    });

    Route::prefix('products/{product}/variants')->name('products.variants.')->controller(ProductVariantController::class)->group(function () {
        Route::post('/', 'store')->name('store')->middleware('permission:products.update');
        Route::patch('/{variant}', 'update')->name('update')->middleware('permission:products.update');
        Route::delete('/{variant}', 'destroy')->name('destroy')->middleware('permission:products.update');
    });

    Route::prefix('products/{product}/barcodes')->name('products.barcodes.')->controller(ProductBarcodeController::class)->group(function () {
        Route::post('/', 'store')->name('store')->middleware('permission:products.update');
        Route::patch('/{barcode}', 'update')->name('update')->middleware('permission:products.update');
        Route::patch('/{barcode}/primary', 'setPrimary')->name('primary')->middleware('permission:products.update');
        Route::delete('/{barcode}', 'destroy')->name('destroy')->middleware('permission:products.update');
    });

    Route::prefix('promotions')->name('promotions.')->controller(PromotionController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:promotions.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:promotions.create');
        Route::post('/', 'store')->name('store')->middleware('permission:promotions.create');
        Route::get('/{promotion}', 'show')->name('show')->middleware('permission:promotions.view');
        Route::get('/{promotion}/edit', 'edit')->name('edit')->middleware('permission:promotions.update');
        Route::patch('/{promotion}', 'update')->name('update')->middleware('permission:promotions.update');
        Route::delete('/{promotion}', 'destroy')->name('destroy')->middleware('permission:promotions.delete');
        Route::patch('/{promotion}/status', 'updateStatus')->name('status')->middleware('permission:promotions.status');
    });

    Route::prefix('loyalty')->name('loyalty.')->controller(LoyaltyProgramController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:loyalty.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:loyalty.manage');
        Route::post('/', 'store')->name('store')->middleware('permission:loyalty.manage');
        Route::get('/{loyaltyProgram}', 'show')->name('show')->middleware('permission:loyalty.view');
        Route::get('/{loyaltyProgram}/edit', 'edit')->name('edit')->middleware('permission:loyalty.manage');
        Route::patch('/{loyaltyProgram}', 'update')->name('update')->middleware('permission:loyalty.manage');
        Route::patch('/{loyaltyProgram}/adjust', 'adjust')->name('adjust')->middleware('permission:loyalty.adjust');
    });

    Route::prefix('coupons')->name('coupons.')->controller(CouponController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:coupons.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:coupons.create');
        Route::post('/', 'store')->name('store')->middleware('permission:coupons.create');
        Route::get('/{coupon}', 'show')->name('show')->middleware('permission:coupons.view');
        Route::get('/{coupon}/edit', 'edit')->name('edit')->middleware('permission:coupons.update');
        Route::patch('/{coupon}', 'update')->name('update')->middleware('permission:coupons.update');
        Route::delete('/{coupon}', 'destroy')->name('destroy')->middleware('permission:coupons.delete');
        Route::patch('/{coupon}/reset', 'reset')->name('reset')->middleware('permission:coupons.update');
    });

    Route::prefix('discounts')->name('discounts.')->controller(DiscountController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:discounts.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:discounts.create');
        Route::post('/', 'store')->name('store')->middleware('permission:discounts.create');
        Route::get('/{discount}', 'show')->name('show')->middleware('permission:discounts.view');
        Route::get('/{discount}/edit', 'edit')->name('edit')->middleware('permission:discounts.update');
        Route::patch('/{discount}', 'update')->name('update')->middleware('permission:discounts.update');
        Route::delete('/{discount}', 'destroy')->name('destroy')->middleware('permission:discounts.delete');
        Route::patch('/{discount}/status', 'updateStatus')->name('status')->middleware('permission:discounts.status');
        Route::patch('/{discount}/targets', 'assignTargets')->name('targets')->middleware('permission:discounts.assign');
    });

    Route::prefix('return-reasons')->name('return-reasons.')->controller(ReturnReasonController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:return_reasons.view');
        Route::post('/', 'store')->name('store')->middleware('permission:return_reasons.create');
        Route::patch('/{returnReason}', 'update')->name('update')->middleware('permission:return_reasons.update');
        Route::patch('/{returnReason}/status', 'updateStatus')->name('status')->middleware('permission:return_reasons.update');
        Route::delete('/{returnReason}', 'destroy')->name('destroy')->middleware('permission:return_reasons.delete');
    });

    Route::prefix('product-prices')->name('product-prices.')->controller(ProductPriceController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:product_prices.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:product_prices.create');
        Route::post('/', 'store')->name('store')->middleware('permission:product_prices.create');
        Route::get('/{price}', 'show')->name('show')->middleware('permission:product_prices.view');
        Route::get('/{price}/edit', 'edit')->name('edit')->middleware('permission:product_prices.update');
        Route::patch('/{price}', 'update')->name('update')->middleware('permission:product_prices.update');
        Route::delete('/{price}', 'destroy')->name('destroy')->middleware('permission:product_prices.delete');
        Route::patch('/{price}/approve', 'approve')->name('approve')->middleware('permission:product_prices.approve');
        Route::patch('/{price}/reject', 'reject')->name('reject')->middleware('permission:product_prices.approve');
    });

    Route::prefix('purchase-orders')->name('purchase-orders.')->controller(PurchaseOrderController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:purchase_orders.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:purchase_orders.create');
        Route::get('/next-number', 'nextNumber')->name('next-number')->middleware('permission:purchase_orders.create');
        Route::post('/', 'store')->name('store')->middleware('permission:purchase_orders.create');
        Route::get('/export', 'export')->name('export')->middleware('permission:purchase_orders.view');
        Route::get('/{order}', 'show')->name('show')->middleware('permission:purchase_orders.view');
        Route::get('/{order}/edit', 'edit')->name('edit')->middleware('permission:purchase_orders.update');
        Route::patch('/{order}', 'update')->name('update')->middleware('permission:purchase_orders.update');
        Route::delete('/{order}', 'destroy')->name('destroy')->middleware('permission:purchase_orders.delete');
        Route::patch('/{order}/send', 'send')->name('send')->middleware('permission:purchase_orders.status');
        Route::patch('/{order}/confirm', 'confirm')->name('confirm')->middleware('permission:purchase_orders.status');
        Route::patch('/{order}/cancel', 'cancel')->name('cancel')->middleware('permission:purchase_orders.status');
        Route::get('/{order}/print', 'print')->name('print')->middleware('permission:purchase_orders.view');
        Route::get('/{order}/export', 'download')->name('download')->middleware('permission:purchase_orders.view');
    });

    Route::prefix('purchases')->name('purchases.')->controller(PurchaseController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:purchases.view');
        Route::get('/export', 'export')->name('export')->middleware('permission:purchases.export');
        Route::get('/create', 'create')->name('create')->middleware('permission:purchases.create');
        Route::get('/supplier-product-payments', 'supplierProductPayments')->name('supplier-product-payments')->middleware('permission:purchases.view');
        Route::post('/', 'store')->name('store')->middleware('permission:purchases.create');
        Route::get('/{purchase}', 'show')->name('show')->middleware('permission:purchases.view');
        Route::get('/{purchase}/print', 'print')->name('print')->middleware('permission:purchases.view');
        Route::get('/{purchase}/edit', 'edit')->name('edit')->middleware('permission:purchases.update');
        Route::patch('/{purchase}', 'update')->name('update')->middleware('permission:purchases.update');
        Route::delete('/{purchase}', 'destroy')->name('destroy')->middleware('permission:purchases.delete');
        Route::get('/{purchase}/payments', 'payments')->name('payments.index')->middleware('permission:purchases.view');
        Route::get('/{purchase}/payments/receipt', 'paymentReceipt')->name('payments.receipt')->middleware('permission:purchases.view');
        Route::post('/{purchase}/payments', 'recordPayment')->name('payments.store')->middleware('permission:purchases.pay');
        Route::patch('/{purchase}/payments/{payment}/reverse', 'reversePayment')->name('payments.reverse')->middleware('permission:purchases.pay');
    });

    Route::prefix('purchases/{purchase}/returns')->name('purchases.returns.')->controller(PurchaseReturnController::class)->group(function () {
        Route::get('/create', 'create')->name('create')->middleware('permission:purchases.returns');
        Route::post('/', 'store')->name('store')->middleware('permission:purchases.returns');
    });

    Route::prefix('purchase-returns')->name('purchase-returns.')->controller(PurchaseReturnController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:purchases.view');
        Route::get('/export', 'export')->name('export')->middleware('permission:purchases.export');
        Route::get('/{return}', 'show')->name('show')->middleware('permission:purchases.view');
        Route::get('/{return}/print', 'print')->name('print')->middleware('permission:purchases.view');
        Route::patch('/{return}/cancel', 'cancel')->name('cancel')->middleware('permission:purchases.returns');
    });

    Route::prefix('purchase-receivings')->name('purchase-receivings.')->controller(PurchaseReceivingController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:purchases.view');
        Route::get('/export', 'export')->name('export')->middleware('permission:purchases.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:purchases.receive');
        Route::post('/', 'store')->name('store')->middleware('permission:purchases.receive');
        Route::get('/{receiving}', 'show')->name('show')->middleware('permission:purchases.view');
        Route::get('/{receiving}/print', 'print')->name('print')->middleware('permission:purchases.view');
        Route::patch('/{receiving}/complete', 'complete')->name('complete')->middleware('permission:purchases.receive');
    });

    Route::prefix('suppliers')->name('suppliers.')->controller(SupplierController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:suppliers.view');
        Route::get('/export', 'export')->name('export')->middleware('permission:suppliers.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:suppliers.create');
        Route::post('/', 'store')->name('store')->middleware('permission:suppliers.create');
        Route::get('/{supplier}', 'show')->name('show')->middleware('permission:suppliers.view');
        Route::get('/{supplier}/edit', 'edit')->name('edit')->middleware('permission:suppliers.update');
        Route::patch('/{supplier}', 'update')->name('update')->middleware('permission:suppliers.update');
        Route::delete('/{supplier}', 'destroy')->name('destroy')->middleware('permission:suppliers.delete');
        Route::patch('/{supplier}/status', 'updateStatus')->name('status')->middleware('permission:suppliers.status');
    });

    Route::prefix('suppliers/{supplier}/products')->name('suppliers.products.')->controller(SupplierProductController::class)->group(function () {
        Route::post('/', 'store')->name('store')->middleware('permission:suppliers.assign_products');
        Route::patch('/{link}', 'update')->name('update')->middleware('permission:suppliers.assign_products');
        Route::delete('/{link}', 'destroy')->name('destroy')->middleware('permission:suppliers.assign_products');
        Route::patch('/{link}/preferred', 'setPreferred')->name('preferred')->middleware('permission:suppliers.assign_products');
    });

    Route::prefix('inventory')->name('inventory.')->controller(StockOverviewController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:stock.view');
    });

    Route::prefix('inventory/stock-in')->name('inventory.stock-in.')->controller(StockInController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:stock_in.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:stock_in.create');
        Route::get('/products/search', 'productSearch')->name('products.search')->middleware('permission:stock_in.create');
        Route::post('/', 'store')->name('store')->middleware('permission:stock_in.create');
        Route::get('/{stockIn}', 'show')->name('show')->middleware('permission:stock_in.view');
        Route::get('/{stockIn}/edit', 'edit')->name('edit')->middleware('permission:stock_in.create');
        Route::patch('/{stockIn}', 'update')->name('update')->middleware('permission:stock_in.create');
        Route::patch('/{stockIn}/post', 'post')->name('post')->middleware('permission:stock_in.post');
        Route::patch('/{stockIn}/cancel', 'cancel')->name('cancel')->middleware('permission:stock_in.cancel');
        Route::delete('/{stockIn}', 'destroy')->name('destroy')->middleware('permission:stock_in.delete');
    });

    Route::prefix('inventory/stock-out')->name('inventory.stock-out.')->controller(StockOutController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:stock_out.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:stock_out.create');
        Route::get('/products/search', 'productSearch')->name('products.search')->middleware('permission:stock_out.create');
        Route::get('/batches', 'batchOptions')->name('batches')->middleware('permission:stock_out.create');
        Route::get('/stock', 'stockLookup')->name('stock')->middleware('permission:stock_out.create');
        Route::post('/', 'store')->name('store')->middleware('permission:stock_out.create');
        Route::get('/{stockOut}', 'show')->name('show')->middleware('permission:stock_out.view');
        Route::get('/{stockOut}/edit', 'edit')->name('edit')->middleware('permission:stock_out.create');
        Route::patch('/{stockOut}', 'update')->name('update')->middleware('permission:stock_out.create');
        Route::patch('/{stockOut}/confirm', 'confirm')->name('confirm')->middleware('permission:stock_out.confirm');
        Route::patch('/{stockOut}/cancel', 'cancel')->name('cancel')->middleware('permission:stock_out.cancel');
        Route::delete('/{stockOut}', 'destroy')->name('destroy')->middleware('permission:stock_out.delete');
    });

    Route::prefix('inventory/adjustments')->name('inventory.adjustments.')->controller(StockAdjustmentController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:stock_adjustments.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:stock_adjustments.create');
        Route::get('/products/search', 'productSearch')->name('products.search')->middleware('permission:stock_adjustments.create');
        Route::get('/batches', 'batchOptions')->name('batches')->middleware('permission:stock_adjustments.create');
        Route::get('/stock', 'stockLookup')->name('stock')->middleware('permission:stock_adjustments.create');
        Route::post('/', 'store')->name('store')->middleware('permission:stock_adjustments.create');
        Route::get('/{adjustment}', 'show')->name('show')->middleware('permission:stock_adjustments.view');
        Route::get('/{adjustment}/edit', 'edit')->name('edit')->middleware('permission:stock_adjustments.create');
        Route::patch('/{adjustment}', 'update')->name('update')->middleware('permission:stock_adjustments.create');
        Route::patch('/{adjustment}/approve', 'approve')->name('approve')->middleware('permission:stock_adjustments.approve');
        Route::patch('/{adjustment}/confirm', 'confirm')->name('confirm')->middleware('permission:stock_adjustments.approve');
        Route::patch('/{adjustment}/cancel', 'cancel')->name('cancel')->middleware('permission:stock_adjustments.cancel');
        Route::delete('/{adjustment}', 'destroy')->name('destroy')->middleware('permission:stock_adjustments.delete');
    });

    Route::prefix('inventory/transfers')->name('inventory.transfers.')->controller(StockTransferController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:stock_transfers.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:stock_transfers.create');
        Route::get('/products/search', 'productSearch')->name('products.search')->middleware('permission:stock_transfers.create');
        Route::get('/batches', 'batchOptions')->name('batches')->middleware('permission:stock_transfers.create');
        Route::get('/stock', 'stockLookup')->name('stock')->middleware('permission:stock_transfers.create');
        Route::post('/', 'store')->name('store')->middleware('permission:stock_transfers.create');
        Route::get('/{transfer}', 'show')->name('show')->middleware('permission:stock_transfers.view');
        Route::get('/{transfer}/edit', 'edit')->name('edit')->middleware('permission:stock_transfers.update');
        Route::get('/{transfer}/receive', 'receivePage')->name('receive-page')->middleware('permission:stock_transfers.receive');
        Route::patch('/{transfer}', 'update')->name('update')->middleware('permission:stock_transfers.update');
        Route::patch('/{transfer}/dispatch', 'dispatch')->name('dispatch')->middleware('permission:stock_transfers.dispatch');
        Route::post('/{transfer}/receive', 'receive')->name('receive')->middleware('permission:stock_transfers.receive');
        Route::patch('/{transfer}/cancel', 'cancel')->name('cancel')->middleware('permission:stock_transfers.cancel');
        Route::delete('/{transfer}', 'destroy')->name('destroy')->middleware('permission:stock_transfers.delete');
    });

    Route::prefix('inventory/batches')->name('inventory.batches.')->controller(BatchController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:batches.view');
        Route::get('/{batch}', 'show')->name('show')->middleware('permission:batches.view');
        Route::get('/{batch}/edit', 'edit')->name('edit')->middleware('permission:batches.update');
        Route::patch('/{batch}', 'update')->name('update')->middleware('permission:batches.update');
        Route::patch('/{batch}/qc', 'updateQc')->name('qc')->middleware('permission:batches.qc');
        Route::patch('/{batch}/status', 'updateStatus')->name('status')->middleware('permission:batches.status');
    });

    Route::prefix('inventory/movements')->name('inventory.movements.')->controller(StockMovementController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:stock_movements.view');
        Route::get('/export', 'export')->name('export')->middleware('permission:stock_movements.export');
        Route::get('/{movement}', 'show')->name('show')->middleware('permission:stock_movements.view');
    });

    Route::prefix('inventory/expiry')->name('inventory.expiry.')->controller(ExpiryController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:batches.view');
        Route::get('/export', 'export')->name('export')->middleware('permission:batches.export');
    });

    Route::prefix('inventory/dead-stock')->name('inventory.dead-stock.')->controller(DeadStockController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:dead_stock.view');
        Route::get('/export', 'export')->name('export')->middleware('permission:dead_stock.export');
        Route::post('/generate', 'generate')->name('generate')->middleware('permission:dead_stock.generate');
        Route::get('/{report}', 'show')->name('show')->middleware('permission:dead_stock.view');
        Route::patch('/{report}/resolve', 'resolve')->name('resolve')->middleware('permission:dead_stock.resolve');
    });

    Route::prefix('inventory/alerts')->name('inventory.alerts.')->controller(StockAlertController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:stock.view');
    });

    Route::prefix('inventory/stock-takes')->name('inventory.stock-takes.')->controller(StockTakeController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:stock_takes.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:stock_takes.create');
        Route::post('/', 'store')->name('store')->middleware('permission:stock_takes.create');
        Route::get('/{take}', 'show')->name('show')->middleware('permission:stock_takes.view');
        Route::post('/{take}/count', 'count')->name('count')->middleware('permission:stock_takes.count');
        Route::patch('/{take}/submit', 'submit')->name('submit')->middleware('permission:stock_takes.count');
        Route::patch('/{take}/approve', 'approve')->name('approve')->middleware('permission:stock_takes.approve');
        Route::patch('/{take}/cancel', 'cancel')->name('cancel')->middleware('permission:stock_takes.cancel');
        Route::delete('/{take}', 'destroy')->name('destroy')->middleware('permission:stock_takes.delete');
    });

    Route::prefix('customers/groups')->name('customers.groups.')->controller(CustomerGroupController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:customer_groups.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:customer_groups.create');
        Route::post('/', 'store')->name('store')->middleware('permission:customer_groups.create');
        Route::get('/{group}', 'show')->name('show')->middleware('permission:customer_groups.view');
        Route::get('/{group}/edit', 'edit')->name('edit')->middleware('permission:customer_groups.update');
        Route::patch('/{group}', 'update')->name('update')->middleware('permission:customer_groups.update');
        Route::delete('/{group}', 'destroy')->name('destroy')->middleware('permission:customer_groups.delete');
        Route::patch('/{group}/status', 'updateStatus')->name('status')->middleware('permission:customer_groups.status');
    });

    Route::prefix('customers')->name('customers.')->controller(CustomerPaymentController::class)->group(function () {
        Route::get('/due', 'due')->name('due')->middleware('permission:customers.view');
        Route::get('/aging', 'aging')->name('aging')->middleware('permission:customers.view');
        Route::get('/ledger', 'ledger')->name('ledger.index')->middleware('permission:customers.view');
        Route::get('/payments', 'index')->name('payments.index')->middleware('permission:customers.view');
        Route::get('/payments/{payment}', 'show')->name('payments.show')->middleware('permission:customers.view');
        Route::patch('/payments/{payment}/reverse', 'reverse')->name('payments.reverse')->middleware('permission:customers.pay');
        Route::get('/{customer}/statement', 'statement')->name('statement')->middleware('permission:customers.view')->whereNumber('customer');
        Route::get('/{customer}/payments/create', 'create')->name('payments.create')->middleware('permission:customers.pay')->whereNumber('customer');
        Route::post('/{customer}/payments', 'store')->name('payments.store')->middleware('permission:customers.pay')->whereNumber('customer');
    });

    Route::prefix('customers')->name('customers.')->controller(CustomerController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:customers.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:customers.create');
        Route::post('/', 'store')->name('store')->middleware('permission:customers.create');
        Route::get('/{customer}', 'show')->name('show')->middleware('permission:customers.view')->whereNumber('customer');
        Route::get('/{customer}/edit', 'edit')->name('edit')->middleware('permission:customers.update')->whereNumber('customer');
        Route::patch('/{customer}', 'update')->name('update')->middleware('permission:customers.update')->whereNumber('customer');
        Route::delete('/{customer}', 'destroy')->name('destroy')->middleware('permission:customers.delete')->whereNumber('customer');
        Route::patch('/{customer}/status', 'updateStatus')->name('status')->middleware('permission:customers.status')->whereNumber('customer');
    });

    Route::prefix('feedback')->name('feedback.')->controller(FeedbackController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:feedback.view');
        Route::get('/report', 'report')->name('report')->middleware('permission:feedback.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:feedback.create');
        Route::post('/', 'store')->name('store')->middleware('permission:feedback.create');
        Route::get('/{feedback}', 'show')->name('show')->middleware('permission:feedback.view');
        Route::post('/{feedback}/reply', 'reply')->name('reply')->middleware('permission:feedback.reply');
        Route::patch('/{feedback}/status', 'updateStatus')->name('status')->middleware('permission:feedback.update');
        Route::delete('/{feedback}', 'destroy')->name('destroy')->middleware('permission:feedback.delete');
    });

    Route::prefix('gift-cards')->name('gift-cards.')->controller(GiftCardController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:gift_cards.view');
        Route::get('/report', 'report')->name('report')->middleware('permission:gift_cards.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:gift_cards.create');
        Route::post('/validate', 'validate')->name('validate')->middleware('permission:gift_cards.redeem');
        Route::post('/', 'store')->name('store')->middleware('permission:gift_cards.issue');
        Route::get('/{gift_card}', 'show')->name('show')->middleware('permission:gift_cards.view');
        Route::post('/{gift_card}/recharge', 'recharge')->name('recharge')->middleware('permission:gift_cards.recharge');
        Route::post('/{gift_card}/redeem', 'redeem')->name('redeem')->middleware('permission:gift_cards.redeem');
        Route::post('/{gift_card}/refund', 'refund')->name('refund')->middleware('permission:gift_cards.refund');
        Route::post('/{gift_card}/block', 'block')->name('block')->middleware('permission:gift_cards.block');
        Route::post('/{gift_card}/unblock', 'unblock')->name('unblock')->middleware('permission:gift_cards.block');
        Route::delete('/{gift_card}', 'destroy')->name('destroy')->middleware('permission:gift_cards.delete');
    });

    Route::prefix('store-credits')->name('store-credits.')->controller(StoreCreditController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:store_credits.view');
        Route::get('/report', 'report')->name('report')->middleware('permission:store_credits.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:store_credits.create');
        Route::post('/', 'store')->name('store')->middleware('permission:store_credits.create');
        Route::get('/wallet/{customer}', 'wallet')->name('wallet')->middleware('permission:store_credits.view')->whereNumber('customer');
        Route::get('/balance/{customer}', 'balance')->name('balance')->middleware('permission:store_credits.view')->whereNumber('customer');
        Route::post('/wallet/{customer}/use', 'use')->name('use')->middleware('permission:store_credits.use')->whereNumber('customer');
        Route::post('/wallet/{customer}/refund', 'refund')->name('refund')->middleware('permission:store_credits.refund')->whereNumber('customer');
        Route::get('/{store_credit}', 'show')->name('show')->middleware('permission:store_credits.view');
        Route::post('/{store_credit}/adjust', 'adjust')->name('adjust')->middleware('permission:store_credits.adjust');
        Route::post('/transactions/{transaction}/reverse', 'reverse')->name('reverse')->middleware('permission:store_credits.adjust');
        Route::delete('/{store_credit}', 'destroy')->name('destroy')->middleware('permission:store_credits.delete');
    });

    Route::prefix('unit-conversions')->name('unit-conversions.')->controller(UnitConversionController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:unit_conversions.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:unit_conversions.create');
        Route::post('/', 'store')->name('store')->middleware('permission:unit_conversions.create');
        Route::get('/{conversion}/edit', 'edit')->name('edit')->middleware('permission:unit_conversions.update');
        Route::patch('/{conversion}', 'update')->name('update')->middleware('permission:unit_conversions.update');
        Route::delete('/{conversion}', 'destroy')->name('destroy')->middleware('permission:unit_conversions.delete');
    });

    Route::prefix('pos')->name('pos.')->controller(PosController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:pos.view');
        Route::get('/products/search', 'search')->name('products.search')->middleware('permission:pos.view');
        Route::get('/products/categories', 'categories')->name('products.categories')->middleware('permission:pos.view');
        Route::get('/products/barcode', 'barcode')->name('products.barcode')->middleware('permission:pos.view');
        Route::get('/products/batches', 'batches')->name('products.batches')->middleware('permission:pos.view');
        Route::get('/customers/search', 'customers')->name('customers.search')->middleware('permission:pos.view');
        Route::post('/customers', 'storeCustomer')->name('customers.store')->middleware('permission:pos.create');
        Route::post('/checkout', 'checkout')->name('checkout')->middleware('permission:pos.create');
        Route::post('/quote', 'quote')->name('quote')->middleware('permission:pos.create');
        Route::post('/hold', 'hold')->name('hold')->middleware('permission:pos.hold_sale');
        Route::get('/held', 'held')->name('held')->middleware('permission:pos.view_held_sales');
        Route::get('/held/{sale}', 'resume')->name('held.resume')->middleware('permission:pos.view_held_sales');
        Route::delete('/held/{sale}', 'voidHold')->name('held.void')->middleware('permission:pos.cancel_sale');
        Route::get('/recent', 'recent')->name('recent')->middleware('permission:pos.view_sales');
        Route::get('/receipt/{sale}', 'receipt')->name('receipt')->middleware('permission:pos.reprint_receipt');
    });

    Route::prefix('sales')->name('sales.')->controller(SaleController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:pos.view_sales');
        Route::get('/export', 'export')->name('export')->middleware('permission:sales.export');
        Route::get('/{sale}', 'show')->name('show')->middleware('permission:pos.view_sales');
        Route::patch('/{sale}/cancel', 'cancel')->name('cancel')->middleware('permission:sales.cancel');
        Route::post('/{sale}/payments', 'recordPayment')->name('payments.store')->middleware('permission:sales.payment');
    });

    Route::prefix('sales-returns')->name('sales-returns.')->controller(SalesReturnController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:sales.return');
        Route::get('/create', 'select')->name('create')->middleware('permission:sales.return');
        Route::get('/report', 'report')->name('report')->middleware('permission:sales.view_reports');
        Route::get('/export', 'export')->name('export')->middleware('permission:sales.export');
        Route::get('/{salesReturn}', 'show')->name('show')->middleware('permission:sales.return');
        Route::get('/{salesReturn}/edit', 'edit')->name('edit')->middleware('permission:sales.return');
        Route::patch('/{salesReturn}', 'update')->name('update')->middleware('permission:sales.return');
        Route::delete('/{salesReturn}', 'destroy')->name('destroy')->middleware('permission:sales.return');
        Route::get('/{salesReturn}/receipt', 'receipt')->name('receipt')->middleware('permission:sales.return');
        Route::patch('/{salesReturn}/cancel', 'cancel')->name('cancel')->middleware('permission:sales.refund');
        Route::post('/{salesReturn}/approve', 'approve')->name('approve')->middleware('permission:sales.approve_return');
        Route::post('/{salesReturn}/refunds', 'recordRefund')->name('refunds.store')->middleware('permission:sales.refund');
    });

    Route::prefix('sales/{sale}/returns')->name('sales.returns.')->controller(SalesReturnController::class)->group(function () {
        Route::get('/create', 'create')->name('create')->middleware('permission:sales.return');
        Route::post('/', 'store')->name('store')->middleware('permission:sales.return');
    });

    Route::prefix('quotations')->name('quotations.')->controller(QuotationController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:sales.quotation');
        Route::get('/create', 'create')->name('create')->middleware('permission:sales.quotation');
        Route::get('/report', 'report')->name('report')->middleware('permission:sales.view_reports');
        Route::post('/', 'store')->name('store')->middleware('permission:sales.quotation');
        Route::get('/{quotation}', 'show')->name('show')->middleware('permission:sales.quotation');
        Route::get('/{quotation}/edit', 'edit')->name('edit')->middleware('permission:sales.quotation');
        Route::get('/{quotation}/print', 'print')->name('print')->middleware('permission:sales.quotation');
        Route::get('/{quotation}/pos-lines', 'posLines')->name('pos-lines')->middleware('permission:sales.quotation_convert');
        Route::patch('/{quotation}', 'update')->name('update')->middleware('permission:sales.quotation');
        Route::patch('/{quotation}/status', 'transition')->name('status')->middleware('permission:sales.quotation');
        Route::post('/{quotation}/duplicate', 'duplicate')->name('duplicate')->middleware('permission:sales.quotation');
        Route::post('/{quotation}/renew', 'renew')->name('renew')->middleware('permission:sales.quotation');
        Route::post('/{quotation}/convert', 'convert')->name('convert')->middleware('permission:sales.quotation_convert');
    });

    Route::prefix('reports/sales')->name('reports.sales.')->controller(SalesReportController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:sales.view_reports');
    });

    Route::prefix('reports/purchases')->name('reports.purchases.')->controller(PurchasesReportController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:purchases.view_reports');
        Route::get('/export', 'export')->name('export')->middleware('permission:purchases.export');
    });

    Route::prefix('reports/profit-loss')->name('reports.profit-loss.')->controller(ProfitLossReportController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:sales.profit_loss');
    });

    Route::prefix('reports/payments')->name('reports.payments.')->controller(PaymentsReportController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:sales.payments_report');
        Route::get('/export', 'export')->name('export')->middleware('permission:sales.payments_export');
    });

    Route::prefix('reports/products')->name('reports.products.')->controller(ProductsReportController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:products.view_reports');
        Route::get('/export', 'export')->name('export')->middleware('permission:products.export');
    });

    Route::prefix('reports/customers')->name('reports.customers.')->controller(CustomersReportController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:customers.view_reports');
        Route::get('/export', 'export')->name('export')->middleware('permission:customers.export');
    });

    Route::prefix('reports/suppliers')->name('reports.suppliers.')->controller(SuppliersReportController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:suppliers.view_reports');
        Route::get('/export', 'export')->name('export')->middleware('permission:suppliers.export');
    });

    Route::prefix('reports/dead-stock')->name('reports.dead-stock.')->controller(DeadStockReportController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:dead_stock.view_reports');
        Route::get('/export', 'export')->name('export')->middleware('permission:dead_stock.export_reports');
    });

    Route::prefix('expense-categories')->name('expense-categories.')->controller(ExpenseCategoryController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:expense_categories.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:expense_categories.create');
        Route::post('/', 'store')->name('store')->middleware('permission:expense_categories.create');
        Route::get('/{category}', 'show')->name('show')->middleware('permission:expense_categories.view');
        Route::get('/{category}/edit', 'edit')->name('edit')->middleware('permission:expense_categories.update');
        Route::patch('/{category}', 'update')->name('update')->middleware('permission:expense_categories.update');
        Route::delete('/{category}', 'destroy')->name('destroy')->middleware('permission:expense_categories.delete');
        Route::patch('/{category}/status', 'updateStatus')->name('status')->middleware('permission:expense_categories.update');
    });

    Route::prefix('employees')->name('employees.')->controller(EmployeeController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:employees.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:employees.create');
        Route::post('/', 'store')->name('store')->middleware('permission:employees.create');
        Route::get('/{employee}', 'show')->name('show')->middleware('permission:employees.view');
        Route::get('/{employee}/edit', 'edit')->name('edit')->middleware('permission:employees.update');
        Route::patch('/{employee}', 'update')->name('update')->middleware('permission:employees.update');
        Route::delete('/{employee}', 'destroy')->name('destroy')->middleware('permission:employees.delete');
        Route::patch('/{employee}/status', 'updateStatus')->name('status')->middleware('permission:employees.update');
    });

    // Registered before expenses/{expense} so the nested segment is not
    // captured as an expense id by route-model binding.
    Route::prefix('expenses/commissions')->name('expenses.commissions.')->controller(EmployeeCommissionController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:commissions.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:commissions.create');
        Route::get('/report', 'report')->name('report')->middleware('permission:commissions.view');
        Route::get('/export', 'export')->name('export')->middleware('permission:commissions.export');
        Route::post('/', 'store')->name('store')->middleware('permission:commissions.create');
        Route::get('/{commission}', 'show')->name('show')->middleware('permission:commissions.view');
        Route::get('/{commission}/edit', 'edit')->name('edit')->middleware('permission:commissions.update');
        Route::patch('/{commission}', 'update')->name('update')->middleware('permission:commissions.update');
        Route::delete('/{commission}', 'destroy')->name('destroy')->middleware('permission:commissions.delete');
        Route::patch('/{commission}/approve', 'approve')->name('approve')->middleware('permission:commissions.approve');
        Route::patch('/{commission}/pay', 'pay')->name('pay')->middleware('permission:commissions.pay');
    });

    Route::prefix('expenses')->name('expenses.')->controller(ExpenseController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:expenses.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:expenses.create');
        Route::get('/report', 'report')->name('report')->middleware('permission:expenses.view_reports');
        Route::get('/export', 'export')->name('export')->middleware('permission:expenses.export');
        Route::post('/', 'store')->name('store')->middleware('permission:expenses.create');
        Route::get('/{expense}', 'show')->name('show')->middleware('permission:expenses.view');
        Route::get('/{expense}/edit', 'edit')->name('edit')->middleware('permission:expenses.update');
        Route::patch('/{expense}', 'update')->name('update')->middleware('permission:expenses.update');
        Route::delete('/{expense}', 'destroy')->name('destroy')->middleware('permission:expenses.delete');
        Route::patch('/{expense}/submit', 'submit')->name('submit')->middleware('permission:expenses.submit');
        Route::patch('/{expense}/approve', 'approve')->name('approve')->middleware('permission:expenses.approve');
        Route::patch('/{expense}/reject', 'reject')->name('reject')->middleware('permission:expenses.approve');
        Route::get('/{expense}/receipt', 'receipt')->name('receipt')->middleware('permission:expenses.view');
    });

    // Registered before cash-registers/{register} so the nested segment is
    // not captured as a register id by route-model binding.
    Route::prefix('cash-registers/sessions')->name('cash-registers.sessions.')->controller(RegisterSessionController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:register_sessions.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:register_sessions.open');
        Route::post('/', 'store')->name('store')->middleware('permission:register_sessions.open');
        Route::get('/{session}', 'show')->name('show')->middleware('permission:register_sessions.view');
        Route::post('/{session}/movements', 'move')->name('movements.store')->middleware('permission:register_sessions.move');
        Route::patch('/{session}/close', 'close')->name('close')->middleware('permission:register_sessions.close');
    });

    Route::prefix('cash-registers')->name('cash-registers.')->controller(CashRegisterController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:cash_registers.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:cash_registers.create');
        Route::post('/', 'store')->name('store')->middleware('permission:cash_registers.create');
        Route::get('/{register}', 'show')->name('show')->middleware('permission:cash_registers.view');
        Route::get('/{register}/edit', 'edit')->name('edit')->middleware('permission:cash_registers.update');
        Route::patch('/{register}', 'update')->name('update')->middleware('permission:cash_registers.update');
        Route::delete('/{register}', 'destroy')->name('destroy')->middleware('permission:cash_registers.delete');
        Route::patch('/{register}/status', 'updateStatus')->name('status')->middleware('permission:cash_registers.update');
    });

    Route::prefix('warehouses')->name('warehouses.')->controller(WarehouseController::class)->group(function () {
        Route::get('/', 'index')->name('index')->middleware('permission:warehouses.view');
        Route::get('/create', 'create')->name('create')->middleware('permission:warehouses.create');
        Route::post('/', 'store')->name('store')->middleware('permission:warehouses.create');
        Route::get('/locations', 'locations')->name('locations.index')->middleware('permission:warehouses.view');
        Route::get('/{warehouse}', 'show')->name('show')->middleware('permission:warehouses.view');
        Route::get('/{warehouse}/edit', 'edit')->name('edit')->middleware('permission:warehouses.update');
        Route::patch('/{warehouse}', 'update')->name('update')->middleware('permission:warehouses.update');
        Route::patch('/{warehouse}/status', 'updateStatus')->name('status')->middleware('permission:warehouses.update');
        Route::patch('/{warehouse}/default', 'setDefault')->name('default')->middleware('permission:warehouses.update');
        Route::post('/{warehouse}/locations', 'storeLocation')->name('locations.store')->middleware('permission:warehouses.update');
        Route::patch('/{warehouse}/locations/{location}', 'updateLocation')->name('locations.update')->middleware('permission:warehouses.update');
        Route::patch('/{warehouse}/locations/{location}/status', 'updateLocationStatus')->name('locations.status')->middleware('permission:warehouses.update');
    });
});

require __DIR__.'/settings.php';
