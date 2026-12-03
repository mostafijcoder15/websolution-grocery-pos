import { cn } from "@/lib/utils";

/**
 * Thin proportional bar used by the ranked breakdowns (products, categories,
 * branches). It is purely visual: the numeric value is always rendered next to
 * it, so it is hidden from assistive technology.
 */
export function ShareBar({
    value,
    max,
    color = "#1b5bb5",
    className,
}: {
    value: number;
    max: number;
    color?: string;
    className?: string;
}) {
    const width = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;

    return (
        <div
            aria-hidden="true"
            className={cn("h-1.5 w-full overflow-hidden rounded-full bg-slate-100", className)}
        >
            <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{ width: `${width}%`, backgroundColor: color }}
            />
        </div>
    );
}

export type DonutSlice = {
    key: string;
    label: string;
    value: number;
    color: string;
    meta?: string;
};

/**
 * Payment-method donut rendered as an SVG ring of dashed segments, with the
 * collected total in the middle. A hand-rolled ring keeps the report page off
 * a chart dependency while matching the rest of the dashboard's SVG charts.
 */
export function PaymentDonut({
    slices,
    total,
    formatValue,
    centerLabel = "Collected",
}: {
    slices: DonutSlice[];
    total: number;
    formatValue: (value: number) => string;
    centerLabel?: string;
}) {
    const size = 168;
    const thickness = 18;
    const radius = (size - thickness) / 2;
    const circumference = 2 * Math.PI * radius;
    const sum = slices.reduce((carry, slice) => carry + slice.value, 0);
    const safeTotal = sum > 0 ? sum : 1;

    let offset = 0;

    return (
        <div className="flex w-full flex-col items-center gap-5 sm:flex-row">
            <div className="relative shrink-0">
                <svg
                    viewBox={`0 0 ${size} ${size}`}
                    className="size-40 -rotate-90"
                    role="img"
                    aria-label={`${centerLabel}: ${formatValue(total)}`}
                >
                    <circle
                        cx={size / 2}
                        cy={size / 2}
                        r={radius}
                        fill="none"
                        stroke="#f1f5f9"
                        strokeWidth={thickness}
                    />

                    {slices.map((slice) => {
                        const length = (slice.value / safeTotal) * circumference;
                        const circle = (
                            <circle
                                key={slice.key}
                                cx={size / 2}
                                cy={size / 2}
                                r={radius}
                                fill="none"
                                stroke={slice.color}
                                strokeWidth={thickness}
                                strokeDasharray={`${length} ${circumference - length}`}
                                strokeDashoffset={-offset}
                            />
                        );

                        offset += length;

                        return circle;
                    })}
                </svg>

                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                    <span className="text-[10px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                        {centerLabel}
                    </span>
                    <span className="mt-0.5 max-w-28 truncate font-mono text-[15px] font-bold text-slate-900">
                        {formatValue(total)}
                    </span>
                </div>
            </div>

            <ul className="w-full min-w-0 flex-1 space-y-3">
                {slices.map((slice) => {
                    const share = (slice.value / safeTotal) * 100;

                    return (
                        <li key={slice.key} className="flex items-center justify-between gap-3">
                            <span className="flex min-w-0 items-center gap-2">
                                <span
                                    className="size-2.5 shrink-0 rounded-sm"
                                    style={{ backgroundColor: slice.color }}
                                />
                                <span className="truncate text-[13px] font-semibold text-slate-700">
                                    {slice.label}
                                </span>
                            </span>
                            <span className="shrink-0 text-right">
                                <span className="block font-mono text-[13px] font-bold text-slate-900">
                                    {formatValue(slice.value)}
                                </span>
                                <span className="block text-[11px] text-slate-400">
                                    {share.toFixed(share >= 10 ? 0 : 1)}%
                                    {slice.meta ? ` · ${slice.meta}` : ""}
                                </span>
                            </span>
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

/** Rank chip shared by the product and cashier leaderboards. */
export function RankBadge({ rank }: { rank: number }) {
    return (
        <span
            className={cn(
                "flex size-6 shrink-0 items-center justify-center rounded-md font-mono text-[11px] font-bold",
                rank === 1 && "bg-amber-100 text-amber-800",
                rank === 2 && "bg-slate-200 text-slate-600",
                rank === 3 && "bg-orange-100 text-orange-700",
                rank > 3 && "bg-slate-100 text-slate-400",
            )}
        >
            {rank}
        </span>
    );
}

/** Initials avatar for cashier and customer lists. */
export function InitialsAvatar({ name, className }: { name: string; className?: string }) {
    const initials = name
        .split(" ")
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join("");

    return (
        <span
            aria-hidden="true"
            className={cn(
                "flex size-9 shrink-0 items-center justify-center rounded-full bg-[#1e3a5f]/10 text-[11px] font-bold text-[#1e3a5f]",
                className,
            )}
        >
            {initials || "?"}
        </span>
    );
}
