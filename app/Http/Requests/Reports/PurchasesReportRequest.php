<?php

namespace App\Http\Requests\Reports;

/**
 * Filters for the purchases report.
 *
 * `purchases` has no status column — a purchase is written directly in a
 * settled state and reversed with a compensating `supplier_ledger` entry
 * rather than a cancelled flag. There is therefore deliberately no status
 * filter here; offering one would imply a state machine the schema does not
 * have. Cancellation is instead reflected in `purchases.paid_amount` /
 * `due_amount` and in the supplier ledger.
 */
class PurchasesReportRequest extends ReportFilterRequest
{
    /** @return array<string, mixed> */
    protected function reportRules(): array
    {
        return [
            'supplier_id' => ['nullable', 'integer'],
            'product_id' => ['nullable', 'integer'],
            'category_id' => ['nullable', 'integer'],
            'search' => ['nullable', 'string', 'max:120'],
        ];
    }

    /** @return list<string> */
    protected function validatedKeys(): array
    {
        return ['search', 'supplier_id', 'product_id', 'category_id'];
    }

    /** @return list<string> */
    protected function integerKeys(): array
    {
        return ['supplier_id', 'product_id', 'category_id'];
    }
}
