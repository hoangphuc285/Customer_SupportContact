'use client';

import React from 'react';
import Link from 'next/link';
import { ChevronRight, type LucideIcon } from 'lucide-react';

export function EditorialPageHeader({
    crumb,
    badge,
    badgeIcon: BadgeIcon,
    title,
    accentTitle,
    description,
    actions,
}: {
    crumb: string;
    badge: string;
    badgeIcon?: LucideIcon;
    title: string;
    accentTitle?: string;
    description?: string;
    actions?: React.ReactNode;
}) {
    return (
        <section className="px-6 sm:px-10 lg:px-14 pt-8 sm:pt-11 pb-8 sm:pb-10 border-b border-[#EAECEF] bg-white">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="space-y-4 max-w-2xl">
                    {/* Breadcrumb */}
                    <nav aria-label="Breadcrumb" className="flex items-center gap-1.5 text-[12.5px] text-[#6B707B]">
                        <Link href="/user" className="hover:text-[#0F1115] transition-colors">
                            LotusCare
                        </Link>
                        <ChevronRight size={13} className="text-[#B4B8C2]" aria-hidden="true" />
                        <span className="font-medium text-[#0F1115]">{crumb}</span>
                    </nav>

                    {/* Pill badge */}
                    <div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E5E7EB] bg-white text-[12px] font-medium text-[#374151]">
                            {BadgeIcon && <BadgeIcon size={12.5} className="text-[#5B3DF5]" aria-hidden="true" />}
                            <span>{badge}</span>
                        </span>
                    </div>

                    {/* Dual-tone H1 */}
                    <h1 className="text-[30px] sm:text-[40px] font-semibold tracking-[-0.035em] leading-[1.08]">
                        <span className="text-[#0F1115]">{title}</span>
                        {accentTitle && (
                            <>
                                {' '}
                                <span className="text-[#8C909A]">{accentTitle}</span>
                            </>
                        )}
                    </h1>

                    {description && (
                        <p className="text-[14.5px] text-[#5C606C] leading-relaxed max-w-xl">
                            {description}
                        </p>
                    )}
                </div>

                {actions && (
                    <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                        {actions}
                    </div>
                )}
            </div>
        </section>
    );
}
