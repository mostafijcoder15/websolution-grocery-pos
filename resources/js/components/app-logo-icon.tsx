import type { SVGAttributes } from 'react';

export default function AppLogoIcon(props: SVGAttributes<SVGElement>) {
    return (
        <svg
            {...props}
            viewBox="0 0 64 64"
            fill="none"
            xmlns="http://www.w3.org/2000/svg"
        >
            <rect width="64" height="64" rx="12" fill="currentColor" />
            <path
                d="M16 20h6l4 22h22l4-16H24"
                stroke="#ffffff"
                strokeWidth={3.5}
                strokeLinecap="round"
                strokeLinejoin="round"
                fill="none"
            />
            <circle cx={28} cy={50} r={3.5} fill="#ffffff" />
            <circle cx={44} cy={50} r={3.5} fill="#ffffff" />
            <path
                d="M24 28h6"
                stroke="#ffffff"
                strokeWidth={2.2}
                strokeLinecap="round"
            />
            <path
                d="M32 28h6"
                stroke="#ffffff"
                strokeWidth={2.2}
                strokeLinecap="round"
            />
            <path
                d="M40 28h6"
                stroke="#ffffff"
                strokeWidth={2.2}
                strokeLinecap="round"
            />
        </svg>
    );
}
