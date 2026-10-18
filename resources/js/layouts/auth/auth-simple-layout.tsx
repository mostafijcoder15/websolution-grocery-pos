import AppLogoIcon from '@/components/app-logo-icon';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { home } from '@/routes';
import { Link } from '@inertiajs/react';
import type { AuthLayoutProps } from '@/types';

export default function AuthSimpleLayout({
    children,
    title,
    description,
}: AuthLayoutProps) {
    return (
        <div className="grid min-h-svh w-full lg:grid-cols-2">
            {/* Left — clean white panel with the grocery illustration
                centered. Brand on top, tagline below. */}
            <div className="relative hidden flex-col justify-between overflow-hidden bg-white p-12 text-neutral-900 lg:flex">
                {/* subtle emerald corner glows for warmth */}
                <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_left,rgba(16,185,129,0.10),transparent_55%),radial-gradient(ellipse_at_bottom_right,rgba(132,204,22,0.08),transparent_60%)]" />

                <Link
                    href={home()}
                    className="z-10 flex items-center gap-2.5 font-semibold"
                >
                    <AppLogoIcon className="h-9 w-9 text-emerald-600" />
                    <span className="text-xl tracking-tight text-neutral-900">
                        Smart POS
                    </span>
                </Link>

                <div className="z-10 my-auto">
                    <GroceryIllustration />
                </div>

                <div className="z-10 space-y-2">
                    <h2 className="text-2xl font-semibold tracking-tight text-neutral-900">
                        Smart POS
                    </h2>
                    <p className="text-sm text-neutral-500">
                        Create by Websolution IT Ltd.
                    </p>
                </div>
            </div>

            {/* Right — Form */}
            <div className="flex min-h-svh flex-col items-center justify-center bg-white p-6 text-neutral-900 sm:p-10">
                <div className="w-full max-w-[440px]">
                    {/* Mobile-only brand */}
                    <Link
                        href={home()}
                        className="mb-8 flex items-center gap-2 font-semibold lg:hidden"
                    >
                        <AppLogoIcon className="h-8 w-8 text-emerald-600" />
                        <span className="text-lg tracking-tight text-neutral-900">
                            Smart POS
                        </span>
                    </Link>

                    <Card className="rounded-2xl border border-neutral-200/80 bg-white text-neutral-900 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.06)]">
                        <CardHeader className="space-y-1.5 bg-white pt-8 pb-2">
                            <CardTitle className="text-2xl font-semibold tracking-tight text-neutral-900">
                                {title}
                            </CardTitle>
                            <CardDescription className="text-sm text-neutral-500">
                                {description}
                            </CardDescription>
                        </CardHeader>
                        <CardContent className="bg-white pt-4 pb-8">
                            {children}
                        </CardContent>
                    </Card>
                </div>
            </div>
        </div>
    );
}

function GroceryIllustration() {
    return (
        <svg
            viewBox="0 0 480 360"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
            className="mx-auto w-full max-w-[460px]"
            aria-hidden="true"
        >
            {/* soft ground shadow */}
            <ellipse
                cx="240"
                cy="318"
                rx="190"
                ry="14"
                fill="#10b981"
                fillOpacity="0.12"
            />

            {/* grocery bag (back) */}
            <g>
                <path
                    d="M150 130 H320 L302 300 H168 Z"
                    fill="#10b981"
                    fillOpacity="0.12"
                    stroke="#10b981"
                    strokeWidth="2.5"
                />
                <path
                    d="M195 130 C195 105, 215 95, 235 95 C255 95, 275 105, 275 130"
                    stroke="#10b981"
                    strokeWidth="3"
                    fill="none"
                    strokeLinecap="round"
                />
                <rect
                    x="215"
                    y="200"
                    width="40"
                    height="6"
                    rx="2"
                    fill="#10b981"
                    fillOpacity="0.35"
                />
            </g>

            {/* shopping cart (front-left) */}
            <g transform="translate(40 200)">
                <path
                    d="M0 0 L20 0 L40 70 L120 70 L135 18 L38 18"
                    stroke="#0f172a"
                    strokeWidth="3"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                />
                <circle cx="55" cy="92" r="9" fill="#0f172a" />
                <circle cx="105" cy="92" r="9" fill="#0f172a" />
                {/* items in cart */}
                <circle cx="65" cy="10" r="9" fill="#fbbf24" />
                <rect
                    x="82"
                    y="2"
                    width="16"
                    height="16"
                    rx="2"
                    fill="#ef4444"
                />
                <path d="M104 4 L120 4 L116 18 L108 18 Z" fill="#3b82f6" />
            </g>

            {/* floating products (top right) */}
            {/* apple */}
            <g transform="translate(330 60)">
                <path
                    d="M25 10 C10 10, 5 25, 10 38 C15 50, 30 55, 38 45 C46 55, 61 50, 66 38 C71 25, 66 10, 51 10 C44 10, 38 14, 38 14 C38 14, 32 10, 25 10 Z"
                    fill="#ef4444"
                />
                <path
                    d="M40 8 C42 4, 46 2, 50 4"
                    stroke="#16a34a"
                    strokeWidth="2.5"
                    fill="none"
                    strokeLinecap="round"
                />
            </g>
            {/* bread loaf */}
            <g transform="translate(370 150)">
                <path
                    d="M0 22 C0 8, 12 0, 28 0 C44 0, 56 8, 56 22 L56 32 L0 32 Z"
                    fill="#f59e0b"
                />
                <path
                    d="M12 10 L18 18 M22 6 L28 14 M32 6 L38 14 M42 10 L48 18"
                    stroke="#b45309"
                    strokeWidth="2"
                    strokeLinecap="round"
                />
            </g>
            {/* medicine bottle */}
            <g transform="translate(360 230)">
                <rect
                    x="0"
                    y="12"
                    width="36"
                    height="44"
                    rx="3"
                    fill="#f1f5f9"
                    stroke="#0f172a"
                    strokeWidth="2.5"
                />
                <rect
                    x="6"
                    y="0"
                    width="24"
                    height="14"
                    rx="2"
                    fill="#0f172a"
                />
                <rect x="6" y="26" width="24" height="6" fill="#10b981" />
                <path
                    d="M18 36 L18 46 M13 41 L23 41"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                />
            </g>

            {/* receipt */}
            <g transform="translate(110 80)">
                <path
                    d="M0 0 L48 0 L48 90 L42 86 L36 90 L30 86 L24 90 L18 86 L12 90 L6 86 L0 90 Z"
                    fill="#fff"
                    stroke="#0f172a"
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                />
                <line
                    x1="8"
                    y1="14"
                    x2="40"
                    y2="14"
                    stroke="#94a3b8"
                    strokeWidth="2"
                />
                <line
                    x1="8"
                    y1="24"
                    x2="40"
                    y2="24"
                    stroke="#94a3b8"
                    strokeWidth="2"
                />
                <line
                    x1="8"
                    y1="34"
                    x2="32"
                    y2="34"
                    stroke="#94a3b8"
                    strokeWidth="2"
                />
                <line
                    x1="8"
                    y1="44"
                    x2="40"
                    y2="44"
                    stroke="#94a3b8"
                    strokeWidth="2"
                />
                <line
                    x1="8"
                    y1="54"
                    x2="28"
                    y2="54"
                    stroke="#94a3b8"
                    strokeWidth="2"
                />
            </g>
        </svg>
    );
}
