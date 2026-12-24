'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import { ShieldAlert, Eye, AlertTriangle, Ban, RefreshCw } from 'lucide-react';
import { PageHeader, UnderlineTabs, KpiMetric, StatusBadge, NoticeBanner, wsBtn } from '@/components/workspace/ui';
import { DataTableCard, wsTable, exportRowsToCsv } from '@/components/workspace/DataTableCard';

interface FraudSignalItem {
    id: number;
    customerId: number | null;
    customerName: string | null;
    refundId: number | null;
    refundCode: string | null;
    warrantyCaseId: number | null;
    warrantyCaseCode: string | null;
    ruleCode: string;
    score: number;
    detail: string | Record<string, any> | null;
    status: string;
    createdAt: string | null;
}

const STATUS_META: Record<string, { label: string; tone: 'warning' | 'blue' | 'danger' | 'neutral' }> = {
    NEW: { label: 'Mới phát hiện', tone: 'warning' },
    REVIEWED: { label: 'Đã xem xét', tone: 'blue' },
    CONFIRMED: { label: 'Xác nhận gian lận', tone: 'danger' },
    DISMISSED: { label: 'Bỏ qua', tone: 'neutral' },
};

export default function StaffFraudSignalsPage() {
    const [signals, setSignals] = useState<FraudSignalItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const pageSize = 15;
    const [updatingId, setUpdatingId] = useState<number | null>(null);
    const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

    const fetchSignals = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/fraud-signals`, { headers: getAuthHeaders() });
            if (!res.ok) throw new Error(`Không thể tải tín hiệu gian lận (HTTP ${res.status})`);
            const data = await res.json();
            setSignals(Array.isArray(data) ? data : []);
        } catch (err: any) {
            setError(err?.message || 'Lỗi kết nối khi tải dữ liệu gian lận.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchSignals();
    }, [fetchSignals]);

    const handleUpdateStatus = async (id: number, status: 'REVIEWED' | 'CONFIRMED' | 'DISMISSED') => {
        setUpdatingId(id);
        try {
            const res = await fetch(`${API_BASE}/api/staff/fraud-signals/${id}`, {
                method: 'PATCH',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ status }),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
            setSignals((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
            setNotice({ tone: 'success', text: `Đã cập nhật tín hiệu #${id} sang trạng thái ${STATUS_META[status].label}.` });
            setTimeout(() => setNotice(null), 4000);
        } catch (err: any) {
            setNotice({ tone: 'error', text: `Cập nhật thất bại: ${err?.message || 'Lỗi không xác định'}` });
        } finally {
            setUpdatingId(null);
        }
    };

    const formatDetail = (detail: FraudSignalItem['detail']) => {
        if (!detail) return '—';
        if (typeof detail === 'string') return detail;
        try {
            return JSON.stringify(detail);
        } catch {
            return '—';
        }
    };

    const filtered = useMemo(() => {
        return signals.filter((s) => {
            if (statusFilter !== 'ALL' && s.status !== statusFilter) return false;
            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase();
            return (
                String(s.customerName || '').toLowerCase().includes(q) ||
                String(s.refundCode || '').toLowerCase().includes(q) ||
                String(s.warrantyCaseCode || '').toLowerCase().includes(q) ||
                String(s.ruleCode || '').toLowerCase().includes(q)
            );
        });
    }, [signals, statusFilter, searchQuery]);

    const paged = filtered.slice((page - 1) * pageSize, page * pageSize);

    const stats = {
        total: signals.length,
        fresh: signals.filter((s) => s.status === 'NEW').length,
        confirmed: signals.filter((s) => s.status === 'CONFIRMED').length,
        highScore: signals.filter((s) => s.score >= 70).length,
    };

    const handleExport = () => {
        exportRowsToCsv(
            'lotuscare-fraud-signals.csv',
            ['ID', 'Khách hàng', 'Mã hồ sơ', 'Quy tắc', 'Điểm', 'Chi tiết', 'Trạng thái'],
            filtered.map((s) => [
                s.id,
                s.customerName || (s.customerId ? `Khách #${s.customerId}` : ''),
                s.refundCode || s.warrantyCaseCode || '',
                s.ruleCode,
                s.score,
                formatDetail(s.detail),
                STATUS_META[s.status]?.label || s.status,
            ])
        );
    };

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                <PageHeader
                    icon={ShieldAlert}
                    title="Cảnh báo gian lận"
                    subtitle="Theo dõi và thẩm định tín hiệu bất thường từ hoàn tiền và bảo hành (L20)."
                    actions={
                        <button type="button" onClick={fetchSignals} disabled={loading} className={wsBtn.secondary}>
                            <RefreshCw size={14} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                            <span>Làm mới</span>
                        </button>
                    }
                />

                <UnderlineTabs
                    tabs={[
                        { id: 'ALL', label: 'Tất cả', badge: stats.total },
                        { id: 'NEW', label: 'Mới phát hiện', badge: stats.fresh, badgeTone: stats.fresh > 0 ? 'blue' : 'neutral' },
                        { id: 'REVIEWED', label: 'Đã xem xét', badge: signals.filter((s) => s.status === 'REVIEWED').length },
                        { id: 'CONFIRMED', label: 'Xác nhận gian lận', badge: stats.confirmed },
                        { id: 'DISMISSED', label: 'Bỏ qua', badge: signals.filter((s) => s.status === 'DISMISSED').length },
                    ]}
                    activeTab={statusFilter}
                    onChange={(v) => {
                        setStatusFilter(v);
                        setPage(1);
                    }}
                />

                {notice && <NoticeBanner tone={notice.tone} message={notice.text} onClose={() => setNotice(null)} />}
                {error && <NoticeBanner tone="error" message={error} onClose={() => setError(null)} />}

                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                    <KpiMetric label="Tổng tín hiệu" value={stats.total} />
                    <KpiMetric label="Mới cần xem" value={stats.fresh} deltaTone="warning" />
                    <KpiMetric label="Điểm cao (≥70)" value={stats.highScore} deltaTone="negative" />
                    <KpiMetric label="Xác nhận gian lận" value={stats.confirmed} deltaTone="negative" />
                </div>

                <DataTableCard
                    searchValue={searchQuery}
                    onSearchChange={(v) => {
                        setSearchQuery(v);
                        setPage(1);
                    }}
                    searchPlaceholder="Tìm khách hàng, mã hồ sơ, mã quy tắc..."
                    onExport={handleExport}
                    onRefresh={fetchSignals}
                    refreshing={loading}
                    loading={loading}
                    totalCount={filtered.length}
                    page={page}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    unitLabel="tín hiệu"
                    summaryLabel="Điểm rủi ro cao"
                    summaryValue={stats.highScore}
                    emptyState={
                        <div className="py-16 text-center space-y-1.5">
                            <ShieldAlert size={28} className="mx-auto text-[#D1D5DB]" />
                            <p className="text-[14px] font-medium text-[#111827]">Không có tín hiệu gian lận phù hợp</p>
                        </div>
                    }
                >
                    <table className={wsTable.table}>
                        <thead>
                            <tr className={wsTable.theadRow}>
                                <th className={wsTable.th}>ID</th>
                                <th className={wsTable.th}>Khách hàng</th>
                                <th className={wsTable.th}>Mã hồ sơ</th>
                                <th className={wsTable.th}>Quy tắc</th>
                                <th className={wsTable.thRight}>Điểm</th>
                                <th className={wsTable.th}>Chi tiết</th>
                                <th className={wsTable.th}>Trạng thái</th>
                                <th className={wsTable.thRight}>Thao tác</th>
                            </tr>
                        </thead>
                        <tbody className={wsTable.tbody}>
                            {paged.map((s) => {
                                const meta = STATUS_META[s.status] || { label: s.status, tone: 'neutral' as const };
                                const scoreTone = s.score >= 70 ? 'danger' : s.score >= 40 ? 'warning' : 'neutral';
                                return (
                                    <tr key={s.id} className={wsTable.tr}>
                                        <td className={`${wsTable.td} font-mono text-[#6B7280]`}>#{s.id}</td>
                                        <td className={`${wsTable.td} font-semibold text-[#111827]`}>
                                            {s.customerName || (s.customerId ? `Khách #${s.customerId}` : '—')}
                                        </td>
                                        <td className={`${wsTable.td} font-mono text-[#2563EB]`}>
                                            {s.refundCode || s.warrantyCaseCode || '—'}
                                        </td>
                                        <td className={`${wsTable.td} font-mono text-[12px]`}>{s.ruleCode}</td>
                                        <td className={wsTable.tdRight}>
                                            <StatusBadge tone={scoreTone}>{s.score}/100</StatusBadge>
                                        </td>
                                        <td className={`${wsTable.td} max-w-[240px] truncate text-[#6B7280]`} title={formatDetail(s.detail)}>
                                            {formatDetail(s.detail)}
                                        </td>
                                        <td className={wsTable.td}>
                                            <StatusBadge dot tone={meta.tone}>{meta.label}</StatusBadge>
                                        </td>
                                        <td className={`${wsTable.tdRight} whitespace-nowrap`}>
                                            <div className="inline-flex items-center gap-1">
                                                <button
                                                    type="button"
                                                    disabled={updatingId === s.id || s.status === 'REVIEWED'}
                                                    onClick={() => handleUpdateStatus(s.id, 'REVIEWED')}
                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#374151] text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                                                >
                                                    <Eye size={12} /> Đã xem
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={updatingId === s.id || s.status === 'CONFIRMED'}
                                                    onClick={() => handleUpdateStatus(s.id, 'CONFIRMED')}
                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C] text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                                                >
                                                    <AlertTriangle size={12} /> Xác nhận
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={updatingId === s.id || s.status === 'DISMISSED'}
                                                    onClick={() => handleUpdateStatus(s.id, 'DISMISSED')}
                                                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F3F4F6] text-[#6B7280] text-[12px] font-medium disabled:opacity-40 cursor-pointer"
                                                >
                                                    <Ban size={12} /> Bỏ qua
                                                </button>
                                            </div>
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
