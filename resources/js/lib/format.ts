import { usePage } from '@inertiajs/react';
import type { Auth } from '@/types/auth';

/**
 * Shared formatting helpers.
 *
 * Money is formatted from the tenant's own `companies.currency`. The
 * application stores transaction amounts unconverted (see `sales.currency_rate`
 * and `payments.exchange_rate`, which are pinned at 1.0), so a report must
 * render amounts in the owning company's currency and must never imply a
 * conversion took place.
 *
 * Formatting is intentionally locale-driven off the currency's usual region
 * rather than a hard-coded `en-BD`, because tenants in this installation do
 * not all trade in the same currency.
 */

/** Used when no tenant is resolved (platform users, unauthenticated shells). */
export const FALLBACK_CURRENCY = 'USD';

export type FormatContext = {
    currency: string;
    locale: string;
};

const regionByCurrency: Record<string, string> = {
    BDT: 'en-BD',
    USD: 'en-US',
    EUR: 'de-DE',
    GBP: 'en-GB',
    INR: 'en-IN',
    SAR: 'ar-SA',
    AED: 'ar-AE',
    MYR: 'ms-MY',
    IDR: 'id-ID',
    PHP: 'en-PH',
    NGN: 'en-NG',
    KES: 'en-KE',
    ZAR: 'en-ZA',
    AUD: 'en-AU',
    CAD: 'en-CA',
};

export function localeForCurrency(currency: string): string {
    return regionByCurrency[currency.toUpperCase()] ?? 'en-US';
}

export function currencySymbol(currency: string): string {
    const parts = new Intl.NumberFormat(localeForCurrency(currency), {
        style: 'currency',
        currency,
        currencyDisplay: 'narrowSymbol',
    }).formatToParts(0);

    return parts.find((part) => part.type === 'currency')?.value ?? currency;
}

function moneyFormatter(
    context: FormatContext,
    maximumFractionDigits: number,
): Intl.NumberFormat {
    return new Intl.NumberFormat(context.locale, {
        style: 'currency',
        currency: context.currency,
        minimumFractionDigits: 0,
        maximumFractionDigits,
    });
}

/**
 * Whole-unit money, for KPI tiles and axis labels where cents are noise.
 */
export function formatMoney(
    value: number | string | null | undefined,
    context: FormatContext,
): string {
    return moneyFormatter(context, 0).format(toNumber(value));
}

/**
 * Money with cents, for ledgers and totals that must reconcile exactly.
 */
export function formatMoneyExact(
    value: number | string | null | undefined,
    context: FormatContext,
): string {
    return moneyFormatter(context, 2).format(toNumber(value));
}

export function formatNumber(
    value: number | string | null | undefined,
    context: FormatContext,
): string {
    return new Intl.NumberFormat(context.locale).format(toNumber(value));
}

/**
 * Quantities are decimal(15,3): show integers plainly and trim the zeros off
 * fractions rather than padding every line item to three decimals.
 */
export function formatQty(
    value: number | string | null | undefined,
    context: FormatContext,
): string {
    const numeric = toNumber(value);

    if (Number.isInteger(numeric)) {
        return new Intl.NumberFormat(context.locale).format(numeric);
    }

    return new Intl.NumberFormat(context.locale, {
        maximumFractionDigits: 3,
    }).format(numeric);
}

export function formatPercent(
    value: number | string | null | undefined,
    digits = 1,
): string {
    return `${toNumber(value).toFixed(digits)}%`;
}

export function formatDate(
    value: string | null | undefined,
    context: FormatContext,
): string {
    if (!value) {
        return '—';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '—';
    }

    return new Intl.DateTimeFormat(context.locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
    }).format(date);
}

export function formatDateTime(
    value: string | null | undefined,
    context: FormatContext,
): string {
    if (!value) {
        return '—';
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
        return '—';
    }

    return new Intl.DateTimeFormat(context.locale, {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    }).format(date);
}

export type Formatters = {
    context: FormatContext;
    money: (value: number | string | null | undefined) => string;
    moneyExact: (value: number | string | null | undefined) => string;
    number: (value: number | string | null | undefined) => string;
    qty: (value: number | string | null | undefined) => string;
    percent: (
        value: number | string | null | undefined,
        digits?: number,
    ) => string;
    date: (value: string | null | undefined) => string;
    dateTime: (value: string | null | undefined) => string;
};

/**
 * Formatters bound to the current tenant.
 *
 * Prefer this over the bare functions so a page can never render a USD
 * amount with a BDT symbol.
 */
export function useFormatters(): Formatters {
    const company = (usePage().props.auth as Auth | undefined)?.company;
    const currency = company?.currency?.toUpperCase() || FALLBACK_CURRENCY;
    const context: FormatContext = {
        currency,
        locale: localeForCurrency(currency),
    };

    return {
        context,
        money: (value) => formatMoney(value, context),
        moneyExact: (value) => formatMoneyExact(value, context),
        number: (value) => formatNumber(value, context),
        qty: (value) => formatQty(value, context),
        percent: (value, digits) => formatPercent(value, digits),
        date: (value) => formatDate(value, context),
        dateTime: (value) => formatDateTime(value, context),
    };
}

/**
 * Decimal columns arrive from the database as strings ("500.00"). Coerce
 * without letting a malformed value render as NaN in a financial figure.
 */
function toNumber(value: number | string | null | undefined): number {
    if (value === null || value === undefined || value === '') {
        return 0;
    }

    const numeric = typeof value === 'number' ? value : Number(value);

    return Number.isFinite(numeric) ? numeric : 0;
}
