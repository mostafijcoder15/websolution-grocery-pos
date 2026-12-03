import { useMemo } from 'react';
import { cn } from '@/lib/utils';

/**
 * Code 128 module patterns (bar/space widths, alternating, starting with a
 * bar). Indices 0-102 are data/checksum characters encoded as 6 widths,
 * 103-105 are the start codes, and 106 is the 7-width stop pattern.
 */
const CODE128_PATTERNS = [
    '212222',
    '222122',
    '222221',
    '121223',
    '121322',
    '131222',
    '122213',
    '122312',
    '132212',
    '221213',
    '221312',
    '231212',
    '112232',
    '122132',
    '122231',
    '113222',
    '123122',
    '123221',
    '223211',
    '221132',
    '221231',
    '213212',
    '223112',
    '312131',
    '311222',
    '321122',
    '321221',
    '312212',
    '322112',
    '322211',
    '212123',
    '212321',
    '232121',
    '111323',
    '131123',
    '131321',
    '112313',
    '132113',
    '132311',
    '211313',
    '231113',
    '231311',
    '112133',
    '112331',
    '132131',
    '113123',
    '113321',
    '133121',
    '313121',
    '211331',
    '231131',
    '213113',
    '213311',
    '213131',
    '311123',
    '311321',
    '331121',
    '312113',
    '312311',
    '332111',
    '314111',
    '221411',
    '431111',
    '111224',
    '111422',
    '121124',
    '121421',
    '141122',
    '141221',
    '112214',
    '112412',
    '122114',
    '122411',
    '142112',
    '142211',
    '241211',
    '221114',
    '413111',
    '241112',
    '134111',
    '111242',
    '121142',
    '121241',
    '114212',
    '124112',
    '124211',
    '411212',
    '421112',
    '421211',
    '212141',
    '214121',
    '412121',
    '111143',
    '111341',
    '131141',
    '114113',
    '114311',
    '411113',
    '411311',
    '113141',
    '114131',
    '311141',
    '411131',
    '211412',
    '211214',
    '211232',
    '2331112',
];

const START_B = 104;
const START_C = 105;
const CODE_B = 100;
const STOP = 106;

/**
 * Encode a value the way retail scanners expect: numeric strings use the
 * compact double-density Code C mode, everything else falls back to Code B.
 *
 * @returns the data/start/checksum/stop codes, or null when the value
 *          contains characters Code 128 cannot represent.
 */
function encode(value: string): number[] | null {
    if (value.length === 0) {
        return null;
    }

    const codes: number[] = [];
    const digitsOnly = /^[0-9]+$/.test(value);

    if (digitsOnly && value.length >= 2) {
        codes.push(START_C);

        let index = 0;
        for (; index + 1 < value.length; index += 2) {
            codes.push(Number(value.slice(index, index + 2)));
        }

        // Odd number of digits: encode the final digit in Code B.
        if (index < value.length) {
            codes.push(CODE_B);
            codes.push(value.charCodeAt(index) - 32);
        }
    } else {
        codes.push(START_B);

        for (const character of value) {
            const ascii = character.charCodeAt(0);

            if (ascii < 32 || ascii > 126) {
                return null;
            }

            codes.push(ascii - 32);
        }
    }

    let checksum = codes[0];
    for (let index = 1; index < codes.length; index += 1) {
        checksum += codes[index] * index;
    }

    codes.push(checksum % 103);
    codes.push(STOP);

    return codes;
}

type BarcodeBar = { x: number; width: number };

function layout(codes: number[]): { bars: BarcodeBar[]; width: number } {
    const quietZone = 10;
    let x = quietZone;
    const bars: BarcodeBar[] = [];

    for (const code of codes) {
        const pattern = CODE128_PATTERNS[code];

        for (let index = 0; index < pattern.length; index += 1) {
            const width = Number(pattern[index]);

            if (index % 2 === 0) {
                bars.push({ x, width });
            }

            x += width;
        }
    }

    return { bars, width: x + quietZone };
}

/**
 * Code 128 barcode rendered as an SVG, so labels print crisply without
 * pulling a barcode font or an npm dependency into the bundle.
 */
export function BarcodeSvg({
    value,
    height = 40,
    className,
}: {
    value: string;
    height?: number;
    className?: string;
}) {
    const trimmed = value.trim();
    const codes = useMemo(() => encode(trimmed), [trimmed]);

    if (codes === null) {
        return (
            <span
                className={cn(
                    'block truncate text-[10px] text-slate-400',
                    className,
                )}
            >
                {trimmed || 'No barcode'}
            </span>
        );
    }

    const { bars, width } = layout(codes);

    return (
        <svg
            role="img"
            aria-label={`Barcode ${trimmed}`}
            viewBox={`0 0 ${width} ${Math.max(height, 24)}`}
            preserveAspectRatio="none"
            className={cn('block w-full text-slate-900', className)}
            style={{ height }}
        >
            {bars.map((bar) => (
                <rect
                    key={`${bar.x}-${bar.width}`}
                    x={bar.x}
                    y={0}
                    width={bar.width}
                    height={Math.max(height, 24)}
                    fill="currentColor"
                />
            ))}
        </svg>
    );
}
