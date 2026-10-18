<?php

namespace App\Console\Commands;

use App\Services\QuotationService;
use Illuminate\Console\Command;

class MarkQuotationsExpired extends Command
{
    protected $signature = 'quotations:mark-expired
        {--company= : Only process this company ID}
        {--limit=1000 : Maximum quotations to expire in one run}';

    protected $description = 'Mark past-due sent/accepted quotations as expired.';

    public function handle(QuotationService $quotations): int
    {
        $company = $this->option('company') !== null ? (int) $this->option('company') : null;
        $limit = max(1, (int) $this->option('limit'));

        $count = $quotations->syncExpired($company, $limit);

        $this->info("Marked {$count} quotation(s) as expired.");

        return self::SUCCESS;
    }
}
