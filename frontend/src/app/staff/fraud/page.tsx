'use client';

import { useState, useEffect, useCallback } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import {
    ShieldAlert,
    RefreshCw,
    Search,
    CheckCircle2,
    AlertTriangle,
    Eye,
    Ban,
    AlertCircle,
} from 'lucide-react';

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

const STATUS_META: Record<string, { label: string; cls: string }> = {
    NEW: { label: 'Mới phát hiện', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    REVIEWED: { label: 'Đã xem xét', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
    CONFIRMED: { label: 'Xác nhận gian lận', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
    DISMISSED: { label: 'Bỏ qua', cls: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export default function StaffFraudSignalsPage() {
    const [signals, setSignals] = useState<FraudSignalItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [searchQuery, setSearchQuery] = useState('');
    const [updatingId, setUpdatingId] = useState<number | null>(null);
    const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

    const fetchSignals = useCallback(async () => {
        setLoading(true);
        setError(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/fraud-signals`, { headers: getAuthHeaders() });
            if (!res.ok) {
                throw new Error(`Không thể tải tín hiệu gian lận (HTTP ${res.status})`);
            }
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
            if (!res.ok) {
                throw new Error(json?.error || `HTTP ${res.status}`);
            }
            setSignals((prev) => prev.map((s) => (s.id === id ? { ...s, status } : s)));
            setNotice({ type: 'ok', text: `Đã cập nhật tín hiệu #${id} sang trạng thái ${STATUS_META[status].label}.` });
            setTimeout(() => setNotice(null), 4000);
        } catch (err: any) {
            setNotice({ type: 'err', text: `Cập nhật thất bại: ${err?.message || 'Lỗi không xác định'}` });
        } finally {
            setUpdatingId(null);
        }
    };

    const filtered = signals.filter((s) => {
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

    const stats = {
        total: signals.length,
        fresh: signals.filter((s) => s.status === 'NEW').length,
        confirmed: signals.filter((s) => s.status === 'CONFIRMED').length,
        highScore: signals.filter((s) => s.score >= 70).length,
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

    return (
        <ProtectedRoute>
            <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
                    <div>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 mb-1">
                            <ShieldAlert className="w-3.5 h-3.5" />
                            Giám sát rủi ro chính sách (L20)
                        </span>
                        <h1 className="text-2xl font-bold text-slate-900 tracking-tight">
                            Cảnh báo gian lận & lạm dụng
                        </h1>
                        <p className="text-sm text-slate-600 mt-1">
                            Theo dõi và thẩm định các tín hiệu bất thường từ yêu cầu hoàn tiền và bảo hành.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={fetchSignals}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors duration-200 disabled:opacity-50 cursor-pointer"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        <span>Làm mới</span>
                    </button>
                </div>

                {notice && (
                    <div
                        role="status"
                        className={`p-3.5 rounded-xl border text-sm font-medium flex items-center gap-2 ${
                            notice.type === 'ok'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                    >
                        {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                        <span>{notice.text}</span>
                    </div>
                )}

                {/* KPI Strip */}
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Tổng tín hiệu</p>
                        <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.total}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Mới cần xem</p>
                        <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{stats.fresh}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Điểm rủi ro cao (&gt;= 70)</p>
                        <p className="text-2xl font-bold text-orange-700 mt-1 tabular-nums">{stats.highScore}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Xác nhận gian lận</p>
                        <p className="text-2xl font-bold text-rose-700 mt-1 tabular-nums">{stats.confirmed}</p>
                    </div>
                </div>

                {/* Filters */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="relative flex-1 max-w-md">
                        <label htmlFor="fraud-search" className="sr-only">Tìm kiếm tín hiệu gian lận</label>
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            id="fraud-search"
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Tìm tên khách, mã hoàn tiền, bảo hành, mã luật..."
                            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        />
                    </div>
                    <label htmlFor="fraud-status" className="sr-only">Lọc theo trạng thái</label>
                    <select
                        id="fraud-status"
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="px-3 py-2 bg-white border border-slate-200 rounded-lg text-sm font-medium text-slate-700 cursor-pointer focus:outline-none focus:border-blue-600"
                    >
                        <option value="ALL">Tất cả trạng thái</option>
                        <option value="NEW">Mới phát hiện</option>
                        <option value="REVIEWED">Đã xem xét</option>
                        <option value="CONFIRMED">Xác nhận gian lận</option>
                        <option value="DISMISSED">Đã bỏ qua</option>
                    </select>
                </div>

                {/* Table */}
                {error ? (
                    <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2"><AlertCircle className="w-4 h-4 shrink-0" /> {error}</span>
                        <button
                            type="button"
                            onClick={fetchSignals}
                            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                        >
                            Thử lại
                        </button>
                    </div>
                ) : loading ? (
                    <div className="h-48 rounded-xl bg-slate-100 animate-pulse" />
                ) : filtered.length === 0 ? (
                    <div className="p-12 rounded-xl bg-white border border-slate-200 text-center">
                        <ShieldAlert className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-slate-700">Không có tín hiệu gian lận phù hợp</p>
                    </div>
                ) : (
                    <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse text-xs">
                                <thead>
                                    <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 uppercase tracking-wider font-bold text-[11px]">
                                        <th className="py-3 px-4">ID</th>
                                        <th className="py-3 px-4">Khách hàng</th>
                                        <th className="py-3 px-4">Mã hồ sơ</th>
                                        <th className="py-3 px-4">Quy tắc</th>
                                        <th className="py-3 px-4">Điểm</th>
                                        <th className="py-3 px-4">Chi tiết</th>
                                        <th className="py-3 px-4">Trạng thái</th>
                                        <th className="py-3 px-4 text-right">Thao tác</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100">
                                    {filtered.map((s) => {
                                        const meta = STATUS_META[s.status] || { label: s.status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
                                        const scoreCls = s.score >= 70
                                            ? 'text-rose-700 bg-rose-50 border-rose-200'
                                            : s.score >= 40
                                                ? 'text-amber-700 bg-amber-50 border-amber-200'
                                                : 'text-slate-700 bg-slate-100 border-slate-200';
                                        return (
                                            <tr key={s.id} className="hover:bg-slate-50 transition-colors">
                                                <td className="py-3 px-4 font-mono text-slate-500">#{s.id}</td>
                                                <td className="py-3 px-4 font-semibold text-slate-900">
                                                    {s.customerName || (s.customerId ? `Khách #${s.customerId}` : '—')}
                                                </td>
                                                <td className="py-3 px-4 font-mono text-blue-700">
                                                    {s.refundCode || s.warrantyCaseCode || '—'}
                                                </td>
                                                <td className="py-3 px-4 font-mono text-slate-700">{s.ruleCode}</td>
                                                <td className="py-3 px-4">
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-md border font-bold tabular-nums ${scoreCls}`}>
                                                        {s.score}/100
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4 text-slate-600 max-w-xs truncate" title={formatDetail(s.detail)}>
                                                    {formatDetail(s.detail)}
                                                </td>
                                                <td className="py-3 px-4">
                                                    <span className={`inline-flex px-2.5 py-0.5 rounded-full border font-semibold ${meta.cls}`}>
                                                        {meta.label}
                                                    </span>
                                                </td>
                                                <td className="py-3 px-4 text-right whitespace-nowrap">
                                                    <div className="inline-flex items-center gap-1.5">
                                                        <button
                                                            type="button"
                                                            disabled={updatingId === s.id || s.status === 'REVIEWED'}
                                                            onClick={() => handleUpdateStatus(s.id, 'REVIEWED')}
                                                            title="Đánh dấu đã xem"
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 font-semibold border border-blue-200 disabled:opacity-40 cursor-pointer"
                                                        >
                                                            <Eye className="w-3.5 h-3.5" />
                                                            <span>Đã xem</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={updatingId === s.id || s.status === 'CONFIRMED'}
                                                            onClick={() => handleUpdateStatus(s.id, 'CONFIRMED')}
                                                            title="Xác nhận gian lận"
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-semibold border border-rose-200 disabled:opacity-40 cursor-pointer"
                                                        >
                                                            <AlertTriangle className="w-3.5 h-3.5" />
                                                            <span>Xác nhận</span>
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={updatingId === s.id || s.status === 'DISMISSED'}
                                                            onClick={() => handleUpdateStatus(s.id, 'DISMISSED')}
                                                            title="Bỏ qua tín hiệu"
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold border border-slate-200 disabled:opacity-40 cursor-pointer"
                                                        >
                                                            <Ban className="w-3.5 h-3.5" />
                                                            <span>Bỏ qua</span>
                                                        </button>
                                                    </div>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
