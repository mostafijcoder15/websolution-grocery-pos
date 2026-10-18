<?php

namespace App\Http\Requests\Reports;

class CustomersReportRequest extends ReportFilterRequest
{
    /** @return array<string, mixed> */
    protected function reportRules(): array
    {
        return [
            'customer_id' => ['nullable', 'integer'],
            'search' => ['nullable', 'string', 'max:120'],
        ];
    }

    /** @return list<string> */
    protected function validatedKeys(): array
    {
        return ['customer_id', 'search'];
    }

    /** @return list<string> */
    protected function integerKeys(): array
    {
        return ['customer_id'];
    }
}
