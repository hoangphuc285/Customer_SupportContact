'use client';

import React, { useMemo } from 'react';
import { Search, Download, ChevronLeft, ChevronRight, RefreshCw, Info } from 'lucide-react';
import { cn, wsBtn } from './ui';

/**
 * Helper to trigger real client-side CSV download (with UTF-8 BOM for Excel Vietnamese support).
 */
export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | null | undefined>>) {
    const escapeCell = (val: string | number | null | undefined) => {
        const s = val === null || val === undefined ? '' : String(val);
        if (s.includes('"') || s.includes(',') || s.includes('\n')) {
            return `"${s.replace(/"/g, '""')}"`;
        }
        return s;
    };
    const csv = ['\uFEFF' + headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
}

/**
 * Full-width enterprise data table card directly modeled after Reference Image 2:
 * - Embedded clean Search bar on the left + Export / Refresh buttons on the right
 * - Hairline-bordered table with vertical column dividers in header
 * - Clean pagination footer (< > + "1-20 / 42 bản ghi") + right-aligned summary total
 */
export function DataTableCard({
    searchValue,
    onSearchChange,
    searchPlaceholder = 'Tìm kiếm...',
    toolbarFilters,
    onExport,
    exportLabel = 'Export CSV',
    onRefresh,
    refreshing = false,
    loading = false,
    totalCount,
    page = 1,
    pageSize = 20,
    onPageChange,
    unitLabel = 'bản ghi',
    summaryLabel,
    summaryValue,
    summaryInfo,
    emptyState,
    children,
    className,
}: {
    searchValue?: string;
    onSearchChange?: (val: string) => void;
    searchPlaceholder?: string;
    toolbarFilters?: React.ReactNode;
    onExport?: () => void;
    exportLabel?: string;
    onRefresh?: () => void;
    refreshing?: boolean;
    loading?: boolean;
    totalCount: number;
    page?: number;
    pageSize?: number;
    onPageChange?: (nextPage: number) => void;
    unitLabel?: string;
    summaryLabel?: string;
    summaryValue?: React.ReactNode;
    summaryInfo?: string;
    emptyState?: React.ReactNode;
    children: React.ReactNode;
    className?: string;
}) {
    const { totalPages, startIdx, endIdx } = useMemo(() => {
        const tp = Math.max(1, Math.ceil(totalCount / pageSize));
        const clamped = Math.min(Math.max(1, page), tp);
        const start = totalCount === 0 ? 0 : (clamped - 1) * pageSize + 1;
        const end = Math.min(totalCount, clamped * pageSize);
        return { totalPages: tp, startIdx: start, endIdx: end };
    }, [totalCount, page, pageSize]);

    const showToolbar = onSearchChange || toolbarFilters || onExport || onRefresh;

    return (
        <div className={cn('bg-white border border-[#E5E7EB] rounded-xl overflow-hidden', className)}>
            {showToolbar && (
                <div className="px-4 py-3 border-b border-[#E5E7EB] flex flex-col md:flex-row md:items-center justify-between gap-3">
                    <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 flex-1 min-w-0">
                        {onSearchChange && (
                            <div className="relative flex-1 max-w-sm">
                                <Search
                                    size={15}
                                    className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] pointer-events-none"
                                />
                                <input
                                    type="text"
                                    value={searchValue ?? ''}
                                    onChange={(e) => onSearchChange(e.target.value)}
                                    placeholder={searchPlaceholder}
                                    className="w-full pl-8 pr-3 py-1.5 bg-transparent hover:bg-[#F9FAFB] focus:bg-white rounded-lg border border-transparent focus:border-[#E5E7EB] text-[13px] text-[#111827] placeholder:text-[#9CA3AF] transition-colors focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15"
                                />
                            </div>
                        )}
                        {toolbarFilters && <div className="flex flex-wrap items-center gap-2">{toolbarFilters}</div>}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        {onRefresh && (
                            <button
                                type="button"
                                onClick={onRefresh}
                                disabled={refreshing || loading}
                                className={wsBtn.secondary}
                                title="Làm mới dữ liệu"
                            >
                                <RefreshCw size={13.5} className={cn((refreshing || loading) && 'animate-spin text-[#2563EB]')} />
                                <span className="hidden sm:inline">Làm mới</span>
                            </button>
                        )}
                        {onExport && (
                            <button type="button" onClick={onExport} className={wsBtn.secondary}>
                                <Download size={13.5} />
                                <span>{exportLabel}</span>
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* Table Content */}
            <div className="overflow-x-auto">
                {loading ? (
                    <div className="py-16 text-center space-y-2.5">
                        <RefreshCw size={20} className="animate-spin text-[#2563EB] mx-auto" />
                        <p className="text-[13px] text-[#6B7280]">Đang tải dữ liệu...</p>
                    </div>
                ) : totalCount === 0 && emptyState ? (
                    emptyState
                ) : (
                    children
                )}
            </div>

            {/* Footer with pagination arrows & summary total */}
            <div className="px-4 py-3 border-t border-[#E5E7EB] bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[12.5px]">
                <div className="flex items-center gap-3">
                    {onPageChange && (
                        <div className="inline-flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => onPageChange(Math.max(1, page - 1))}
                                disabled={page <= 1}
                                aria-label="Trang trước"
                                className="w-7 h-7 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#374151] inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            >
                                <ChevronLeft size={14} />
                            </button>
                            <button
                                type="button"
                                onClick={() => onPageChange(Math.min(totalPages, page + 1))}
                                disabled={page >= totalPages}
                                aria-label="Trang sau"
                                className="w-7 h-7 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#374151] inline-flex items-center justify-center disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                            >
                                <ChevronRight size={14} />
                            </button>
                        </div>
                    )}
                    <span className="text-[#6B7280] tabular-nums">
                        <strong className="font-semibold text-[#111827]">
                            {startIdx}–{endIdx}
                        </strong>{' '}
                        trong {totalCount} {unitLabel}
                    </span>
                </div>

                {(summaryLabel || summaryValue !== undefined) && (
                    <div className="flex items-center gap-1.5 text-[#6B7280]">
                        {summaryLabel && <span>{summaryLabel}:</span>}
                        <span className="font-semibold text-[#111827] tabular-nums">{summaryValue}</span>
                        {summaryInfo && (
                            <span title={summaryInfo} className="text-[#9CA3AF] inline-flex cursor-help">
                                <Info size={13} />
                            </span>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}

/**
 * Shared Tailwind class presets for Image-2 minimalist hairline tables.
 */
export const wsTable = {
    table: 'w-full text-left border-collapse text-[13px]',
    theadRow: 'border-b border-[#E5E7EB] bg-[#FCFCFD]',
    th: 'py-2.5 px-4 text-[11.5px] font-medium text-[#6B7280] border-r border-[#F0F1F3] last:border-r-0 whitespace-nowrap select-none',
    thRight: 'py-2.5 px-4 text-[11.5px] font-medium text-[#6B7280] border-r border-[#F0F1F3] last:border-r-0 whitespace-nowrap text-right select-none',
    thCenter: 'py-2.5 px-3 text-[11.5px] font-medium text-[#6B7280] border-r border-[#F0F1F3] last:border-r-0 whitespace-nowrap text-center select-none',
    tbody: 'divide-y divide-[#F3F4F6]',
    tr: 'hover:bg-[#F9FAFB] transition-colors duration-100',
    td: 'py-3 px-4 text-[#374151] align-middle',
    tdRight: 'py-3 px-4 text-[#374151] align-middle text-right tabular-nums',
    tdCenter: 'py-3 px-3 text-[#374151] align-middle text-center',
};
