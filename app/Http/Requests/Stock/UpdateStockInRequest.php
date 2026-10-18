<?php

namespace App\Http\Requests\Stock;

use App\Models\StockIn;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateStockInRequest extends StoreStockInRequest
{
    public function authorize(): bool
    {
        $stockIn = $this->route('stockIn');

        if (! $stockIn instanceof StockIn) {
            return false;
        }

        if ($stockIn->status !== 'draft') {
            return false;
        }

        return $this->user()?->can('update', $stockIn) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('Only draft entries can be edited.');
    }
}
