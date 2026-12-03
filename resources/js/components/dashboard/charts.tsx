import { useMemo, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { formatCompact } from './format';

/* ------------------------------------------------------------------ */
/* Card wrapper shared by all dashboard charts                         */
/* ------------------------------------------------------------------ */

export function ChartCard({
    eyebrow,
    title,
    description,
    actions,
    legend,
    children,
    className,
}: {
    eyebrow: string;
    title: string;
    description?: string;
    actions?: ReactNode;
    legend?: { label: string; color: string }[];
    children: ReactNode;
    className?: string;
}) {
    return (
        <section
            className={cn(
                'flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm',
                className,
            )}
        >
            <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 px-5 py-4">
                <div className="min-w-0">
                    <p className="text-[11px] font-semibold tracking-[0.14em] text-slate-400 uppercase">
                        {eyebrow}
                    </p>
                    <h3 className="truncate text-base font-bold tracking-tight text-slate-900">
                        {title}
                    </h3>
                    {description && (
                        <p className="truncate text-[13px] text-slate-500">
                            {description}
                        </p>
                    )}
                </div>
                <div className="flex shrink-0 items-center gap-3">
                    {legend && (
                        <div className="hidden items-center gap-3 sm:flex">
                            {legend.map((item) => (
                                <span
                                    key={item.label}
                                    className="flex items-center gap-1.5 text-xs font-medium text-slate-500"
                                >
                                    <span
                                        className="size-2.5 rounded-sm"
                                        style={{ backgroundColor: item.color }}
                                    />
                                    {item.label}
                                </span>
                            ))}
                        </div>
                    )}
                    {actions}
                </div>
            </div>
            <div className="flex-1 px-4 pt-3 pb-4">{children}</div>
        </section>
    );
}

export function ChartEmpty({ message }: { message: string }) {
    return (
        <div className="flex h-48 flex-col items-center justify-center gap-1 text-center">
            <p className="text-sm font-semibold text-slate-500">
                No data available
            </p>
            <p className="text-[13px] text-slate-400">{message}</p>
        </div>
    );
}

type RangeOption<T extends string> = { label: string; value: T };

export function RangeTabs<T extends string>({
    options,
    value,
    onChange,
}: {
    options: RangeOption<T>[];
    value: T;
    onChange: (value: T) => void;
}) {
    return (
        <div className="flex gap-1 rounded-lg border border-slate-200 bg-slate-50 p-1">
            {options.map((option) => (
                <button
                    key={option.value}
                    type="button"
                    onClick={() => onChange(option.value)}
                    className={cn(
                        'rounded-md px-2.5 py-1 text-xs font-semibold whitespace-nowrap transition-colors',
                        value === option.value
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-500 hover:text-slate-800',
                    )}
                >
                    {option.label}
                </button>
            ))}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Line + area chart (SVG, responsive, hover tooltip)                   */
/* ------------------------------------------------------------------ */

export type LineSeries = {
    key: string;
    label: string;
    color: string;
    values: number[];
};

export function LineAreaChart({
    labels,
    series,
    height = 220,
    tooltipTitle,
    formatValue = formatCompact,
}: {
    labels: string[];
    series: LineSeries[];
    height?: number;
    tooltipTitle?: (index: number) => string;
    formatValue?: (value: number) => string;
}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [hover, setHover] = useState<number | null>(null);

    const width = 640;
    const padding = { top: 12, right: 12, bottom: 26, left: 48 };
    const innerWidth = width - padding.left - padding.right;
    const innerHeight = height - padding.top - padding.bottom;

    const { points, maxValue, ticks } = useMemo(() => {
        const all = series.flatMap((s) => s.values);
        const rawMax = all.length > 0 ? Math.max(...all, 0) : 0;
        const max = rawMax <= 0 ? 1 : rawMax * 1.15;
        const n = Math.max(labels.length, 1);
        const x = (i: number) =>
            n === 1
                ? innerWidth / 2
                : padding.left + (i / (n - 1)) * innerWidth;
        const y = (v: number) =>
            padding.top + innerHeight - (v / max) * innerHeight;
        const pts = series.map((s) =>
            s.values.map((v, i) => ({ x: x(i), y: y(v), v })),
        );
        const tickValues = [0, max * 0.5, max].map((v) => Math.round(v));
        return { points: pts, maxValue: max, ticks: tickValues };
    }, [
        series,
        labels.length,
        innerWidth,
        innerHeight,
        padding.left,
        padding.top,
    ]);

    const hasData = series.some((s) => s.values.some((v) => v > 0));
    if (!hasData) {
        return (
            <ChartEmpty message="No sales data available for this period." />
        );
    }

    const linePath = (pts: { x: number; y: number }[]) =>
        pts
            .map(
                (p, i) =>
                    `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`,
            )
            .join(' ');

    const areaPath = (pts: { x: number; y: number }[]) => {
        if (pts.length === 0) {
            return '';
        }
        const base = padding.top + innerHeight;
        return `${linePath(pts)} L${pts[pts.length - 1].x.toFixed(1)},${base} L${pts[0].x.toFixed(1)},${base} Z`;
    };

    const handleMove = (e: React.MouseEvent<SVGSVGElement>) => {
        const rect = containerRef.current?.getBoundingClientRect();
        if (!rect || labels.length === 0) {
            return;
        }
        const scaleX = width / rect.width;
        const svgX = (e.clientX - rect.left) * scaleX;
        const n = labels.length;
        const ratio = (svgX - padding.left) / innerWidth;
        const index = Math.round(ratio * (n - 1));
        setHover(Math.max(0, Math.min(n - 1, index)));
    };

    const hovered = hover !== null ? points.map((pts) => pts[hover]) : null;
    void maxValue;

    return (
        <div ref={containerRef} className="relative w-full">
            <svg
                viewBox={`0 0 ${width} ${height}`}
                className="block w-full"
                onMouseMove={handleMove}
                onMouseLeave={() => setHover(null)}
                role="img"
            >
                {ticks.map((tick) => {
                    const y =
                        padding.top +
                        innerHeight -
                        (tick / (Math.max(...ticks, 1) || 1)) * innerHeight;
                    return (
                        <g key={tick}>
                            <line
                                x1={padding.left}
                                x2={width - padding.right}
                                y1={y}
                                y2={y}
                                stroke="#e2e8f0"
                                strokeDasharray="3 3"
                            />
                            <text
                                x={padding.left - 8}
                                y={y + 4}
                                textAnchor="end"
                                fontSize="10"
                                fill="#94a3b8"
                            >
                                {tick >= 1000
                                    ? `${Math.round(tick / 1000)}k`
                                    : tick}
                            </text>
                        </g>
                    );
                })}
                {series.map((s, si) => (
                    <path
                        key={`area-${s.key}`}
                        d={areaPath(points[si])}
                        fill={s.color}
                        opacity={0.08}
                    />
                ))}
                {series.map((s, si) => (
                    <path
                        key={`line-${s.key}`}
                        d={linePath(points[si])}
                        fill="none"
                        stroke={s.color}
                        strokeWidth={2.2}
                        strokeLinecap="round"
                        strokeLinejoin="round"
                    />
                ))}
                {hovered?.map((p, si) => (
                    <circle
                        key={si}
                        cx={p.x}
                        cy={p.y}
                        r={4}
                        fill="#fff"
                        stroke={series[si].color}
                        strokeWidth={2.5}
                    />
                ))}
                {labels.map((label, i) =>
                    i % Math.ceil(labels.length / 8) === 0 ? (
                        <text
                            key={label}
                            x={points[0]?.[i]?.x ?? 0}
                            y={height - 8}
                            textAnchor="middle"
                            fontSize="10"
                            fill="#94a3b8"
                        >
                            {label}
                        </text>
                    ) : null,
                )}
            </svg>
            {hover !== null && hovered && (
                <div className="pointer-events-none absolute top-0 left-1/2 z-10 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg">
                    <p className="text-xs font-bold text-slate-900">
                        {tooltipTitle ? tooltipTitle(hover) : labels[hover]}
                    </p>
                    {series.map((s, si) => (
                        <p
                            key={s.key}
                            className="flex items-center gap-1.5 text-xs text-slate-600"
                        >
                            <span
                                className="size-2 rounded-sm"
                                style={{ backgroundColor: s.color }}
                            />
                            {s.label}:{' '}
                            <span className="font-bold">
                                {formatValue(hovered[si].v)}
                            </span>
                        </p>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Grouped vertical bar chart (SVG, responsive, hover tooltip)         */
/* ------------------------------------------------------------------ */

export function GroupedBarChart({
    labels,
    series,
    height = 220,
}: {
    labels: string[];
    series: LineSeries[];
    height?: number;
}) {
    const [hover, setHover] = useState<number | null>(null);

    const width = 640;
    const padding = { top: 12, right: 12, bottom: 26, left: 48 };
    const innerWidth = width - padding.left - padding.right;
    const innerHeight = height - padding.top - padding.bottom;

    const { maxValue, ticks } = useMemo(() => {
        const all = series.flatMap((s) => s.values);
        const rawMax = all.length > 0 ? Math.max(...all, 0) : 0;
        const max = rawMax <= 0 ? 1 : rawMax * 1.15;
        return {
            maxValue: max,
            ticks: [0, max * 0.5, max].map((v) => Math.round(v)),
        };
    }, [series]);

    const hasData = series.some((s) => s.values.some((v) => v > 0));
    if (!hasData) {
        return <ChartEmpty message="No data available for this period." />;
    }

    const n = labels.length;
    const groupWidth = innerWidth / Math.max(n, 1);
    const barWidth = Math.min(
        22,
        (groupWidth - 12) / Math.max(series.length, 1),
    );

    return (
        <div className="relative w-full">
            <svg
                viewBox={`0 0 ${width} ${height}`}
                className="block w-full"
                role="img"
            >
                {ticks.map((tick) => {
                    const y =
                        padding.top +
                        innerHeight -
                        (tick / (Math.max(...ticks, 1) || 1)) * innerHeight;
                    return (
                        <g key={tick}>
                            <line
                                x1={padding.left}
                                x2={width - padding.right}
                                y1={y}
                                y2={y}
                                stroke="#e2e8f0"
                                strokeDasharray="3 3"
                            />
                            <text
                                x={padding.left - 8}
                                y={y + 4}
                                textAnchor="end"
                                fontSize="10"
                                fill="#94a3b8"
                            >
                                {tick >= 1000
                                    ? `${Math.round(tick / 1000)}k`
                                    : tick}
                            </text>
                        </g>
                    );
                })}
                {labels.map((label, i) => {
                    const groupX = padding.left + i * groupWidth;
                    return (
                        <g
                            key={label}
                            onMouseEnter={() => setHover(i)}
                            onMouseLeave={() => setHover(null)}
                        >
                            <rect
                                x={groupX}
                                y={padding.top}
                                width={groupWidth}
                                height={innerHeight}
                                fill={hover === i ? '#f1f5f9' : 'transparent'}
                                rx={4}
                            />
                            {series.map((s, si) => {
                                const v = s.values[i] ?? 0;
                                const h = (v / maxValue) * innerHeight;
                                const totalBars = series.length * barWidth;
                                const x =
                                    groupX +
                                    (groupWidth - totalBars) / 2 +
                                    si * barWidth;
                                return (
                                    <rect
                                        key={s.key}
                                        x={x}
                                        y={padding.top + innerHeight - h}
                                        width={Math.max(barWidth - 3, 2)}
                                        height={Math.max(h, v > 0 ? 2 : 0)}
                                        rx={2.5}
                                        fill={s.color}
                                        opacity={
                                            hover === null || hover === i
                                                ? 1
                                                : 0.45
                                        }
                                    />
                                );
                            })}
                            <text
                                x={groupX + groupWidth / 2}
                                y={height - 8}
                                textAnchor="middle"
                                fontSize="10"
                                fill="#94a3b8"
                            >
                                {label}
                            </text>
                        </g>
                    );
                })}
            </svg>
            {hover !== null && (
                <div className="pointer-events-none absolute top-0 left-1/2 z-10 -translate-x-1/2 rounded-lg border border-slate-200 bg-white px-3 py-2 shadow-lg">
                    <p className="text-xs font-bold text-slate-900">
                        {labels[hover]}
                    </p>
                    {series.map((s) => (
                        <p
                            key={s.key}
                            className="flex items-center gap-1.5 text-xs text-slate-600"
                        >
                            <span
                                className="size-2 rounded-sm"
                                style={{ backgroundColor: s.color }}
                            />
                            {s.label}:{' '}
                            <span className="font-bold">
                                {formatCompact(s.values[hover] ?? 0)}
                            </span>
                        </p>
                    ))}
                </div>
            )}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Mini sparkline for KPI cards                                        */
/* ------------------------------------------------------------------ */

export function MiniSparkline({
    values,
    color = '#2f4f7a',
    width = 96,
    height = 30,
}: {
    values: number[];
    color?: string;
    width?: number;
    height?: number;
}) {
    const max = Math.max(...values, 0);
    if (max <= 0 || values.length < 2) {
        return <div style={{ width, height }} />;
    }
    const stepX = width / (values.length - 1);
    const pts = values.map(
        (v, i) =>
            `${(i * stepX).toFixed(1)},${(height - 3 - (v / max) * (height - 6)).toFixed(1)}`,
    );
    return (
        <svg width={width} height={height} className="block" aria-hidden>
            <polyline
                points={pts.join(' ')}
                fill="none"
                stroke={color}
                strokeWidth={1.8}
                strokeLinecap="round"
                strokeLinejoin="round"
            />
            <circle
                cx={width}
                cy={
                    height -
                    3 -
                    (values[values.length - 1] / max) * (height - 6)
                }
                r={2.5}
                fill={color}
            />
        </svg>
    );
}
