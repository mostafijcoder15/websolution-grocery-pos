<?php

namespace App\Http\Requests\Reports;

/**
 * Filters for the profit & loss statement.
 *
 * Deliberately narrow: a P&L is a whole-tenant statement. Offering cashier,
 * customer or product filters here would produce a figure that looks like a
 * profit statement but is not one, so only the dimensions that actually
 * partition the books are exposed.
 */
class ProfitLossReportRequest extends ReportFilterRequest
{
    /** @return array<string, mixed> */
    protected function reportRules(): array
    {
        return [
            'category_id' => ['nullable', 'integer'],
        ];
    }

    /** @return list<string> */
    protected function validatedKeys(): array
    {
        return ['category_id'];
    }

    /** @return list<string> */
    protected function integerKeys(): array
    {
        return ['category_id'];
    }
}
