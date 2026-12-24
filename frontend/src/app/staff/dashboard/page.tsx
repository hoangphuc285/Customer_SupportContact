'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import {
    RefreshCw,
    Ticket,
    MessageSquare,
    BookOpen,
    ChevronRight,
    ShieldAlert,
    RotateCcw,
    Shield,
    LayoutDashboard,
    ArrowUpRight,
    Bot,
} from 'lucide-react';
import {
    PageHeader,
    UnderlineTabs,
    SectionHeading,
    SplitAnalyticsCard,
    KpiMetric,
    RankList,
    wsBtn,
    wsSelectClass,
} from '@/components/workspace/ui';
import { TrendChart } from '@/components/workspace/TrendChart';
import { buildTicketTrend, groupCounts } from '@/components/workspace/analytics';

type DashTab = 'overview' | 'channels' | 'modules';

export default function StaffDashboardPage() {
    const [activeTab, setActiveTab] = useState<DashTab>('overview');
    const [rangeDays, setRangeDays] = useState<number>(7);
    const [channelFilter, setChannelFilter] = useState<string>('ALL');
    const [stats, setStats] = useState({
        totalTickets: 0,
        openTickets: 0,
        inProgressTickets: 0,
        resolvedTickets: 0,
    });
    const [tickets, setTickets] = useState<any[]>([]);
    const [aiResolutionRate, setAiResolutionRate] = useState<number | null>(null);
    const [loading, setLoading] = useState(true);
    const [lastUpdated, setLastUpdated] = useState<string>('');
    const [allowedQuickPaths, setAllowedQuickPaths] = useState<string[] | 'ALL'>('ALL');

    useEffect(() => {
        try {
            const saved = localStorage.getItem('user_account') || localStorage.getItem('user_info');
            if (!saved) return;
            const u = JSON.parse(saved);
            const r = String(u?.role || '').toUpperCase();
            const rawDept = String(u?.departmentCode || '').toUpperCase();
            const email = String(u?.email || '').toLowerCase();
            const d =
                rawDept ||
                (r.includes('TECH') || email.includes('tech')
                    ? 'TECH'
                    : r.includes('LEGAL') || email.includes('legal')
                        ? 'LEGAL'
                        : email.includes('accounting')
                            ? 'ACCOUNTING'
                            : email.includes('delivery')
                                ? 'DELIVERY'
                                : email.includes('warehouse')
                                    ? 'WAREHOUSE'
                                    : email.includes('sales')
                                        ? 'SALES'
                                        : 'SUPPORT');
            if (r.includes('ADMIN') || r.includes('MANAGER')) {
                setAllowedQuickPaths('ALL');
            } else {
                const set = new Set<string>(['/staff/tickets']);
                if (r.includes('TEAM_LEAD') && d === 'SUPPORT') {
                    set.add('/staff/chat');
                    set.add('/staff/complaints');
                } else if (d === 'TECH' || r.includes('TECH')) {
                    set.add('/staff/warranty');
                } else if (d === 'ACCOUNTING') {
                    set.add('/staff/refunds');
                } else if (d === 'DELIVERY' || d === 'WAREHOUSE' || d === 'LEGAL' || r.includes('LEGAL')) {
                    set.add('/staff/complaints');
                } else {
                    set.add('/staff/chat');
                }
                setAllowedQuickPaths(Array.from(set));
            }
        } catch {
            setAllowedQuickPaths(['/staff/tickets']);
        }
    }, []);

    const canAccess = (path: string) => allowedQuickPaths === 'ALL' || allowedQuickPaths.includes(path);

    const fetchStats = async () => {
        try {
            setLoading(true);
            const [resStats, resReports, resTickets] = await Promise.all([
                fetch(`${API_BASE}/api/support/dashboard/stats`, { headers: getAuthHeaders() }),
                fetch(`${API_BASE}/api/staff/reports`, { headers: getAuthHeaders() }).catch(() => null),
                fetch(`${API_BASE}/api/staff/tickets`, { headers: getAuthHeaders() }).catch(() => null),
            ]);
            if (resStats.ok) {
                const data = await resStats.json();
                setStats({
                    totalTickets: data.totalTickets ?? 0,
                    openTickets: data.openTickets ?? 0,
                    inProgressTickets: data.inProgressTickets ?? 0,
                    resolvedTickets: data.resolvedTickets ?? 0,
                });
                setLastUpdated(
                    new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })
                );
            }
            if (resReports && resReports.ok) {
                const rep = await resReports.json();
                setAiResolutionRate(typeof rep.aiResolutionRate === 'number' ? rep.aiResolutionRate : null);
            } else {
                setAiResolutionRate(null);
            }
            if (resTickets && resTickets.ok) {
                const tks = await resTickets.json();
                setTickets(Array.isArray(tks) ? tks : []);
            }
        } catch (err) {
            console.error('Không thể tải thống kê:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStats();
    }, []);

    const total = stats.totalTickets || 1;
    const newPercent = Math.round((stats.openTickets / total) * 100);
    const inProgressPercent = Math.round((stats.inProgressTickets / total) * 100);
    const resolvedPercent = Math.round((stats.resolvedTickets / total) * 100);

    const availableChannels = useMemo(
        () => Array.from(new Set(tickets.map((t) => String(t.channel || 'WEB').toUpperCase()))),
        [tickets]
    );

    const filteredTickets = useMemo(
        () =>
            channelFilter === 'ALL'
                ? tickets
                : tickets.filter((t) => String(t.channel || '').toUpperCase() === channelFilter),
        [tickets, channelFilter]
    );

    const trend = useMemo(() => buildTicketTrend(filteredTickets, rangeDays), [filteredTickets, rangeDays]);

    const channelRanks = useMemo(() => {
        const grouped = groupCounts(tickets, (t) => String(t.channel || 'WEB').toUpperCase());
        const denom = Math.max(tickets.length, 1);
        return grouped.slice(0, 5).map((g, i) => ({
            id: g.key,
            label: g.key,
            tag: i === 0 ? 'Chính' : undefined,
            value: g.count,
            delta: `${Math.round((g.count / denom) * 100)}%`,
            deltaTone: 'neutral' as const,
            icon: (
                <span className="w-5 h-5 rounded bg-[#F3F4F6] border border-[#E5E7EB] text-[10px] font-semibold text-[#111827] inline-flex items-center justify-center">
                    {g.key.slice(0, 2)}
                </span>
            ),
        }));
    }, [tickets]);

    const intentRanks = useMemo(() => {
        const grouped = groupCounts(tickets, (t) => String(t.intent || 'CHƯA PHÂN LOẠI').toUpperCase());
        const denom = Math.max(tickets.length, 1);
        return grouped.slice(0, 6).map((g) => ({
            id: g.key,
            label: g.key,
            value: g.count,
            delta: `${Math.round((g.count / denom) * 100)}%`,
            deltaTone: 'neutral' as const,
        }));
    }, [tickets]);

    const quickModules = [
        { path: '/staff/tickets', label: 'Hộp thư Ticket', desc: 'L01, L02, L07, L14', icon: Ticket },
        { path: '/staff/chat', label: 'Live Chat CSKH', desc: 'Phiên chat thời gian thực', icon: MessageSquare },
        { path: '/staff/complaints', label: 'Khiếu nại', desc: 'Phối hợp phòng ban L08', icon: ShieldAlert },
        { path: '/staff/refunds', label: 'Hoàn tiền', desc: 'Thẩm định & duyệt L09', icon: RotateCcw },
        { path: '/staff/warranty', label: 'Bảo hành', desc: 'Serial & sửa chữa L10', icon: Shield },
        { path: '/staff/knowledge', label: 'Kho tri thức RAG', desc: 'Vector Qdrant L04', icon: BookOpen },
    ].filter((m) => canAccess(m.path));

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                {/* Page Header (Image 1) */}
                <PageHeader
                    icon={LayoutDashboard}
                    title="Tổng quan CSKH"
                    subtitle={
                        lastUpdated
                            ? `Theo dõi tiến độ yêu cầu, lưu lượng đa kênh và hiệu suất AI. Cập nhật lúc ${lastUpdated}.`
                            : 'Theo dõi tiến độ yêu cầu, lưu lượng đa kênh và hiệu suất AI.'
                    }
                    actions={
                        <>
                            <button type="button" onClick={fetchStats} disabled={loading} className={wsBtn.secondary}>
                                <RefreshCw size={14} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                                <span>{loading ? 'Đang tải...' : 'Đồng bộ'}</span>
                            </button>
                            <Link href="/staff/tickets" className={wsBtn.primary}>
                                <Ticket size={14} />
                                <span>Xem hộp thư Ticket</span>
                            </Link>
                        </>
                    }
                />

                {/* Underline Tabs (Image 1) */}
                <UnderlineTabs
                    tabs={[
                        { id: 'overview', label: 'Tổng quan' },
                        { id: 'channels', label: 'Kênh & Ý định', badge: availableChannels.length || undefined },
                        { id: 'modules', label: 'Phân hệ nghiệp vụ', badge: quickModules.length },
                    ]}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                />

                {/* Filter Bar (Image 1) */}
                {activeTab === 'overview' && (
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#6B7280]">
                            <select
                                aria-label="Khoảng thời gian"
                                value={rangeDays}
                                onChange={(e) => setRangeDays(Number(e.target.value))}
                                className={wsSelectClass}
                            >
                                <option value={7}>7 ngày qua</option>
                                <option value={14}>14 ngày qua</option>
                                <option value={30}>30 ngày qua</option>
                            </select>
                            <span>so với kỳ trước</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            <select
                                aria-label="Lọc kênh"
                                value={channelFilter}
                                onChange={(e) => setChannelFilter(e.target.value)}
                                className={wsSelectClass}
                            >
                                <option value="ALL">Tất cả kênh</option>
                                {availableChannels.map((ch) => (
                                    <option key={ch} value={ch}>
                                        {ch}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                )}

                {activeTab === 'overview' && (
                    <div className="space-y-6">
                        {/* 4 KPI Strip */}
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                            <KpiMetric
                                label="Tổng yêu cầu"
                                value={loading ? '—' : stats.totalTickets}
                                sublabel="Toàn bộ các kênh hỗ trợ"
                            />
                            <KpiMetric
                                label="Mới / Chờ xử lý"
                                value={loading ? '—' : stats.openTickets}
                                delta={`${newPercent}%`}
                                deltaTone="warning"
                                sublabel="Cần phân công xử lý"
                            />
                            <KpiMetric
                                label="Đang xử lý"
                                value={loading ? '—' : stats.inProgressTickets}
                                delta={`${inProgressPercent}%`}
                                deltaTone="neutral"
                                sublabel="Chuyên viên đang trao đổi"
                            />
                            <KpiMetric
                                label="Đã giải quyết"
                                value={loading ? '—' : stats.resolvedTickets}
                                delta={`${resolvedPercent}%`}
                                deltaTone="positive"
                                sublabel="Hoàn tất & đóng ticket"
                            />
                        </div>

                        {/* Signature Image 1 Split Analytics Card */}
                        <div className="space-y-3">
                            <SectionHeading
                                title="Tỷ lệ xử lý & Lưu lượng Ticket"
                                info="Dữ liệu tổng hợp trực tiếp từ API /api/staff/tickets"
                                subtitle={`Số lượng ticket tạo mới theo ngày trong ${rangeDays} ngày qua`}
                                action={
                                    <Link href="/staff/reports" className={wsBtn.secondary}>
                                        <span>Báo cáo L12</span>
                                        <ArrowUpRight size={13} />
                                    </Link>
                                }
                            />
                            <SplitAnalyticsCard
                                left={
                                    <div className="space-y-4">
                                        <div>
                                            <div className="text-[12px] font-medium text-[#6B7280]">
                                                Ticket phát sinh ({rangeDays} ngày)
                                            </div>
                                            <div className="mt-1 flex items-baseline gap-2">
                                                <span className="text-[28px] font-semibold text-[#111827] tracking-[-0.025em] tabular-nums leading-none">
                                                    {trend.currentTotal}
                                                </span>
                                                {trend.deltaPct !== null && (
                                                    <span
                                                        className={`text-[13px] font-medium tabular-nums ${
                                                            trend.deltaPct > 0
                                                                ? 'text-[#059669]'
                                                                : trend.deltaPct < 0
                                                                    ? 'text-[#DC2626]'
                                                                    : 'text-[#6B7280]'
                                                        }`}
                                                    >
                                                        {trend.deltaPct > 0 ? '+' : ''}
                                                        {trend.deltaPct}%
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <TrendChart
                                            data={trend.points}
                                            primaryLabel="Kỳ hiện tại"
                                            secondaryLabel="Kỳ trước"
                                            height={200}
                                        />
                                    </div>
                                }
                                right={
                                    <div className="space-y-3 flex-1 flex flex-col">
                                        <div>
                                            <div className="text-[12px] font-medium text-[#6B7280]">
                                                Phân bố theo kênh
                                            </div>
                                            <div className="mt-1 flex items-baseline gap-2">
                                                <span className="text-[28px] font-semibold text-[#111827] tracking-[-0.025em] tabular-nums leading-none">
                                                    {resolvedPercent}%
                                                </span>
                                                <span className="text-[12.5px] text-[#6B7280]">đã giải quyết</span>
                                            </div>
                                        </div>
                                        <RankList
                                            headerLeft="Kênh tiếp nhận"
                                            headerRight="Ticket"
                                            items={channelRanks}
                                            emptyText="Chưa có ticket để xếp hạng kênh."
                                            footerAction={
                                                <button
                                                    type="button"
                                                    onClick={() => setActiveTab('channels')}
                                                    className={wsBtn.secondary}
                                                >
                                                    Mở rộng
                                                </button>
                                            }
                                        />
                                    </div>
                                }
                            />
                        </div>

                        {/* Status Distribution + AI Summary Row */}
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                            <div className="lg:col-span-8 bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6 space-y-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h3 className="text-[15px] font-semibold text-[#111827]">
                                            Tiến độ giải quyết chung
                                        </h3>
                                        <p className="text-[12.5px] text-[#6B7280] mt-0.5">
                                            Tỷ trọng trên {stats.totalTickets} yêu cầu đã tiếp nhận
                                        </p>
                                    </div>
                                    <span className="text-[12.5px] font-semibold text-[#111827] tabular-nums">
                                        {resolvedPercent}% hoàn thành
                                    </span>
                                </div>
                                <div className="h-2.5 w-full bg-[#F3F4F6] rounded-full overflow-hidden flex gap-0.5">
                                    <div
                                        className="bg-[#10B981] transition-all duration-500"
                                        style={{ width: `${Math.max(0, resolvedPercent)}%` }}
                                        title={`Đã giải quyết: ${stats.resolvedTickets}`}
                                    />
                                    <div
                                        className="bg-[#F59E0B] transition-all duration-500"
                                        style={{ width: `${Math.max(0, inProgressPercent)}%` }}
                                        title={`Đang xử lý: ${stats.inProgressTickets}`}
                                    />
                                    <div
                                        className="bg-[#2563EB] transition-all duration-500"
                                        style={{ width: `${Math.max(0, newPercent)}%` }}
                                        title={`Chờ xử lý: ${stats.openTickets}`}
                                    />
                                </div>
                                <div className="grid grid-cols-3 gap-3 pt-1 text-[12.5px]">
                                    <div className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-[#10B981] shrink-0" />
                                        <span className="text-[#4B5563]">Đã xử lý</span>
                                        <span className="font-semibold text-[#111827] tabular-nums ml-auto">
                                            {stats.resolvedTickets}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-[#F59E0B] shrink-0" />
                                        <span className="text-[#4B5563]">Đang xử lý</span>
                                        <span className="font-semibold text-[#111827] tabular-nums ml-auto">
                                            {stats.inProgressTickets}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <span className="w-2 h-2 rounded-full bg-[#2563EB] shrink-0" />
                                        <span className="text-[#4B5563]">Chờ tiếp nhận</span>
                                        <span className="font-semibold text-[#111827] tabular-nums ml-auto">
                                            {stats.openTickets}
                                        </span>
                                    </div>
                                </div>
                            </div>

                            <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 sm:p-6 flex flex-col justify-between gap-4">
                                <div className="space-y-2">
                                    <div className="flex items-center justify-between">
                                        <span className="inline-flex items-center gap-2 text-[13px] font-semibold text-[#111827]">
                                            <Bot size={15} className="text-[#2563EB]" />
                                            Tỷ lệ AI tự xử lý
                                        </span>
                                        <span className="px-2 py-0.5 rounded bg-[#F3F4F6] text-[11px] font-medium text-[#4B5563]">
                                            L02 • L04
                                        </span>
                                    </div>
                                    <div className="text-[28px] font-semibold text-[#111827] tabular-nums tracking-[-0.02em]">
                                        {aiResolutionRate !== null ? `${aiResolutionRate}%` : '—'}
                                    </div>
                                    <p className="text-[12.5px] text-[#6B7280] leading-relaxed">
                                        Tự động phân loại ý định, điều phối phòng ban và phản hồi FAQ qua kho tri thức RAG.
                                    </p>
                                </div>
                                {canAccess('/staff/knowledge') && (
                                    <Link
                                        href="/staff/knowledge"
                                        className="inline-flex items-center justify-between text-[13px] font-medium text-[#2563EB] hover:text-[#1D4ED8] pt-3 border-t border-[#F3F4F6]"
                                    >
                                        <span>Quản lý kho tri thức RAG</span>
                                        <ChevronRight size={14} />
                                    </Link>
                                )}
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'channels' && (
                    <SplitAnalyticsCard
                        left={
                            <div className="space-y-3">
                                <h3 className="text-[15px] font-semibold text-[#111827]">Xếp hạng kênh tiếp nhận</h3>
                                <RankList
                                    headerLeft="Kênh"
                                    headerRight="Số lượng"
                                    items={channelRanks}
                                    emptyText="Chưa có dữ liệu kênh."
                                />
                            </div>
                        }
                        right={
                            <div className="space-y-3">
                                <h3 className="text-[15px] font-semibold text-[#111827]">Phân loại ý định (L02)</h3>
                                <RankList
                                    headerLeft="Ý định"
                                    headerRight="Số lượng"
                                    items={intentRanks}
                                    emptyText="Chưa có dữ liệu ý định."
                                />
                            </div>
                        }
                    />
                )}

                {activeTab === 'modules' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
                        {quickModules.map((m) => {
                            const Icon = m.icon;
                            return (
                                <Link
                                    key={m.path}
                                    href={m.path}
                                    className="bg-white border border-[#E5E7EB] hover:border-[#D1D5DB] hover:bg-[#FCFCFD] rounded-xl p-4 flex items-center justify-between gap-3 transition-colors group"
                                >
                                    <div className="flex items-center gap-3 min-w-0">
                                        <div className="w-9 h-9 rounded-lg bg-[#F3F4F6] text-[#111827] flex items-center justify-center shrink-0">
                                            <Icon size={17} />
                                        </div>
                                        <div className="min-w-0">
                                            <div className="text-[13.5px] font-semibold text-[#111827] truncate">
                                                {m.label}
                                            </div>
                                            <div className="text-[12px] text-[#6B7280] truncate">{m.desc}</div>
                                        </div>
                                    </div>
                                    <ChevronRight size={15} className="text-[#9CA3AF] group-hover:text-[#111827] shrink-0" />
                                </Link>
                            );
                        })}
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
