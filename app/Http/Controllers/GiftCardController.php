<?php

namespace App\Http\Controllers;

use App\Http\Requests\GiftCard\IssueGiftCardRequest;
use App\Http\Requests\GiftCard\RechargeGiftCardRequest;
use App\Http\Requests\GiftCard\RedeemGiftCardRequest;
use App\Http\Requests\GiftCard\ValidateGiftCardRequest;
use App\Models\Branch;
use App\Models\Customer;
use App\Models\GiftCard;
use App\Models\GiftCardTransaction;
use App\Models\Sale;
use App\Models\SalesReturn;
use App\Services\GiftCardService;
use App\Support\FlashToast;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class GiftCardController extends Controller
{
    public function __construct(private readonly GiftCardService $giftCardService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', GiftCard::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $customerId = $request->query('customer');
        $branchId = $request->query('branch');
        $from = $request->query('from');
        $to = $request->query('to');
        $balance = $request->query('balance');

        $base = GiftCard::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('gift_cards.company_id', $user->company_id));

        $cards = (clone $base)
            ->with(['customer:id,name,phone', 'issuedToCustomer:id,name,phone', 'branch:id,name'])
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('gift_cards.card_number', 'like', "%{$search}%")
                    ->orWhere('gift_cards.gift_card_code', 'like', "%{$search}%")
                    ->orWhereHas('customer', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('phone', 'like', "%{$search}%"));
            }))
            ->when(in_array($status, GiftCard::statuses(), true), fn ($query) => $query->where('gift_cards.status', $status))
            ->when(is_numeric($customerId), fn ($query) => $query->where(function ($query) use ($customerId): void {
                $query->where('gift_cards.customer_id', (int) $customerId)
                    ->orWhere('gift_cards.issued_to_customer_id', (int) $customerId);
            }))
            ->when(is_numeric($branchId), fn ($query) => $query->where('gift_cards.branch_id', (int) $branchId))
            ->when($this->isDate($from), fn ($query) => $query->whereDate('gift_cards.issued_at', '>=', $from))
            ->when($this->isDate($to), fn ($query) => $query->whereDate('gift_cards.issued_at', '<=', $to))
            ->when($balance === 'zero', fn ($query) => $query->where('gift_cards.current_balance', '<=', 0))
            ->when($balance === 'positive', fn ($query) => $query->where('gift_cards.current_balance', '>', 0))
            ->orderByDesc('gift_cards.id')
            ->paginate(15)
            ->withQueryString();

        $stats = (clone $base);

        return Inertia::render('gift-cards/index', [
            'cards' => $cards,
            'filters' => [
                'search' => $search,
                'status' => $status,
                'customer' => $customerId,
                'branch' => $branchId,
                'from' => $from,
                'to' => $to,
                'balance' => $balance,
            ],
            'summary' => [
                'total' => (clone $stats)->count(),
                'active' => (clone $stats)->where('status', GiftCard::STATUS_ACTIVE)->count(),
                'blocked' => (clone $stats)->where('status', GiftCard::STATUS_BLOCKED)->count(),
                'outstanding' => (string) (clone $stats)->where('current_balance', '>', 0)->sum('current_balance'),
            ],
            'statuses' => GiftCard::statuses(),
            'branchOptions' => $this->branchOptions($request),
            'canIssue' => $user->can('create', GiftCard::class),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', GiftCard::class);

        return Inertia::render('gift-cards/create', [
            'branchOptions' => $this->branchOptions($request),
            'customerOptions' => $this->customerOptions($request),
        ]);
    }

    public function store(IssueGiftCardRequest $request): RedirectResponse
    {
        $result = $this->giftCardService->issue($request->user(), $request->validated());
        FlashToast::success("Gift card {$result['card']->card_number} issued. PIN: {$result['pin']}");

        return to_route('gift-cards.show', $result['card']);
    }

    public function show(Request $request, GiftCard $giftCard): Response
    {
        Gate::authorize('view', $giftCard);
        $this->ensureScoped($request, $giftCard);

        $giftCard->load(['company:id,name', 'branch:id,name', 'customer:id,name,phone', 'issuedToCustomer:id,name,phone', 'issuedBy:id,name']);

        $transactions = $giftCard->transactions()
            ->with('creator:id,name')
            ->orderByDesc('created_at')
            ->orderByDesc('id')
            ->paginate(20)
            ->withQueryString();

        $totals = GiftCardTransaction::query()
            ->where('gift_card_id', $giftCard->id)
            ->selectRaw("SUM(CASE WHEN type IN ('redeem', 'redemption') THEN amount ELSE 0 END) as redeemed")
            ->selectRaw("SUM(CASE WHEN type IN ('topup', 'recharge') THEN amount ELSE 0 END) as recharged")
            ->selectRaw("SUM(CASE WHEN type = 'refund' THEN amount ELSE 0 END) as refunded")
            ->first();

        $user = $request->user();

        return Inertia::render('gift-cards/show', [
            'card' => [...$giftCard->toArray(), 'effective_status' => $giftCard->effectiveStatus()],
            'transactions' => $transactions,
            'totals' => [
                'redeemed' => (string) ($totals->redeemed ?? '0'),
                'recharged' => (string) ($totals->recharged ?? '0'),
                'refunded' => (string) ($totals->refunded ?? '0'),
            ],
            'reconciliation' => $this->giftCardService->calculateBalance($giftCard),
            'branchOptions' => $this->branchOptions($request),
            'canRecharge' => $user->can('recharge', $giftCard),
            'canRedeem' => $user->can('redeem', $giftCard),
            'canBlock' => $user->can('block', $giftCard),
            'canRefund' => $user->can('refund', $giftCard),
            'canUpdate' => $user->can('update', $giftCard),
            'canDelete' => $user->can('delete', $giftCard),
        ]);
    }

    public function recharge(RechargeGiftCardRequest $request, GiftCard $giftCard): RedirectResponse
    {
        $this->ensureScoped($request, $giftCard);

        $this->giftCardService->recharge($request->user(), $giftCard, $request->validated());
        FlashToast::success('Gift card recharged successfully.');

        return to_route('gift-cards.show', $giftCard);
    }

    public function redeem(RedeemGiftCardRequest $request, GiftCard $giftCard): RedirectResponse
    {
        $this->ensureScoped($request, $giftCard);

        $sale = Sale::query()->whereKey((int) $request->validated()['sale_id'])->firstOrFail();
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $sale->company_id, 404);

        $this->giftCardService->redeemForSale($request->user(), $giftCard, $sale, $request->validated());
        FlashToast::success('Gift card redeemed against sale.');

        return to_route('gift-cards.show', $giftCard);
    }

    /**
     * POS lookup endpoint: validates ownership, status, expiry and
     * balance, and returns the redeemable amount for a requested total.
     */
    public function validate(ValidateGiftCardRequest $request): JsonResponse
    {
        $result = $this->giftCardService->validateForRedemption(
            $request->user(),
            $request->validated()['card_number'],
            (string) $request->validated()['amount'],
            $request->validated()['pin'] ?? null,
        );

        /** @var GiftCard $card */
        $card = $result['card'];

        return response()->json([
            'card_number' => $card->card_number,
            'status' => $card->effectiveStatus(),
            'current_balance' => (string) $card->current_balance,
            'redeemable' => (string) $result['redeemable'],
            'expires_at' => $card->expires_at,
        ]);
    }

    public function block(Request $request, GiftCard $giftCard): RedirectResponse
    {
        Gate::authorize('block', $giftCard);
        $this->ensureScoped($request, $giftCard);

        $this->giftCardService->setBlocked($request->user(), $giftCard, true);
        FlashToast::success('Gift card blocked.');

        return back();
    }

    public function unblock(Request $request, GiftCard $giftCard): RedirectResponse
    {
        Gate::authorize('block', $giftCard);
        $this->ensureScoped($request, $giftCard);

        $this->giftCardService->setBlocked($request->user(), $giftCard, false);
        FlashToast::success('Gift card unblocked.');

        return back();
    }

    public function refund(Request $request, GiftCard $giftCard): RedirectResponse
    {
        Gate::authorize('refund', $giftCard);
        $this->ensureScoped($request, $giftCard);

        $validated = $request->validate([
            'return_id' => ['required', 'integer', 'exists:sales_returns,id'],
            'amount' => ['required', 'numeric', 'gt:0', 'regex:/^\d{1,10}(\.\d{1,2})?$/'],
            'notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $salesReturn = SalesReturn::query()->whereKey((int) $validated['return_id'])->firstOrFail();
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $salesReturn->company_id, 404);

        $this->giftCardService->refundToCard($request->user(), $giftCard, $salesReturn, (string) $validated['amount'], $validated['notes'] ?? null);
        FlashToast::success('Refund posted back to gift card.');

        return to_route('gift-cards.show', $giftCard);
    }

    public function destroy(Request $request, GiftCard $giftCard): RedirectResponse
    {
        Gate::authorize('delete', $giftCard);
        $this->ensureScoped($request, $giftCard);

        abort_if($giftCard->transactions()->exists(), 422, 'Gift cards with transaction history cannot be deleted.');
        $giftCard->delete();
        FlashToast::success('Gift card deleted.');

        return to_route('gift-cards.index');
    }

    public function report(Request $request): Response
    {
        Gate::authorize('viewAny', GiftCard::class);

        $user = $request->user();
        $branchId = $request->query('branch');
        $from = $request->query('from');
        $to = $request->query('to');

        $cardScope = fn ($query) => $query
            ->when($user->company_id !== null, fn ($q) => $q->where('gift_cards.company_id', $user->company_id))
            ->when(is_numeric($branchId), fn ($q) => $q->where('gift_cards.branch_id', (int) $branchId));

        $txScope = fn ($query) => $query
            ->when($user->company_id !== null, fn ($q) => $q->where('gift_card_transactions.company_id', $user->company_id))
            ->when(is_numeric($branchId), fn ($q) => $q->where('gift_card_transactions.branch_id', (int) $branchId))
            ->when($this->isDate($from), fn ($q) => $q->whereDate('gift_card_transactions.created_at', '>=', $from))
            ->when($this->isDate($to), fn ($q) => $q->whereDate('gift_card_transactions.created_at', '<=', $to));

        $txBase = GiftCardTransaction::query()->tap($txScope);

        $sumType = fn (array $types): string => (string) (clone $txBase)->whereIn('type', $types)->sum('amount');

        return Inertia::render('gift-cards/report', [
            'filters' => ['branch' => $branchId, 'from' => $from, 'to' => $to],
            'summary' => [
                'issued' => GiftCard::query()->tap($cardScope)->count(),
                'issuedValue' => (string) GiftCard::query()->tap($cardScope)->sum('initial_value'),
                'recharged' => $sumType(['topup', 'recharge']),
                'redeemed' => $sumType(['redeem', 'redemption']),
                'refunded' => $sumType(['refund']),
                'outstanding' => (string) GiftCard::query()->tap($cardScope)->where('current_balance', '>', 0)->sum('current_balance'),
                'expired' => GiftCard::query()->tap($cardScope)->where('status', GiftCard::STATUS_EXPIRED)->count(),
                'blocked' => GiftCard::query()->tap($cardScope)->where('status', GiftCard::STATUS_BLOCKED)->count(),
            ],
            'byBranch' => GiftCard::query()->tap($cardScope)
                ->leftJoin('branches', 'branches.id', '=', 'gift_cards.branch_id')
                ->selectRaw('branches.id, branches.name, COUNT(*) as total, SUM(gift_cards.initial_value) as issued_value, SUM(gift_cards.current_balance) as outstanding')
                ->groupBy('branches.id', 'branches.name')
                ->orderByDesc('total')
                ->limit(50)
                ->get(),
            'history' => (clone $txBase)
                ->selectRaw('DATE(gift_card_transactions.created_at) as day, type, SUM(amount) as total')
                ->groupBy(DB::raw('DATE(gift_card_transactions.created_at)'), 'type')
                ->orderBy('day', 'desc')
                ->limit(100)
                ->get(),
            'branchOptions' => $this->branchOptions($request),
        ]);
    }

    /** @return array<int, array{id: int, name: string}> */
    private function branchOptions(Request $request): array
    {
        $user = $request->user();

        return Branch::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Branch $branch) => ['id' => $branch->id, 'name' => $branch->name])
            ->all();
    }

    /** @return array<int, array{id: int, name: string}> */
    private function customerOptions(Request $request): array
    {
        $user = $request->user();

        return Customer::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where('is_active', true)
            ->orderBy('name')
            ->limit(200)
            ->get(['id', 'name'])
            ->map(fn (Customer $customer) => ['id' => $customer->id, 'name' => $customer->name])
            ->all();
    }

    private function ensureScoped(Request $request, GiftCard $giftCard): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $giftCard->company_id, 404);
    }

    private function isDate(mixed $value): bool
    {
        return is_string($value) && $value !== '' && strtotime($value) !== false;
    }
}
