'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import {
    Package,
    RotateCcw,
    Shield,
    AlertTriangle,
    FileText,
    ChevronDown,
    ChevronUp,
    ChevronRight,
    Copy,
    Check,
    ExternalLink,
    RefreshCw,
    LogIn,
    AlertCircle,
    ArrowRight,
    Wrench,
    Building2,
    Send,
    Plus,
    X,
    Truck,
    XCircle,
    CheckCircle2,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import StatusBadge from '@/components/user/StatusBadge';
import EvidenceUploadInput from '@/components/user/EvidenceUploadInput';
import {
    PortalOrder,
    PortalRefund,
    PortalWarranty,
    PortalWarrantyCase,
    PortalComplaint,
    PortalTicket,
    ORDER_STATUS_LABEL,
    REFUND_STATUS_LABEL,
    WARRANTY_STATUS_LABEL,
    COMPLAINT_TYPE_LABEL,
    COMPLAINT_STATUS_LABEL,
    TICKET_STATUS_LABEL,
    SEVERITY_LABEL,
    formatDateVi,
    formatVnd,
    getDaysRemaining,
} from '@/components/user/types';

type TabKey = 'orders' | 'refunds' | 'warranties' | 'complaints' | 'tickets';

const VALID_TABS: TabKey[] = ['orders', 'refunds', 'warranties', 'complaints', 'tickets'];

function UserOrdersHubContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const rawTab = (searchParams.get('tab') || 'orders') as TabKey;
    const activeTab: TabKey = VALID_TABS.includes(rawTab) ? rawTab : 'orders';

    const [orders, setOrders] = useState<PortalOrder[]>([]);
    const [refunds, setRefunds] = useState<PortalRefund[]>([]);
    const [warranties, setWarranties] = useState<PortalWarranty[]>([]);
    const [warrantyCases, setWarrantyCases] = useState<PortalWarrantyCase[]>([]);
    const [complaints, setComplaints] = useState<PortalComplaint[]>([]);
    const [tickets, setTickets] = useState<PortalTicket[]>([]);

    const [loading, setLoading] = useState(true);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [search, setSearch] = useState(searchParams.get('q') || '');
    const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
    const [copiedCode, setCopiedCode] = useState<string | null>(null);
    const [ticketScope, setTicketScope] = useState<'ALL' | 'REQUEST' | 'CHAT'>('ALL');

    // Inline supplement state for refunds waiting info (order/evidence)
    const [supplementTarget, setSupplementTarget] = useState<{ code: string; kind: 'order' | 'evidence' } | null>(null);
    const [supplementValue, setSupplementValue] = useState('');
    const [supplementSubmitting, setSupplementSubmitting] = useState(false);

    // Inline RMA ship-return state
    const [shipReturnCode, setShipReturnCode] = useState<string | null>(null);
    const [shipCarrier, setShipCarrier] = useState('GHN');
    const [shipTracking, setShipTracking] = useState('');
    const [shipSubmitting, setShipSubmitting] = useState(false);

    // Customer self-cancel state
    const [cancellingKey, setCancellingKey] = useState<string | null>(null);
    const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

    const showToast = (type: 'ok' | 'err', msg: string) => {
        setToast({ type, msg });
        setTimeout(() => setToast(null), 4000);
    };

    useEffect(() => {
        const qParam = searchParams.get('q');
        if (qParam !== null) {
            setSearch(qParam);
        }
    }, [searchParams]);

    const setTab = (tab: TabKey) => {
        setSearch('');
        router.replace(`/user/orders?tab=${tab}`, { scroll: false });
    };

    const copyCode = (code: string) => {
        navigator.clipboard?.writeText(code);
        setCopiedCode(code);
        setTimeout(() => setCopiedCode(null), 1800);
    };

    const loadAll = useCallback(async () => {
        const token = getAuthToken();
        if (!token) {
            setNeedsLogin(true);
            setLoading(false);
            return;
        }
        setLoading(true);
        setNeedsLogin(false);
        setError(null);

        try {
            const headers = getAuthHeaders();
            const [rOrd, rRef, rWar, rCase, rCmp, rTkt] = await Promise.all([
                fetch(`${API_BASE}/api/portal/orders`, { headers }),
                fetch(`${API_BASE}/api/portal/refunds`, { headers }),
                fetch(`${API_BASE}/api/portal/warranties`, { headers }),
                fetch(`${API_BASE}/api/portal/warranties/claims`, { headers }),
                fetch(`${API_BASE}/api/portal/complaints`, { headers }),
                fetch(`${API_BASE}/api/portal/tickets`, { headers }),
            ]);

            if ([rOrd, rRef, rWar, rCase, rCmp, rTkt].some((r) => r.status === 401)) {
                setNeedsLogin(true);
                setLoading(false);
                return;
            }

            const [dOrd, dRef, dWar, dCase, dCmp, dTkt] = await Promise.all([
                rOrd.ok ? rOrd.json() : [],
                rRef.ok ? rRef.json() : [],
                rWar.ok ? rWar.json() : [],
                rCase.ok ? rCase.json() : [],
                rCmp.ok ? rCmp.json() : [],
                rTkt.ok ? rTkt.json() : [],
            ]);

            setOrders(Array.isArray(dOrd) ? dOrd : []);
            setRefunds(Array.isArray(dRef) ? dRef : []);
            setWarranties(Array.isArray(dWar) ? dWar : []);
            setWarrantyCases(Array.isArray(dCase) ? dCase : []);
            setComplaints(Array.isArray(dCmp) ? dCmp : []);
            setTickets(Array.isArray(dTkt) ? dTkt : []);
        } catch {
            setError('Không thể kết nối đến máy chủ để tải lịch sử giao dịch. Vui lòng thử lại.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadAll();
    }, [loadAll]);

    const handleSupplementSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!supplementTarget || !supplementValue.trim()) return;
        setSupplementSubmitting(true);
        try {
            const endpoint =
                supplementTarget.kind === 'order'
                    ? `${API_BASE}/api/portal/refunds/${encodeURIComponent(supplementTarget.code)}/provide-order`
                    : `${API_BASE}/api/portal/refunds/${encodeURIComponent(supplementTarget.code)}/provide-evidence`;
            const body =
                supplementTarget.kind === 'order'
                    ? { orderCode: supplementValue.trim().toUpperCase() }
                    : { evidenceUrl: supplementValue.trim() };

            const res = await fetch(endpoint, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify(body),
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                showToast('ok', data?.message || 'Đã gửi thông tin bổ sung thành công.');
                setSupplementTarget(null);
                setSupplementValue('');
                await loadAll();
            } else {
                showToast('err', data?.error || data?.message || 'Không thể gửi thông tin bổ sung.');
            }
        } catch {
            showToast('err', 'Lỗi kết nối máy chủ.');
        } finally {
            setSupplementSubmitting(false);
        }
    };

    const handleShipReturnSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!shipReturnCode || !shipTracking.trim()) return;
        setShipSubmitting(true);
        try {
            const res = await fetch(
                `${API_BASE}/api/portal/refunds/${encodeURIComponent(shipReturnCode)}/ship-return`,
                {
                    method: 'POST',
                    headers: getAuthHeaders(true),
                    body: JSON.stringify({
                        returnCarrier: shipCarrier.trim() || 'GHN',
                        returnTrackingCode: shipTracking.trim(),
                    }),
                }
            );
            const data = await res.json().catch(() => null);
            if (res.ok) {
                showToast('ok', data?.message || 'Đã cập nhật mã vận đơn trả hàng thành công.');
                setShipReturnCode(null);
                setShipTracking('');
                await loadAll();
            } else {
                showToast('err', data?.error || data?.message || 'Không thể gửi mã vận đơn trả hàng.');
            }
        } catch {
            showToast('err', 'Lỗi kết nối máy chủ.');
        } finally {
            setShipSubmitting(false);
        }
    };

    const handleCancelRequest = async (kind: 'refund' | 'warranty' | 'complaint', code: string) => {
        const label = kind === 'refund' ? 'yêu cầu hoàn tiền' : kind === 'warranty' ? 'phiếu bảo hành' : 'khiếu nại';
        if (!window.confirm(`Bạn chắc chắn muốn hủy ${label} #${code}?`)) return;
        const key = `${kind}:${code}`;
        setCancellingKey(key);
        try {
            const endpoint =
                kind === 'refund'
                    ? `${API_BASE}/api/portal/refunds/${encodeURIComponent(code)}/cancel`
                    : kind === 'warranty'
                    ? `${API_BASE}/api/portal/warranties/claims/${encodeURIComponent(code)}/cancel`
                    : `${API_BASE}/api/portal/complaints/${encodeURIComponent(code)}/cancel`;
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ reason: 'Khách hàng chủ động hủy trên cổng khách hàng' }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                showToast('ok', data?.message || `Đã hủy ${label} #${code}.`);
                await loadAll();
            } else {
                showToast('err', data?.error || data?.message || `Không thể hủy ${label} #${code}.`);
            }
        } catch {
            showToast('err', 'Lỗi kết nối máy chủ.');
        } finally {
            setCancellingKey(null);
        }
    };

    const q = search.trim().toLowerCase();

    const filteredOrders = orders.filter(
        (o) =>
            !q ||
            o.orderCode?.toLowerCase().includes(q) ||
            o.trackingCode?.toLowerCase().includes(q) ||
            o.items?.some(
                (i) => i.productName?.toLowerCase().includes(q) || i.serialNumber?.toLowerCase().includes(q)
            )
    );
    const filteredRefunds = refunds.filter(
        (r) =>
            !q ||
            r.refundCode?.toLowerCase().includes(q) ||
            r.orderCode?.toLowerCase().includes(q) ||
            r.reason?.toLowerCase().includes(q) ||
            r.ticketCode?.toLowerCase().includes(q)
    );
    const filteredWarranties = warranties.filter(
        (w) => !q || w.serialNumber?.toLowerCase().includes(q) || w.productName?.toLowerCase().includes(q)
    );
    const filteredCases = warrantyCases.filter(
        (wc) =>
            !q ||
            wc.caseCode?.toLowerCase().includes(q) ||
            wc.serialNumber?.toLowerCase().includes(q) ||
            wc.productName?.toLowerCase().includes(q) ||
            wc.ticketCode?.toLowerCase().includes(q)
    );
    const filteredComplaints = complaints.filter(
        (c) =>
            !q ||
            c.complaintCode?.toLowerCase().includes(q) ||
            c.description?.toLowerCase().includes(q) ||
            c.ticketCode?.toLowerCase().includes(q)
    );
    const filteredTickets = tickets.filter(
        (t) => !q || t.ticketCode?.toLowerCase().includes(q) || t.subject?.toLowerCase().includes(q)
    );

    const tabs: { key: TabKey; label: string; count: number }[] = [
        { key: 'orders', label: 'Đơn hàng', count: orders.length },
        { key: 'refunds', label: 'Hoàn tiền', count: refunds.length },
        { key: 'warranties', label: 'Bảo hành', count: warranties.length + warrantyCases.length },
        { key: 'complaints', label: 'Khiếu nại', count: complaints.length },
        { key: 'tickets', label: 'Phiếu hỗ trợ', count: tickets.length },
    ];

    return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
            {/* TOAST */}
            {toast && (
                <div
                    role="status"
                    className={`fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2.5 rounded-xl shadow-lg border text-[13.5px] font-medium flex items-center gap-2 ${
                        toast.type === 'ok'
                            ? 'bg-[#0B1C34] text-white border-white/10'
                            : 'bg-rose-600 text-white border-rose-500'
                    }`}
                >
                    {toast.type === 'ok' ? (
                        <Check size={16} className="text-[#10B981] shrink-0" />
                    ) : (
                        <AlertCircle size={16} className="shrink-0" />
                    )}
                    <span>{toast.msg}</span>
                </div>
            )}

            {/* TOP ROW: TITLE + SEARCH & CTA */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight">
                        Đơn hàng &amp; Lịch sử
                    </h1>
                    <p className="text-[14px] text-[#64748B] mt-1">
                        {needsLogin
                            ? 'Đăng nhập để quản lý toàn bộ đơn mua, hoàn tiền, bảo hành và khiếu nại'
                            : 'Theo dõi tập trung đơn hàng, đổi trả hoàn tiền, bảo hành thiết bị và phiếu hỗ trợ'}
                    </p>
                </div>

                {!needsLogin && (
                    <div className="flex flex-wrap items-center gap-2.5">
                        <div className="w-full sm:w-[300px] bg-white rounded-xl p-1.5 pl-4 border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-2">
                            <input
                                type="text"
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                aria-label="Tìm theo mã đơn, sản phẩm, số Serial"
                                placeholder="Tìm mã đơn, sản phẩm, serial..."
                                className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none py-1"
                            />
                            {search && (
                                <button
                                    type="button"
                                    onClick={() => setSearch('')}
                                    aria-label="Xóa từ khóa tìm kiếm"
                                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                >
                                    <X size={14} />
                                </button>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={loadAll}
                            disabled={loading}
                            title="Làm mới dữ liệu"
                            aria-label="Làm mới dữ liệu"
                            className="p-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-[#64748B] hover:text-[#0B1B34] transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.04)] cursor-pointer disabled:opacity-50"
                        >
                            <RefreshCw size={15} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                        </button>

                        <Link
                            href="/user/new"
                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13.5px] font-semibold shadow-sm transition-colors whitespace-nowrap"
                        >
                            <Plus size={15} />
                            <span>Gửi yêu cầu</span>
                        </Link>
                    </div>
                )}
            </div>

            {/* FILTER TABS ROW (DARK NAVY ACTIVE PILL STYLE) */}
            {!needsLogin && (
                <div className="mt-6 flex flex-wrap items-center gap-2" role="tablist">
                    {tabs.map((t) => {
                        const active = activeTab === t.key;
                        return (
                            <button
                                key={t.key}
                                type="button"
                                role="tab"
                                aria-selected={active}
                                onClick={() => setTab(t.key)}
                                className={`px-4 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${
                                    active
                                        ? 'bg-[#0B1C34] text-white font-semibold shadow-xs'
                                        : 'bg-white text-[#475569] hover:text-[#0B1B34] border border-slate-200/80 hover:border-slate-300 font-medium'
                                }`}
                            >
                                {t.label} ({loading ? '–' : t.count})
                            </button>
                        );
                    })}
                </div>
            )}

            {/* ERROR BANNER */}
            {error && (
                <div className="mt-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-[13.5px] flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <AlertCircle size={17} className="shrink-0" />
                        <span>{error}</span>
                    </div>
                    <button
                        type="button"
                        onClick={loadAll}
                        className="px-3.5 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-[13px] font-semibold hover:bg-rose-100 cursor-pointer"
                    >
                        Thử lại
                    </button>
                </div>
            )}

            {/* 2-COLUMN CONTENT AREA */}
            <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                {/* LEFT COLUMN: MAIN TAB CONTENT */}
                <div className="lg:col-span-8 space-y-4">
                    {needsLogin ? (
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                            <div className="w-12 h-12 rounded-xl bg-[#EEF4FE] text-[#2563EB] flex items-center justify-center mx-auto">
                                <LogIn size={22} />
                            </div>
                            <div className="space-y-1">
                                <h2 className="text-[17px] font-bold text-[#0B1B34]">
                                    Đăng nhập để xem lịch sử của bạn
                                </h2>
                                <p className="text-[13.5px] text-[#64748B] max-w-md mx-auto">
                                    Toàn bộ đơn hàng, mã vận đơn, bảo hành theo số Serial và yêu cầu hậu mãi sẽ hiển thị tập trung tại đây.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                                <Link
                                    href="/login"
                                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold transition-colors shadow-sm"
                                >
                                    <LogIn size={15} />
                                    <span>Đăng nhập ngay</span>
                                </Link>
                                <Link
                                    href="/"
                                    className="px-5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1B34] text-[14px] font-semibold transition-colors"
                                >
                                    Về trang chủ
                                </Link>
                            </div>
                        </div>
                    ) : loading ? (
                        <div className="space-y-3">
                            {[1, 2, 3].map((i) => (
                                <div
                                    key={i}
                                    className="bg-white rounded-2xl border border-slate-200/80 p-5 animate-pulse space-y-3"
                                >
                                    <div className="flex items-center justify-between">
                                        <div className="h-4 w-44 bg-slate-200 rounded" />
                                        <div className="h-4 w-24 bg-slate-200 rounded" />
                                    </div>
                                    <div className="h-3.5 w-2/3 bg-slate-100 rounded" />
                                </div>
                            ))}
                        </div>
                    ) : activeTab === 'orders' ? (
                        filteredOrders.length === 0 ? (
                            <EmptyState
                                icon={Package}
                                title={q ? 'Không tìm thấy đơn hàng phù hợp' : 'Chưa có đơn hàng nào'}
                                desc="Các đơn hàng bạn đã đặt sẽ xuất hiện tại đây kèm nút gửi yêu cầu hoàn tiền, bảo hành và khiếu nại."
                                actionHref="/"
                                actionLabel="Quay về trang chủ"
                                onClearSearch={q ? () => setSearch('') : undefined}
                            />
                        ) : (
                            <div className="space-y-3.5">
                                {filteredOrders.map((o) => {
                                    const isOpen = expandedOrderId === o.id || filteredOrders.length <= 2;
                                    const firstSerial = o.items?.find((it) => it.serialNumber)?.serialNumber || '';

                                    return (
                                        <article
                                            key={o.id}
                                            className="rounded-2xl border border-slate-200/80 bg-white overflow-hidden shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] hover:border-blue-200 transition-colors"
                                        >
                                            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                                <div className="flex items-start gap-3.5 min-w-0">
                                                    <span className="hidden sm:inline-flex items-center justify-center w-[84px] py-2 rounded-lg bg-[#EEF4FE] text-[#2563EB] text-[11px] font-bold uppercase tracking-[0.04em] shrink-0 mt-0.5">
                                                        ĐƠN HÀNG
                                                    </span>
                                                    <div className="min-w-0 space-y-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <button
                                                                type="button"
                                                                onClick={() => copyCode(o.orderCode)}
                                                                title="Sao chép mã đơn hàng"
                                                                className="inline-flex items-center gap-1 font-mono text-[14.5px] font-bold text-[#0B1B34] hover:text-[#2563EB] transition-colors cursor-pointer"
                                                            >
                                                                <span>#{o.orderCode}</span>
                                                                {copiedCode === o.orderCode ? (
                                                                    <Check size={13} className="text-[#10B981]" />
                                                                ) : (
                                                                    <Copy size={12.5} className="text-slate-400" />
                                                                )}
                                                            </button>
                                                            <StatusBadge
                                                                status={o.status}
                                                                label={ORDER_STATUS_LABEL[o.status] || o.status}
                                                            />
                                                        </div>

                                                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-[#64748B]">
                                                            <span>Ngày đặt: {formatDateVi(o.orderedAt)}</span>
                                                            {o.deliveredAt && (
                                                                <span>· Đã giao: {formatDateVi(o.deliveredAt)}</span>
                                                            )}
                                                            {o.trackingCode && (
                                                                <span className="font-mono text-[#334155]">
                                                                    · Vận đơn: <strong>{o.trackingCode}</strong>
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>

                                                <div className="flex items-center justify-between sm:justify-end gap-4 shrink-0">
                                                    <div className="text-left sm:text-right">
                                                        <p className="text-[11.5px] text-[#64748B]">Tổng thanh toán</p>
                                                        <p className="font-mono text-[15.5px] font-bold text-[#0B1B34] tabular-nums">
                                                            {formatVnd(o.totalAmount)}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setExpandedOrderId(isOpen && filteredOrders.length > 2 ? null : o.id)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F4F7FB] hover:bg-[#E8EEF7] text-[12.5px] font-semibold text-[#0B1B34] transition-colors cursor-pointer"
                                                    >
                                                        <span>{isOpen ? 'Thu gọn' : 'Chi tiết'}</span>
                                                        {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                                    </button>
                                                </div>
                                            </div>

                                            {isOpen && (
                                                <div className="px-5 pb-5 pt-4 border-t border-slate-100 bg-[#FAFCFF] space-y-4">
                                                    {o.items && o.items.length > 0 ? (
                                                        <div className="overflow-x-auto rounded-xl border border-slate-200/70 bg-white">
                                                            <table className="w-full text-left text-[13px] min-w-[500px]">
                                                                <thead>
                                                                    <tr className="bg-[#F4F7FB] text-[#64748B] text-[12px]">
                                                                        <th className="py-2.5 px-3.5 font-semibold">Sản phẩm</th>
                                                                        <th className="py-2.5 px-3 font-semibold">Mã máy (Serial)</th>
                                                                        <th className="py-2.5 px-3 font-semibold text-center">Số lượng</th>
                                                                        <th className="py-2.5 px-3 font-semibold text-center">Bảo hành</th>
                                                                        <th className="py-2.5 px-3.5 font-semibold text-right">Đơn giá</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody className="divide-y divide-slate-100">
                                                                    {o.items.map((it) => (
                                                                        <tr key={it.id}>
                                                                            <td className="py-2.5 px-3.5">
                                                                                <p className="font-semibold text-[#0B1B34]">{it.productName}</p>
                                                                                {it.sku && (
                                                                                    <p className="text-[11.5px] font-mono text-[#64748B]">
                                                                                        Mã SP: {it.sku}
                                                                                    </p>
                                                                                )}
                                                                            </td>
                                                                            <td className="py-2.5 px-3 font-mono text-[12px] text-[#334155]">
                                                                                {it.serialNumber || '—'}
                                                                            </td>
                                                                            <td className="py-2.5 px-3 text-center tabular-nums text-[#334155]">
                                                                                {it.quantity}
                                                                            </td>
                                                                            <td className="py-2.5 px-3 text-center text-[12.5px] text-[#64748B]">
                                                                                {it.warrantyMonths ? `${it.warrantyMonths} tháng` : '—'}
                                                                            </td>
                                                                            <td className="py-2.5 px-3.5 text-right font-mono font-semibold text-[#0B1B34] tabular-nums">
                                                                                {formatVnd(it.unitPrice)}
                                                                            </td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </div>
                                                    ) : (
                                                        <p className="text-[13px] text-[#64748B]">
                                                            Chưa có danh sách sản phẩm chi tiết cho đơn hàng này.
                                                        </p>
                                                    )}

                                                    <div className="flex flex-wrap items-center gap-2">
                                                        {(() => {
                                                            const st = (o.status || '').toUpperCase();
                                                            const existingRefund = refunds.find(
                                                                (r) =>
                                                                    (r.orderCode || '').trim().toUpperCase() ===
                                                                        (o.orderCode || '').trim().toUpperCase() &&
                                                                    ['PENDING_INFO', 'PENDING_APPROVAL', 'RETURN_APPROVED', 'ITEM_SHIPPED', 'ITEM_RECEIVED', 'APPROVED', 'PAID'].includes(
                                                                        (r.status || '').toUpperCase()
                                                                    )
                                                            );
                                                            if (st === 'REFUNDED' || existingRefund?.status === 'PAID') {
                                                                return (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setTab('refunds')}
                                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-[#475569] text-[12.5px] font-semibold transition-colors cursor-pointer"
                                                                            title="Xem chi tiết phiếu hoàn tiền"
                                                                        >
                                                                            <RotateCcw size={13} />
                                                                            <span>Đã hoàn tiền</span>
                                                                        </button>
                                                                        <Link
                                                                            href={`/user/complaint?type=PAYMENT&departmentCode=ACCOUNTING&relatedCode=${encodeURIComponent(existingRefund?.refundCode || o.orderCode)}&orderCode=${encodeURIComponent(o.orderCode)}&reason=refund_not_received`}
                                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100/80 border border-amber-200/90 text-amber-800 text-[12.5px] font-semibold transition-colors"
                                                                            title="Gửi yêu cầu đối soát giao dịch hoàn tiền tới Phòng Kế toán"
                                                                        >
                                                                            <AlertTriangle size={13} />
                                                                            <span>Tiền chưa về? Đối soát</span>
                                                                        </Link>
                                                                    </>
                                                                );
                                                            }
                                                            if (existingRefund) {
                                                                return (
                                                                    <>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => setTab('refunds')}
                                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-amber-50 hover:bg-amber-100/80 border border-amber-200/80 text-amber-800 text-[12.5px] font-semibold transition-colors cursor-pointer"
                                                                            title={`Đơn hàng đang có phiếu hoàn tiền ${existingRefund.refundCode}`}
                                                                        >
                                                                            <RotateCcw size={13} />
                                                                            <span>Đang xử lý hoàn tiền ({existingRefund.refundCode})</span>
                                                                        </button>
                                                                        {existingRefund.status === 'APPROVED' && (
                                                                            <Link
                                                                                href={`/user/complaint?type=PAYMENT&departmentCode=ACCOUNTING&relatedCode=${encodeURIComponent(existingRefund.refundCode)}&orderCode=${encodeURIComponent(o.orderCode)}&reason=refund_not_received`}
                                                                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-amber-50 border border-amber-200/90 text-amber-800 text-[12.5px] font-semibold transition-colors"
                                                                            >
                                                                                <AlertTriangle size={13} />
                                                                                <span>Tiền chưa về? Đối soát</span>
                                                                            </Link>
                                                                        )}
                                                                    </>
                                                                );
                                                            }
                                                            if (st !== 'DELIVERED') {
                                                                return (
                                                                    <span
                                                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-400 text-[12.5px] font-semibold cursor-not-allowed"
                                                                        title="Chỉ đơn hàng đã giao thành công mới đủ điều kiện yêu cầu hoàn tiền"
                                                                    >
                                                                        <RotateCcw size={13} />
                                                                        <span>Chưa đủ điều kiện hoàn tiền</span>
                                                                    </span>
                                                                );
                                                            }
                                                            return (
                                                                <Link
                                                                    href={`/user/refund?orderCode=${encodeURIComponent(o.orderCode)}&amount=${encodeURIComponent(String(o.totalAmount || 0))}`}
                                                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EEF4FE] hover:bg-[#E1ECFE] text-[#2563EB] text-[12.5px] font-semibold transition-colors"
                                                                >
                                                                    <RotateCcw size={13} />
                                                                    <span>Yêu cầu hoàn tiền</span>
                                                                </Link>
                                                            );
                                                        })()}
                                                        {(() => {
                                                            const st = (o.status || '').toUpperCase();
                                                            const existingRefund = refunds.find(
                                                                (r) =>
                                                                    (r.orderCode || '').trim().toUpperCase() ===
                                                                        (o.orderCode || '').trim().toUpperCase() &&
                                                                    ['PENDING_INFO', 'PENDING_APPROVAL', 'RETURN_APPROVED', 'ITEM_SHIPPED', 'ITEM_RECEIVED', 'APPROVED', 'PAID'].includes(
                                                                        (r.status || '').toUpperCase()
                                                                    )
                                                            );
                                                            if (st === 'REFUNDED' || existingRefund?.status === 'PAID' || existingRefund?.status === 'APPROVED') {
                                                                return (
                                                                    <span
                                                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-400 text-[12.5px] font-semibold cursor-not-allowed"
                                                                        title="Đơn hàng đã trả hàng / hoàn tiền nên quyền bảo hành đã hủy hiệu lực"
                                                                    >
                                                                        <Shield size={13} />
                                                                        <span>Bảo hành đã hủy</span>
                                                                    </span>
                                                                );
                                                            }
                                                            if (existingRefund) {
                                                                return (
                                                                    <span
                                                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-400 text-[12.5px] font-semibold cursor-not-allowed"
                                                                        title={`Đơn hàng đang có yêu cầu hoàn tiền ${existingRefund.refundCode} chờ xử lý`}
                                                                    >
                                                                        <Shield size={13} />
                                                                        <span>Tạm khóa bảo hành</span>
                                                                    </span>
                                                                );
                                                            }
                                                            if (st !== 'DELIVERED') {
                                                                return (
                                                                    <span
                                                                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-400 text-[12.5px] font-semibold cursor-not-allowed"
                                                                        title="Chỉ đơn hàng đã giao thành công mới đủ điều kiện bảo hành"
                                                                    >
                                                                        <Shield size={13} />
                                                                        <span>Chưa thể bảo hành</span>
                                                                    </span>
                                                                );
                                                            }
                                                            return (
                                                                <Link
                                                                    href={`/user/warranty?orderCode=${encodeURIComponent(o.orderCode)}${firstSerial ? `&serial=${encodeURIComponent(firstSerial)}` : ''}`}
                                                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 text-[#0B1B34] text-[12.5px] font-semibold transition-colors"
                                                                >
                                                                    <Shield size={13} className="text-[#2563EB]" />
                                                                    <span>Đăng ký bảo hành</span>
                                                                </Link>
                                                            );
                                                        })()}
                                                        <Link
                                                            href={`/user/complaint?relatedCode=${encodeURIComponent(o.orderCode)}`}
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-rose-50 border border-slate-200/90 hover:border-rose-200 text-[#64748B] hover:text-rose-700 text-[12.5px] font-semibold transition-colors"
                                                        >
                                                            <AlertTriangle size={13} />
                                                            <span>Khiếu nại đơn này</span>
                                                        </Link>
                                                    </div>
                                                </div>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        )
                    ) : activeTab === 'refunds' ? (
                        filteredRefunds.length === 0 ? (
                            <EmptyState
                                icon={RotateCcw}
                                title={q ? 'Không tìm thấy yêu cầu hoàn tiền phù hợp' : 'Chưa có yêu cầu hoàn tiền nào'}
                                desc="Chọn một đơn hàng đã mua để gửi yêu cầu đổi trả hoặc hoàn tiền trong 7 ngày."
                                actionHref="/user/refund"
                                actionLabel="Tạo yêu cầu hoàn tiền"
                                onClearSearch={q ? () => setSearch('') : undefined}
                            />
                        ) : (
                            <div className="space-y-3.5">
                                {filteredRefunds.map((r) => {
                                    const needsInfo = r.status === 'PENDING_INFO';
                                    return (
                                        <article
                                            key={r.id}
                                            className={`p-5 rounded-2xl border space-y-3.5 transition-colors ${
                                                needsInfo
                                                    ? 'bg-[#E3ECFD] border-[#D2E1FC]'
                                                    : 'bg-white border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]'
                                            }`}
                                        >
                                            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                                <div className="flex items-start gap-3.5 min-w-0">
                                                    <span
                                                        className={`hidden sm:inline-flex items-center justify-center w-[84px] py-2 rounded-lg text-[11px] font-bold uppercase tracking-[0.04em] shrink-0 ${
                                                            needsInfo
                                                                ? 'bg-white text-[#2563EB]'
                                                                : 'bg-[#EEF4FE] text-[#2563EB]'
                                                        }`}
                                                    >
                                                        HOÀN TIỀN
                                                    </span>
                                                    <div className="space-y-1 min-w-0">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="font-mono text-[14.5px] font-bold text-[#0B1B34]">
                                                                #{r.refundCode}
                                                            </span>
                                                            <StatusBadge
                                                                status={r.status}
                                                                label={REFUND_STATUS_LABEL[r.status] || r.status}
                                                            />
                                                        </div>
                                                        <p className="text-[13px] text-[#64748B]">
                                                            Đơn hàng:{' '}
                                                            <strong className="font-mono text-[#0B1B34]">
                                                                {r.orderCode || 'Chưa gắn'}
                                                            </strong>{' '}
                                                            · Ngày tạo: {formatDateVi(r.createdAt, true)}
                                                        </p>
                                                    </div>
                                                </div>

                                                <div className="text-left sm:text-right shrink-0">
                                                    <p className="text-[11.5px] text-[#64748B]">Số tiền hoàn</p>
                                                    <p className="font-mono text-[16px] font-bold text-[#059669] tabular-nums">
                                                        {formatVnd(r.amount)}
                                                    </p>
                                                </div>
                                            </div>

                                            {r.reason && (
                                                <p className="text-[13.5px] text-[#334155] bg-[#F4F7FB] rounded-xl px-4 py-3 border border-slate-200/60">
                                                    {r.reason}
                                                </p>
                                            )}

                                            {(r.returnRequired || ['RETURN_APPROVED', 'ITEM_SHIPPED', 'ITEM_RECEIVED'].includes(r.status)) && (
                                                <div className="p-3.5 rounded-xl bg-[#F4F7FB] border border-slate-200/80 space-y-2.5">
                                                    <div className="flex items-center justify-between gap-2 text-[12px] font-bold text-[#0B1B34]">
                                                        <span className="inline-flex items-center gap-1.5">
                                                            <Truck size={14} className="text-[#2563EB]" />
                                                            <span>Tiến trình trả hàng (RMA 4 bước)</span>
                                                        </span>
                                                        {r.inspectionStatus && (
                                                            <span
                                                                className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                                                                    r.inspectionStatus === 'PASSED'
                                                                        ? 'bg-emerald-100 text-emerald-800'
                                                                        : 'bg-rose-100 text-rose-800'
                                                                }`}
                                                            >
                                                                Kiểm tra kho: {r.inspectionStatus === 'PASSED' ? 'Đạt' : 'Không đạt'}
                                                            </span>
                                                        )}
                                                    </div>
                                                    {(() => {
                                                        const stepIdx =
                                                            r.status === 'PAID' || r.status === 'APPROVED'
                                                                ? 4
                                                                : r.status === 'ITEM_RECEIVED'
                                                                ? 3
                                                                : r.status === 'ITEM_SHIPPED'
                                                                ? 2
                                                                : r.status === 'RETURN_APPROVED'
                                                                ? 1
                                                                : 0;
                                                        const steps = [
                                                            '1. Duyệt trả hàng',
                                                            '2. Khách gửi hàng',
                                                            '3. Kho kiểm tra',
                                                            '4. Chi tiền hoàn',
                                                        ];
                                                        return (
                                                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                                                {steps.map((lbl, idx) => {
                                                                    const done = idx < stepIdx;
                                                                    const current = idx === stepIdx && r.status !== 'REJECTED' && r.status !== 'CANCELLED';
                                                                    return (
                                                                        <div
                                                                            key={lbl}
                                                                            className={`px-2.5 py-1.5 rounded-lg text-[11.5px] font-semibold border flex items-center gap-1.5 ${
                                                                                done
                                                                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                                                    : current
                                                                                    ? 'bg-[#EEF4FE] border-[#93C5FD] text-[#1D4ED8]'
                                                                                    : 'bg-white border-slate-200 text-slate-400'
                                                                            }`}
                                                                        >
                                                                            <CheckCircle2 size={12} className={done ? 'text-emerald-600 shrink-0' : 'opacity-40 shrink-0'} />
                                                                            <span className="truncate">{lbl}</span>
                                                                        </div>
                                                                    );
                                                                })}
                                                            </div>
                                                        );
                                                    })()}
                                                    {(r.returnTrackingCode || r.inspectionNote) && (
                                                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] text-[#475569] pt-1">
                                                            {r.returnTrackingCode && (
                                                                <span>
                                                                    Vận đơn hoàn ({r.returnCarrier || 'Vận chuyển'}):{' '}
                                                                    <strong className="font-mono text-[#0B1B34]">{r.returnTrackingCode}</strong>
                                                                </span>
                                                            )}
                                                            {r.returnShippedAt && (
                                                                <span>· Gửi lúc: {formatDateVi(r.returnShippedAt, true)}</span>
                                                            )}
                                                            {r.inspectionNote && (
                                                                <span>
                                                                    · Ghi chú kho: <strong className="text-[#0B1B34]">{r.inspectionNote}</strong>
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {(r.paymentRef || r.approvedAt || r.paidAt) && (
                                                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 px-4 py-2.5 rounded-xl bg-emerald-50/70 border border-emerald-200/70 text-[12.5px] text-[#065F46]">
                                                    {r.paymentRef && (
                                                        <span>
                                                            Mã GD hoàn tiền: <strong className="font-mono">{r.paymentRef}</strong>
                                                        </span>
                                                    )}
                                                    {r.approvedAt && (
                                                        <span>· Đã duyệt: <strong>{formatDateVi(r.approvedAt, true)}</strong></span>
                                                    )}
                                                    {r.paidAt && (
                                                        <span>· Đã chi trả: <strong>{formatDateVi(r.paidAt, true)}</strong></span>
                                                    )}
                                                </div>
                                            )}

                                            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                                <div className="flex flex-wrap items-center gap-3 text-[13px] text-[#64748B]">
                                                    {r.staffName && (
                                                        <span>
                                                            Phụ trách: <strong className="text-[#0B1B34]">{r.staffName}</strong>
                                                        </span>
                                                    )}
                                                    {r.evidenceUrl && (
                                                        <a
                                                            href={r.evidenceUrl}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="inline-flex items-center gap-1 text-[#2563EB] hover:text-[#1D4ED8] font-semibold"
                                                        >
                                                            <ExternalLink size={13} />
                                                            <span>Xem bằng chứng</span>
                                                        </a>
                                                    )}
                                                </div>

                                                <div className="flex flex-wrap items-center gap-2">
                                                    {needsInfo && (
                                                        <>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setSupplementTarget({ code: r.refundCode, kind: 'order' });
                                                                    setSupplementValue(r.orderCode || '');
                                                                }}
                                                                className="px-3 py-1.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[#0B1B34] text-[12.5px] font-semibold cursor-pointer"
                                                            >
                                                                Bổ sung mã đơn
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setSupplementTarget({ code: r.refundCode, kind: 'evidence' });
                                                                    setSupplementValue('');
                                                                }}
                                                                className="px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12.5px] font-semibold cursor-pointer"
                                                            >
                                                                Gửi ảnh bằng chứng
                                                            </button>
                                                        </>
                                                    )}
                                                    {r.status === 'RETURN_APPROVED' && (
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setShipReturnCode(shipReturnCode === r.refundCode ? null : r.refundCode);
                                                                setShipCarrier(r.returnCarrier || 'GHN');
                                                                setShipTracking(r.returnTrackingCode || '');
                                                            }}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[12.5px] font-semibold cursor-pointer"
                                                        >
                                                            <Truck size={13} />
                                                            <span>Gửi mã vận đơn trả hàng</span>
                                                        </button>
                                                    )}
                                                    {['PENDING_INFO', 'PENDING_APPROVAL', 'RETURN_APPROVED'].includes(r.status) && (
                                                        <button
                                                            type="button"
                                                            disabled={cancellingKey === `refund:${r.refundCode}`}
                                                            onClick={() => handleCancelRequest('refund', r.refundCode)}
                                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
                                                        >
                                                            <XCircle size={13} />
                                                            <span>{cancellingKey === `refund:${r.refundCode}` ? 'Đang hủy...' : 'Hủy yêu cầu'}</span>
                                                        </button>
                                                    )}
                                                    {(r.status === 'APPROVED' || r.status === 'PAID') && (
                                                        <Link
                                                            href={`/user/complaint?type=PAYMENT&departmentCode=ACCOUNTING&relatedCode=${encodeURIComponent(r.refundCode)}&orderCode=${encodeURIComponent(r.orderCode || '')}&reason=refund_not_received`}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100/80 border border-amber-200/90 text-amber-800 text-[12.5px] font-semibold transition-colors"
                                                            title="Đã xác nhận hoàn tiền nhưng chưa nhận được tiền? Gửi đối soát trực tiếp tới Phòng Kế toán"
                                                        >
                                                            <AlertTriangle size={13} />
                                                            <span>Tiền chưa về? Kiểm tra / Đối soát</span>
                                                        </Link>
                                                    )}
                                                    {r.ticketCode && (
                                                        <Link
                                                            href={`/user/tickets?q=${encodeURIComponent(r.ticketCode)}`}
                                                            className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                                                        >
                                                            <span>Xem phiếu {r.ticketCode}</span>
                                                            <ArrowRight size={13} />
                                                        </Link>
                                                    )}
                                                </div>
                                            </div>

                                            {shipReturnCode === r.refundCode && (
                                                <form
                                                    onSubmit={handleShipReturnSubmit}
                                                    className="p-4 rounded-xl bg-white border border-blue-200 space-y-3"
                                                >
                                                    <p className="text-[12.5px] font-semibold text-[#0B1B34]">
                                                        Cập nhật thông tin gửi hàng hoàn về kho LotusCare
                                                    </p>
                                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                        <select
                                                            value={shipCarrier}
                                                            onChange={(e) => setShipCarrier(e.target.value)}
                                                            className="px-3 py-2 bg-[#F4F7FB] border border-slate-200 rounded-lg text-[13px] text-[#0B1B34] focus:outline-none focus:bg-white focus:border-[#2563EB]"
                                                        >
                                                            <option value="GHN">Giao Hàng Nhanh (GHN)</option>
                                                            <option value="GHTK">Giao Hàng Tiết Kiệm (GHTK)</option>
                                                            <option value="VNPost">VNPost</option>
                                                            <option value="Viettel Post">Viettel Post</option>
                                                            <option value="J&T Express">J&amp;T Express</option>
                                                            <option value="Khác">Đơn vị vận chuyển khác</option>
                                                        </select>
                                                        <input
                                                            type="text"
                                                            required
                                                            value={shipTracking}
                                                            onChange={(e) => setShipTracking(e.target.value)}
                                                            placeholder="Nhập mã vận đơn trả hàng (VD: GHN-RMA-8821)..."
                                                            className="px-3.5 py-2 bg-[#F4F7FB] border border-slate-200 rounded-lg text-[13px] font-mono text-[#0B1B34] focus:outline-none focus:bg-white focus:border-[#2563EB]"
                                                        />
                                                    </div>
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setShipReturnCode(null)}
                                                            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-[#475569] text-[13px] font-semibold cursor-pointer"
                                                        >
                                                            Hủy
                                                        </button>
                                                        <button
                                                            type="submit"
                                                            disabled={shipSubmitting || !shipTracking.trim()}
                                                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                                                        >
                                                            <Truck size={13} />
                                                            <span>{shipSubmitting ? 'Đang gửi...' : 'Xác nhận đã gửi hàng'}</span>
                                                        </button>
                                                    </div>
                                                </form>
                                            )}

                                            {supplementTarget?.code === r.refundCode && (
                                                <form
                                                    onSubmit={handleSupplementSubmit}
                                                    className="p-4 rounded-xl bg-white border border-blue-200 space-y-3"
                                                >
                                                    {supplementTarget.kind === 'evidence' ? (
                                                        <EvidenceUploadInput
                                                            id={`supplement-evidence-${r.id}`}
                                                            value={supplementValue}
                                                            onChange={setSupplementValue}
                                                            accent="emerald"
                                                            compact
                                                            required
                                                            placeholder="Hoặc dán link ảnh bằng chứng (https://...)..."
                                                        />
                                                    ) : (
                                                        <input
                                                            type="text"
                                                            required
                                                            value={supplementValue}
                                                            onChange={(e) => setSupplementValue(e.target.value)}
                                                            placeholder="Nhập mã đơn hàng (VD: DH-1026)..."
                                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200 rounded-lg text-[13.5px] text-[#0B1B34] focus:outline-none focus:bg-white focus:border-[#2563EB]"
                                                        />
                                                    )}
                                                    <div className="flex items-center justify-end gap-2">
                                                        <button
                                                            type="button"
                                                            onClick={() => setSupplementTarget(null)}
                                                            className="px-3.5 py-2 rounded-lg bg-white border border-slate-200 text-[#475569] text-[13px] font-semibold cursor-pointer"
                                                        >
                                                            Hủy
                                                        </button>
                                                        <button
                                                            type="submit"
                                                            disabled={supplementSubmitting || !supplementValue.trim()}
                                                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                                                        >
                                                            <Send size={13} />
                                                            <span>{supplementSubmitting ? 'Đang gửi...' : 'Gửi bổ sung'}</span>
                                                        </button>
                                                    </div>
                                                </form>
                                            )}
                                        </article>
                                    );
                                })}
                            </div>
                        )
                    ) : activeTab === 'warranties' ? (
                        <div className="space-y-7">
                            <section className="space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                    <h2 className="text-[16px] font-bold text-[#0B1B34]">
                                        Thiết bị được bảo hành ({filteredWarranties.length})
                                    </h2>
                                    <Link
                                        href="/user/warranty"
                                        className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                                    >
                                        <span>Đăng ký bảo hành</span>
                                        <ArrowRight size={13} />
                                    </Link>
                                </div>

                                {filteredWarranties.length === 0 ? (
                                    <EmptyState
                                        icon={Shield}
                                        title="Chưa có thiết bị bảo hành nào"
                                        desc="Thiết bị có số Serial sau khi giao hàng sẽ tự động kích hoạt bảo hành tại đây."
                                        actionHref="/user/warranty"
                                        actionLabel="Đăng ký bảo hành thủ công"
                                    />
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                        {filteredWarranties.map((w) => {
                                            const daysLeft = getDaysRemaining(w.endDate);
                                            return (
                                                <article
                                                    key={w.id}
                                                    className="p-5 rounded-2xl border border-slate-200/80 bg-white flex flex-col justify-between gap-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] hover:border-blue-200 transition-colors"
                                                >
                                                    <div className="space-y-2">
                                                        <div className="flex items-center justify-between gap-2">
                                                            <span className="font-mono text-[12px] font-bold text-[#2563EB] bg-[#EEF4FE] px-2.5 py-1 rounded-md">
                                                                {w.serialNumber}
                                                            </span>
                                                            <StatusBadge
                                                                status={w.status}
                                                                label={WARRANTY_STATUS_LABEL[w.status] || w.status}
                                                            />
                                                        </div>
                                                        <h3 className="text-[15px] font-bold text-[#0B1B34]">
                                                            {w.productName}
                                                        </h3>
                                                        <p className="text-[12.5px] text-[#64748B]">
                                                            Hiệu lực: {formatDateVi(w.startDate)} – {formatDateVi(w.endDate)}
                                                            {daysLeft !== null && (
                                                                <span
                                                                    className={
                                                                        daysLeft >= 0
                                                                            ? ' text-[#059669] font-semibold'
                                                                            : ' text-rose-600 font-semibold'
                                                                    }
                                                                >
                                                                    {daysLeft >= 0 ? ` (còn ${daysLeft} ngày)` : ' (hết hạn)'}
                                                                </span>
                                                            )}
                                                        </p>
                                                    </div>

                                                    <Link
                                                        href={`/user/warranty?serial=${encodeURIComponent(w.serialNumber)}`}
                                                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#EEF4FE] hover:bg-[#E1ECFE] text-[#2563EB] text-[13px] font-semibold transition-colors"
                                                    >
                                                        <Wrench size={13.5} />
                                                        <span>Yêu cầu bảo hành thiết bị này</span>
                                                    </Link>
                                                </article>
                                            );
                                        })}
                                    </div>
                                )}
                            </section>

                            <section className="space-y-3">
                                <h2 className="text-[16px] font-bold text-[#0B1B34]">
                                    Lịch sử hồ sơ sửa chữa / bảo hành ({filteredCases.length})
                                </h2>
                                {filteredCases.length === 0 ? (
                                    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-[13.5px] text-[#64748B]">
                                        Bạn chưa có hồ sơ yêu cầu bảo hành nào.
                                    </div>
                                ) : (
                                    <div className="space-y-3">
                                        {filteredCases.map((wc) => (
                                            <article
                                                key={wc.id}
                                                className="p-5 rounded-2xl border border-slate-200/80 bg-white space-y-3 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]"
                                            >
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="font-mono text-[14px] font-bold text-[#0B1B34]">
                                                            #{wc.caseCode}
                                                        </span>
                                                        <StatusBadge
                                                            status={wc.status}
                                                            label={WARRANTY_STATUS_LABEL[wc.status] || wc.status}
                                                        />
                                                    </div>
                                                    <span className="text-[12.5px] text-[#64748B]">
                                                        {formatDateVi(wc.createdAt, true)}
                                                    </span>
                                                </div>

                                                <p className="text-[14px] font-bold text-[#0B1B34]">
                                                    {wc.productName || 'Thiết bị bảo hành'}{' '}
                                                    {wc.serialNumber && (
                                                        <span className="font-mono text-[12.5px] font-medium text-[#64748B]">
                                                            ({wc.serialNumber})
                                                        </span>
                                                    )}
                                                </p>

                                                {wc.issueDescription && (
                                                    <p className="text-[13.5px] text-[#526077] bg-[#F4F7FB] rounded-xl px-4 py-3 border border-slate-200/60">
                                                        {wc.issueDescription}
                                                    </p>
                                                )}

                                                <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#64748B]">
                                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                                        {wc.serviceCenter && (
                                                            <span>
                                                                Trung tâm: <strong className="text-[#0B1B34]">{wc.serviceCenter}</strong>
                                                            </span>
                                                        )}
                                                        {wc.staffName && (
                                                            <span>
                                                                Kỹ thuật viên: <strong className="text-[#0B1B34]">{wc.staffName}</strong>
                                                            </span>
                                                        )}
                                                        <span>
                                                            Chi phí:{' '}
                                                            <strong className="font-mono text-[#0B1B34]">
                                                                {wc.repairFee ? formatVnd(wc.repairFee) : 'Miễn phí'}
                                                            </strong>
                                                        </span>
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-3">
                                                        {wc.status === 'CREATED' && (
                                                            <button
                                                                type="button"
                                                                disabled={cancellingKey === `warranty:${wc.caseCode}`}
                                                                onClick={() => handleCancelRequest('warranty', wc.caseCode)}
                                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
                                                            >
                                                                <XCircle size={13} />
                                                                <span>{cancellingKey === `warranty:${wc.caseCode}` ? 'Đang hủy...' : 'Hủy phiếu'}</span>
                                                            </button>
                                                        )}
                                                        {wc.ticketCode && (
                                                            <Link
                                                                href={`/user/tickets?q=${encodeURIComponent(wc.ticketCode)}`}
                                                                className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                                                            >
                                                                <span>Xem phiếu {wc.ticketCode}</span>
                                                                <ArrowRight size={13} />
                                                            </Link>
                                                        )}
                                                    </div>
                                                </div>
                                            </article>
                                        ))}
                                    </div>
                                )}
                            </section>
                        </div>
                    ) : activeTab === 'complaints' ? (
                        filteredComplaints.length === 0 ? (
                            <EmptyState
                                icon={AlertTriangle}
                                title={q ? 'Không tìm thấy khiếu nại phù hợp' : 'Chưa có khiếu nại nào'}
                                desc="Nếu gặp sự cố về giao hàng, sản phẩm hoặc dịch vụ, bạn có thể gửi phản ánh để được ưu tiên xử lý sớm nhất."
                                actionHref="/user/complaint"
                                actionLabel="Gửi khiếu nại"
                                onClearSearch={q ? () => setSearch('') : undefined}
                            />
                        ) : (
                            <div className="space-y-3.5">
                                {filteredComplaints.map((c) => (
                                    <article
                                        key={c.id}
                                        className="p-5 rounded-2xl border border-slate-200/80 bg-white space-y-3 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]"
                                    >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-[14.5px] font-bold text-[#0B1B34]">
                                                    #{c.complaintCode}
                                                </span>
                                                <StatusBadge
                                                    status={c.status}
                                                    label={COMPLAINT_STATUS_LABEL[c.status] || c.status}
                                                />
                                                <StatusBadge
                                                    status={c.severity}
                                                    label={SEVERITY_LABEL[c.severity] || c.severity}
                                                />
                                            </div>
                                            <span className="text-[12.5px] font-medium text-[#64748B]">
                                                {COMPLAINT_TYPE_LABEL[c.type] || c.type}
                                            </span>
                                        </div>

                                        {c.description && (
                                            <p className="text-[13.5px] text-[#334155] bg-[#F4F7FB] rounded-xl px-4 py-3 border border-slate-200/60">
                                                {c.description}
                                            </p>
                                        )}

                                        <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#64748B]">
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                                {c.departmentName && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <Building2 size={13} /> {c.departmentName}
                                                    </span>
                                                )}
                                                {c.staffName && (
                                                    <span>
                                                        Phụ trách: <strong className="text-[#0B1B34]">{c.staffName}</strong>
                                                    </span>
                                                )}
                                                {c.dueAt && (
                                                    <span>
                                                        Hạn xử lý: <strong className="font-mono text-[#0B1B34]">{formatDateVi(c.dueAt, true)}</strong>
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-3">
                                                {['OPEN', 'WAITING_DEPARTMENT'].includes(c.status) && (
                                                    <button
                                                        type="button"
                                                        disabled={cancellingKey === `complaint:${c.complaintCode}`}
                                                        onClick={() => handleCancelRequest('complaint', c.complaintCode)}
                                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[12.5px] font-semibold cursor-pointer disabled:opacity-50"
                                                    >
                                                        <XCircle size={13} />
                                                        <span>{cancellingKey === `complaint:${c.complaintCode}` ? 'Đang hủy...' : 'Hủy khiếu nại'}</span>
                                                    </button>
                                                )}
                                                {c.ticketCode && (
                                                    <Link
                                                        href={`/user/tickets?q=${encodeURIComponent(c.ticketCode)}`}
                                                        className="inline-flex items-center gap-1 font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                                                    >
                                                        <span>Xem phiếu {c.ticketCode}</span>
                                                        <ArrowRight size={13} />
                                                    </Link>
                                                )}
                                            </div>
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )
                    ) : (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center gap-2">
                                {[
                                    { id: 'ALL' as const, label: `Tất cả (${filteredTickets.length})` },
                                    {
                                        id: 'REQUEST' as const,
                                        label: `Phiếu yêu cầu (${filteredTickets.filter((t) => t.channel !== 'LIVECHAT' && !(t.ticketCode || '').startsWith('CHAT-')).length})`,
                                    },
                                    {
                                        id: 'CHAT' as const,
                                        label: `Phiên Live Chat (${filteredTickets.filter((t) => t.channel === 'LIVECHAT' || (t.ticketCode || '').startsWith('CHAT-')).length})`,
                                    },
                                ].map((opt) => (
                                    <button
                                        key={opt.id}
                                        type="button"
                                        onClick={() => setTicketScope(opt.id)}
                                        className={`px-3 py-1.5 rounded-lg text-[12.5px] font-semibold transition-colors cursor-pointer border ${
                                            ticketScope === opt.id
                                                ? 'bg-[#0B1C34] text-white border-[#0B1C34]'
                                                : 'bg-white text-[#475569] border-slate-200 hover:bg-slate-50'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>

                            {(() => {
                                const visibleTickets = filteredTickets.filter((t) => {
                                    const isChat =
                                        t.channel === 'LIVECHAT' || (t.ticketCode || '').startsWith('CHAT-');
                                    if (ticketScope === 'CHAT') return isChat;
                                    if (ticketScope === 'REQUEST') return !isChat;
                                    return true;
                                });
                                if (visibleTickets.length === 0) {
                                    return (
                                        <EmptyState
                                            icon={FileText}
                                            title={q ? 'Không tìm thấy phiếu phù hợp' : 'Chưa có phiếu hỗ trợ nào'}
                                            desc="Mọi yêu cầu tư vấn, hoàn tiền, bảo hành và khiếu nại đều được tạo thành phiếu hỗ trợ để theo dõi tiến trình."
                                            actionHref="/user/new"
                                            actionLabel="Tạo phiếu mới"
                                            onClearSearch={q ? () => setSearch('') : undefined}
                                        />
                                    );
                                }
                                return (
                                    <div className="space-y-3">
                                        {visibleTickets.map((t) => {
                                            const isChat =
                                                t.channel === 'LIVECHAT' ||
                                                (t.ticketCode || '').startsWith('CHAT-');
                                            const isAiOnly =
                                                isChat &&
                                                !t.assignee &&
                                                t.status !== 'ESCALATED' &&
                                                !['COMPLAINT', 'REFUND', 'WARRANTY'].includes(
                                                    (t.intent || '').toUpperCase()
                                                );
                                            return (
                                                <Link
                                                    key={t.id}
                                                    href={`/user/tickets?q=${encodeURIComponent(t.ticketCode)}`}
                                                    className="group bg-white rounded-2xl border border-slate-200/80 hover:border-blue-300 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]"
                                                >
                                                    <div className="min-w-0 space-y-1">
                                                        <div className="flex flex-wrap items-center gap-2">
                                                            <span className="font-mono text-[13px] font-bold text-[#2563EB]">
                                                                #{t.ticketCode}
                                                            </span>
                                                            <span
                                                                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                                                                    isChat
                                                                        ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/80'
                                                                        : 'bg-slate-100 text-slate-700 border border-slate-200/80'
                                                                }`}
                                                            >
                                                                {isChat ? 'Live Chat' : 'Phiếu yêu cầu'}
                                                            </span>
                                                            {isAiOnly && (
                                                                <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80">
                                                                    AI tự xử lý
                                                                </span>
                                                            )}
                                                            <StatusBadge
                                                                status={t.status}
                                                                label={TICKET_STATUS_LABEL[t.status] || t.status}
                                                            />
                                                        </div>
                                                        <h3 className="text-[15px] font-bold text-[#0B1B34] group-hover:text-[#2563EB] transition-colors truncate">
                                                            {t.subject || 'Phiếu hỗ trợ khách hàng'}
                                                        </h3>
                                                        <p className="text-[12.5px] text-[#64748B]">
                                                            Ngày tạo: {formatDateVi(t.createdAt, true)}
                                                            {t.assignee ? ` · Phụ trách: ${t.assignee}` : ''}
                                                        </p>
                                                    </div>
                                                    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] shrink-0">
                                                        <span>Xem tiến trình</span>
                                                        <ChevronRight
                                                            size={14}
                                                            className="transition-transform group-hover:translate-x-0.5"
                                                        />
                                                    </span>
                                                </Link>
                                            );
                                        })}
                                    </div>
                                );
                            })()}
                        </div>
                    )}
                </div>

                {/* RIGHT COLUMN: SUMMARY & QUICK ACTIONS SIDEBAR */}
                <aside className="lg:col-span-4 space-y-5">
                    {!needsLogin && (
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                            <h2 className="text-[17px] font-bold text-[#0B1B34] mb-4">
                                Tổng quan hồ sơ
                            </h2>
                            <div className="space-y-2.5 text-[14px]">
                                {tabs.map((t) => {
                                    const isCurrent = activeTab === t.key;
                                    return (
                                        <button
                                            key={t.key}
                                            type="button"
                                            onClick={() => setTab(t.key)}
                                            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl transition-colors cursor-pointer ${
                                                isCurrent
                                                    ? 'bg-[#EEF4FE] text-[#2563EB] font-semibold'
                                                    : 'hover:bg-[#F4F7FB] text-[#475569]'
                                            }`}
                                        >
                                            <span>{t.label}</span>
                                            <span
                                                className={`font-bold tabular-nums ${
                                                    isCurrent ? 'text-[#2563EB]' : 'text-[#0B1B34]'
                                                }`}
                                            >
                                                {loading ? '–' : t.count}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                        <h2 className="text-[16.5px] font-bold text-[#0B1B34] mb-3.5">
                            Thao tác nhanh
                        </h2>
                        <div className="space-y-2 text-[13.5px]">
                            {[
                                { href: '/user/refund', label: 'Yêu cầu đổi trả & hoàn tiền', icon: RotateCcw },
                                { href: '/user/warranty', label: 'Đăng ký bảo hành thiết bị', icon: Shield },
                                { href: '/user/complaint', label: 'Gửi khiếu nại dịch vụ', icon: AlertTriangle },
                                { href: '/user/tickets', label: 'Theo dõi phiếu hỗ trợ', icon: FileText },
                            ].map((item) => {
                                const Icon = item.icon;
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        className="flex items-center justify-between gap-3 px-3 py-2.5 rounded-xl hover:bg-[#F4F7FB] text-[#334155] hover:text-[#2563EB] font-medium transition-colors"
                                    >
                                        <span className="inline-flex items-center gap-2.5">
                                            <Icon size={15} className="text-[#2563EB]" />
                                            <span>{item.label}</span>
                                        </span>
                                        <ChevronRight size={14} className="text-slate-400" />
                                    </Link>
                                );
                            })}
                        </div>
                    </div>

                    <div className="bg-[#E3ECFD] border border-[#D2E1FC] rounded-2xl p-6">
                        <h3 className="text-[16.5px] font-bold text-[#0B1B34]">
                            Cần hỗ trợ gấp?
                        </h3>
                        <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                            Trò chuyện trực tiếp với Trợ lý AI hoặc gọi Hotline 1900 6868 để kiểm tra đơn hàng ngay.
                        </p>
                        <div className="mt-4">
                            <Link
                                href="/user/chat"
                                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white hover:bg-slate-50 text-[#2563EB] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors"
                            >
                                Chat ngay
                            </Link>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
}

function EmptyState({
    icon: Icon,
    title,
    desc,
    actionHref,
    actionLabel,
    onClearSearch,
}: {
    icon: typeof Package;
    title: string;
    desc: string;
    actionHref: string;
    actionLabel: string;
    onClearSearch?: () => void;
}) {
    return (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-3 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
            <div className="w-12 h-12 rounded-xl bg-[#F4F7FB] text-[#64748B] flex items-center justify-center mx-auto">
                <Icon size={22} />
            </div>
            <h3 className="text-[16px] font-bold text-[#0B1B34]">{title}</h3>
            <p className="text-[13.5px] text-[#64748B] max-w-sm mx-auto">{desc}</p>
            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                {onClearSearch && (
                    <button
                        type="button"
                        onClick={onClearSearch}
                        className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[#0B1B34] text-[13px] font-semibold cursor-pointer"
                    >
                        Xóa tìm kiếm
                    </button>
                )}
                <Link
                    href={actionHref}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold transition-colors"
                >
                    <span>{actionLabel}</span>
                    <ArrowRight size={13.5} />
                </Link>
            </div>
        </div>
    );
}

export default function UserOrdersPage() {
    return (
        <Suspense
            fallback={
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center text-[14px] text-[#64748B]">
                    Đang tải lịch sử đơn hàng...
                </div>
            }
        >
            <UserOrdersHubContent />
        </Suspense>
    );
}
