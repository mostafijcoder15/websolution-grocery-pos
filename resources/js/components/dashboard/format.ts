/** Shared formatting helpers for dashboard figures (BDT Taka). */

const currencyFormatter = new Intl.NumberFormat('en-BD', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
});

const currencyExactFormatter = new Intl.NumberFormat('en-BD', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
});

const numberFormatter = new Intl.NumberFormat('en-BD');

export function formatCurrency(value: number | null | undefined): string {
    return `৳${currencyFormatter.format(value ?? 0)}`;
}

export function formatCurrencyExact(value: number | null | undefined): string {
    return `৳${currencyExactFormatter.format(value ?? 0)}`;
}

export function formatNumber(value: number | null | undefined): string {
    return numberFormatter.format(value ?? 0);
}

export function formatQty(value: number | null | undefined): string {
    const v = value ?? 0;
    return Number.isInteger(v)
        ? numberFormatter.format(v)
        : v.toFixed(2).replace(/\.?0+$/, '');
}

export function formatPercent(value: number | null | undefined): string {
    const v = value ?? 0;
    return `${v > 0 ? '+' : ''}${v.toFixed(1)}%`;
}

export function formatCompact(value: number | null | undefined): string {
    const v = value ?? 0;
    if (Math.abs(v) >= 1_000_000) {
        return `৳${(v / 1_000_000).toFixed(1)}M`;
    }
    if (Math.abs(v) >= 1_000) {
        return `৳${(v / 1_000).toFixed(1)}k`;
    }
    return formatCurrency(v);
}
