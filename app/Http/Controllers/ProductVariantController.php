<?php

namespace App\Http\Controllers;

use App\Http\Requests\ProductVariant\StoreProductVariantRequest;
use App\Http\Requests\ProductVariant\UpdateProductVariantRequest;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Services\ProductService;
use App\Support\FlashToast;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;

class ProductVariantController extends Controller
{
    public function __construct(private readonly ProductService $productService) {}

    public function store(StoreProductVariantRequest $request, Product $product): RedirectResponse
    {
        $this->ensureScoped($request, $product);
        $this->productService->createVariant($request->user(), $product, $request->validated());
        FlashToast::success('Variant created successfully.');

        return back();
    }

    public function update(UpdateProductVariantRequest $request, Product $product, ProductVariant $variant): RedirectResponse
    {
        $this->ensureScoped($request, $product);
        abort_unless($variant->product_id === $product->id, 404);
        $this->productService->updateVariant($request->user(), $product, $variant, $request->validated());
        FlashToast::success('Variant updated successfully.');

        return back();
    }

    public function destroy(Request $request, Product $product, ProductVariant $variant): RedirectResponse
    {
        abort_unless($request->user()->can('update', $product), 403);
        $this->ensureScoped($request, $product);
        abort_unless($variant->product_id === $product->id, 404);
        $this->productService->deleteVariant($request->user(), $product, $variant);
        FlashToast::success('Variant deleted successfully.');

        return back();
    }

    private function ensureScoped(Request $request, Product $product): void
    {
        abort_unless($request->user()->isPlatform() || $request->user()->company_id === $product->company_id, 403);
    }
}
