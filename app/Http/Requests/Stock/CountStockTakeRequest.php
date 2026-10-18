<?php

namespace App\Http\Requests\Stock;

use App\Models\StockTake;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Foundation\Http\FormRequest;

class CountStockTakeRequest extends FormRequest
{
    public function authorize(): bool
    {
        $take = $this->route('take');

        return $take instanceof StockTake && ($this->user()?->can('count', $take) ?? false);
    }

    protected function failedAuthorization(): void
    {
        throw new AuthorizationException('You do not have permission to count this stock take.');
    }

    /** @return array<string, mixed> */
    public function rules(): array
    {
        return [
            'items' => ['required', 'array', 'min:1', 'max:500'],
            'items.*.take_item_id' => ['nullable', 'integer'],
            'items.*.product_id' => ['nullable', 'integer'],
            'items.*.batch_id' => ['nullable', 'integer'],
            'items.*.physical_quantity' => ['required', 'numeric', 'min:0', 'regex:/^\d{1,12}(\.\d{1,3})?$/'],
        ];
    }
}
