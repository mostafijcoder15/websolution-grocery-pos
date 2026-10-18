<?php

namespace App\Http\Controllers;

use App\Http\Requests\Sales\ConvertQuotationRequest;
use App\Http\Requests\Sales\RenewQuotationRequest;
use App\Http\Requests\Sales\StoreQuotationRequest;
use App\Http\Requests\Sales\UpdateQuotationRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\Quotation;
use App\Models\Warehouse;
use App\Services\QuotationService;
use App\Services\SalesReportService;
use App\Support\FlashToast;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class QuotationController extends Controller
{
    public function __construct(
        private readonly QuotationService $quotationService,
        private readonly SalesReportService $reports,
    ) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Quotation::class);

        $user = $request->user();

        $this->quotationService->syncExpired($user->company_id);

        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $expiring = $request->query('expiring');

        $quotations = Quotation::query()
            ->with(['customer:id,name', 'branch:id,name', 'warehouse:id,name', 'creator:id,name'])
            ->withCount('items as items_count')
            ->when($user->company_id !== null, fn ($query) => $query->where('quotations.company_id', $user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('quotations.quote_no', 'like', "%{$search}%")
                    ->orWhere('quotations.reference', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($q) => $q->where('customers.name', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, ['draft', 'sent', 'accepted', 'rejected', 'expired', 'converted', 'cancelled'], true), fn ($query) => $query->where('quotations.status', $status))
            ->when(is_numeric($request->query('customer_id')), fn ($query) => $query->where('quotations.customer_id', (int) $request->query('customer_id')))
            ->when(is_numeric($request->query('branch_id')), fn ($query) => $query->where('quotations.branch_id', (int) $request->query('branch_id')))
            ->when((string) $request->query('from', '') !== '', fn ($query) => $query->whereDate('quotations.quote_date', '>=', (string) $request->query('from')))
            ->when((string) $request->query('to', '') !== '', fn ($query) => $query->whereDate('quotations.quote_date', '<=', (string) $request->query('to')))
            ->when(in_array($expiring, ['today', '3days', '7days'], true), function ($query) use ($expiring): void {
                $days = $expiring === 'today' ? 0 : ($expiring === '3days' ? 3 : 7);
                $query->whereIn('quotations.status', ['draft', 'sent', 'accepted'])
                    ->whereNotNull('quotations.valid_until')
                    ->whereDate('quotations.valid_until', '<=', today()->addDays($days)->toDateString());
            })
            ->orderByDesc('quotations.quote_date')
            ->orderByDesc('quotations.id')
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('quotations/index', [
            'quotations' => $quotations,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'customer_id' => is_numeric($request->query('customer_id')) ? (int) $request->query('customer_id') : null,
                'branch_id' => is_numeric($request->query('branch_id')) ? (int) $request->query('branch_id') : null,
                'from' => (string) $request->query('from', ''),
                'to' => (string) $request->query('to', ''),
                'expiring' => in_array($expiring, ['today', '3days', '7days'], true) ? $expiring : '',
            ],
            'branches' => Branch::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(200)->get(['id', 'name']),
            'customers' => Customer::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(100)->get(['id', 'name']),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', Quotation::class);

        $user = $request->user();

        return Inertia::render('quotations/create', [
            'branches' => Branch::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(200)->get(['id', 'name']),
            'warehouses' => Warehouse::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(200)->get(['id', 'name', 'branch_id']),
            'customers' => Customer::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(100)->get(['id', 'name', 'phone']),
        ]);
    }

    public function store(StoreQuotationRequest $request): RedirectResponse
    {
        $quotation = $this->quotationService->create($request->user(), $request->validated());
        FlashToast::success('Quotation created successfully.');

        return to_route('quotations.show', $quotation);
    }

    public function show(Request $request, Quotation $quotation): Response
    {
        Gate::authorize('view', $quotation);
        $this->ensureScoped($request, $quotation);

        $this->quotationService->syncExpired($quotation->company_id);
        $quotation->refresh();

        $quotation->load([
            'company:id,name',
            'branch:id,name',
            'warehouse:id,name',
            'customer:id,name,phone,email,address',
            'creator:id,name',
            'convertedSale:id,sale_no',
            'items.product:id,name,code,sku',
            'items.variant:id,name',
            'items.unit:id,name,short_code',
        ]);

        return Inertia::render('quotations/show', [
            'quotation' => $quotation,
            'can' => [
                'update' => $request->user()->can('update', $quotation) && in_array($quotation->status, ['draft', 'sent'], true),
                'transition' => $request->user()->can('transition', $quotation),
                'convert' => $request->user()->can('convert', $quotation) && in_array($quotation->status, ['draft', 'sent', 'accepted'], true) && $quotation->converted_sale_id === null,
                'duplicate' => $request->user()->can('create', Quotation::class),
                'renew' => $request->user()->can('update', $quotation) && $quotation->status === 'expired' && $quotation->converted_sale_id === null,
            ],
        ]);
    }

    public function edit(Request $request, Quotation $quotation): Response
    {
        Gate::authorize('update', $quotation);
        $this->ensureScoped($request, $quotation);

        abort_unless(in_array($quotation->status, ['draft', 'sent'], true), 422, 'Only draft or sent quotations can be edited.');

        $quotation->load([
            'items.product:id,name,code,sku,price',
            'items.variant:id,name',
            'items.unit:id,name,short_code',
        ]);

        $user = $request->user();

        return Inertia::render('quotations/edit', [
            'quotation' => $quotation,
            'branches' => Branch::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(200)->get(['id', 'name']),
            'warehouses' => Warehouse::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(200)->get(['id', 'name', 'branch_id']),
            'customers' => Customer::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(100)->get(['id', 'name', 'phone']),
        ]);
    }

    public function update(UpdateQuotationRequest $request, Quotation $quotation): RedirectResponse
    {
        $this->ensureScoped($request, $quotation);

        $this->quotationService->update($request->user(), $quotation, $request->validated());
        FlashToast::success('Quotation updated successfully.');

        return to_route('quotations.show', $quotation);
    }

    public function duplicate(Request $request, Quotation $quotation): RedirectResponse
    {
        Gate::authorize('create', Quotation::class);
        $this->ensureScoped($request, $quotation);

        $copy = $this->quotationService->duplicate($request->user(), $quotation);
        FlashToast::success("Duplicated as {$copy->quote_no}.");

        return to_route('quotations.show', $copy);
    }

    public function renew(RenewQuotationRequest $request, Quotation $quotation): RedirectResponse
    {
        $this->ensureScoped($request, $quotation);

        $this->quotationService->renew($request->user(), $quotation, (string) $request->validated('valid_until'));
        FlashToast::success('Quotation renewed and sent.');

        return back();
    }

    public function transition(Request $request, Quotation $quotation): RedirectResponse
    {
        Gate::authorize('transition', $quotation);
        $this->ensureScoped($request, $quotation);

        $to = (string) $request->input('status', '');

        abort_unless(in_array($to, ['sent', 'accepted', 'rejected', 'expired', 'cancelled'], true), 422, 'Invalid quotation status.');

        $this->quotationService->transition($request->user(), $quotation, $to);
        FlashToast::success("Quotation marked as {$to}.");

        return back();
    }

    public function convert(ConvertQuotationRequest $request, Quotation $quotation): RedirectResponse
    {
        $this->ensureScoped($request, $quotation);

        $sale = $this->quotationService->convert($request->user(), $quotation, $request->validated());
        FlashToast::success("Quotation converted to sale {$sale->sale_no}.");

        return to_route('sales.show', $sale);
    }

    /**
     * Priced lines for preloading the POS cart. The POS still reprices and
     * re-validates everything server-side at checkout.
     */
    public function posLines(Request $request, Quotation $quotation): JsonResponse
    {
        Gate::authorize('convert', $quotation);
        $this->ensureScoped($request, $quotation);

        $payload = $this->quotationService->posLines(
            $request->user(),
            $quotation,
            $request->integer('warehouse_id') ?: null,
        );

        return response()->json([
            'data' => [
                'quotation_id' => $quotation->id,
                'quote_no' => $quotation->quote_no,
                'customer_id' => $quotation->customer_id,
                'customer' => $payload['customer'],
                'warehouse_id' => $payload['warehouse_id'] ?? $quotation->warehouse_id,
                'lines' => $payload['lines'],
            ],
        ]);
    }

    public function print(Request $request, Quotation $quotation): Response
    {
        Gate::authorize('view', $quotation);
        $this->ensureScoped($request, $quotation);

        $quotation->load([
            'company:id,name',
            'branch:id,name,address,phone',
            'warehouse:id,name',
            'customer:id,name,phone,email,address',
            'creator:id,name',
            'items.variant:id,name',
            'items.unit:id,name,short_code',
        ]);

        return Inertia::render('quotations/print', [
            'quotation' => $quotation,
        ]);
    }

    public function report(Request $request): Response
    {
        Gate::authorize('viewAny', Quotation::class);

        $user = $request->user();

        $this->quotationService->syncExpired($user->company_id);

        $filters = [
            'from' => (string) $request->query('from', today()->startOfMonth()->toDateString()),
            'to' => (string) $request->query('to', today()->toDateString()),
            'branch_id' => is_numeric($request->query('branch_id')) ? (int) $request->query('branch_id') : null,
        ];

        return Inertia::render('quotations/report', [
            'filters' => $filters,
            'report' => $this->reports->quotationReport($user, $filters),
            'branches' => Branch::query()
                ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
                ->orderBy('name')->limit(200)->get(['id', 'name']),
        ]);
    }

    private function ensureScoped(Request $request, Quotation $quotation): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $quotation->company_id, 404);
    }
}
