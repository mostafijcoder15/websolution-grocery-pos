<?php

namespace App\Services;

use App\Models\Product;
use App\Models\Unit;
use App\Models\UnitConversion;
use App\Models\User;
use App\Support\AuditLogger;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class UnitConversionService
{
    /** @param array<string, mixed> $attributes */
    public function create(User $actor, array $attributes): UnitConversion
    {
        return DB::transaction(function () use ($actor, $attributes): UnitConversion {
            $companyId = $this->resolveCompanyId($actor, $attributes['company_id'] ?? null);

            $fromUnit = $this->resolveUnit($companyId, $attributes['from_unit_id'] ?? null, 'from_unit_id');
            $toUnit = $this->resolveUnit($companyId, $attributes['to_unit_id'] ?? null, 'to_unit_id');
            $product = $this->resolveProduct($companyId, $attributes['product_id'] ?? null);

            $this->assertCompatible($fromUnit, $toUnit);
            $this->assertUnique($companyId, $product?->id, $fromUnit->id, $toUnit->id);

            $conversion = new UnitConversion;
            $conversion->company_id = $companyId;
            $conversion->product_id = $product?->id;
            $conversion->from_unit_id = $fromUnit->id;
            $conversion->to_unit_id = $toUnit->id;
            $conversion->factor = $attributes['factor'];
            $conversion->save();

            AuditLogger::record($actor, 'Conversion Created', 'unit_conversion', $conversion->id, $companyId, $actor->branch_id, [], $conversion->fresh()?->toArray() ?? []);

            return $conversion->refresh();
        });
    }

    /** @param array<string, mixed> $attributes */
    public function update(User $actor, UnitConversion $conversion, array $attributes): UnitConversion
    {
        return DB::transaction(function () use ($actor, $conversion, $attributes): UnitConversion {
            $old = $conversion->toArray();
            $companyId = $conversion->company_id;

            $fromUnit = array_key_exists('from_unit_id', $attributes)
                ? $this->resolveUnit($companyId, $attributes['from_unit_id'], 'from_unit_id', $conversion->from_unit_id)
                : $conversion->fromUnit;
            $toUnit = array_key_exists('to_unit_id', $attributes)
                ? $this->resolveUnit($companyId, $attributes['to_unit_id'], 'to_unit_id', $conversion->to_unit_id)
                : $conversion->toUnit;
            $product = array_key_exists('product_id', $attributes)
                ? $this->resolveProduct($companyId, $attributes['product_id'])
                : $conversion->product;

            $this->assertCompatible($fromUnit, $toUnit);
            $this->assertUnique($companyId, $product?->id, $fromUnit->id, $toUnit->id, $conversion->id);

            $conversion->product_id = $product?->id;
            $conversion->from_unit_id = $fromUnit->id;
            $conversion->to_unit_id = $toUnit->id;

            if (array_key_exists('factor', $attributes)) {
                $conversion->factor = $attributes['factor'];
            }

            $conversion->save();

            $changes = array_diff_assoc($conversion->fresh()->toArray(), $old);
            AuditLogger::record($actor, 'Conversion Updated', 'unit_conversion', $conversion->id, $companyId, $actor->branch_id, $old, $changes);

            return $conversion->refresh();
        });
    }

    public function delete(User $actor, UnitConversion $conversion): void
    {
        DB::transaction(function () use ($actor, $conversion): void {
            $old = $conversion->toArray();
            $companyId = $conversion->company_id;
            $conversionId = $conversion->id;

            $conversion->delete();

            AuditLogger::record($actor, 'Conversion Deleted', 'unit_conversion', $conversionId, $companyId, $actor->branch_id, $old, []);
        });
    }

    /**
     * Find the applicable conversion for a product and unit pair.
     * Product-specific rules win over company-wide rules.
     */
    public function resolve(int $companyId, ?int $productId, int $fromUnitId, int $toUnitId): ?UnitConversion
    {
        if ($productId !== null) {
            $specific = UnitConversion::query()
                ->forCompany($companyId)
                ->where('product_id', $productId)
                ->where('from_unit_id', $fromUnitId)
                ->where('to_unit_id', $toUnitId)
                ->first();

            if ($specific !== null) {
                return $specific;
            }
        }

        return UnitConversion::query()
            ->forCompany($companyId)
            ->companyWide()
            ->where('from_unit_id', $fromUnitId)
            ->where('to_unit_id', $toUnitId)
            ->first();
    }

    /**
     * Convert a quantity using decimal-safe arithmetic.
     * Returns the converted quantity as a numeric string with the target
     * unit's decimal precision applied (no premature float rounding:
     * bcmul keeps full factor scale, then rounds once to target precision).
     *
     * @throws ValidationException when no conversion rule applies.
     */
    public function convert(int $companyId, ?int $productId, int $fromUnitId, int $toUnitId, string|int|float $quantity): string
    {
        if ($fromUnitId === $toUnitId) {
            return $this->roundToPrecision((string) $quantity, $this->targetPrecision($companyId, $toUnitId));
        }

        $conversion = $this->resolve($companyId, $productId, $fromUnitId, $toUnitId);

        if ($conversion === null) {
            throw ValidationException::withMessages([
                'conversion' => 'No conversion rule is defined for the selected units.',
            ]);
        }

        $raw = bcmul((string) $quantity, (string) $conversion->factor, 8);

        return $this->roundToPrecision($raw, $this->targetPrecision($companyId, $toUnitId));
    }

    /**
     * Reverse factor derived mathematically (1 / factor) at factor scale.
     * Reverse rules are never stored; see §26 of the module spec.
     */
    public function reverseFactor(UnitConversion $conversion): string
    {
        return bcdiv('1', (string) $conversion->factor, 8);
    }

    private function targetPrecision(int $companyId, int $unitId): int
    {
        return (int) (Unit::query()->forCompany($companyId)->whereKey($unitId)->value('decimal_places') ?? 0);
    }

    private function roundToPrecision(string $value, int $places): string
    {
        $places = max(0, min(6, $places));

        if ($places === 0) {
            return (string) (int) round((float) $value);
        }

        return number_format(round((float) $value, $places), $places, '.', '');
    }

    private function resolveCompanyId(User $actor, mixed $requested): int
    {
        if ($actor->company_id !== null) {
            return $actor->company_id;
        }

        $companyId = (int) ($requested ?? 0);
        abort_unless($companyId > 0, 422, 'A company must be selected.');

        return $companyId;
    }

    private function resolveUnit(int $companyId, mixed $unitId, string $field, ?int $keepId = null): Unit
    {
        $unit = Unit::query()->forCompany($companyId)->whereKey((int) ($unitId ?? 0))->first();

        abort_unless($unit !== null, 422, 'The selected unit is not available for this company.');

        // An existing rule keeps working when its unit later becomes
        // inactive; only *new* selections must use active units.
        if (! $unit->is_active && $unit->id !== $keepId) {
            throw ValidationException::withMessages([
                $field => 'The selected unit is inactive and cannot be used in a new conversion rule.',
            ]);
        }

        return $unit;
    }

    private function resolveProduct(int $companyId, mixed $productId): ?Product
    {
        if ($productId === null || $productId === '' || (int) $productId === 0) {
            return null;
        }

        $product = Product::query()
            ->where('company_id', $companyId)
            ->whereKey((int) $productId)
            ->first();

        abort_unless($product !== null, 422, 'The selected product is not available for this company.');

        return $product;
    }

    private function assertCompatible(Unit $fromUnit, Unit $toUnit): void
    {
        if ($fromUnit->id === $toUnit->id) {
            throw ValidationException::withMessages([
                'to_unit_id' => 'From Unit and To Unit must be different.',
            ]);
        }

        // Cross-type conversions need product-specific physical semantics;
        // only same-base-type pairs convert directly.
        if (($fromUnit->base_type ?? 'discrete') !== ($toUnit->base_type ?? 'discrete')) {
            throw ValidationException::withMessages([
                'to_unit_id' => "Units of type '{$fromUnit->base_type}' cannot convert directly to '{$toUnit->base_type}'. Conversions are allowed within the same base type.",
            ]);
        }
    }

    private function assertUnique(int $companyId, ?int $productId, int $fromUnitId, int $toUnitId, ?int $ignoreId = null): void
    {
        $exists = UnitConversion::query()
            ->forCompany($companyId)
            ->when($productId === null, fn ($query) => $query->whereNull('product_id'), fn ($query) => $query->where('product_id', $productId))
            ->where('from_unit_id', $fromUnitId)
            ->where('to_unit_id', $toUnitId)
            ->when($ignoreId !== null, fn ($query) => $query->where('id', '<>', $ignoreId))
            ->exists();

        if ($exists) {
            throw ValidationException::withMessages([
                'from_unit_id' => 'A conversion for this unit pair already exists.',
            ]);
        }
    }
}
