<?php

namespace App\Http\Requests\Stock;

use App\Models\StockOut;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateStockOutRequest extends StoreStockOutRequest
{
    public function authorize(): bool
    {
        $stockOut = $this->route('stockOut');

        if (! $stockOut instanceof StockOut) {
            return false;
        }

        if ($stockOut->status !== 'draft') {
            return false;
        }

        return $this->user()?->can('update', $stockOut) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('Only draft stock outs can be edited.');
    }
}
