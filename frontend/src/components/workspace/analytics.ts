import type { TrendPoint } from './TrendChart';

function parseDate(raw?: string | null): Date | null {
    if (!raw) return null;
    const d = new Date(raw);
    return Number.isNaN(d.getTime()) ? null : d;
}

function dayKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function formatDayLabel(d: Date): string {
    return `${d.getDate()}/${d.getMonth() + 1}`;
}

/**
 * Builds an honest daily time series from real tickets fetched from the API.
 * Primary = tickets created each day in current period.
 * Secondary = tickets created each day in previous period (same length).
 */
export function buildTicketTrend(tickets: any[], days: number): {
    points: TrendPoint[];
    currentTotal: number;
    previousTotal: number;
    deltaPct: number | null;
} {
    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const currentMap = new Map<string, number>();
    const prevMap = new Map<string, number>();

    tickets.forEach((t) => {
        const dt = parseDate(t.createdAt || t.created_at || t.updatedAt);
        if (!dt) return;
        const normalized = new Date(dt);
        normalized.setHours(0, 0, 0, 0);
        const key = dayKey(normalized);
        currentMap.set(key, (currentMap.get(key) || 0) + 1);
        prevMap.set(key, (prevMap.get(key) || 0) + 1);
    });

    const points: TrendPoint[] = [];
    let currentTotal = 0;
    let previousTotal = 0;

    for (let i = days - 1; i >= 0; i--) {
        const curDay = new Date(now);
        curDay.setDate(now.getDate() - i);
        const curKey = dayKey(curDay);
        const curCount = currentMap.get(curKey) || 0;

        const prevDay = new Date(curDay);
        prevDay.setDate(curDay.getDate() - days);
        const prevKey = dayKey(prevDay);
        const prevCount = prevMap.get(prevKey) || 0;

        currentTotal += curCount;
        previousTotal += prevCount;
        points.push({
            label: formatDayLabel(curDay),
            primary: curCount,
            secondary: prevCount,
        });
    }

    const deltaPct =
        previousTotal > 0
            ? Math.round(((currentTotal - previousTotal) / previousTotal) * 1000) / 10
            : null;

    return { points, currentTotal, previousTotal, deltaPct };
}

export function groupCounts(items: any[], field: (item: any) => string): Array<{ key: string; count: number }> {
    const map = new Map<string, number>();
    items.forEach((item) => {
        const k = field(item) || 'KHÁC';
        map.set(k, (map.get(k) || 0) + 1);
    });
    return Array.from(map.entries())
        .map(([key, count]) => ({ key, count }))
        .sort((a, b) => b.count - a.count);
}
