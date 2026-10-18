<?php

namespace App\Http\Requests\Reports;

use App\Support\DeadStockClassifier;

/**
 * Filters for the live dead stock report.
 *
 * The inactivity period is the report's primary control and is validated
 * rather than silently defaulted, so a typo cannot quietly change the
 * meaning of every figure on the page.
 */
class DeadStockReportRequest extends ReportFilterRequest
{
    /** @return array<string, mixed> */
    protected function reportRules(): array
    {
        return [
            'inactivity_days' => ['nullable', 'integer', 'min:1', 'max:3650'],
            'low_turnover_qty' => ['nullable', 'integer', 'min:0', 'max:1000'],
            'product_id' => ['nullable', 'integer'],
            'category_id' => ['nullable', 'integer'],
            'brand_id' => ['nullable', 'integer'],
            'class' => $this->inRule(DeadStockClassifier::CLASSES),
            'product_status' => $this->inRule(['active', 'inactive', 'archived']),
            'never_sold' => ['nullable', 'boolean'],
            'no_movement' => ['nullable', 'boolean'],
            'min_stock' => ['nullable', 'numeric', 'min:0'],
            'min_value' => ['nullable', 'numeric', 'min:0'],
            'max_value' => ['nullable', 'numeric', 'min:0'],
            'search' => ['nullable', 'string', 'max:120'],
            'sort' => $this->inRule(['value_desc', 'value_asc', 'inactive_desc', 'inactive_asc', 'stock_desc', 'product']),
        ];
    }

    /** @return list<string> */
    protected function validatedKeys(): array
    {
        return [
            'inactivity_days',
            'low_turnover_qty',
            'product_id',
            'category_id',
            'brand_id',
            'class',
            'product_status',
            'never_sold',
            'no_movement',
            'min_stock',
            'min_value',
            'max_value',
            'search',
            'sort',
        ];
    }

    /** @return list<string> */
    protected function integerKeys(): array
    {
        return ['inactivity_days', 'low_turnover_qty', 'product_id', 'category_id', 'brand_id'];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function reportFilters(): array
    {
        $filters = parent::reportFilters();

        foreach (['class', 'product_status', 'sort'] as $key) {
            if ($filters[$key] === null || $filters[$key] === '') {
                $filters[$key] = '';
            }
        }

        foreach (['never_sold', 'no_movement'] as $key) {
            $filters[$key] = filter_var($filters[$key] ?? false, FILTER_VALIDATE_BOOLEAN);
        }

        $filters['min_stock'] = $filters['min_stock'] !== null ? (float) $filters['min_stock'] : null;
        $filters['min_value'] = $filters['min_value'] !== null ? (float) $filters['min_value'] : null;
        $filters['max_value'] = $filters['max_value'] !== null ? (float) $filters['max_value'] : null;

        $filters['sort'] = $filters['sort'] !== '' ? $filters['sort'] : 'value_desc';

        return $filters;
    }
}
