'use client';

import React, { useState, useMemo } from 'react';
import { cn } from './ui';

export interface TrendPoint {
    label: string;
    primary: number;
    secondary?: number;
}

/**
 * Minimalist SVG line chart inspired by the Profound/Nike analytics reference.
 * Zero extra chart dependencies, responsive viewBox, dashed hairline gridlines,
 * interactive hover crosshair & tooltip, optional bottom series checkboxes.
 */
export function TrendChart({
    data,
    primaryLabel = 'Hiện tại',
    secondaryLabel = 'Kỳ trước',
    primaryColor = '#3B6EE8',
    secondaryColor = '#94A3B8',
    unit = '',
    height = 200,
    showLegend = true,
    emptyText = 'Chưa có dữ liệu theo khoảng thời gian này',
}: {
    data: TrendPoint[];
    primaryLabel?: string;
    secondaryLabel?: string;
    primaryColor?: string;
    secondaryColor?: string;
    unit?: string;
    height?: number;
    showLegend?: boolean;
    emptyText?: string;
}) {
    const [showPrimary, setShowPrimary] = useState(true);
    const [showSecondary, setShowSecondary] = useState(false);
    const [hoverIdx, setHoverIdx] = useState<number | null>(null);

    const hasSecondaryData = useMemo(
        () => data.some((d) => typeof d.secondary === 'number'),
        [data]
    );

    const width = 560;
    const padLeft = 40;
    const padRight = 16;
    const padTop = 14;
    const padBottom = 26;
    const plotW = width - padLeft - padRight;
    const plotH = height - padTop - padBottom;

    const { yMin, yMax, ticks, primaryPath, secondaryPath, points } = useMemo(() => {
        if (!data || data.length === 0) {
            return { yMin: 0, yMax: 4, ticks: [0, 1, 2, 3, 4], primaryPath: '', secondaryPath: '', points: [] };
        }
        const vals: number[] = [];
        data.forEach((d) => {
            if (showPrimary) vals.push(d.primary);
            if (showSecondary && typeof d.secondary === 'number') vals.push(d.secondary);
        });
        if (vals.length === 0) vals.push(0);

        const maxVal = Math.max(...vals, 1);
        const minVal = 0;
        const step = Math.max(1, Math.ceil(maxVal / 4));
        const niceMax = step * 4;
        const yTicks = [0, step, step * 2, step * 3, niceMax];

        const xFor = (i: number) =>
            data.length === 1 ? padLeft + plotW / 2 : padLeft + (i / (data.length - 1)) * plotW;
        const yFor = (v: number) => padTop + plotH - ((v - minVal) / (niceMax - minVal || 1)) * plotH;

        const pts = data.map((d, i) => ({
            ...d,
            x: xFor(i),
            y1: yFor(d.primary),
            y2: typeof d.secondary === 'number' ? yFor(d.secondary) : null,
        }));

        const pPath = pts
            .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${p.y1.toFixed(1)}`)
            .join(' ');
        const sPath = hasSecondaryData
            ? pts
                  .filter((p) => p.y2 !== null)
                  .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(1)} ${(p.y2 as number).toFixed(1)}`)
                  .join(' ')
            : '';

        return { yMin: minVal, yMax: niceMax, ticks: yTicks, primaryPath: pPath, secondaryPath: sPath, points: pts };
    }, [data, showPrimary, showSecondary, hasSecondaryData, plotW, plotH]);

    if (!data || data.length === 0) {
        return (
            <div className="flex items-center justify-center border border-dashed border-[#E5E7EB] rounded-lg text-[13px] text-[#6B7280]" style={{ height }}>
                {emptyText}
            </div>
        );
    }

    const activePoint = hoverIdx !== null ? points[hoverIdx] : null;
    const xLabelStep = data.length > 10 ? Math.ceil(data.length / 7) : 1;

    return (
        <div className="w-full space-y-3">
            <div className="relative w-full" onMouseLeave={() => setHoverIdx(null)}>
                <svg
                    viewBox={`0 0 ${width} ${height}`}
                    className="w-full h-auto overflow-visible select-none"
                    role="img"
                    aria-label={`Biểu đồ ${primaryLabel}`}
                >
                    {/* Horizontal dashed gridlines */}
                    {ticks.map((t) => {
                        const y = padTop + plotH - ((t - yMin) / (yMax - yMin || 1)) * plotH;
                        return (
                            <g key={t}>
                                <line
                                    x1={padLeft}
                                    x2={width - padRight}
                                    y1={y}
                                    y2={y}
                                    stroke="#ECEEF0"
                                    strokeWidth="1"
                                    strokeDasharray="3 3"
                                />
                                <text
                                    x={padLeft - 8}
                                    y={y + 3.5}
                                    textAnchor="end"
                                    className="fill-[#6B7280] text-[10.5px] tabular-nums"
                                >
                                    {t}
                                    {unit}
                                </text>
                            </g>
                        );
                    })}

                    {/* Secondary dashed line */}
                    {showSecondary && secondaryPath && (
                        <path
                            d={secondaryPath}
                            fill="none"
                            stroke={secondaryColor}
                            strokeWidth="1.75"
                            strokeDasharray="4 4"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    )}

                    {/* Primary crisp line */}
                    {showPrimary && primaryPath && (
                        <path
                            d={primaryPath}
                            fill="none"
                            stroke={primaryColor}
                            strokeWidth="2"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                        />
                    )}

                    {/* Hover crosshair */}
                    {activePoint && (
                        <line
                            x1={activePoint.x}
                            x2={activePoint.x}
                            y1={padTop}
                            y2={padTop + plotH}
                            stroke="#D1D5DB"
                            strokeWidth="1"
                            strokeDasharray="2 2"
                        />
                    )}

                    {/* X axis labels */}
                    {points.map((p, i) => {
                        const showLabel = i % xLabelStep === 0 || i === points.length - 1;
                        if (!showLabel) return null;
                        return (
                            <text
                                key={`lbl-${i}`}
                                x={p.x}
                                y={height - 6}
                                textAnchor="middle"
                                className="fill-[#6B7280] text-[10.5px]"
                            >
                                {p.label}
                            </text>
                        );
                    })}

                    {/* Dots & hit zones */}
                    {points.map((p, i) => {
                        const isActive = hoverIdx === i;
                        const colW = data.length > 1 ? plotW / (data.length - 1) : plotW;
                        return (
                            <g key={`pt-${i}`}>
                                {showSecondary && p.y2 !== null && isActive && (
                                    <circle cx={p.x} cy={p.y2} r="4" fill="#FFFFFF" stroke={secondaryColor} strokeWidth="2" />
                                )}
                                {showPrimary && (isActive || points.length === 1) && (
                                    <circle cx={p.x} cy={p.y1} r="4.5" fill="#FFFFFF" stroke={primaryColor} strokeWidth="2" />
                                )}
                                <rect
                                    x={p.x - colW / 2}
                                    y={padTop}
                                    width={Math.max(colW, 18)}
                                    height={plotH}
                                    fill="transparent"
                                    className="cursor-crosshair"
                                    onMouseEnter={() => setHoverIdx(i)}
                                />
                            </g>
                        );
                    })}
                </svg>

                {/* Tooltip */}
                {activePoint && (
                    <div
                        className="pointer-events-none absolute top-0 z-10 rounded-lg border border-[#E5E7EB] bg-white px-2.5 py-1.5 text-[11.5px] shadow-sm whitespace-nowrap"
                        style={{
                            left: `${Math.min(78, Math.max(8, (activePoint.x / width) * 100))}%`,
                            transform: 'translateX(-50%)',
                        }}
                    >
                        <div className="font-semibold text-[#111827] mb-0.5">{activePoint.label}</div>
                        {showPrimary && (
                            <div className="flex items-center justify-between gap-3 text-[#4B5563]">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: primaryColor }} />
                                    {primaryLabel}
                                </span>
                                <span className="font-semibold text-[#111827] tabular-nums">
                                    {activePoint.primary}
                                    {unit}
                                </span>
                            </div>
                        )}
                        {showSecondary && typeof activePoint.secondary === 'number' && (
                            <div className="flex items-center justify-between gap-3 text-[#4B5563]">
                                <span className="inline-flex items-center gap-1.5">
                                    <span className="w-2 h-2 rounded-sm" style={{ backgroundColor: secondaryColor }} />
                                    {secondaryLabel}
                                </span>
                                <span className="font-semibold text-[#111827] tabular-nums">
                                    {activePoint.secondary}
                                    {unit}
                                </span>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {showLegend && (
                <div className="flex flex-wrap items-center gap-5 pt-1 text-[12.5px] text-[#374151]">
                    <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                        <input
                            type="checkbox"
                            checked={showPrimary}
                            onChange={(e) => setShowPrimary(e.target.checked)}
                            className="w-3.5 h-3.5 rounded accent-[#2563EB] cursor-pointer"
                        />
                        <span className={cn(showPrimary ? 'text-[#111827] font-medium' : 'text-[#6B7280]')}>
                            {primaryLabel}
                        </span>
                    </label>
                    {hasSecondaryData && (
                        <label className="inline-flex items-center gap-2 cursor-pointer select-none">
                            <input
                                type="checkbox"
                                checked={showSecondary}
                                onChange={(e) => setShowSecondary(e.target.checked)}
                                className="w-3.5 h-3.5 rounded accent-[#64748B] cursor-pointer"
                            />
                            <span className={cn(showSecondary ? 'text-[#111827] font-medium' : 'text-[#6B7280]')}>
                                {secondaryLabel}
                            </span>
                        </label>
                    )}
                </div>
            )}
        </div>
    );
}
