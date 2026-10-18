<?php

namespace App\Http\Controllers;

use App\Http\Requests\Purchase\StorePurchaseReturnRequest;
use App\Models\Batch;
use App\Models\Purchase;
use App\Models\PurchaseReturn;
use App\Services\PurchaseService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class PurchaseReturnController extends Controller
{
    public function __construct(private readonly PurchaseService $purchaseService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Purchase::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');

        $returns = PurchaseReturn::query()
            ->with(['supplier:id,name', 'purchase:id,purchase_no'])
            ->when($user->company_id !== null, fn ($query) => $query->where('purchase_returns.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('purchase_returns.return_no', 'like', "%{$search}%")
                    ->orWhereHas('supplier', fn ($q) => $q->where('suppliers.name', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, ['draft', 'completed', 'cancelled'], true), fn ($query) => $query->where('purchase_returns.status', $status))
            ->orderByDesc('purchase_returns.return_date')
            ->orderByDesc('purchase_returns.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('purchase-returns/index', [
            'returns' => $returns,
            'filters' => ['search' => $search, 'status' => $status],
        ]);
    }

    public function create(Request $request, Purchase $purchase): Response
    {
        Gate::authorize('returns', $purchase);
        $this->ensureScoped($request, $purchase);

        $purchase->load([
            'items.product:id,name,code,sku,track_batch',
            'items.returnItems:id,purchase_item_id,quantity',
            'supplier:id,name',
        ]);

        $productIds = $purchase->items->pluck('product_id')->all();

        $batchOptions = Batch::query()
            ->where('company_id', $purchase->company_id)
            ->where('warehouse_id', $purchase->warehouse_id)
            ->when($productIds !== [], fn ($query) => $query->whereIn('product_id', $productIds))
            ->where('remaining_qty', '>', 0)
            ->orderBy('batch_no')
            ->limit(200)
            ->get(['id', 'batch_no', 'product_id', 'warehouse_id', 'remaining_qty'])
            ->map(fn (Batch $batch) => [
                'id' => $batch->id,
                'batch_no' => $batch->batch_no,
                'product_id' => $batch->product_id,
                'warehouse_id' => $batch->warehouse_id,
                'remaining_qty' => (string) ($batch->remaining_qty ?? 0),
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

    private function ensureScoped(Request $request, Purchase $purchase): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $purchase->company_id, 404);
    }

    private function ensureReturnScoped(Request $request, PurchaseReturn $return): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $return->company_id, 404);
    }
}
