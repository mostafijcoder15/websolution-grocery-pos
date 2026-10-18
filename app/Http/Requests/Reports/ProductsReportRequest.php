<?php

namespace App\Http\Requests\Reports;

/**
 * Filters for product performance.
 *
 * Category and brand are applied to the product dimension of the sale line,
 * not the invoice header, so a single invoice touching several categories is
 * attributed correctly to each.
 */
class ProductsReportRequest extends ReportFilterRequest
{
    /** @return array<string, mixed> */
    protected function reportRules(): array
    {
        return [
            'product_id' => ['nullable', 'integer'],
            'category_id' => ['nullable', 'integer'],
            'brand_id' => ['nullable', 'integer'],
            'search' => ['nullable', 'string', 'max:120'],
        ];
    }

    /** @return list<string> */
    protected function validatedKeys(): array
    {
        return ['product_id', 'category_id', 'brand_id', 'search'];
    }

    /** @return list<string> */
    protected function integerKeys(): array
    {
        return ['product_id', 'category_id', 'brand_id'];
    }
}
