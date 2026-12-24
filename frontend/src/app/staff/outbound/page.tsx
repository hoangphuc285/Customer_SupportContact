'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import Link from 'next/link';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import { Send, RefreshCw, ExternalLink, RotateCw } from 'lucide-react';
import { PageHeader, UnderlineTabs, KpiMetric, StatusBadge, wsBtn } from '@/components/workspace/ui';
import { DataTableCard, wsTable, exportRowsToCsv } from '@/components/workspace/DataTableCard';

interface OutboundMessage {
    id: number;
    ticketId: number;
    ticketCode?: string;
    channel: string;
    content: string;
    senderType: string;
    deliveryStatus: 'PENDING' | 'SENT' | 'FAILED' | 'CANCELLED';
    deliveryAttempts: number;
    deliveryError?: string;
    createdAt: string;
    customerName?: string;
}

const API_URL = `${API_BASE}/api`;

export default function OutboundMonitorPage() {
    const [messages, setMessages] = useState<OutboundMessage[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [retryingId, setRetryingId] = useState<number | null>(null);
    const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'FAILED' | 'SENT'>('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const pageSize = 15;
    const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

    const fetchMessages = useCallback(async (isManual = false) => {
        if (isManual) setRefreshing(true);
        try {
            const res = await fetch(`${API_URL}/staff/messages/outbound-status`, { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setMessages(Array.isArray(data) ? data : []);
                setLastUpdated(new Date());
            }
        } catch (err) {
            console.error('Lỗi tải danh sách outbound:', err);
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchMessages();
        const timer = setInterval(() => fetchMessages(false), 10000);
        return () => clearInterval(timer);
    }, [fetchMessages]);

    const handleRetry = async (msg: OutboundMessage) => {
        setRetryingId(msg.id);
        try {
            const res = await fetch(`${API_URL}/staff/messages/${msg.id}/retry`, {
                method: 'POST',
                headers: getAuthHeaders(true),
            });
            if (res.ok) await fetchMessages(true);
            else {
                const err = await res.json().catch(() => null);
                alert(err?.error || 'Không thể gửi lại tin nhắn.');
            }
        } catch {
            alert('Lỗi kết nối khi thử lại gửi tin nhắn.');
        } finally {
            setRetryingId(null);
        }
    };

    const stats = {
        pending: messages.filter((m) => m.deliveryStatus === 'PENDING').length,
        sent: messages.filter((m) => m.deliveryStatus === 'SENT').length,
        failed: messages.filter((m) => m.deliveryStatus === 'FAILED').length,
        cancelled: messages.filter((m) => m.deliveryStatus === 'CANCELLED').length,
    };

    const filteredMessages = useMemo(() => {
        return messages.filter((m) => {
            if (filter !== 'ALL' && m.deliveryStatus !== filter) return false;
            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase();
            return (
                String(m.ticketCode || m.ticketId || '').toLowerCase().includes(q) ||
                String(m.customerName || '').toLowerCase().includes(q) ||
                String(m.content || '').toLowerCase().includes(q) ||
                String(m.channel || '').toLowerCase().includes(q)
            );
        });
    }, [messages, filter, searchQuery]);

    const paged = filteredMessages.slice((page - 1) * pageSize, page * pageSize);

    const getStatusBadge = (status: string) => {
        if (status === 'PENDING') return <StatusBadge dot tone="warning">PENDING</StatusBadge>;
        if (status === 'SENT') return <StatusBadge dot tone="success">SENT</StatusBadge>;
        if (status === 'FAILED') return <StatusBadge dot tone="danger">FAILED</StatusBadge>;
        return <StatusBadge tone="neutral">CANCELLED</StatusBadge>;
    };

    const handleExport = () => {
        exportRowsToCsv(
            'lotuscare-outbound.csv',
            ['ID', 'Ticket', 'Kênh', 'Nội dung', 'Trạng thái', 'Số lần thử', 'Thời gian'],
            filteredMessages.map((m) => [
                m.id,
                m.ticketCode || m.ticketId,
                m.channel,
                m.content,
                m.deliveryStatus,
                m.deliveryAttempts ?? 0,
                m.createdAt ? new Date(m.createdAt).toLocaleString('vi-VN') : '',
            ])
        );
    };

    return (
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
            <PageHeader
                icon={Send}
                title="Giám sát gửi tin đa kênh"
                meta={<StatusBadge dot tone="success">Live</StatusBadge>}
                subtitle={`Hàng đợi giao tin phản hồi qua Telegram, Email, Zalo, Messenger & Livechat (L15)${lastUpdated ? ` • Cập nhật ${lastUpdated.toLocaleTimeString('vi-VN')}` : ''}`}
                actions={
                    <button type="button" onClick={() => fetchMessages(true)} disabled={refreshing} className={wsBtn.primary}>
                        <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} />
                        <span>Làm mới</span>
                    </button>
                }
            />

            <UnderlineTabs
                tabs={[
                    { id: 'ALL', label: 'Tất cả', badge: messages.length },
                    { id: 'PENDING', label: 'Đang chờ', badge: stats.pending },
                    { id: 'FAILED', label: 'Thất bại', badge: stats.failed, badgeTone: stats.failed > 0 ? 'blue' : 'neutral' },
                    { id: 'SENT', label: 'Đã gửi', badge: stats.sent },
                ]}
                activeTab={filter}
                onChange={(t) => {
                    setFilter(t);
                    setPage(1);
                }}
            />

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <KpiMetric label="Đang chờ gửi" value={stats.pending} deltaTone="warning" />
                <KpiMetric label="Đã gửi thành công" value={stats.sent} deltaTone="positive" />
                <KpiMetric label="Gửi thất bại" value={stats.failed} deltaTone="negative" />
                <KpiMetric label="Đã hủy" value={stats.cancelled} />
            </div>

            <DataTableCard
                searchValue={searchQuery}
                onSearchChange={(v) => {
                    setSearchQuery(v);
                    setPage(1);
                }}
                searchPlaceholder="Tìm ticket, khách hàng, kênh, nội dung..."
                onExport={handleExport}
                onRefresh={() => fetchMessages(true)}
                refreshing={refreshing}
                loading={loading}
                totalCount={filteredMessages.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                unitLabel="tin nhắn"
                summaryLabel="Lỗi cần thử lại"
                summaryValue={stats.failed}
                emptyState={
                    <div className="py-16 text-center space-y-1.5">
                        <Send size={26} className="mx-auto text-[#D1D5DB]" />
                        <p className="text-[14px] font-medium text-[#111827]">Không có tin nhắn nào</p>
                    </div>
                }
            >
                <table className={wsTable.table}>
                    <thead>
                        <tr className={wsTable.theadRow}>
                            <th className={wsTable.th}>ID</th>
                            <th className={wsTable.th}>Ticket</th>
                            <th className={wsTable.th}>Kênh</th>
                            <th className={wsTable.th}>Nội dung</th>
                            <th className={wsTable.th}>Trạng thái</th>
                            <th className={wsTable.thCenter}>Thử lại</th>
                            <th className={wsTable.th}>Thời gian</th>
                            <th className={wsTable.thRight}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody className={wsTable.tbody}>
                        {paged.map((msg) => (
                            <tr key={msg.id} className={wsTable.tr}>
                                <td className={`${wsTable.td} font-mono text-[#6B7280]`}>#{msg.id}</td>
                                <td className={wsTable.td}>
                                    <Link href={`/staff/tickets/${msg.ticketId}`} className="font-semibold text-[#111827] hover:text-[#2563EB]">
                                        {msg.ticketCode || `#${msg.ticketId}`}
                                    </Link>
                                    {msg.customerName && (
                                        <div className="text-[11.5px] text-[#6B7280]">{msg.customerName}</div>
                                    )}
                                </td>
                                <td className={wsTable.td}>
                                    <StatusBadge tone="neutral">{msg.channel || 'KHÁC'}</StatusBadge>
                                </td>
                                <td className={`${wsTable.td} max-w-[260px]`}>
                                    <div className="truncate text-[#374151]" title={msg.content}>
                                        {msg.content || '—'}
                                    </div>
                                    {msg.deliveryError && (
                                        <div className="text-[11.5px] text-[#DC2626] truncate" title={msg.deliveryError}>
                                            Lỗi: {msg.deliveryError}
                                        </div>
                                    )}
                                </td>
                                <td className={wsTable.td}>{getStatusBadge(msg.deliveryStatus)}</td>
                                <td className={`${wsTable.tdCenter} tabular-nums text-[#4B5563]`}>
                                    {msg.deliveryAttempts ?? 0}/3
                                </td>
                                <td className={`${wsTable.td} text-[#6B7280] whitespace-nowrap tabular-nums`}>
                                    {msg.createdAt ? new Date(msg.createdAt).toLocaleString('vi-VN') : '—'}
                                </td>
                                <td className={`${wsTable.tdRight} whitespace-nowrap`}>
                                    <div className="inline-flex items-center gap-1.5">
                                        {msg.deliveryStatus !== 'SENT' && (
                                            <button
                                                type="button"
                                                onClick={() => handleRetry(msg)}
                                                disabled={retryingId === msg.id}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#DBEAFE] bg-[#EFF6FF] hover:bg-[#DBEAFE] text-[#1D4ED8] text-[12px] font-medium disabled:opacity-50 cursor-pointer"
                                            >
                                                <RotateCw size={11} className={retryingId === msg.id ? 'animate-spin' : ''} />
                                                Thử lại
                                            </button>
                                        )}
                                        <Link
                                            href={`/staff/tickets/${msg.ticketId}`}
                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#374151] text-[12px] font-medium"
                                        >
                                            Ticket <ExternalLink size={11} />
                                        </Link>
                                    </div>
                                </td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </DataTableCard>
        </div>
    );
}
