'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE } from '@/utils/api';
import {
    ArrowRight,
    Ticket as TicketIcon,
    Building2,
    Zap,
} from 'lucide-react';
import {
    PageHeader,
    UnderlineTabs,
    KpiMetric,
    StatusBadge,
    NoticeBanner,
    wsBtn,
    wsSelectClass,
} from '@/components/workspace/ui';
import { DataTableCard, wsTable, exportRowsToCsv } from '@/components/workspace/DataTableCard';

export default function StaffTicketListPage() {
    const [tickets, setTickets] = useState<any[]>([]);
    const [slaOverview, setSlaOverview] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [triggeringSla, setTriggeringSla] = useState(false);
    const [routingL14, setRoutingL14] = useState(false);
    const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'warning' | 'error'; text: string } | null>(null);

    const [searchQuery, setSearchQuery] = useState('');
    const [channelFilter, setChannelFilter] = useState('');
    const [intentFilter, setIntentFilter] = useState('');
    const [urgencyFilter, setUrgencyFilter] = useState('');
    const [reviewTab, setReviewTab] = useState<'STAFF' | 'HUMAN' | 'AI_ONLY' | 'ALL'>('STAFF');
    const [page, setPage] = useState(1);
    const pageSize = 15;

    const getAuthHeaders = (withJson = false): Record<string, string> => {
        const headers: Record<string, string> = {};
        if (withJson) headers['Content-Type'] = 'application/json';
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
            if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    };

    const showNotice = (tone: 'info' | 'success' | 'warning' | 'error', text: string) => {
        setNotice({ tone, text });
        setTimeout(() => setNotice(null), 6000);
    };

    const fetchSlaOverview = async () => {
        try {
            const res = await fetch(`${API_BASE}/api/sla/overview`, { headers: getAuthHeaders() });
            if (res.ok) setSlaOverview(await res.json());
        } catch (err) {
            console.error('Lỗi tải SLA overview:', err);
        }
    };

    const fetchTickets = async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const params = new URLSearchParams();
            if (channelFilter) params.append('channel', channelFilter);
            if (intentFilter) params.append('intent', intentFilter);
            if (urgencyFilter) params.append('priority', urgencyFilter);

            const res = await fetch(`${API_BASE}/api/staff/tickets?${params.toString()}`, {
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                const data = await res.json();
                setTickets(Array.isArray(data) ? data : []);
                setPage(1);
            } else {
                const errData = await res.json().catch(() => null);
                setErrorMsg(errData?.error || errData?.message || `Không thể tải danh sách ticket (HTTP ${res.status})`);
            }
        } catch {
            setErrorMsg('Không thể kết nối máy chủ Backend để tải danh sách ticket.');
        } finally {
            setLoading(false);
        }
    };

    const handleTriggerSla = async () => {
        setTriggeringSla(true);
        try {
            const res = await fetch(`${API_BASE}/api/sla/trigger`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ actor: 'TICKET_INBOX', reason: 'Quét SLA từ danh sách Ticket' }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
                showNotice('success', data.message || 'Đã kích hoạt quét giám sát SLA L07.');
                if (data.overview) setSlaOverview(data.overview);
                await fetchTickets();
            } else {
                showNotice('warning', `Kích hoạt SLA thất bại: ${data?.message || 'Lỗi không xác định'}`);
            }
        } catch (err: any) {
            showNotice('error', `Lỗi kết nối khi quét SLA: ${err?.message || 'Không thể gọi API'}`);
        } finally {
            setTriggeringSla(false);
        }
    };

    const handleTriggerL14 = async () => {
        setRoutingL14(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/tickets/auto-route-all`, {
                method: 'POST',
                headers: getAuthHeaders(true),
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                showNotice('success', data?.message || 'Đã kích hoạt phân chia phòng ban L14 thành công.');
                await fetchTickets();
            } else {
                showNotice('warning', `Phân ban L14 thất bại: ${data?.message || 'Lỗi không xác định'}`);
            }
        } catch (err: any) {
            showNotice('error', `Lỗi kết nối phân ban L14: ${err?.message || 'Không thể gọi API'}`);
        } finally {
            setRoutingL14(false);
        }
    };

    useEffect(() => {
        fetchTickets();
        fetchSlaOverview();
    }, [channelFilter, intentFilter, urgencyFilter]);

    const isAiOnlyChat = (t: any) => {
        const intent = String(t.intent || '').toUpperCase();
        const isChatChannel =
            String(t.channel || '').toUpperCase() === 'LIVECHAT' ||
            String(t.ticketCode || '').toUpperCase().startsWith('CHAT-');
        const hasWorkflowAction = ['COMPLAINT', 'REFUND', 'WARRANTY'].includes(intent);
        return (
            isChatChannel &&
            !t.needHumanReview &&
            !t.assignee &&
            String(t.status || '').toUpperCase() !== 'ESCALATED' &&
            !hasWorkflowAction
        );
    };

    const tabCounts = useMemo(() => {
        let staff = 0;
        let human = 0;
        let aiOnly = 0;
        for (const t of tickets) {
            if (t.needHumanReview) human++;
            if (isAiOnlyChat(t)) aiOnly++;
            else staff++;
        }
        return { staff, human, aiOnly, all: tickets.length };
    }, [tickets]);

    const filteredTickets = useMemo(() => {
        let list = tickets;
        if (reviewTab === 'STAFF') {
            list = list.filter((t) => !isAiOnlyChat(t));
        } else if (reviewTab === 'HUMAN') {
            list = list.filter((t) => Boolean(t.needHumanReview));
        } else if (reviewTab === 'AI_ONLY') {
            list = list.filter((t) => isAiOnlyChat(t));
        }

        if (!searchQuery.trim()) return list;
        const q = searchQuery.toLowerCase();
        return list.filter(
            (t) =>
                (t.ticketCode && t.ticketCode.toLowerCase().includes(q)) ||
                (t.subject && t.subject.toLowerCase().includes(q)) ||
                (t.previewMessage && t.previewMessage.toLowerCase().includes(q)) ||
                (t.aiSummary && t.aiSummary.toLowerCase().includes(q)) ||
                (t.customerName && t.customerName.toLowerCase().includes(q)) ||
                (t.customerEmail && t.customerEmail.toLowerCase().includes(q))
        );
    }, [tickets, reviewTab, searchQuery]);

    const pagedTickets = useMemo(
        () => filteredTickets.slice((page - 1) * pageSize, page * pageSize),
        [filteredTickets, page]
    );

    const getSlaBadge = (ticket: any) => {
        const alertLevel = Number(ticket.lastAlertLevel || 0);
        const breached = Boolean(ticket.slaBreached);
        const dueAtMs = ticket.dueAt ? new Date(ticket.dueAt).getTime() : null;
        const isPastDue =
            dueAtMs !== null &&
            !Number.isNaN(dueAtMs) &&
            Date.now() > dueAtMs &&
            ticket.status !== 'RESOLVED' &&
            ticket.status !== 'CLOSED';

        if (alertLevel >= 3) return <StatusBadge dot tone="danger">Trễ &gt;150%</StatusBadge>;
        if (breached || alertLevel >= 2 || isPastDue) return <StatusBadge dot tone="warning">Quá hạn</StatusBadge>;
        if (alertLevel === 1) return <StatusBadge dot tone="warning">Cảnh báo 80%</StatusBadge>;
        return <StatusBadge dot tone="success">An toàn</StatusBadge>;
    };

    const getRiskScoreCell = (score?: number) => {
        if (score === undefined || score === null) return <span className="text-[#9CA3AF]">—</span>;
        if (score >= 70) return <StatusBadge tone="danger">{score}/100</StatusBadge>;
        if (score >= 40) return <StatusBadge tone="warning">{score}/100</StatusBadge>;
        return <span className="text-[#4B5563] tabular-nums">{score}/100</span>;
    };

    const handleExport = () => {
        exportRowsToCsv(
            'lotuscare-tickets.csv',
            ['Mã Ticket', 'Tiêu đề', 'Khách hàng', 'Kênh', 'Ý định', 'Phụ trách', 'Trạng thái', 'Rủi ro'],
            filteredTickets.map((t) => [
                t.ticketCode || t.id,
                t.subject || '',
                t.customerName || 'Khách vãng lai',
                t.channel || '',
                t.intent || '',
                t.assignee || 'Chưa phân công',
                t.status || '',
                t.riskScore ?? '',
            ])
        );
    };

    const breachedCount = (slaOverview?.breached100Count ?? 0) + (slaOverview?.critical150Count ?? 0);

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                <PageHeader
                    icon={TicketIcon}
                    title="Hộp thư Ticket"
                    subtitle="Hộp thư đa kênh L01 • Phân loại L02 • Giám sát SLA L07 • Điều phối L14."
                    actions={
                        <>
                            <button type="button" onClick={handleTriggerL14} disabled={routingL14} className={wsBtn.secondary}>
                                <Building2 size={14} className={routingL14 ? 'animate-spin' : ''} />
                                <span>{routingL14 ? 'Đang phân ban...' : 'Phân ban L14'}</span>
                            </button>
                            <button type="button" onClick={handleTriggerSla} disabled={triggeringSla} className={wsBtn.primary}>
                                <Zap size={14} className={triggeringSla ? 'animate-spin' : ''} />
                                <span>{triggeringSla ? 'Đang quét SLA...' : 'Quét SLA (L07)'}</span>
                            </button>
                        </>
                    }
                />

                <UnderlineTabs
                    tabs={[
                        { id: 'STAFF', label: 'Phiếu cần nhân viên', badge: tabCounts.staff, badgeTone: 'blue' },
                        { id: 'HUMAN', label: 'Cần duyệt phản hồi', badge: tabCounts.human },
                        { id: 'AI_ONLY', label: 'Phiên chat AI tự xử lý', badge: tabCounts.aiOnly },
                        { id: 'ALL', label: 'Tất cả', badge: tabCounts.all },
                    ]}
                    activeTab={reviewTab}
                    onChange={(tab) => {
                        setReviewTab(tab);
                        setPage(1);
                    }}
                />

                {notice && <NoticeBanner tone={notice.tone} message={notice.text} onClose={() => setNotice(null)} />}
                {errorMsg && <NoticeBanner tone="error" message={errorMsg} onClose={() => setErrorMsg(null)} />}

                {slaOverview && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        <KpiMetric label="Tuân thủ SLA" value={`${slaOverview.slaComplianceRate ?? 100}%`} deltaTone="positive" />
                        <KpiMetric label="An toàn (<80%)" value={slaOverview.safeCount ?? 0} />
                        <KpiMetric label="Cảnh báo (80–100%)" value={slaOverview.warning80Count ?? 0} deltaTone="warning" />
                        <KpiMetric label="Quá hạn (100–150%)" value={slaOverview.breached100Count ?? 0} deltaTone="negative" />
                        <KpiMetric label="Trễ nặng (>150%)" value={slaOverview.critical150Count ?? 0} deltaTone="negative" className="col-span-2 sm:col-span-1" />
                    </div>
                )}

                <DataTableCard
                    searchValue={searchQuery}
                    onSearchChange={(v) => {
                        setSearchQuery(v);
                        setPage(1);
                    }}
                    searchPlaceholder="Tìm mã ticket, tiêu đề, khách hàng..."
                    toolbarFilters={
                        <>
                            <select
                                aria-label="Lọc kênh"
                                value={channelFilter}
                                onChange={(e) => setChannelFilter(e.target.value)}
                                className={wsSelectClass}
                            >
                                <option value="">Tất cả kênh</option>
                                <option value="WEB">Web</option>
                                <option value="LIVECHAT">Live Chat</option>
                                <option value="TELEGRAM">Telegram</option>
                                <option value="ZALO">Zalo OA</option>
                                <option value="EMAIL">Email</option>
                            </select>
                            <select
                                aria-label="Lọc ý định"
                                value={intentFilter}
                                onChange={(e) => setIntentFilter(e.target.value)}
                                className={wsSelectClass}
                            >
                                <option value="">Tất cả ý định</option>
                                <option value="COMPLAINT">Khiếu nại (L08)</option>
                                <option value="REFUND">Hoàn tiền (L09)</option>
                                <option value="WARRANTY">Bảo hành (L10)</option>
                                <option value="ORDER_STATUS">Tra cứu đơn</option>
                                <option value="FAQ">Chính sách FAQ</option>
                            </select>
                            <select
                                aria-label="Lọc độ ưu tiên"
                                value={urgencyFilter}
                                onChange={(e) => setUrgencyFilter(e.target.value)}
                                className={wsSelectClass}
                            >
                                <option value="">Độ ưu tiên</option>
                                <option value="P1">P1 — Khẩn cấp</option>
                                <option value="P2">P2 — Cao</option>
                                <option value="P3">P3 — Trung bình</option>
                                <option value="P4">P4 — Thấp</option>
                            </select>
                        </>
                    }
                    onExport={handleExport}
                    onRefresh={fetchTickets}
                    refreshing={loading}
                    loading={loading}
                    totalCount={filteredTickets.length}
                    page={page}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    unitLabel="ticket"
                    summaryLabel="Quá hạn SLA"
                    summaryValue={breachedCount}
                    summaryInfo="Tổng số ticket đã vượt ngưỡng 100% thời gian cam kết SLA"
                    emptyState={
                        <div className="py-16 text-center space-y-1.5">
                            <TicketIcon size={28} className="mx-auto text-[#D1D5DB]" />
                            <p className="text-[14px] font-medium text-[#111827]">Không có ticket nào thỏa mãn bộ lọc</p>
                            <p className="text-[12.5px] text-[#6B7280]">Thử xóa bộ lọc hoặc tìm từ khóa khác.</p>
                        </div>
                    }
                >
                    <table className={wsTable.table}>
                        <thead>
                            <tr className={wsTable.theadRow}>
                                <th className={wsTable.th}>Ticket</th>
                                <th className={wsTable.th}>Khách hàng</th>
                                <th className={wsTable.th}>Ý định / Phụ trách</th>
                                <th className={wsTable.th}>Chế độ xử lý</th>
                                <th className={wsTable.th}>SLA</th>
                                <th className={wsTable.thRight}>Rủi ro</th>
                                <th className={wsTable.thRight}>Chi tiết</th>
                            </tr>
                        </thead>
                        <tbody className={wsTable.tbody}>
                            {pagedTickets.map((t) => (
                                <tr key={t.id} className={wsTable.tr}>
                                    <td className={wsTable.td}>
                                        <Link
                                            href={`/staff/tickets/${t.id}`}
                                            className="font-semibold text-[#111827] hover:text-[#2563EB] transition-colors"
                                        >
                                            #{t.ticketCode || t.id}
                                        </Link>
                                        {t.aiSummary ? (
                                            <div
                                                className="text-[12px] text-[#374151] max-w-[320px] line-clamp-2 mt-0.5 leading-snug"
                                                title={t.aiSummary}
                                            >
                                                <span className="inline-block mr-1.5 px-1.5 py-0.2 rounded bg-[#F5F3FF] text-[#6D28D9] border border-[#DDD6FE] text-[10px] font-semibold align-middle">
                                                    AI
                                                </span>
                                                {t.aiSummary}
                                            </div>
                                        ) : (
                                            <div
                                                className="text-[12px] text-[#4B5563] max-w-[320px] line-clamp-2 mt-0.5 leading-snug"
                                                title={t.previewMessage || t.subject}
                                            >
                                                {t.previewMessage || t.subject || 'Yêu cầu hỗ trợ'}
                                            </div>
                                        )}
                                    </td>
                                    <td className={wsTable.td}>
                                        <span className="font-medium text-[#111827]">{t.customerName || 'Khách vãng lai'}</span>
                                        <span className="text-[#9CA3AF] mx-1.5">&rsaquo;</span>
                                        <span className="text-[12px] text-[#6B7280]">{t.channel}</span>
                                    </td>
                                    <td className={wsTable.td}>
                                        <StatusBadge tone="neutral">{t.intent || 'CHỜ PHÂN LOẠI'}</StatusBadge>
                                        <div className="text-[11.5px] text-[#6B7280] mt-1">
                                            {t.assignee || 'Chưa phân công'} &bull; {t.status}
                                        </div>
                                    </td>
                                    <td className={wsTable.td}>
                                        {t.needHumanReview ? (
                                            <StatusBadge tone="warning">Cần duyệt</StatusBadge>
                                        ) : isAiOnlyChat(t) ? (
                                            <StatusBadge tone="neutral">AI tự xử lý</StatusBadge>
                                        ) : (
                                            <StatusBadge tone="blue">Nhân viên xử lý</StatusBadge>
                                        )}
                                    </td>
                                    <td className={wsTable.td}>{getSlaBadge(t)}</td>
                                    <td className={wsTable.tdRight}>{getRiskScoreCell(t.riskScore)}</td>
                                    <td className={wsTable.tdRight}>
                                        <Link
                                            href={`/staff/tickets/${t.id}`}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#111827] text-[12px] font-medium transition-colors"
                                        >
                                            <span>Mở</span>
                                            <ArrowRight size={12} />
                                        </Link>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </DataTableCard>
            </div>
        </ProtectedRoute>
    );
}
