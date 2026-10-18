<?php

namespace App\Http\Controllers;

use App\Models\StockLevel;
use App\Services\StockAlertService;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class StockAlertController extends Controller
{
    public const TYPES = StockAlertService::TYPES;

    public function __construct(private readonly StockAlertService $alerts) {}

    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', StockLevel::class);

        $user = $request->user();

        $filters = [
            'search' => trim((string) $request->query('search', '')),
            'type' => $request->query('type'),
            'warehouse' => $request->query('warehouse'),
            'branch' => $request->query('branch'),
            'category' => $request->query('category'),
            'brand' => $request->query('brand'),
            'sort' => $request->query('sort'),
        ];

        return Inertia::render('inventory/alerts/index', [
            'alerts' => $this->alerts->paginate($user->company_id, $filters),
            'filters' => $filters,
            'summary' => $this->alerts->summary($user->company_id, $filters),
            'warehouseOptions' => $this->alerts->warehouseOptions($user->company_id),
            'branchOptions' => $this->alerts->branchOptions($user->company_id),
            'categoryOptions' => $this->alerts->categoryOptions($user->company_id),
            'brandOptions' => $this->alerts->brandOptions($user->company_id),
        ]);
    }
}
