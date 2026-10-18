<?php

namespace App\Http\Requests\Reports;

class SuppliersReportRequest extends ReportFilterRequest
{
    /**
     * Ledger entry types written by PurchaseService.
     *
     * @var list<string>
     */
    public const LEDGER_TYPES = ['purchase', 'payment', 'credit', 'debit', 'adjustment', 'opening'];

    /** @return array<string, mixed> */
    protected function reportRules(): array
    {
        return [
            'supplier_id' => ['nullable', 'integer'],
            'type' => $this->inRule(self::LEDGER_TYPES),
            'search' => ['nullable', 'string', 'max:120'],
        ];
    }

    /** @return list<string> */
    protected function validatedKeys(): array
    {
        return ['supplier_id', 'type', 'search'];
    }

    /** @return list<string> */
    protected function integerKeys(): array
    {
        return ['supplier_id'];
    }
}
