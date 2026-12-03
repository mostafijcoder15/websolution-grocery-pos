<?php

namespace App\Http\Requests\Reports;

use App\Support\ReportScope;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

/**
 * Base contract for every report filter set.
 *
 * Two problems this exists to prevent, both of which are live in the
 * existing report controllers:
 *
 * 1. SCREEN/EXPORT DRIFT. Each report controller parsed the query string
 *    twice — once for the page and once for the CSV — and the two parsers
 *    did not always agree (`SalesReturnController::export()` silently
 *    dropped seven filters its own index applied). A single
 *    {@see reportFilters()} output is shared by `index()` and `export()`, so
 *    they cannot disagree.
 *
 * 2. UNVALIDATED FILTERS. Filters were cast to string and pushed straight
 *    into `where()` clauses, so enum-like values were never whitelisted and
 *    dates were never checked. Validation happens here instead.
 *
 * Authorization is intentionally NOT performed here. Report routes already
 * carry `permission:` middleware and their controllers call
 * `Gate::authorize()`; this class only validates input.
 */
abstract class ReportFilterRequest extends FormRequest
{
    /** Bucketing sizes available to any report that groups by period. */
    public const GRAINS = ['day', 'week', 'month'];

    public function authorize(): bool
    {
        return true;
    }

    /**
     * Filters shared by every report.
     *
     * @return array<string, mixed>
     */
    public function rules(): array
    {
        return array_merge([
            'from' => ['nullable', 'date_format:Y-m-d'],
            'to' => ['nullable', 'date_format:Y-m-d', 'after_or_equal:from'],
            'branch_id' => ['nullable', 'integer'],
            'warehouse_id' => ['nullable', 'integer'],
            'grain' => $this->inRule(self::GRAINS),
            'page' => ['nullable', 'integer', 'min:1'],
            'per_page' => ['nullable', 'integer', 'min:1', 'max:200'],
        ], $this->reportRules());
    }

    /**
     * Report-specific filters. Subclasses override and return only the keys
     * that are meaningful for their data — a stock movement ledger has no
     * cashier, a purchase report has no payment status.
     *
     * @return array<string, mixed>
     */
    protected function reportRules(): array
    {
        return [];
    }

    /**
     * Normalized, validated, tenant-safe filters.
     *
     * `branch_id` is resolved through {@see ReportScope}, which forces a
     * branch-scoped actor back onto their own branch and rejects a branch
     * belonging to another company. Callers therefore never need to think
     * about branch isolation again.
     *
     * @return array<string, mixed>
     */
    public function reportFilters(): array
    {
        /** @var array<string, mixed> $validated */
        $validated = $this->validated();

        $filters = [
            'from' => $validated['from'] ?? $this->defaultFrom(),
            'to' => $validated['to'] ?? $this->defaultTo(),
            'branch_id' => ReportScope::branchId($this->user(), $validated['branch_id'] ?? null),
            'warehouse_id' => $this->intOrNull($validated['warehouse_id'] ?? null),
            'grain' => $validated['grain'] ?? 'day',
        ];

        foreach ($this->validatedKeys() as $key) {
            $filters[$key] = $this->normalize($validated[$key] ?? null, $key);
        }

        return $filters;
    }

    /**
     * Report-specific keys carried through {@see reportFilters()} verbatim.
     *
     * @return list<string>
     */
    protected function validatedKeys(): array
    {
        return [];
    }

    /**
     * Coerce a validated value into the shape the query builder expects.
     * The default keeps strings as trimmed strings.
     */
    protected function normalize(mixed $value, string $key): mixed
    {
        if (in_array($key, $this->integerKeys(), true)) {
            return $this->intOrNull($value);
        }

        return is_string($value) ? trim($value) : $value;
    }

    /**
     * @return list<string>
     */
    protected function integerKeys(): array
    {
        return [];
    }

    /**
     * Convenience for subclasses declaring an enum-like string filter, so a
     * submitted value that is not a real state is rejected instead of being
     * silently coerced to an empty filter.
     *
     * @param  list<string>  $values
     * @return array<int, mixed>
     */
    protected function inRule(array $values): array
    {
        return ['nullable', 'string', Rule::in($values)];
    }

    protected function defaultFrom(): string
    {
        return today()->startOfMonth()->toDateString();
    }

    protected function defaultTo(): string
    {
        return today()->toDateString();
    }

    protected function intOrNull(mixed $value): ?int
    {
        return is_numeric($value) ? (int) $value : null;
    }
}
