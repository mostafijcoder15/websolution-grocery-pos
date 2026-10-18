<?php

namespace App\Http\Controllers;

use App\Http\Requests\UnitConversion\StoreUnitConversionRequest;
use App\Http\Requests\UnitConversion\UpdateUnitConversionRequest;
use App\Models\Product;
use App\Models\Unit;
use App\Models\UnitConversion;
use App\Models\User;
use App\Services\UnitConversionService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class UnitConversionController extends Controller
{
    public function __construct(private readonly UnitConversionService $conversionService) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', UnitConversion::class);

        $user = $request->user();
        $search = trim((string) $request->query('search', ''));
        $filters = [
            'scope' => $request->query('scope'),
            'product_id' => $request->query('product_id'),
            'unit_id' => $request->query('unit_id'),
        ];
        $sort = $request->query('sort', 'unit');
        $direction = strtolower((string) $request->query('direction', 'asc')) === 'desc' ? 'desc' : 'asc';

        $conversions = UnitConversion::query()
            ->with(['fromUnit:id,name,short_code,base_type', 'toUnit:id,name,short_code,base_type', 'product:id,name'])
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->when($search !== '', fn ($query) => $query->where(function ($query) use ($search): void {
                $query->whereHas('fromUnit', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('short_code', 'like', "%{$search}%"))
                    ->orWhereHas('toUnit', fn ($q) => $q->where('name', 'like', "%{$search}%")->orWhere('short_code', 'like', "%{$search}%"))
                    ->orWhereHas('product', fn ($q) => $q->where('name', 'like', "%{$search}%"));
            }))
            ->when($filters['scope'] === 'company', fn ($query) => $query->companyWide())
            ->when($filters['scope'] === 'product', fn ($query) => $query->whereNotNull('unit_conversions.product_id'))
            ->when(is_numeric($filters['product_id']), fn ($query) => $query->where('unit_conversions.product_id', (int) $filters['product_id']))
            ->when(is_numeric($filters['unit_id']), function ($query) use ($filters): void {
                $unitId = (int) $filters['unit_id'];
                $query->where(function ($query) use ($unitId): void {
                    $query->where('unit_conversions.from_unit_id', $unitId)
                        ->orWhere('unit_conversions.to_unit_id', $unitId);
                });
            })
            ->when($sort === 'factor', fn ($query) => $query->orderBy('unit_conversions.factor', $direction))
            ->when($sort === 'created', fn ($query) => $query->orderBy('unit_conversions.created_at', $direction))
            ->when($sort === 'updated', fn ($query) => $query->orderBy('unit_conversions.updated_at', $direction))
            ->when(! in_array($sort, ['factor', 'created', 'updated'], true), function ($query) use ($direction): void {
                $query->join('units as from_units', 'from_units.id', '=', 'unit_conversions.from_unit_id')
                    ->orderBy('from_units.name', $direction)
                    ->orderBy('unit_conversions.factor', $direction)
                    ->select('unit_conversions.*');
            })
            ->paginate(15)
            ->withQueryString();

        return Inertia::render('unit-conversions/index', [
            'conversions' => $conversions,
            'filters' => ['search' => $search, ...$filters, 'sort' => $sort, 'direction' => $direction],
            'unitOptions' => $this->unitOptions($user),
            'productOptions' => $this->productOptions($user),
            'canCreate' => $user->can('create', UnitConversion::class),
            'canUpdate' => $this->canGenerally($user, 'unit_conversions.update'),
            'canDelete' => $this->canGenerally($user, 'unit_conversions.delete'),
        ]);
    }

    public function create(Request $request): Response
    {
        Gate::authorize('create', UnitConversion::class);

        return Inertia::render('unit-conversions/create', $this->formOptions($request));
    }

    public function store(StoreUnitConversionRequest $request): RedirectResponse
    {
        $conversion = $this->conversionService->create($request->user(), $request->validated());
        FlashToast::success('Conversion created successfully.');

        return to_route('unit-conversions.index');
    }

    public function edit(Request $request, UnitConversion $conversion): Response
    {
        Gate::authorize('update', $conversion);
        $this->ensureScoped($request, $conversion);

        $conversion->load(['fromUnit:id,name,short_code,base_type', 'toUnit:id,name,short_code,base_type', 'product:id,name']);

        return Inertia::render('unit-conversions/edit', [
            'conversion' => $conversion,
            ...$this->formOptions($request, $conversion),
        ]);
    }

    public function update(UpdateUnitConversionRequest $request, UnitConversion $conversion): RedirectResponse
    {
        $this->ensureScoped($request, $conversion);

        $this->conversionService->update($request->user(), $conversion, $request->validated());
        FlashToast::success('Conversion updated successfully.');

        return to_route('unit-conversions.index');
    }

    public function destroy(Request $request, UnitConversion $conversion): RedirectResponse
    {
        Gate::authorize('delete', $conversion);
        $this->ensureScoped($request, $conversion);

        $this->conversionService->delete($request->user(), $conversion);
        FlashToast::success('Conversion deleted successfully.');

        return to_route('unit-conversions.index');
    }

    /** @return array<string, mixed> */
    private function formOptions(Request $request, ?UnitConversion $except = null): array
    {
        $user = $request->user();

        return [
            'unitOptions' => $this->unitOptions($user, $except !== null ? [$except->from_unit_id, $except->to_unit_id] : []),
            'productOptions' => $this->productOptions($user, $except?->product_id),
        ];
    }

    /**
     * Active company units for selection, plus any explicitly kept units
     * (e.g. an inactive unit on the rule being edited).
     *
     * @param  array<int>  $keepIds
     * @return array<int, array{id: int, name: string, short_code: string|null, base_type: string|null, is_active: bool}>
     */
    private function unitOptions(User $user, array $keepIds = []): array
    {
        return Unit::query()
            ->when($user->company_id !== null, fn ($query) => $query->forCompany($user->company_id))
            ->where(fn ($query) => $query->where('is_active', true)->orWhereIn('id', $keepIds))
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name', 'short_code', 'base_type', 'is_active'])
            ->map(fn (Unit $unit) => ['id' => $unit->id, 'name' => $unit->name, 'short_code' => $unit->short_code, 'base_type' => $unit->base_type, 'is_active' => $unit->is_active])
            ->all();
    }

    /**
     * @return array<int, array{id: int, name: string}>
     */
    private function productOptions(User $user, ?int $keepId = null): array
    {
        return Product::query()
            ->when($user->company_id !== null, fn ($query) => $query->where('company_id', $user->company_id))
            ->where(fn ($query) => $query->where('is_active', true)->when($keepId !== null, fn ($q) => $q->orWhere('id', $keepId)))
            ->orderBy('name')
            ->limit(500)
            ->get(['id', 'name'])
            ->map(fn (Product $product) => ['id' => $product->id, 'name' => $product->name])
            ->all();
    }

    private function ensureScoped(Request $request, UnitConversion $conversion): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $conversion->company_id, 404);
    }

    private function canGenerally(User $user, string $permission): bool
    {
        return $user->isPlatform() || $user->isCompanyAdmin() || $user->hasPermission($permission);
    }
}
