'use client';

import React from 'react';
import { Info, type LucideIcon } from 'lucide-react';

export function cn(...classes: Array<string | false | null | undefined>) {
    return classes.filter(Boolean).join(' ');
}

/**
 * Page Header matching the minimalist SaaS reference:
 * Optional square icon mark + semibold ink title + right-aligned action buttons.
 */
export function PageHeader({
    icon: Icon,
    title,
    subtitle,
    meta,
    actions,
    className,
}: {
    icon?: LucideIcon;
    title: string;
    subtitle?: string;
    meta?: React.ReactNode;
    actions?: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={cn('flex flex-col sm:flex-row sm:items-center justify-between gap-4', className)}>
            <div className="flex items-start sm:items-center gap-3 min-w-0">
                {Icon && (
                    <div className="w-8 h-8 rounded-lg bg-[#111827] text-white flex items-center justify-center shrink-0">
                        <Icon size={16} />
                    </div>
                )}
                <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                        <h1 className="text-[22px] sm:text-[24px] font-semibold text-[#111827] tracking-[-0.02em] leading-tight truncate">
                            {title}
                        </h1>
                        {meta}
                    </div>
                    {subtitle && (
                        <p className="text-[13px] text-[#6B7280] mt-0.5 leading-snug">
                            {subtitle}
                        </p>
                    )}
                </div>
            </div>
            {actions && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                    {actions}
                </div>
            )}
        </div>
    );
}

/**
 * Horizontal underline tabs inspired by the analytics reference header.
 */
export interface TabItem<T extends string = string> {
    id: T;
    label: string;
    badge?: string | number;
    badgeTone?: 'neutral' | 'blue';
}

export function UnderlineTabs<T extends string = string>({
    tabs,
    activeTab,
    onChange,
    right,
    className,
}: {
    tabs: TabItem<T>[];
    activeTab: T;
    onChange: (id: T) => void;
    right?: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={cn('border-b border-[#E5E7EB] flex items-center justify-between gap-4 overflow-x-auto no-scrollbar', className)}>
            <nav role="tablist" className="flex items-center gap-5 sm:gap-6 shrink-0">
                {tabs.map((tab) => {
                    const isActive = activeTab === tab.id;
                    return (
                        <button
                            key={tab.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => onChange(tab.id)}
                            className={cn(
                                'relative pb-3 pt-1 text-[13.5px] whitespace-nowrap transition-colors duration-150 inline-flex items-center gap-1.5 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 rounded-sm',
                                isActive
                                    ? 'text-[#111827] font-semibold'
                                    : 'text-[#6B7280] hover:text-[#111827] font-medium'
                            )}
                        >
                            <span>{tab.label}</span>
                            {tab.badge !== undefined && tab.badge !== null && tab.badge !== '' && (
                                <span
                                    className={cn(
                                        'px-1.5 py-0.5 rounded text-[10px] font-semibold leading-none tabular-nums',
                                        tab.badgeTone === 'blue'
                                            ? 'bg-[#EFF6FF] text-[#1D4ED8]'
                                            : isActive
                                                ? 'bg-[#111827] text-white'
                                                : 'bg-[#F3F4F6] text-[#4B5563]'
                                    )}
                                >
                                    {tab.badge}
                                </span>
                            )}
                            {isActive && (
                                <span className="absolute bottom-0 left-0 right-0 h-[2px] bg-[#111827] rounded-full" />
                            )}
                        </button>
                    );
                })}
            </nav>
            {right && <div className="flex items-center gap-2 pb-2 shrink-0">{right}</div>}
        </div>
    );
}

/**
 * Section Heading + info icon + muted subtitle + right control slot.
 */
export function SectionHeading({
    title,
    subtitle,
    info,
    action,
    className,
}: {
    title: string;
    subtitle?: string;
    info?: string;
    action?: React.ReactNode;
    className?: string;
}) {
    return (
        <div className={cn('flex flex-col sm:flex-row sm:items-end justify-between gap-2', className)}>
            <div>
                <div className="flex items-center gap-1.5">
                    <h2 className="text-[16px] font-semibold text-[#111827] tracking-[-0.01em]">{title}</h2>
                    {info && (
                        <span title={info} className="text-[#9CA3AF] hover:text-[#4B5563] cursor-help inline-flex">
                            <Info size={14} />
                        </span>
                    )}
                </div>
                {subtitle && <p className="text-[13px] text-[#6B7280] mt-0.5">{subtitle}</p>}
            </div>
            {action && <div className="flex items-center gap-2 shrink-0">{action}</div>}
        </div>
    );
}

/**
 * Two-column hairline-divided analytics container matching Image 1.
 */
export function SplitAnalyticsCard({
    left,
    right,
    className,
}: {
    left: React.ReactNode;
    right: React.ReactNode;
    className?: string;
}) {
    return (
        <div
            className={cn(
                'bg-white border border-[#E5E7EB] rounded-xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 divide-y lg:divide-y-0 lg:divide-x divide-[#E5E7EB]',
                className
            )}
        >
            <div className="lg:col-span-7 p-5 sm:p-6 min-w-0 flex flex-col justify-between">
                {left}
            </div>
            <div className="lg:col-span-5 p-5 sm:p-6 min-w-0 flex flex-col justify-between">
                {right}
            </div>
        </div>
    );
}

/**
 * Compact hairline KPI strip cell — replaces bulky shadowed gradient cards.
 */
export function KpiMetric({
    label,
    value,
    delta,
    deltaTone = 'neutral',
    sublabel,
    info,
    className,
}: {
    label: string;
    value: React.ReactNode;
    delta?: string;
    deltaTone?: 'positive' | 'negative' | 'warning' | 'neutral';
    sublabel?: string;
    info?: string;
    className?: string;
}) {
    const toneClass =
        deltaTone === 'positive'
            ? 'text-[#059669]'
            : deltaTone === 'negative'
                ? 'text-[#DC2626]'
                : deltaTone === 'warning'
                    ? 'text-[#B45309]'
                    : 'text-[#6B7280]';

    return (
        <div className={cn('bg-white border border-[#E5E7EB] rounded-xl px-4 py-3.5', className)}>
            <div className="flex items-center gap-1 text-[12px] font-medium text-[#6B7280]">
                <span className="truncate">{label}</span>
                {info && (
                    <span title={info} className="text-[#9CA3AF] shrink-0">
                        <Info size={12} />
                    </span>
                )}
            </div>
            <div className="mt-1.5 flex items-baseline gap-2 flex-wrap">
                <span className="text-[24px] font-semibold text-[#111827] tracking-[-0.02em] tabular-nums leading-none">
                    {value}
                </span>
                {delta && (
                    <span className={cn('text-[12px] font-medium tabular-nums', toneClass)}>
                        {delta}
                    </span>
                )}
            </div>
            {sublabel && <p className="text-[11.5px] text-[#6B7280] mt-1.5 truncate">{sublabel}</p>}
        </div>
    );
}

/**
 * Quiet flat status badge (consistent neutral/semantic palette).
 */
export function StatusBadge({
    children,
    tone = 'neutral',
    dot = false,
    className,
}: {
    children: React.ReactNode;
    tone?: 'neutral' | 'blue' | 'success' | 'warning' | 'danger' | 'dark';
    dot?: boolean;
    className?: string;
}) {
    const map: Record<string, string> = {
        neutral: 'bg-[#F3F4F6] text-[#374151] border-[#E5E7EB]',
        blue: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#DBEAFE]',
        success: 'bg-[#ECFDF5] text-[#047857] border-[#D1FAE5]',
        warning: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
        danger: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
        dark: 'bg-[#111827] text-white border-[#111827]',
    };
    const dotMap: Record<string, string> = {
        neutral: 'bg-[#6B7280]',
        blue: 'bg-[#2563EB]',
        success: 'bg-[#10B981]',
        warning: 'bg-[#F59E0B]',
        danger: 'bg-[#EF4444]',
        dark: 'bg-white',
    };

    return (
        <span
            className={cn(
                'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11.5px] font-medium whitespace-nowrap leading-4',
                map[tone],
                className
            )}
        >
            {dot && <span className={cn('w-1.5 h-1.5 rounded-full shrink-0', dotMap[tone])} />}
            {children}
        </span>
    );
}

/**
 * Shared Button Styles (crisp, hairline, flat — matches both references).
 */
export const wsBtn = {
    primary:
        'inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/40 whitespace-nowrap',
    secondary:
        'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#F9FAFB] border border-[#E5E7EB] text-[#374151] text-[13px] font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 whitespace-nowrap',
    ghost:
        'inline-flex items-center justify-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] text-[13px] font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30 whitespace-nowrap',
    danger:
        'inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-white hover:bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-[13px] font-medium transition-colors duration-150 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none focus-visible:ring-2 focus-visible:ring-[#DC2626]/30 whitespace-nowrap',
};

export const wsSelectClass =
    'px-2.5 py-1.5 rounded-lg bg-white hover:bg-[#F9FAFB] border border-[#E5E7EB] text-[12.5px] font-medium text-[#374151] transition-colors duration-150 cursor-pointer focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15';

export const wsInputClass =
    'w-full px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] text-[13px] text-[#111827] placeholder:text-[#9CA3AF] transition-colors duration-150 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15';

/**
 * Image 1 Rank List (right side of split analytics card).
 */
export interface RankListItem {
    id: string | number;
    label: string;
    icon?: React.ReactNode;
    tag?: string;
    value: string | number;
    delta?: string;
    deltaTone?: 'positive' | 'negative' | 'neutral';
    href?: string;
}

export function RankList({
    headerLeft = 'Danh mục',
    headerRight = 'Số lượng',
    items,
    emptyText = 'Chưa có dữ liệu',
    footerAction,
}: {
    headerLeft?: string;
    headerRight?: string;
    items: RankListItem[];
    emptyText?: string;
    footerAction?: React.ReactNode;
}) {
    return (
        <div className="flex flex-col flex-1 justify-between">
            <div>
                <div className="flex items-center justify-between text-[12px] font-medium text-[#6B7280] pb-2.5 border-b border-[#F3F4F6]">
                    <span>{headerLeft}</span>
                    <span>{headerRight}</span>
                </div>
                {items.length === 0 ? (
                    <div className="py-10 text-center text-[13px] text-[#6B7280]">{emptyText}</div>
                ) : (
                    <ul className="divide-y divide-[#F3F4F6]">
                        {items.map((item, idx) => (
                            <li
                                key={item.id}
                                className="flex items-center justify-between py-2.5 gap-3 text-[13px] hover:bg-[#F9FAFB] -mx-2 px-2 rounded-md transition-colors"
                            >
                                <div className="flex items-center gap-2.5 min-w-0">
                                    <span className="text-[12px] text-[#6B7280] w-4 tabular-nums shrink-0">
                                        {idx + 1}.
                                    </span>
                                    {item.icon && <span className="shrink-0">{item.icon}</span>}
                                    <span className="font-medium text-[#111827] truncate">{item.label}</span>
                                    {item.tag && (
                                        <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] border border-[#E5E7EB] text-[10.5px] font-medium text-[#4B5563] shrink-0">
                                            {item.tag}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0 tabular-nums">
                                    <span className="font-semibold text-[#111827]">{item.value}</span>
                                    {item.delta && (
                                        <span
                                            className={cn(
                                                'text-[12px] font-medium min-w-[38px] text-right',
                                                item.deltaTone === 'positive'
                                                    ? 'text-[#059669]'
                                                    : item.deltaTone === 'negative'
                                                        ? 'text-[#DC2626]'
                                                        : 'text-[#6B7280]'
                                            )}
                                        >
                                            {item.delta}
                                        </span>
                                    )}
                                </div>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
            {footerAction && (
                <div className="pt-3 mt-2 flex justify-end border-t border-[#F3F4F6]">
                    {footerAction}
                </div>
            )}
        </div>
    );
}

/**
 * Notice / Feedback Banner (crisp flat border, icon-only, no emojis).
 */
export function NoticeBanner({
    tone = 'info',
    message,
    onClose,
}: {
    tone?: 'info' | 'success' | 'warning' | 'error';
    message: string;
    onClose?: () => void;
}) {
    const styles: Record<string, string> = {
        info: 'bg-[#EFF6FF] border-[#DBEAFE] text-[#1E40AF]',
        success: 'bg-[#ECFDF5] border-[#D1FAE5] text-[#065F46]',
        warning: 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]',
        error: 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]',
    };
    return (
        <div
            role="status"
            className={cn(
                'px-3.5 py-2.5 rounded-lg border text-[13px] font-medium flex items-center justify-between gap-3',
                styles[tone]
            )}
        >
            <span>{message}</span>
            {onClose && (
                <button
                    type="button"
                    onClick={onClose}
                    className="text-current opacity-60 hover:opacity-100 text-xs font-semibold cursor-pointer px-1"
                    aria-label="Đóng thông báo"
                >
                    Đóng
                </button>
            )}
        </div>
    );
}
