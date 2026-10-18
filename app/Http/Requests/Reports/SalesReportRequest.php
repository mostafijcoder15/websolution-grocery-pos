<?php

namespace App\Http\Requests\Reports;

/**
 * Filters for the sales report.
 */
class SalesReportRequest extends ReportFilterRequest
{
    /** Transaction channels a POS sale can be recorded under. */
    private const CHANNELS = ['pos'];

    private const PAYMENT_STATUSES = ['paid', 'partial', 'unpaid', 'overpaid'];

    /** @return array<string, mixed> */
    protected function reportRules(): array
    {
        return [
            'cashier_id' => ['nullable', 'integer'],
            'customer_id' => ['nullable', 'integer'],
            'product_id' => ['nullable', 'integer'],
            'channel' => $this->inRule(self::CHANNELS),
            'payment_status' => $this->inRule(self::PAYMENT_STATUSES),
        ];
    }

    /** @return list<string> */
    protected function validatedKeys(): array
    {
        return ['cashier_id', 'customer_id', 'product_id', 'channel', 'payment_status'];
    }

    /** @return list<string> */
    protected function integerKeys(): array
    {
        return ['cashier_id', 'customer_id', 'product_id'];
    }

    /**
     * Empty strings mean "no filter" — the enum-like filters render as
     * absent options in the UI rather than as empty query parameters, and a
     * blank value must not reach a `where` clause.
     *
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function reportFilters(): array
    {
        $filters = parent::reportFilters();

        foreach (['channel', 'payment_status'] as $key) {
            if ($filters[$key] === null || $filters[$key] === '') {
                $filters[$key] = '';
            }
        }

        return $filters;
    }
}
