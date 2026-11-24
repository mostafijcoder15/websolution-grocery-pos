import { toast } from 'sonner';

export type ApiError = Error & {
    status?: number;
    json?: { message?: string; errors?: Record<string, string[]> };
    sessionExpired?: boolean;
};

/**
 * CSRF token for raw fetch() calls (the POS talks JSON, not Inertia forms).
 *
 * Prefers the `<meta name="csrf-token">` tag; falls back to the encrypted
 * `XSRF-TOKEN` cookie Laravel sets on every web response (the same source
 * axios/Inertia use — the server decrypts it back to the session token).
 */
export function csrfToken(): string {
    const meta = document.querySelector<HTMLMetaElement>(
        'meta[name="csrf-token"]',
    )?.content;
    if (meta && meta.length > 0) return meta;
    return readCookie('XSRF-TOKEN');
}

function readCookie(name: string): string {
    const parts = document.cookie ? document.cookie.split('; ') : [];
    for (const part of parts) {
        const eq = part.indexOf('=');
        if (eq === -1) continue;
        if (part.slice(0, eq).trim() === name) {
            const raw = part.slice(eq + 1);
            try {
                return decodeURIComponent(raw);
            } catch {
                return raw;
            }
        }
    }
    return '';
}

/** First validation message from a Laravel 422 JSON payload, if any. */
export function firstValidationMessage(json: unknown): string | undefined {
    if (typeof json !== 'object' || json === null) return undefined;
    const errors = (json as { errors?: Record<string, string[]> }).errors;
    if (!errors) return undefined;
    const first = Object.values(errors)[0]?.[0];
    return typeof first === 'string' ? first : undefined;
}

function csrfHeaders(): Record<string, string> {
    const headers: Record<string, string> = {};
    const meta = document.querySelector<HTMLMetaElement>(
        'meta[name="csrf-token"]',
    )?.content;
    if (meta) headers['X-CSRF-TOKEN'] = meta;
    const cookie = readCookie('XSRF-TOKEN');
    if (cookie) headers['X-XSRF-TOKEN'] = cookie;
    return headers;
}

/**
 * JSON fetch with correct CSRF headers and POS-friendly failures.
 *
 * - Merges (never drops) caller headers.
 * - 419 (session expired — common on terminals left open all day) shows a
 *   clear message and reloads for a fresh token instead of a dead button.
 */
export async function fetchJson(url: string, init?: RequestInit): Promise<any> {
    const res = await fetch(url, {
        credentials: 'same-origin',
        ...init,
        headers: {
            Accept: 'application/json',
            ...csrfHeaders(),
            ...init?.headers,
        },
    });

    const json = await res.json().catch(() => ({}));

    if (res.status === 419) {
        toast.error('Session expired — reloading POS for a fresh login…');
        window.setTimeout(() => window.location.reload(), 1500);
        const err = new Error('Session expired. Reloading…') as ApiError;
        err.status = 419;
        err.sessionExpired = true;
        throw err;
    }

    if (!res.ok) {
        const err = new Error(
            firstValidationMessage(json) ??
                (json as { message?: string }).message ??
                'Request failed',
        ) as ApiError;
        err.status = res.status;
        err.json = json;
        throw err;
    }

    return json;
}

export function csrfField(): string {
    return csrfToken();
}
