<?php

namespace App\Http\Controllers;

use App\Models\Company;
use App\Models\Product;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Gate;
use Inertia\Inertia;
use Inertia\Response;

class ProductLabelController extends Controller
{
    public function index(Request $request): Response
    {
        Gate::authorize('viewAny', Product::class);

        $user = $request->user();
        $company = $user->company_id === null
            ? null
            : Company::query()->whereKey($user->company_id)->first(['id', 'name', 'logo']);

        return Inertia::render('products/print-labels', [
            'company' => $company === null ? null : [
                'id' => $company->id,
                'name' => $company->name,
                'logo_url' => $company->logo === null ? null : asset('storage/'.$company->logo),
            ],
        ]);
    }

    /**
     * Scanner-friendly product lookup for the label printer.
     *
     * Matches names, codes, SKUs and every active barcode so a scan or a
     * typed fragment lands on the same product.
     */
    public function search(Request $request): JsonResponse
    {
        Gate::authorize('viewAny', Product::class);

        $user = $request->user();
        $search = trim((string) $request->query('q', ''));

        $products = Product::query()
            ->with(['unit:id,name,short_code', 'primaryBarcode:id,product_id,code'])
            ->withSum('stockLevels as stock_quantity', 'quantity')
            ->when($user->company_id !== null, fn ($query) => $query->where('products.company_id', $user->company_id))
            ->where('products.is_active', true)
            ->whereNull('products.deleted_at')
            ->when($search !== '', function ($query) use ($search): void {
                $query->where(function ($inner) use ($search): void {
                    $inner->where('products.name', 'like', "%{$search}%")
                        ->orWhere('products.code', 'like', "%{$search}%")
                        ->orWhere('products.sku', 'like', "%{$search}%")
                        ->orWhereHas('barcodes', fn ($barcode) => $barcode
                            ->where('product_barcodes.is_active', true)
                            ->where('product_barcodes.code', 'like', "%{$search}%"));
                });
            })
            ->orderBy('products.name')
            ->limit(24)
            ->get()
            ->map(fn (Product $product): array => [
                'id' => $product->id,
                'name' => $product->name,
                'code' => $product->code,
                'sku' => $product->sku,
                'price' => $product->price,
                'barcode' => $product->primaryBarcode?->code ?? $product->code,
                'barcode_format' => $product->barcode_format,
                'unit' => $product->unit?->short_code ?? $product->unit?->name,
                'stock_quantity' => $product->stock_quantity,
            ])
            ->all();

        return response()->json(['data' => $products]);
    }
}
