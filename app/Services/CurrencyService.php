<?php

namespace App\Services;

use App\Models\Company;
use App\Models\Currency;
use App\Models\ExchangeRate;
use App\Models\Payment;
use App\Models\Purchase;
use App\Models\Quotation;
use App\Models\Sale;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CurrencyService
{
    /** @param array<string, mixed> $attributes */
    public function create(array $attributes): Currency
    {
        return DB::transaction(function () use ($attributes): Currency {
            $attributes = $this->normalize($attributes, new Currency);

            if (($attributes['is_base'] ?? false) && ! ($attributes['is_active'] ?? true)) {
                throw ValidationException::withMessages(['is_base' => 'Only an active currency can be set as the base currency.']);
            }

            $currency = new Currency;
            $currency->fill($attributes);
            $currency->save();

            if ($currency->is_base) {
                $this->unsetOtherBaseCurrencies($currency->id);
            }

            return $currency->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(Currency $currency, array $attributes): Currency
    {
        return DB::transaction(function () use ($currency, $attributes): Currency {
            $attributes = $this->normalize($attributes, $currency);

            $isBase = (bool) ($attributes['is_base'] ?? $currency->is_base);
            $isActive = (bool) ($attributes['is_active'] ?? $currency->is_active);

            if ($currency->is_base && $currency->is_active && ! $isActive) {
                throw ValidationException::withMessages(['is_active' => 'Base currency cannot be deactivated. Set another active currency as the base currency first.']);
            }

            if ($currency->is_base && ! $isBase) {
                throw ValidationException::withMessages(['is_base' => 'The base currency cannot be unset. Set another currency as the base currency first.']);
            }

            if ($isBase && ! $isActive) {
                throw ValidationException::withMessages(['is_base' => 'Only an active currency can be set as the base currency.']);
            }

            $attributes['is_base'] = $isBase;
            $attributes['is_active'] = $isActive;
            $currency->fill($attributes);
            $currency->save();

            if ($currency->is_base) {
                $this->unsetOtherBaseCurrencies($currency->id);
            }

            return $currency->refresh();
        });
    }

    public function setBase(Currency $currency): Currency
    {
        return DB::transaction(function () use ($currency): Currency {
            if (! $currency->is_active) {
                throw ValidationException::withMessages(['is_base' => 'Only an active currency can be set as the base currency.']);
            }

            $this->unsetOtherBaseCurrencies($currency->id);
            $currency->update(['is_base' => true]);

            return $currency->refresh();
        });
    }

    public function updateStatus(Currency $currency, bool $active): Currency
    {
        return $this->update($currency, ['is_active' => $active]);
    }

    public function delete(Currency $currency): void
    {
        DB::transaction(function () use ($currency): void {
            if ($currency->is_base) {
                throw ValidationException::withMessages(['code' => 'The base currency cannot be deleted. Set another currency as the base currency first.']);
            }

            $usage = $this->usageCount($currency);
            if ($usage > 0) {
                throw ValidationException::withMessages(['code' => "{$currency->code} cannot be deleted because it is currently being used by existing financial records."]);
            }

            $currency->delete();
        });
    }

    public function usageCount(Currency $currency): int
    {
        return Company::query()->where('currency', $currency->code)->count()
            + Purchase::query()->where('currency_code', $currency->code)->count()
            + Sale::query()->where('currency_code', $currency->code)->count()
            + Payment::query()->where('currency_code', $currency->code)->count()
            + Quotation::query()->where('currency_code', $currency->code)->count()
            + ExchangeRate::query()->where('from_currency', $currency->code)->orWhere('to_currency', $currency->code)->count();
    }

    /** @return array{companies: int, documents: int} */
    public function usageBreakdown(Currency $currency): array
    {
        $companies = Company::query()->where('currency', $currency->code)->count();
        $documents = Purchase::query()->where('currency_code', $currency->code)->count()
            + Sale::query()->where('currency_code', $currency->code)->count()
            + Payment::query()->where('currency_code', $currency->code)->count()
            + Quotation::query()->where('currency_code', $currency->code)->count();

        return ['companies' => $companies, 'documents' => $documents];
    }

    private function unsetOtherBaseCurrencies(int $exceptId): void
    {
        $others = Currency::query()
            ->where('is_base', true)
            ->where('id', '<>', $exceptId)
            ->lockForUpdate()
            ->get();

        if ($others->isNotEmpty()) {
            Currency::query()->whereKey($others->modelKeys())->update(['is_base' => false]);
        }
    }

    /**
     * @param  array<string, mixed>  $attributes
     * @return array<string, mixed>
     */
    private function normalize(array $attributes, Currency $currency): array
    {
        if (array_key_exists('symbol', $attributes) && ! filled($attributes['symbol'])) {
            $attributes['symbol'] = null;
        }

        if (! $currency->exists) {
            $attributes['is_base'] = (bool) ($attributes['is_base'] ?? false);
            $attributes['is_active'] = (bool) ($attributes['is_active'] ?? true);
            $attributes['decimal_places'] = (int) ($attributes['decimal_places'] ?? 2);
        }

        return $attributes;
    }
}
