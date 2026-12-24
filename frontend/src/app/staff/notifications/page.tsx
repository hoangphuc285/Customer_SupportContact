'use client';

import { useState, useEffect, useMemo } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE } from '@/utils/api';
import { Bell, RefreshCw, Zap } from 'lucide-react';
import { PageHeader, KpiMetric, StatusBadge, NoticeBanner, wsBtn, wsSelectClass } from '@/components/workspace/ui';
import { DataTableCard, wsTable, exportRowsToCsv } from '@/components/workspace/DataTableCard';

interface NotificationItem {
    id: number;
    customerId: number;
    customerName: string;
    customerEmail: string;
    ticketId: number | null;
    ticketCode: string | null;
    eventType: 'ORDER_DELIVERED' | 'ORDER_LATE' | 'WARRANTY_STATUS' | 'REFUND_RESULT';
    refId: string;
    channel: string;
    status: string;
    dedupeKey: string;
    title: string;
    content: string;
    metadata: any;
    sentAt: string | null;
    isRead: boolean;
    createdAt: string;
}

interface OverviewData {
    total: number;
    sentCount: number;
    scheduledCount: number;
    skippedCount: number;
    failedCount: number;
    notifications: NotificationItem[];
}

export default function StaffNotificationsPage() {
    const [overview, setOverview] = useState<OverviewData | null>(null);
    const [loading, setLoading] = useState(true);
    const [scanning, setScanning] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [eventFilter, setEventFilter] = useState('ALL');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [page, setPage] = useState(1);
    const pageSize = 15;
    const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

    const showToast = (text: string, tone: 'success' | 'error' = 'success') => {
        setNotice({ tone, text });
        setTimeout(() => setNotice(null), 6000);
    };

    const getAuthHeaders = (): Record<string, string> => {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem('agent_token') || localStorage.getItem('jwt_token');
            if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    };

    const fetchNotifications = async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams();
            if (statusFilter !== 'ALL') params.set('status', statusFilter);
            if (eventFilter !== 'ALL') params.set('eventType', eventFilter);
            const res = await fetch(`${API_BASE}/api/staff/notifications?${params.toString()}`, { headers: getAuthHeaders() });
            if (res.ok) setOverview(await res.json());
            else showToast(`Không thể tải danh sách thông báo (HTTP ${res.status})`, 'error');
        } catch {
            showToast('Lỗi kết nối máy chủ Backend.', 'error');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchNotifications();
    }, [eventFilter, statusFilter]);

    const handleTriggerScan = async () => {
        setScanning(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/notifications/trigger`, {
                method: 'POST',
                headers: getAuthHeaders(),
                body: JSON.stringify({ actor: 'STAFF_PORTAL' }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
                showToast(data.message || 'Quét thông báo chủ động L21 thành công.', 'success');
                await fetchNotifications();
            } else {
                showToast(data?.error || data?.message || `Lỗi quét thông báo (HTTP ${res.status})`, 'error');
            }
        } catch {
            showToast('Lỗi kết nối khi quét thông báo.', 'error');
        } finally {
            setScanning(false);
        }
    };

    const getEventLabel = (type: string) => {
        if (type === 'ORDER_DELIVERED') return { label: 'Đã giao hàng', tone: 'success' as const };
        if (type === 'ORDER_LATE') return { label: 'Trễ hạn giao', tone: 'warning' as const };
        if (type === 'WARRANTY_STATUS') return { label: 'Tiến độ bảo hành', tone: 'blue' as const };
        if (type === 'REFUND_RESULT') return { label: 'Kết quả hoàn tiền', tone: 'neutral' as const };
        return { label: type, tone: 'neutral' as const };
    };

    const getStatusBadge = (status: string) => {
        if (status === 'SENT') return <StatusBadge dot tone="success">ĐÃ GỬI</StatusBadge>;
        if (status === 'SCHEDULED') return <StatusBadge dot tone="blue">CHỜ SÁNG</StatusBadge>;
        if (status === 'SKIPPED_OPT_OUT') return <StatusBadge dot tone="warning">OPT-OUT</StatusBadge>;
        if (status === 'FAILED') return <StatusBadge dot tone="danger">THẤT BẠI</StatusBadge>;
        return <StatusBadge tone="neutral">{status}</StatusBadge>;
    };

    const filtered = useMemo(() => {
        const list = overview?.notifications || [];
        if (!searchTerm.trim()) return list;
        const q = searchTerm.toLowerCase();
        return list.filter(
            (i) =>
                (i.title && i.title.toLowerCase().includes(q)) ||
                (i.customerName && i.customerName.toLowerCase().includes(q)) ||
                (i.customerEmail && i.customerEmail.toLowerCase().includes(q)) ||
                (i.dedupeKey && i.dedupeKey.toLowerCase().includes(q))
        );
    }, [overview, searchTerm]);

    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

    const handleExport = () => {
        exportRowsToCsv(
            'lotuscare-notifications.csv',
            ['ID', 'Khách hàng', 'Email', 'Loại sự kiện', 'Tiêu đề', 'Dedupe Key', 'Trạng thái', 'Thời gian'],
            filtered.map((i) => [
                i.id,
                i.customerName,
                i.customerEmail,
                i.eventType,
                i.title,
                i.dedupeKey,
                i.status,
                i.sentAt ? new Date(i.sentAt).toLocaleString('vi-VN') : new Date(i.createdAt).toLocaleString('vi-VN'),
            ])
        );
    };

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                <PageHeader
                    icon={Bell}
                    title="Thông báo chủ động"
                    subtitle="Tự động gửi thông báo đơn giao, trễ hạn, bảo hành và hoàn tiền (L21)."
                    actions={
                        <>
                            <button type="button" onClick={fetchNotifications} disabled={loading} className={wsBtn.secondary}>
                                <RefreshCw size={14} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                                <span>Làm mới</span>
                            </button>
                            <button type="button" onClick={handleTriggerScan} disabled={scanning} className={wsBtn.primary}>
                                <Zap size={14} className={scanning ? 'animate-spin' : ''} />
                                <span>{scanning ? 'Đang quét...' : 'Quét thông báo (L21)'}</span>
                            </button>
                        </>
                    }
                />

                {notice && <NoticeBanner tone={notice.tone} message={notice.text} onClose={() => setNotice(null)} />}

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <KpiMetric label="Tổng thông báo" value={overview?.total ?? 0} />
                    <KpiMetric label="Đã gửi thành công" value={overview?.sentCount ?? 0} deltaTone="positive" />
                    <KpiMetric label="Chờ sáng (Giờ yên lặng)" value={overview?.scheduledCount ?? 0} />
                    <KpiMetric label="Khách từ chối (Opt-out)" value={overview?.skippedCount ?? 0} deltaTone="warning" />
                </div>

                <DataTableCard
                    searchValue={searchTerm}
                    onSearchChange={(v) => {
                        setSearchTerm(v);
                        setPage(1);
                    }}
                    searchPlaceholder="Tìm khách hàng, email, tiêu đề, dedupe key..."
                    toolbarFilters={
                        <>
                            <select
                                aria-label="Loại sự kiện"
                                value={eventFilter}
                                onChange={(e) => setEventFilter(e.target.value)}
                                className={wsSelectClass}
                            >
                                <option value="ALL">Tất cả sự kiện</option>
                                <option value="ORDER_DELIVERED">Đơn giao thành công</option>
                                <option value="ORDER_LATE">Đơn trễ hạn</option>
                                <option value="WARRANTY_STATUS">Tiến độ bảo hành</option>
                                <option value="REFUND_RESULT">Kết quả hoàn tiền</option>
                            </select>
                            <select
                                aria-label="Trạng thái"
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value)}
                                className={wsSelectClass}
                            >
                                <option value="ALL">Tất cả trạng thái</option>
                                <option value="SENT">Đã gửi (SENT)</option>
                                <option value="SCHEDULED">Chờ sáng</option>
                                <option value="SKIPPED_OPT_OUT">Opt-out</option>
                                <option value="FAILED">Thất bại</option>
                            </select>
                        </>
                    }
                    onExport={handleExport}
                    onRefresh={fetchNotifications}
                    refreshing={loading}
                    loading={loading}
                    totalCount={filtered.length}
                    page={page}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    unitLabel="thông báo"
                    summaryLabel="Thất bại"
                    summaryValue={overview?.failedCount ?? 0}
                    emptyState={
                        <div className="py-16 text-center space-y-1.5">
                            <Bell size={26} className="mx-auto text-[#D1D5DB]" />
                            <p className="text-[14px] font-medium text-[#111827]">Không có bản ghi thông báo phù hợp</p>
                        </div>
                    }
                >
                    <table className={wsTable.table}>
                        <thead>
                            <tr className={wsTable.theadRow}>
                                <th className={wsTable.th}>ID</th>
                                <th className={wsTable.th}>Khách hàng</th>
                                <th className={wsTable.th}>Loại sự kiện</th>
                                <th className={wsTable.th}>Tiêu đề & nội dung</th>
                                <th className={wsTable.th}>Dedupe key</th>
                                <th className={wsTable.th}>Trạng thái</th>
                                <th className={wsTable.thRight}>Thời gian</th>
                            </tr>
                        </thead>
                        <tbody className={wsTable.tbody}>
                            {paged.map((item) => {
                                const ev = getEventLabel(item.eventType);
                                return (
                                    <tr key={item.id} className={wsTable.tr}>
                                        <td className={`${wsTable.td} font-mono text-[#6B7280]`}>#{item.id}</td>
                                        <td className={wsTable.td}>
                                            <div className="font-semibold text-[#111827]">{item.customerName || 'N/A'}</div>
                                            <div className="text-[11.5px] text-[#6B7280] truncate max-w-[160px]">
                                                {item.customerEmail || `#${item.customerId}`}
                                            </div>
                                        </td>
                                        <td className={wsTable.td}>
                                            <StatusBadge tone={ev.tone}>{ev.label}</StatusBadge>
                                        </td>
                                        <td className={`${wsTable.td} max-w-[280px]`}>
                                            <div className="font-medium text-[#111827] truncate">{item.title}</div>
                                            <div className="text-[12px] text-[#6B7280] truncate">{item.content}</div>
                                        </td>
                                        <td className={`${wsTable.td} font-mono text-[11.5px] text-[#6B7280]`}>
                                            {item.dedupeKey}
                                        </td>
                                        <td className={wsTable.td}>{getStatusBadge(item.status)}</td>
                                        <td className={`${wsTable.tdRight} text-[#6B7280] whitespace-nowrap`}>
                                            {item.sentAt
                                                ? new Date(item.sentAt).toLocaleString('vi-VN')
                                                : new Date(item.createdAt).toLocaleString('vi-VN')}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </DataTableCard>
            </div>
        </ProtectedRoute>
    );
}
