<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProductBarcode\StoreProductBarcodeRequest;
use App\Http\Requests\ProductBarcode\UpdateProductBarcodeRequest;
use App\Models\Product;
use App\Models\ProductBarcode;
use App\Services\ProductService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ProductBarcodeController extends Controller
{
    public function __construct(private readonly ProductService $productService) {}

    public function store(StoreProductBarcodeRequest $request, Product $product): RedirectResponse
    {
        $this->ensureScoped($request, $product);
        $this->productService->createBarcode($request->user(), $product, $request->validated());
        FlashToast::success('Barcode added successfully.');

        return back();
    }

    public function update(UpdateProductBarcodeRequest $request, Product $product, ProductBarcode $barcode): RedirectResponse
    {
        $this->ensureScoped($request, $product);
        abort_unless($barcode->product_id === $product->id, 404);
        $this->productService->updateBarcode($request->user(), $product, $barcode, $request->validated());
        FlashToast::success('Barcode updated successfully.');

        return back();
    }

    public function setPrimary(Request $request, Product $product, ProductBarcode $barcode): RedirectResponse
    {
        abort_unless($request->user()->can('update', $product), 403);
        $this->ensureScoped($request, $product);
        abort_unless($barcode->product_id === $product->id, 404);
        $this->productService->setBarcodePrimary($request->user(), $product, $barcode);
        FlashToast::success('Primary barcode updated successfully.');

        return back();
    }

    public function destroy(Request $request, Product $product, ProductBarcode $barcode): RedirectResponse
    {
        abort_unless($request->user()->can('update', $product), 403);
        $this->ensureScoped($request, $product);
        abort_unless($barcode->product_id === $product->id, 404);
        $this->productService->deleteBarcode($request->user(), $product, $barcode);
        FlashToast::success('Barcode removed successfully.');

        return back();
    }

    private function ensureScoped(Request $request, Product $product): void
    {
        abort_unless($request->user()->isPlatform() || $request->user()->company_id === $product->company_id, 403);
    }
}
