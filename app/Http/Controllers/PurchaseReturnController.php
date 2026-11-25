<?php

namespace App\Http\Controllers;

use App\Http\Requests\Purchase\StorePurchaseReturnRequest;
use App\Models\Batch;
use App\Models\Company;
use App\Models\Purchase;
use App\Models\PurchaseReturn;
use App\Models\User;
use App\Models\Warehouse;
use App\Services\PurchaseService;
use App\Support\FlashToast;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class PurchaseReturnController extends Controller
{
    /** Maximum rows printed in one PDF export. */
    private const EXPORT_LIMIT = 5000;

    public function __construct(private readonly PurchaseService $purchaseService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Purchase::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $returns = $this->listingQuery($user, $filters)
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('purchase-returns/index', [
            'returns' => $returns,
            'filters' => $filters,
            'canExport' => $user->can('export', Purchase::class),
        ]);
    }

    /**
     * Printable purchase return register that matches the on-screen filters.
     *
     * The browser's print dialog is the PDF destination, so no PDF
     * dependency is needed and the file is always identical to the list
     * the user was looking at.
     */
    public function export(Request $request): Response
    {
        Gate::authorize('export', Purchase::class);

        $user = $request->user();
        $filters = $this->listingFilters($request);

        $query = $this->listingQuery($user, $filters);
        $total = (clone $query)->count();
        $totalValue = (clone $query)->sum('purchase_returns.total');
        $totalRefund = (clone $query)->sum('purchase_returns.refund_amount');

        return Inertia::render('purchase-returns/print', [
            'returns' => $query->limit(self::EXPORT_LIMIT)->get(),
            'filters' => $filters,
            'summary' => [
                'total' => $total,
                'totalValue' => (string) $totalValue,
                'totalRefund' => (string) $totalRefund,
                'truncated' => $total > self::EXPORT_LIMIT,
            ],
            'company' => $this->companySummary($user),
            'generatedAt' => now()->toIso8601String(),
        ]);
    }

    /**
     * Printable return note for one purchase return.
     *
     * The browser's print dialog is the PDF destination, so the document is
     * always identical to the return the user was reviewing.
     */
    public function print(Request $request, PurchaseReturn $return): Response
    {
        Gate::authorize('view', $return);
        $this->ensureReturnScoped($request, $return);

        $return->load([
            'company:id,name,legal_name,email,phone,website,address,logo,currency,vat_number,tax_id',
            'branch:id,name,address,phone',
            'warehouse:id,name',
            'supplier:id,name,contact_name,phone,email,address',
            'purchase:id,purchase_no,purchase_date',
            'creator:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no',
        ]);

        return Inertia::render('purchase-returns/print-detail', [
            'return' => $return,
        ]);
    }

    public function create(Request $request, Purchase $purchase): Response
    {
        Gate::authorize('returns', $purchase);
        $this->ensureScoped($request, $purchase);

        $purchase->load([
            'items.product:id,name,code,sku,track_batch',
            'items.returnItems' => fn ($query) => $query
                ->select('id', 'purchase_item_id', 'quantity')
                ->whereHas('purchaseReturn', fn ($q) => $q->where('status', '!=', 'cancelled')),
            'supplier:id,name',
        ]);

        $productIds = $purchase->items->pluck('product_id')->all();

        // Goods are received per warehouse, which can differ from the
        // warehouse the purchase was booked against, so every warehouse of
        // the branch is offered rather than only the purchase warehouse.
        $warehouseIds = Warehouse::query()
            ->where('company_id', $purchase->company_id)
            ->where('branch_id', $purchase->branch_id)
            ->pluck('id');

        $batchOptions = Batch::query()
            ->where('company_id', $purchase->company_id)
            ->whereIn('warehouse_id', $warehouseIds)
            ->when($productIds !== [], fn ($query) => $query->whereIn('product_id', $productIds))
            ->where('remaining_qty', '>', 0)
            ->with('warehouse:id,name')
            ->orderBy('batch_no')
            ->limit(200)
            ->get(['id', 'batch_no', 'product_id', 'warehouse_id', 'remaining_qty'])
            ->map(fn (Batch $batch) => [
                'id' => $batch->id,
                'batch_no' => $batch->batch_no,
                'product_id' => $batch->product_id,
                'warehouse_id' => $batch->warehouse_id,
                'remaining_qty' => (string) ($batch->remaining_qty ?? 0),
                'warehouse' => $batch->warehouse?->name,
            ])
            ->all();

        return Inertia::render('purchase-returns/create', [
            'purchase' => $purchase,
            'batchOptions' => $batchOptions,
        ]);
    }

    public function store(StorePurchaseReturnRequest $request, Purchase $purchase): RedirectResponse
    {
        $this->ensureScoped($request, $purchase);

        $return = $this->purchaseService->createReturn($request->user(), $purchase, $request->validated());
        FlashToast::success('Purchase return recorded successfully.');

        return to_route('purchase-returns.show', $return);
    }

    public function show(Request $request, PurchaseReturn $return): Response
    {
        Gate::authorize('view', $return);

        $return->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'supplier:id,name',
            'purchase:id,purchase_no',
            'creator:id,name',
            'items.product:id,name,code,sku',
            'items.batch:id,batch_no',
        ]);

        return Inertia::render('purchase-returns/show', [
            'return' => $return,
            'canCancel' => $request->user()->can('returns', $return->purchase) && $return->status === 'completed',
        ]);
    }

    public function cancel(Request $request, PurchaseReturn $return): RedirectResponse
    {
        Gate::authorize('cancel', $return);
        $this->ensureReturnScoped($request, $return);

        $this->purchaseService->cancelReturn($request->user(), $return);
        FlashToast::success('Purchase return cancelled and reversed.');

        return back();
    }

    /**
     * @return array{search: string, status: string|null}
     */
    private function listingFilters(Request $request): array
    {
        $status = $request->query('status');

        return [
            'search' => trim((string) $request->query('search', '')),
            'status' => in_array($status, ['draft', 'completed', 'cancelled'], true) ? (string) $status : null,
        ];
    }

    /**
     * Shared query so the screen and the PDF always show the same rows.
     *
     * @param  array{search: string, status: string|null}  $filters
     * @return Builder<PurchaseReturn>
     */
    private function listingQuery(User $user, array $filters): Builder
    {
        $search = $filters['search'];
        $status = $filters['status'];

        return PurchaseReturn::query()
            ->with(['supplier:id,name', 'purchase:id,purchase_no'])
            ->when($user->company_id !== null, fn ($query) => $query->where('purchase_returns.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('purchase_returns.return_no', 'like', "%{$search}%")
                    ->orWhereHas('supplier', fn ($q) => $q->where('suppliers.name', 'like', "%{$search}%"));
            }))
            ->when($status !== null, fn ($query) => $query->where('purchase_returns.status', $status))
            ->orderByDesc('purchase_returns.return_date')
            ->orderByDesc('purchase_returns.id');
    }

    private function companySummary(User $user): ?Company
    {
        if ($user->company_id === null) {
            return null;
        }

        return Company::query()
            ->whereKey($user->company_id)
            ->first(['id', 'name', 'legal_name', 'email', 'phone', 'website', 'address', 'logo', 'currency', 'vat_number', 'tax_id']);
    }

    private function ensureScoped(Request $request, Purchase $purchase): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $purchase->company_id, 404);
    }

    private function ensureReturnScoped(Request $request, PurchaseReturn $return): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $return->company_id, 404);
    }
}
