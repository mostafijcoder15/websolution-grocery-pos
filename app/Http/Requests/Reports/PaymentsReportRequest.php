<?php

namespace App\Http\Requests\Reports;

use App\Services\PaymentsReportService;

/**
 * Filters for the payments report.
 *
 * No customer filter: `payments.party_type` is 'customer' for both POS
 * tender and due collection alike, so filtering by party would not isolate
 * anything meaningful (see PaymentsReportService for the full gap).
 */
class PaymentsReportRequest extends ReportFilterRequest
{
    /** @return array<string, mixed> */
    protected function reportRules(): array
    {
        return [
            'method' => $this->inRule(PaymentsReportService::methods()),
            'direction' => $this->inRule(['in', 'out']),
            'paid_by' => ['nullable', 'integer'],
            'supplier_id' => ['nullable', 'integer'],
        ];
    }

    /** @return list<string> */
    protected function validatedKeys(): array
    {
        return ['method', 'direction', 'supplier_id'];
    }

    /** @return list<string> */
    protected function integerKeys(): array
    {
        return ['paid_by', 'supplier_id'];
    }

    /**
     * @param  array<string, mixed>  $filters
     * @return array<string, mixed>
     */
    public function reportFilters(): array
    {
        $filters = parent::reportFilters();

        foreach (['method', 'direction'] as $key) {
            if ($filters[$key] === null || $filters[$key] === '') {
                $filters[$key] = '';
            }
        }

        return $filters;
    }
}
