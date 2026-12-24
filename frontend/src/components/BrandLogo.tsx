'use client';

import Link from 'next/link';

export function LotusLogoMark({
    className = 'w-10 h-10',
    iconClassName = 'w-[26px] h-[26px]',
}: {
    className?: string;
    iconClassName?: string;
}) {
    return (
        <div
            className={`${className} rounded-xl bg-gradient-to-br from-blue-600 via-blue-600 to-blue-700 text-white flex items-center justify-center shadow-sm ring-1 ring-inset ring-white/20 shrink-0`}
        >
            <svg
                viewBox="0 0 32 32"
                fill="none"
                className={iconClassName}
                aria-hidden="true"
            >
                {/* Outer petals */}
                <path
                    d="M4.5 14.4C5.7 17.6 8.5 19.4 12.2 19.6C10.6 17.2 8.1 15.4 4.5 14.4Z"
                    fill="currentColor"
                    fillOpacity="0.62"
                />
                <path
                    d="M27.5 14.4C23.9 15.4 21.4 17.2 19.8 19.6C23.5 19.4 26.3 17.6 27.5 14.4Z"
                    fill="currentColor"
                    fillOpacity="0.62"
                />
                {/* Middle petals */}
                <path
                    d="M8.2 8.8C7.8 13.2 9.9 16.9 14.2 18.8C13.6 14.5 11.6 11.1 8.2 8.8Z"
                    fill="currentColor"
                    fillOpacity="0.86"
                />
                <path
                    d="M23.8 8.8C20.4 11.1 18.4 14.5 17.8 18.8C22.1 16.9 24.2 13.2 23.8 8.8Z"
                    fill="currentColor"
                    fillOpacity="0.86"
                />
                {/* Center petal */}
                <path
                    d="M16 4.5C13.5 8.5 13.2 13.6 16 18.8C18.8 13.6 18.5 8.5 16 4.5Z"
                    fill="currentColor"
                />
                {/* Caring cradle arc */}
                <path
                    d="M7.2 22.4C9.8 25.0 12.8 26.0 16 26.0C19.2 26.0 22.2 25.0 24.8 22.4"
                    stroke="currentColor"
                    strokeWidth="2.2"
                    strokeLinecap="round"
                />
            </svg>
        </div>
    );
}

export default function BrandLogo({
    className = '',
    variant = 'default',
    href = '/user',
}: {
    className?: string;
    variant?: 'default' | 'white' | 'compact';
    href?: string;
}) {
    const isWhite = variant === 'white';

    return (
        <Link href={href} className={`inline-flex items-center gap-3 select-none group ${className}`}>
            <LotusLogoMark className="w-10 h-10 group-hover:brightness-110 transition-all" />
            <span
                className={`text-[20px] font-extrabold tracking-tight leading-none ${
                    isWhite ? 'text-white' : 'text-slate-900'
                }`}
            >
                Lotus<span className={isWhite ? 'text-blue-400' : 'text-blue-600'}>Care</span>
            </span>
        </Link>
    );
}
