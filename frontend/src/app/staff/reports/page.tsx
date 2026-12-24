'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE } from '@/utils/api';
import {
    BarChart3,
    RotateCcw,
    Sparkles,
    Plus,
    ExternalLink,
    History,
    HelpCircle,
} from 'lucide-react';
import {
    PageHeader,
    UnderlineTabs,
    SectionHeading,
    SplitAnalyticsCard,
    KpiMetric,
    RankList,
    StatusBadge,
    NoticeBanner,
    wsBtn,
    wsInputClass,
} from '@/components/workspace/ui';
import { DataTableCard, wsTable, exportRowsToCsv } from '@/components/workspace/DataTableCard';

type ReportTab = 'overview' | 'gaps' | 'logs';

export default function StaffReportsPage() {
    const [activeTab, setActiveTab] = useState<ReportTab>('overview');
    const [report, setReport] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [generating, setGenerating] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [gapFilter, setGapFilter] = useState<'ALL' | 'NEW' | 'ADDED_TO_KB' | 'IGNORED'>('ALL');
    const [gapSearch, setGapSearch] = useState('');
    const [gapPage, setGapPage] = useState(1);
    const [updatingGapId, setUpdatingGapId] = useState<number | null>(null);
    const [newTaskQuestion, setNewTaskQuestion] = useState('');
    const [creatingTask, setCreatingTask] = useState(false);

    const getAuthHeaders = (withJson = false): Record<string, string> => {
        const headers: Record<string, string> = {};
        if (withJson) headers['Content-Type'] = 'application/json';
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
            if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    };

    const fetchReports = async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/reports`, { headers: getAuthHeaders() });
            if (res.ok) {
                setReport(await res.json());
            } else {
                const err = await res.json().catch(() => null);
                setErrorMsg(err?.error || err?.message || `Không thể tải báo cáo L12 (HTTP ${res.status})`);
            }
        } catch {
            setErrorMsg('Không thể kết nối máy chủ Backend để tải dữ liệu báo cáo L12.');
        } finally {
            setLoading(false);
        }
    };

    const handleTriggerReport = async () => {
        setGenerating(true);
        setNotice(null);
        setErrorMsg(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/reports/trigger`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ actor: 'STAFF_PORTAL' }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
                setNotice(data.message || 'Đã tổng hợp báo cáo L12 thành công.');
                if (data.report) setReport(data.report);
                else await fetchReports();
                if (data.mode === 'N8N_WORKFLOW') setTimeout(() => fetchReports(), 3500);
            } else {
                setErrorMsg(data?.error || data?.message || `Lỗi kích hoạt báo cáo (HTTP ${res.status})`);
            }
        } catch (e: any) {
            setErrorMsg('Không thể kết nối tới Backend Báo cáo L12: ' + (e?.message || 'Unknown error'));
        } finally {
            setGenerating(false);
            setTimeout(() => setNotice(null), 7000);
        }
    };

    const handleUpdateGapStatus = async (gapId: number, status: 'ADDED_TO_KB' | 'IGNORED' | 'NEW') => {
        setUpdatingGapId(gapId);
        setErrorMsg(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/reports/gaps/${gapId}`, {
                method: 'PATCH',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ status, actor: 'STAFF_PORTAL' }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
                setNotice(data.message);
                await fetchReports();
            } else {
                setErrorMsg(data?.error || `Không thể cập nhật lỗ hổng #${gapId}`);
            }
        } catch (e: any) {
            setErrorMsg('Lỗi kết nối khi cập nhật Knowledge Gap: ' + (e?.message || 'Unknown error'));
        } finally {
            setUpdatingGapId(null);
            setTimeout(() => setNotice(null), 5000);
        }
    };

    const handleCreateTask = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTaskQuestion.trim()) return;
        setCreatingTask(true);
        setErrorMsg(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/reports/tasks`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    title: newTaskQuestion.trim(),
                    gapQuestion: newTaskQuestion.trim(),
                    actor: 'STAFF_PORTAL',
                }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
                setNewTaskQuestion('');
                setNotice(data.message);
                await fetchReports();
            } else {
                setErrorMsg(data?.error || 'Không thể tạo task cải tiến tri thức.');
            }
        } catch (err: any) {
            setErrorMsg('Lỗi kết nối khi tạo task cải tiến: ' + (err?.message || 'Unknown error'));
        } finally {
            setCreatingTask(false);
            setTimeout(() => setNotice(null), 5000);
        }
    };

    useEffect(() => {
        fetchReports();
    }, []);

    const channels = report?.ticketsByChannel || {};
    const intents = report?.ticketsByIntent || {};
    const gaps: any[] = report?.noAnswerGaps || [];
    const recentLogs: any[] = report?.recentLogs || [];

    const parseQuestion = (raw: string) => {
        try {
            const parsed = JSON.parse(raw);
            if (parsed.text) return parsed.text;
        } catch {}
        return raw;
    };

    const filteredGaps = useMemo(() => {
        return gaps.filter((g) => {
            if (gapFilter !== 'ALL' && g.status !== gapFilter) return false;
            if (!gapSearch.trim()) return true;
            const q = gapSearch.toLowerCase();
            return (
                String(parseQuestion(g.question || '')).toLowerCase().includes(q) ||
                String(g.ticketCode || g.id || '').toLowerCase().includes(q)
            );
        });
    }, [gaps, gapFilter, gapSearch]);

    const gapPageSize = 12;
    const pagedGaps = filteredGaps.slice((gapPage - 1) * gapPageSize, gapPage * gapPageSize);

    const channelRanks = useMemo(() => {
        const entries = Object.entries(channels).sort((a, b) => Number(b[1]) - Number(a[1]));
        const total = entries.reduce((acc, [, v]) => acc + (Number(v) || 0), 0) || 1;
        return entries.map(([key, count], i) => ({
            id: key,
            label: key,
            tag: i === 0 ? 'Chính' : undefined,
            value: Number(count),
            delta: `${Math.round((Number(count) / total) * 100)}%`,
            deltaTone: 'neutral' as const,
            icon: (
                <span className="w-5 h-5 rounded bg-[#F3F4F6] border border-[#E5E7EB] text-[10px] font-semibold text-[#111827] inline-flex items-center justify-center">
                    {key.slice(0, 2)}
                </span>
            ),
        }));
    }, [channels]);

    const intentRanks = useMemo(() => {
        const entries = Object.entries(intents).sort((a, b) => Number(b[1]) - Number(a[1]));
        const total = entries.reduce((acc, [, v]) => acc + (Number(v) || 0), 0) || 1;
        return entries.map(([key, count]) => ({
            id: key,
            label: key,
            value: Number(count),
            delta: `${Math.round((Number(count) / total) * 100)}%`,
            deltaTone: 'neutral' as const,
        }));
    }, [intents]);

    const getGapBadge = (status: string) => {
        if (status === 'ADDED_TO_KB') return <StatusBadge dot tone="success">Đã thêm KB</StatusBadge>;
        if (status === 'IGNORED') return <StatusBadge tone="neutral">Đã bỏ qua</StatusBadge>;
        return <StatusBadge dot tone="warning">Mới (NEW)</StatusBadge>;
    };

    const handleExportGaps = () => {
        exportRowsToCsv(
            'lotuscare-knowledge-gaps.csv',
            ['ID', 'Nội dung câu hỏi', 'Ticket', 'Trạng thái', 'Thời gian'],
            filteredGaps.map((g) => [
                g.id,
                parseQuestion(g.question || ''),
                g.ticketCode || g.ticketId || 'Thủ công',
                g.status,
                g.createdAt ? new Date(g.createdAt).toLocaleString('vi-VN') : '',
            ])
        );
    };

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                <PageHeader
                    icon={BarChart3}
                    title="Báo cáo vận hành"
                    subtitle="Số liệu thực từ MySQL: SLA, phân bố kênh/ý định, AI tự xử lý, CSAT và lỗ hổng tri thức (L12)."
                    actions={
                        <>
                            <button type="button" onClick={fetchReports} disabled={loading} className={wsBtn.secondary}>
                                <RotateCcw size={14} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                                <span>Làm mới</span>
                            </button>
                            <button type="button" onClick={handleTriggerReport} disabled={generating} className={wsBtn.primary}>
                                <Sparkles size={14} className={generating ? 'animate-spin' : ''} />
                                <span>{generating ? 'Đang tổng hợp...' : 'Kích hoạt báo cáo L12'}</span>
                            </button>
                        </>
                    }
                />

                <UnderlineTabs
                    tabs={[
                        { id: 'overview', label: 'Tổng quan KPI' },
                        { id: 'gaps', label: 'Lỗ hổng tri thức', badge: gaps.length, badgeTone: gaps.length > 0 ? 'blue' : 'neutral' },
                        { id: 'logs', label: 'Nhật ký L12', badge: recentLogs.length || undefined },
                    ]}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                />

                {notice && <NoticeBanner tone="success" message={notice} onClose={() => setNotice(null)} />}
                {errorMsg && <NoticeBanner tone="error" message={errorMsg} onClose={() => setErrorMsg(null)} />}

                {/* 5 Operational KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                    <KpiMetric
                        label="Phản hồi đầu TB"
                        value={`${report?.avgResponseTimeMinutes ?? 0}p`}
                        sublabel="Từ first_response_at"
                    />
                    <KpiMetric
                        label="AI tự xử lý"
                        value={`${report?.aiResolutionRate ?? 0}%`}
                        sublabel={`Trên ${report?.resolvedTickets ?? 0} ticket đóng`}
                    />
                    <KpiMetric
                        label="Hài lòng (CSAT)"
                        value={`${report?.csatAverage ?? 0}/5`}
                        delta={`${report?.csatCount ?? 0} lượt`}
                        deltaTone="positive"
                        sublabel="Đánh giá thực tế"
                    />
                    <KpiMetric
                        label="Vi phạm SLA"
                        value={`${report?.slaBreachRate ?? 0}%`}
                        delta={`${report?.slaBreachedCount ?? 0} quá hạn`}
                        deltaTone={(report?.slaBreachedCount ?? 0) > 0 ? 'negative' : 'positive'}
                        sublabel="Theo dõi cam kết SLA"
                    />
                    <KpiMetric
                        label="Tổng yêu cầu"
                        value={report?.totalTickets ?? 0}
                        sublabel={`${report?.resolvedTickets ?? 0} đã hoàn tất`}
                        className="col-span-2 lg:col-span-1"
                    />
                </div>

                {activeTab === 'overview' && (
                    <div className="space-y-4">
                        <SectionHeading
                            title="Phân bố theo Kênh & Ý định khách hàng"
                            subtitle="Tỷ trọng ticket theo nguồn tiếp nhận (L01) và kết quả phân loại ý định AI (L02)."
                        />
                        <SplitAnalyticsCard
                            left={
                                <div className="space-y-3">
                                    <h3 className="text-[14.5px] font-semibold text-[#111827]">
                                        Kênh tiếp nhận (L01)
                                    </h3>
                                    <RankList
                                        headerLeft="Kênh"
                                        headerRight="Ticket"
                                        items={channelRanks}
                                        emptyText="Chưa có dữ liệu ticket theo kênh."
                                    />
                                </div>
                            }
                            right={
                                <div className="space-y-3">
                                    <h3 className="text-[14.5px] font-semibold text-[#111827]">
                                        Ý định khách hàng (L02)
                                    </h3>
                                    <RankList
                                        headerLeft="Ý định"
                                        headerRight="Ticket"
                                        items={intentRanks}
                                        emptyText="Chưa có dữ liệu phân loại ý định."
                                    />
                                </div>
                            }
                        />
                    </div>
                )}

                {activeTab === 'gaps' && (
                    <div className="space-y-4">
                        <form onSubmit={handleCreateTask} className="flex flex-col sm:flex-row gap-2">
                            <input
                                type="text"
                                placeholder="Thêm câu hỏi / chủ đề cần bổ sung vào Kho tri thức (L04)..."
                                value={newTaskQuestion}
                                onChange={(e) => setNewTaskQuestion(e.target.value)}
                                className={wsInputClass}
                            />
                            <button
                                type="submit"
                                disabled={creatingTask || !newTaskQuestion.trim()}
                                className={wsBtn.primary}
                            >
                                <Plus size={14} />
                                <span>{creatingTask ? 'Đang lưu...' : 'Tạo task cải tiến'}</span>
                            </button>
                        </form>

                        <DataTableCard
                            searchValue={gapSearch}
                            onSearchChange={(v) => {
                                setGapSearch(v);
                                setGapPage(1);
                            }}
                            searchPlaceholder="Tìm nội dung câu hỏi hoặc mã ticket..."
                            toolbarFilters={
                                <div className="inline-flex items-center gap-1 bg-[#F3F4F6] p-0.5 rounded-lg">
                                    {[
                                        { key: 'ALL', label: `Tất cả (${gaps.length})` },
                                        { key: 'NEW', label: `Mới (${report?.gapSummary?.newCount ?? 0})` },
                                        { key: 'ADDED_TO_KB', label: `Đã thêm (${report?.gapSummary?.addedCount ?? 0})` },
                                        { key: 'IGNORED', label: `Bỏ qua (${report?.gapSummary?.ignoredCount ?? 0})` },
                                    ].map((tab) => (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            onClick={() => {
                                                setGapFilter(tab.key as any);
                                                setGapPage(1);
                                            }}
                                            className={`px-2.5 py-1 rounded-md text-[12px] font-medium cursor-pointer transition-colors ${
                                                gapFilter === tab.key
                                                    ? 'bg-white text-[#111827] shadow-2xs'
                                                    : 'text-[#6B7280] hover:text-[#111827]'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    ))}
                                </div>
                            }
                            onExport={handleExportGaps}
                            onRefresh={fetchReports}
                            refreshing={loading}
                            loading={loading}
                            totalCount={filteredGaps.length}
                            page={gapPage}
                            pageSize={gapPageSize}
                            onPageChange={setGapPage}
                            unitLabel="lỗ hổng"
                            summaryLabel="Mới cần bổ sung"
                            summaryValue={report?.gapSummary?.newCount ?? 0}
                            emptyState={
                                <div className="py-14 text-center space-y-1.5">
                                    <HelpCircle size={26} className="mx-auto text-[#D1D5DB]" />
                                    <p className="text-[13.5px] font-medium text-[#111827]">Không có câu hỏi nào ở bộ lọc này</p>
                                    <p className="text-[12px] text-[#6B7280]">
                                        Nhấn &ldquo;Kích hoạt báo cáo L12&rdquo; hoặc tạo task cải tiến mới ở trên.
                                    </p>
                                </div>
                            }
                        >
                            <table className={wsTable.table}>
                                <thead>
                                    <tr className={wsTable.theadRow}>
                                        <th className={wsTable.th}>ID</th>
                                        <th className={wsTable.th}>Câu hỏi / Đề xuất</th>
                                        <th className={wsTable.th}>Ticket</th>
                                        <th className={wsTable.th}>Trạng thái</th>
                                        <th className={wsTable.th}>Thời gian</th>
                                        <th className={wsTable.thRight}>Thao tác</th>
                                    </tr>
                                </thead>
                                <tbody className={wsTable.tbody}>
                                    {pagedGaps.map((g) => (
                                        <tr key={g.id} className={wsTable.tr}>
                                            <td className={`${wsTable.td} font-mono text-[#6B7280]`}>#{g.id}</td>
                                            <td className={`${wsTable.td} font-medium text-[#111827]`}>
                                                {parseQuestion(g.question || '')}
                                            </td>
                                            <td className={wsTable.td}>
                                                {g.ticketId ? (
                                                    <Link
                                                        href={`/staff/tickets/${g.ticketId}`}
                                                        className="inline-flex items-center gap-1 font-mono text-[12px] text-[#2563EB] hover:underline"
                                                    >
                                                        #{g.ticketCode || g.ticketId} <ExternalLink size={11} />
                                                    </Link>
                                                ) : (
                                                    <span className="text-[#6B7280]">Thủ công</span>
                                                )}
                                            </td>
                                            <td className={wsTable.td}>{getGapBadge(g.status)}</td>
                                            <td className={`${wsTable.td} text-[#6B7280] whitespace-nowrap`}>
                                                {g.createdAt ? new Date(g.createdAt).toLocaleString('vi-VN') : 'Mới ghi nhận'}
                                            </td>
                                            <td className={`${wsTable.tdRight} whitespace-nowrap`}>
                                                <div className="inline-flex items-center gap-1.5">
                                                    {g.status !== 'ADDED_TO_KB' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleUpdateGapStatus(g.id, 'ADDED_TO_KB')}
                                                            disabled={updatingGapId === g.id}
                                                            className="px-2.5 py-1 rounded-md border border-[#D1FAE5] bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#047857] text-[12px] font-medium cursor-pointer"
                                                        >
                                                            Đã thêm KB
                                                        </button>
                                                    )}
                                                    {g.status !== 'IGNORED' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleUpdateGapStatus(g.id, 'IGNORED')}
                                                            disabled={updatingGapId === g.id}
                                                            className="px-2.5 py-1 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[#4B5563] text-[12px] font-medium cursor-pointer"
                                                        >
                                                            Bỏ qua
                                                        </button>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </DataTableCard>
                    </div>
                )}

                {activeTab === 'logs' && (
                    <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                        {recentLogs.length === 0 ? (
                            <div className="py-14 text-center space-y-1.5">
                                <History size={26} className="mx-auto text-[#D1D5DB]" />
                                <p className="text-[13.5px] font-medium text-[#111827]">Chưa có nhật ký hoạt động L12</p>
                            </div>
                        ) : (
                            <div className="divide-y divide-[#F3F4F6]">
                                {recentLogs.map((logItem) => (
                                    <div
                                        key={logItem.id}
                                        className="px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 text-[13px] hover:bg-[#F9FAFB]"
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <StatusBadge tone="blue">{logItem.action}</StatusBadge>
                                            <span className="text-[#4B5563]">bởi {logItem.actor || 'SYSTEM'}</span>
                                        </div>
                                        <span className="text-[12px] text-[#6B7280] tabular-nums">
                                            {logItem.createdAt ? new Date(logItem.createdAt).toLocaleString('vi-VN') : ''}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
