<?php

namespace App\Http\Controllers;

use App\Http\Requests\Currency\StoreCurrencyRequest;
use App\Http\Requests\Currency\UpdateCurrencyRequest;
use App\Models\Currency;
use App\Services\CurrencyService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class CurrencyController extends Controller
{
    public function __construct(private readonly CurrencyService $currencyService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Currency::class);

        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status');
        $base = $request->query('base');

        $currencies = Currency::query()
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->where('code', 'like', "%{$search}%")
                    ->orWhere('name', 'like', "%{$search}%")
                    ->orWhere('symbol', 'like', "%{$search}%");
            }))
            ->when(in_array($status, ['active', 'inactive'], true), fn ($query) => $query->where('is_active', $status === 'active'))
            ->when(in_array($base, ['base', 'regular'], true), fn ($query) => $query->where('is_base', $base === 'base'))
            ->orderByDesc('is_base')->orderBy('code')
            ->paginate(15)->withQueryString();

        return Inertia::render('admin/currencies/index', [
            'currencies' => $currencies,
            'filters' => ['search' => $search, 'status' => $status, 'base' => $base],
            'summary' => [
                'total' => Currency::query()->count(),
                'active' => Currency::query()->where('is_active', true)->count(),
                'inactive' => Currency::query()->where('is_active', false)->count(),
                'base' => Currency::query()->where('is_base', true)->value('code'),
            ],
            'canCreate' => $request->user()->can('create', Currency::class),
            'canManage' => $request->user()->can('create', Currency::class),
        ]);
    }

    public function create(): Response
    {
        Gate::authorize('create', Currency::class);

        return Inertia::render('admin/currencies/create', [
            'existingBase' => Currency::query()->where('is_base', true)->value('code'),
        ]);
    }

    public function store(StoreCurrencyRequest $request): RedirectResponse
    {
        $currency = $this->currencyService->create($request->validated());
        FlashToast::success('Currency created successfully.');

        return to_route('admin.currencies.show', $currency);
    }

    public function show(Request $request, Currency $currency): Response
    {
        Gate::authorize('view', $currency);

        return Inertia::render('admin/currencies/show', [
            'currency' => $currency,
            'usage' => $this->currencyService->usageBreakdown($currency),
            'canManage' => $request->user()->can('update', $currency),
        ]);
    }

    public function edit(Request $request, Currency $currency): Response
    {
        Gate::authorize('update', $currency);

        return Inertia::render('admin/currencies/edit', [
            'currency' => $currency,
            'existingBase' => Currency::query()->where('is_base', true)->where('id', '<>', $currency->id)->value('code'),
        ]);
    }

    public function update(UpdateCurrencyRequest $request, Currency $currency): RedirectResponse
    {
        $this->currencyService->update($currency, $request->validated());
        FlashToast::success('Currency updated successfully.');

        return to_route('admin.currencies.show', $currency);
    }

    public function destroy(Request $request, Currency $currency): RedirectResponse
    {
        Gate::authorize('delete', $currency);
        $this->currencyService->delete($currency);
        FlashToast::success('Currency deleted successfully.');

        return to_route('admin.currencies.index');
    }

    public function updateStatus(Request $request, Currency $currency): RedirectResponse
    {
        Gate::authorize('update', $currency);
        $active = $request->boolean('is_active', ! $currency->is_active);
        $this->currencyService->updateStatus($currency, $active);
        FlashToast::success($active ? 'Currency activated successfully.' : 'Currency deactivated successfully.');

        return back();
    }

    public function setBase(Request $request, Currency $currency): RedirectResponse
    {
        Gate::authorize('update', $currency);
        $this->currencyService->setBase($currency);
        FlashToast::success('Base currency updated successfully.');

        return back();
    }
}
