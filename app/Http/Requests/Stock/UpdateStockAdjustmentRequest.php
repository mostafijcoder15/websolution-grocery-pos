<?php

namespace App\Http\Requests\Stock;

use App\Models\StockAdjustment;
use Illuminate\Auth\Access\AuthorizationException;

class UpdateStockAdjustmentRequest extends StoreStockAdjustmentRequest
{
    public function authorize(): bool
    {
        $adjustment = $this->route('adjustment');

        if (! $adjustment instanceof StockAdjustment) {
            return false;
        }

        if ($adjustment->status !== 'draft') {
            return false;
        }

        return $this->user()?->can('update', $adjustment) ?? false;
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('Only draft adjustments can be edited.');
    }
}
