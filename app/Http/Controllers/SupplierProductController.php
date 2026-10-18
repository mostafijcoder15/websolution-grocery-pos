<?php

namespace App\Http\Controllers;

use App\Http\Requests\Supplier\StoreSupplierProductRequest;
use App\Http\Requests\Supplier\UpdateSupplierProductRequest;
use App\Models\Supplier;
use App\Models\SupplierProduct;
use App\Services\SupplierService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;

class SupplierProductController extends Controller
{
    public function __construct(private readonly SupplierService $supplierService) {}

    public function store(StoreSupplierProductRequest $request, Supplier $supplier): RedirectResponse
    {
        $this->ensureScoped($request, $supplier);

        $this->supplierService->attachProduct($request->user(), $supplier, $request->validated());
        FlashToast::success('Product linked to supplier successfully.');

        return back();
    }

    public function update(UpdateSupplierProductRequest $request, Supplier $supplier, SupplierProduct $link): RedirectResponse
    {
        Gate::authorize('assignProducts', $supplier);
        $this->ensureScoped($request, $supplier);

        $this->supplierService->updateProductLink($request->user(), $supplier, $link, $request->validated());
        FlashToast::success('Supplier product updated successfully.');

        return back();
    }

    public function destroy(Request $request, Supplier $supplier, SupplierProduct $link): RedirectResponse
    {
        Gate::authorize('assignProducts', $supplier);
        $this->ensureScoped($request, $supplier);

        $this->supplierService->detachProduct($request->user(), $supplier, $link);
        FlashToast::success('Product unlinked from supplier successfully.');

        return back();
    }

    public function setPreferred(Request $request, Supplier $supplier, SupplierProduct $link): RedirectResponse
    {
        Gate::authorize('assignProducts', $supplier);
        $this->ensureScoped($request, $supplier);

        $this->supplierService->markPreferred($request->user(), $supplier, $link);
        FlashToast::success('Preferred supplier product updated successfully.');

        return back();
    }

    private function ensureScoped(Request $request, Supplier $supplier): void
    {
        abort_unless($request->user()->company_id === null || $request->user()->company_id === $supplier->company_id, 404);
    }
}
