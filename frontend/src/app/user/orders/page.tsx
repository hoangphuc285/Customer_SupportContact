'use client';

import { useEffect, useState, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams, useRouter } from 'next/navigation';
import {
    Package,
    RotateCcw,
    Shield,
    AlertTriangle,
    Ticket,
    Search,
    ChevronDown,
    ChevronUp,
    Copy,
    Check,
    ExternalLink,
    RefreshCw,
    LogIn,
    AlertCircle,
    ArrowRight,
    Wrench,
    Calendar,
    Building2,
    Send,
    Plus,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import StatusBadge from '@/components/user/StatusBadge';
import EvidenceUploadInput from '@/components/user/EvidenceUploadInput';
import { EditorialPageHeader } from '@/components/user/EditorialHeader';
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
    const [search, setSearch] = useState('');
    const [expandedOrderId, setExpandedOrderId] = useState<number | null>(null);
    const [copiedCode, setCopiedCode] = useState<string | null>(null);

    // Inline supplement state for refunds waiting info (order/evidence)
    const [supplementTarget, setSupplementTarget] = useState<{ code: string; kind: 'order' | 'evidence' } | null>(null);
    const [supplementValue, setSupplementValue] = useState('');
    const [supplementSubmitting, setSupplementSubmitting] = useState(false);
    const [toast, setToast] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null);

    const showToast = (type: 'ok' | 'err', msg: string) => {
        setToast({ type, msg });
        setTimeout(() => setToast(null), 4000);
    };

    const setTab = (tab: TabKey) => {
        setSearch('');
        router.replace(`/user/orders?tab=${tab}`, { scroll: false });
    };

    const copyCode = (code: string) => {
        navigator.clipboard.writeText(code);
        setCopiedCode(code);
        setTimeout(() => setCopiedCode(null), 2000);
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

    const tabs: { key: TabKey; label: string; count: number; icon: typeof Package; activeColor: string }[] = [
        { key: 'orders', label: 'Đơn hàng', count: orders.length, icon: Package, activeColor: 'bg-[#5B3DF5] text-white' },
        { key: 'refunds', label: 'Hoàn tiền', count: refunds.length, icon: RotateCcw, activeColor: 'bg-[#5B3DF5] text-white' },
        { key: 'warranties', label: 'Bảo hành', count: warranties.length + warrantyCases.length, icon: Shield, activeColor: 'bg-[#5B3DF5] text-white' },
        { key: 'complaints', label: 'Khiếu nại', count: complaints.length, icon: AlertTriangle, activeColor: 'bg-[#5B3DF5] text-white' },
        { key: 'tickets', label: 'Vé hỗ trợ', count: tickets.length, icon: Ticket, activeColor: 'bg-[#5B3DF5] text-white' },
    ];

    if (needsLogin) {
        return (
            <div>
                <EditorialPageHeader
                    crumb="Đơn hàng & Lịch sử"
                    badge="Hồ sơ khách hàng"
                    badgeIcon={Package}
                    title="Đơn hàng &"
                    accentTitle="Lịch sử hỗ trợ."
                    description="Đăng nhập để theo dõi toàn bộ đơn mua, hoàn tiền, bảo hành, khiếu nại và vé hỗ trợ."
                />
                <div className="px-6 sm:px-10 lg:px-14 py-14">
                    <div className="max-w-lg mx-auto bg-white rounded-[18px] border border-[#EAECEF] p-8 sm:p-10 text-center space-y-5 shadow-[0_20px_50px_-24px_rgba(15,17,21,0.12)]">
                        <div className="w-12 h-12 rounded-xl bg-[#F4F3FF] text-[#5B3DF5] flex items-center justify-center mx-auto">
                            <LogIn size={22} />
                        </div>
                        <div className="space-y-1.5">
                            <h2 className="text-[19px] font-semibold text-[#0F1115]">Đăng nhập để xem lịch sử của bạn</h2>
                            <p className="text-[13.5px] text-[#5C606C]">
                                Toàn bộ giao dịch và yêu cầu hậu mãi sẽ hiển thị tập trung tại đây.
                            </p>
                        </div>
                        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-1">
                            <Link
                                href="/login"
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#5B3DF5] hover:bg-[#4C30DC] text-white text-[13px] font-semibold transition-colors cursor-pointer"
                            >
                                <LogIn size={15} />
                                <span>Đăng nhập ngay</span>
                            </Link>
                            <Link
                                href="/user"
                                className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F6F7F9] text-[#0F1115] text-[13px] font-medium transition-colors"
                            >
                                Về trang chủ
                            </Link>
                        </div>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="pb-12">
            {/* TOAST */}
            {toast && (
                <div
                    role="status"
                    className={`fixed bottom-24 right-6 z-50 px-4 py-3 rounded-xl shadow-lg border text-sm font-medium flex items-center gap-2 ${
                        toast.type === 'ok'
                            ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                            : 'bg-rose-50 border-rose-200 text-rose-800'
                    }`}
                >
                    {toast.type === 'ok' ? <Check size={16} /> : <AlertCircle size={16} />}
                    <span>{toast.msg}</span>
                </div>
            )}

            <EditorialPageHeader
                crumb="Đơn hàng & Lịch sử"
                badge="Hồ sơ khách hàng"
                badgeIcon={Package}
                title="Đơn hàng &"
                accentTitle="Lịch sử hỗ trợ."
                description="Quản lý tập trung toàn bộ đơn mua, hoàn tiền, bảo hành, khiếu nại và vé hỗ trợ của bạn."
                actions={
                    <>
                        <button
                            type="button"
                            onClick={loadAll}
                            disabled={loading}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-[#E5E7EB] hover:bg-[#F6F7F9] text-[#0F1115] text-[13px] font-medium transition-colors cursor-pointer disabled:opacity-50"
                        >
                            <RefreshCw size={14} className={loading ? 'animate-spin text-[#5B3DF5]' : ''} />
                            <span>Làm mới</span>
                        </button>
                        <Link
                            href="/user/new"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#5B3DF5] hover:bg-[#4C30DC] text-white text-[13px] font-semibold transition-colors"
                        >
                            <span>Gửi yêu cầu mới</span>
                        </Link>
                    </>
                }
            />

            <div className="px-6 sm:px-10 lg:px-14 pt-8 space-y-6">

            {/* KPI STRIP */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3 sm:gap-4">
                {tabs.map((t) => {
                    const Icon = t.icon;
                    const active = activeTab === t.key;
                    return (
                        <button
                            key={t.key}
                            type="button"
                            onClick={() => setTab(t.key)}
                            className={`p-4 rounded-2xl border text-left transition-all duration-200 cursor-pointer ${
                                active
                                    ? 'bg-white border-[#5B3DF5] ring-2 ring-[#5B3DF5]/15 shadow-sm'
                                    : 'bg-white border-[#EAECEF] hover:border-slate-300 hover:shadow-sm'
                            }`}
                        >
                            <div className="flex items-center justify-between gap-2 mb-2">
                                <span className="text-xs font-semibold text-[#5C606C]">{t.label}</span>
                                <span className={`p-1.5 rounded-lg ${active ? t.activeColor : 'bg-slate-100 text-[#5C606C]'}`}>
                                    <Icon size={14} />
                                </span>
                            </div>
                            <p className="text-2xl font-bold text-[#0F1115] font-mono tabular-nums">
                                {loading ? '—' : t.count}
                            </p>
                        </button>
                    );
                })}
            </div>

            {error && (
                <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <AlertCircle size={18} className="shrink-0" />
                        <span>{error}</span>
                    </div>
                    <button
                        type="button"
                        onClick={loadAll}
                        className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                    >
                        Thử lại
                    </button>
                </div>
            )}

            {/* TAB BAR + SEARCH */}
            <div className="bg-white rounded-2xl border border-[#EAECEF] shadow-sm overflow-hidden">
                <div className="p-4 sm:p-5 border-b border-[#F0F1F3] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1 lg:pb-0" role="tablist">
                        {tabs.map((t) => {
                            const Icon = t.icon;
                            const active = activeTab === t.key;
                            return (
                                <button
                                    key={t.key}
                                    type="button"
                                    role="tab"
                                    aria-selected={active}
                                    onClick={() => setTab(t.key)}
                                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold whitespace-nowrap transition-colors cursor-pointer ${
                                        active
                                            ? t.activeColor
                                            : 'bg-slate-100 text-slate-700 hover:bg-slate-200/80'
                                    }`}
                                >
                                    <Icon size={14} />
                                    <span>{t.label}</span>
                                    <span
                                        className={`px-1.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums ${
                                            active ? 'bg-white/20 text-white' : 'bg-white text-[#5C606C]'
                                        }`}
                                    >
                                        {t.count}
                                    </span>
                                </button>
                            );
                        })}
                    </div>

                    <div className="relative w-full lg:w-72">
                        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                            type="search"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            aria-label="Tìm kiếm trong mục hiện tại"
                            placeholder="Tìm theo mã, sản phẩm, nội dung..."
                            className="w-full pl-9 pr-3 py-2 bg-[#FCFCFD] border border-[#EAECEF] rounded-xl text-sm text-[#0F1115] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/15 focus:border-[#5B3DF5]"
                        />
                    </div>
                </div>

                {/* CONTENT BODY */}
                <div className="p-4 sm:p-6">
                    {loading ? (
                        <div className="space-y-3">
                            {[1, 2, 3].map((i) => (
                                <div key={i} className="h-24 rounded-2xl bg-slate-100 animate-pulse" />
                            ))}
                        </div>
                    ) : activeTab === 'orders' ? (
                        filteredOrders.length === 0 ? (
                            <EmptyState
                                icon={Package}
                                title="Chưa có đơn hàng nào"
                                desc="Các đơn hàng bạn đã đặt sẽ xuất hiện tại đây kèm nút yêu cầu hoàn tiền, bảo hành và khiếu nại."
                                actionHref="/user"
                                actionLabel="Quay về trang chủ"
                            />
                        ) : (
                            <div className="space-y-4">
                                {filteredOrders.map((o) => {
                                    const isOpen = expandedOrderId === o.id || filteredOrders.length <= 2;
                                    const firstSerial = o.items?.find((it) => it.serialNumber)?.serialNumber || '';
                                    return (
                                        <article
                                            key={o.id}
                                            className="rounded-2xl border border-[#EAECEF] bg-white overflow-hidden hover:border-[#DDD6FE] transition-colors"
                                        >
                                            <div className="p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 bg-[#FCFCFD]">
                                                <div className="space-y-1.5 min-w-0">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="font-mono text-sm font-bold text-[#0F1115]">{o.orderCode}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => copyCode(o.orderCode)}
                                                            aria-label={`Sao chép mã đơn ${o.orderCode}`}
                                                            className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                                                        >
                                                            {copiedCode === o.orderCode ? (
                                                                <Check size={14} className="text-emerald-600" />
                                                            ) : (
                                                                <Copy size={14} />
                                                            )}
                                                        </button>
                                                        <StatusBadge
                                                            status={o.status}
                                                            label={ORDER_STATUS_LABEL[o.status] || o.status}
                                                        />
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5C606C]">
                                                        <span className="inline-flex items-center gap-1">
                                                            <Calendar size={12} /> Ngày đặt: {formatDateVi(o.orderedAt)}
                                                        </span>
                                                        {o.deliveredAt && (
                                                            <span>Đã giao: {formatDateVi(o.deliveredAt)}</span>
                                                        )}
                                                        {o.trackingCode && (
                                                            <span className="font-mono text-slate-700">
                                                                Vận đơn: <strong>{o.trackingCode}</strong>
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>

                                                <div className="flex items-center justify-between md:justify-end gap-4 shrink-0">
                                                    <div className="text-left md:text-right">
                                                        <p className="text-[11px] text-slate-500">Tổng thanh toán</p>
                                                        <p className="font-mono text-base font-bold text-[#0F1115] tabular-nums">
                                                            {formatVnd(o.totalAmount)}
                                                        </p>
                                                    </div>
                                                    <button
                                                        type="button"
                                                        onClick={() => setExpandedOrderId(expandedOrderId === o.id ? null : o.id)}
                                                        className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-white border border-[#EAECEF] text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                                                    >
                                                        <span>{isOpen ? 'Thu gọn' : 'Chi tiết'}</span>
                                                        {isOpen ? <ChevronUp size={14} /> : <ChevronDown size={14} />}
                                                    </button>
                                                </div>
                                            </div>

                                            {isOpen && (
                                                <div className="p-4 sm:p-5 space-y-4 border-t border-[#F0F1F3]">
                                                    {o.items && o.items.length > 0 ? (
                                                        <div className="overflow-x-auto">
                                                            <table className="w-full text-left text-xs sm:text-sm min-w-[540px]">
                                                                <thead>
                                                                    <tr className="border-b border-[#F0F1F3] text-slate-500 text-xs">
                                                                        <th className="py-2 pr-3 font-semibold">Sản phẩm</th>
                                                                        <th className="py-2 pr-3 font-semibold">Serial</th>
                                                                        <th className="py-2 pr-3 font-semibold text-center">SL</th>
                                                                        <th className="py-2 pr-3 font-semibold text-center">BH</th>
                                                                        <th className="py-2 font-semibold text-right">Đơn giá</th>
                                                                    </tr>
                                                                </thead>
                                                                <tbody className="divide-y divide-[#F0F1F3]">
                                                                    {o.items.map((it) => (
                                                                        <tr key={it.id}>
                                                                            <td className="py-2.5 pr-3">
                                                                                <p className="font-semibold text-[#0F1115]">{it.productName}</p>
                                                                                {it.sku && (
                                                                                    <p className="text-[11px] font-mono text-slate-500">SKU: {it.sku}</p>
                                                                                )}
                                                                            </td>
                                                                            <td className="py-2.5 pr-3 font-mono text-xs text-slate-700">
                                                                                {it.serialNumber || '—'}
                                                                            </td>
                                                                            <td className="py-2.5 pr-3 text-center tabular-nums">{it.quantity}</td>
                                                                            <td className="py-2.5 pr-3 text-center text-xs text-[#5C606C]">
                                                                                {it.warrantyMonths ? `${it.warrantyMonths} tháng` : '—'}
                                                                            </td>
                                                                            <td className="py-2.5 text-right font-mono font-semibold text-[#0F1115] tabular-nums">
                                                                                {formatVnd(it.unitPrice)}
                                                                            </td>
                                                                        </tr>
                                                                    ))}
                                                                </tbody>
                                                            </table>
                                                        </div>
                                                    ) : (
                                                        <p className="text-xs text-slate-500">Không có chi tiết dòng sản phẩm cho đơn hàng này.</p>
                                                    )}

                                                    <div className="pt-3 border-t border-[#F0F1F3] flex flex-wrap items-center gap-2">
                                                        <Link
                                                            href={`/user/refund?orderCode=${encodeURIComponent(o.orderCode)}&amount=${encodeURIComponent(String(o.totalAmount || 0))}`}
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-semibold transition-colors cursor-pointer"
                                                        >
                                                            <RotateCcw size={13} />
                                                            <span>Yêu cầu hoàn tiền</span>
                                                        </Link>
                                                        <Link
                                                            href={`/user/warranty?orderCode=${encodeURIComponent(o.orderCode)}${firstSerial ? `&serial=${encodeURIComponent(firstSerial)}` : ''}`}
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F3FF] hover:bg-blue-100 text-blue-800 border border-[#DDD6FE] text-xs font-semibold transition-colors cursor-pointer"
                                                        >
                                                            <Shield size={13} />
                                                            <span>Đăng ký bảo hành</span>
                                                        </Link>
                                                        <Link
                                                            href={`/user/complaint?relatedCode=${encodeURIComponent(o.orderCode)}`}
                                                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 hover:bg-rose-100 text-rose-800 border border-rose-200 text-xs font-semibold transition-colors cursor-pointer"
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
                                title="Chưa có yêu cầu hoàn tiền nào"
                                desc="Chọn một đơn hàng đã mua để gửi yêu cầu đổi trả hoặc hoàn tiền."
                                actionHref="/user/refund"
                                actionLabel="Tạo yêu cầu hoàn tiền"
                            />
                        ) : (
                            <div className="space-y-4">
                                {filteredRefunds.map((r) => (
                                    <article key={r.id} className="p-4 sm:p-5 rounded-2xl border border-[#EAECEF] bg-white space-y-3">
                                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                                            <div className="space-y-1.5">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-mono text-sm font-bold text-[#0F1115]">{r.refundCode}</span>
                                                    <StatusBadge
                                                        status={r.status}
                                                        label={REFUND_STATUS_LABEL[r.status] || r.status}
                                                    />
                                                </div>
                                                <p className="text-xs text-[#5C606C]">
                                                    Đơn hàng: <strong className="font-mono text-slate-800">{r.orderCode || 'Chưa gắn'}</strong>
                                                    {' • '}Ngày tạo: {formatDateVi(r.createdAt, true)}
                                                </p>
                                            </div>
                                            <div className="text-left sm:text-right shrink-0">
                                                <p className="text-[11px] text-slate-500">Số tiền hoàn</p>
                                                <p className="font-mono text-base font-bold text-emerald-700 tabular-nums">
                                                    {formatVnd(r.amount)}
                                                </p>
                                            </div>
                                        </div>

                                        {r.reason && (
                                            <p className="text-xs sm:text-sm text-slate-700 bg-[#FCFCFD] rounded-xl p-3 border border-[#F0F1F3]">
                                                {r.reason}
                                            </p>
                                        )}

                                        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                            <div className="flex flex-wrap items-center gap-3 text-xs text-[#5C606C]">
                                                {r.staffName && <span>Phụ trách: <strong>{r.staffName}</strong></span>}
                                                {r.evidenceUrl && (
                                                    <a
                                                        href={r.evidenceUrl}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        className="inline-flex items-center gap-1 text-[#5B3DF5] hover:underline font-medium"
                                                    >
                                                        <ExternalLink size={12} /> Xem bằng chứng
                                                    </a>
                                                )}
                                            </div>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {r.status === 'PENDING_INFO' && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setSupplementTarget({ code: r.refundCode, kind: 'order' });
                                                                setSupplementValue(r.orderCode || '');
                                                            }}
                                                            className="px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                                                        >
                                                            Bổ sung mã đơn
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setSupplementTarget({ code: r.refundCode, kind: 'evidence' });
                                                                setSupplementValue('');
                                                            }}
                                                            className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-semibold hover:bg-emerald-100 cursor-pointer"
                                                        >
                                                            Gửi ảnh bằng chứng
                                                        </button>
                                                    </>
                                                )}
                                                {r.ticketCode && (
                                                    <Link
                                                        href={`/user/tickets?q=${encodeURIComponent(r.ticketCode)}`}
                                                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#5B3DF5] hover:underline"
                                                    >
                                                        <span>Vé {r.ticketCode}</span>
                                                        <ArrowRight size={12} />
                                                    </Link>
                                                )}
                                            </div>
                                        </div>

                                        {supplementTarget?.code === r.refundCode && (
                                            <form
                                                onSubmit={handleSupplementSubmit}
                                                className="mt-2 p-3.5 rounded-xl bg-amber-50/70 border border-amber-200 space-y-2.5"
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
                                                        placeholder="Nhập mã đơn hàng (vd: DH-1026)..."
                                                        className="w-full px-3 py-2 bg-white border border-amber-300 rounded-lg text-xs sm:text-sm focus:outline-none focus:ring-2 focus:ring-amber-500/20"
                                                    />
                                                )}
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => setSupplementTarget(null)}
                                                        className="px-3 py-2 rounded-lg bg-white border border-[#EAECEF] text-[#5C606C] text-xs font-semibold cursor-pointer"
                                                    >
                                                        Hủy
                                                    </button>
                                                    <button
                                                        type="submit"
                                                        disabled={supplementSubmitting || !supplementValue.trim()}
                                                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                                                    >
                                                        <Send size={13} />
                                                        <span>{supplementSubmitting ? 'Đang gửi...' : 'Gửi bổ sung'}</span>
                                                    </button>
                                                </div>
                                            </form>
                                        )}
                                    </article>
                                ))}
                            </div>
                        )
                    ) : activeTab === 'warranties' ? (
                        <div className="space-y-8">
                            <section className="space-y-3">
                                <div className="flex items-center justify-between">
                                    <h2 className="text-sm font-bold text-[#0F1115] flex items-center gap-2">
                                        <Shield size={16} className="text-[#5B3DF5]" />
                                        <span>Thiết bị được bảo hành ({filteredWarranties.length})</span>
                                    </h2>
                                    <Link
                                        href="/user/warranty"
                                        className="text-xs font-semibold text-[#5B3DF5] hover:underline inline-flex items-center gap-1"
                                    >
                                        <span>Đăng ký bảo hành</span>
                                        <ArrowRight size={12} />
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
                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                                        {filteredWarranties.map((w) => {
                                            const daysLeft = getDaysRemaining(w.endDate);
                                            return (
                                                <article
                                                    key={w.id}
                                                    className="p-4 rounded-2xl border border-[#EAECEF] bg-white flex flex-col justify-between gap-3 hover:border-[#DDD6FE] transition-colors"
                                                >
                                                    <div className="space-y-1.5">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <span className="font-mono text-xs font-bold text-[#4C30DC] bg-[#F4F3FF] px-2 py-0.5 rounded-md border border-blue-100">
                                                                {w.serialNumber}
                                                            </span>
                                                            <StatusBadge
                                                                status={w.status}
                                                                label={WARRANTY_STATUS_LABEL[w.status] || w.status}
                                                            />
                                                        </div>
                                                        <p className="text-sm font-bold text-[#0F1115]">{w.productName}</p>
                                                        <p className="text-xs text-[#5C606C]">
                                                            Hiệu lực: {formatDateVi(w.startDate)} – {formatDateVi(w.endDate)}
                                                            {daysLeft !== null && (
                                                                <span className={daysLeft >= 0 ? ' text-emerald-700 font-semibold' : ' text-rose-700 font-semibold'}>
                                                                    {daysLeft >= 0 ? ` (còn ${daysLeft} ngày)` : ` (đã hết hạn)`}
                                                                </span>
                                                            )}
                                                        </p>
                                                    </div>
                                                    <Link
                                                        href={`/user/warranty?serial=${encodeURIComponent(w.serialNumber)}`}
                                                        className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F3FF] hover:bg-blue-100 text-blue-800 border border-[#DDD6FE] text-xs font-semibold transition-colors cursor-pointer"
                                                    >
                                                        <Wrench size={13} />
                                                        <span>Yêu cầu bảo hành thiết bị này</span>
                                                    </Link>
                                                </article>
                                            );
                                        })}
                                    </div>
                                )}
                            </section>

                            <section className="space-y-3 pt-4 border-t border-[#F0F1F3]">
                                <h2 className="text-sm font-bold text-[#0F1115] flex items-center gap-2">
                                    <Wrench size={16} className="text-[#5B3DF5]" />
                                    <span>Lịch sử hồ sơ sửa chữa / bảo hành ({filteredCases.length})</span>
                                </h2>
                                {filteredCases.length === 0 ? (
                                    <p className="text-xs text-slate-500 p-4 rounded-xl bg-[#FCFCFD] border border-dashed border-[#EAECEF]">
                                        Bạn chưa có hồ sơ yêu cầu bảo hành nào.
                                    </p>
                                ) : (
                                    <div className="space-y-3">
                                        {filteredCases.map((wc) => (
                                            <article key={wc.id} className="p-4 sm:p-5 rounded-2xl border border-[#EAECEF] bg-white space-y-2.5">
                                                <div className="flex flex-wrap items-center justify-between gap-2">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <span className="font-mono text-sm font-bold text-[#0F1115]">{wc.caseCode}</span>
                                                        <StatusBadge
                                                            status={wc.status}
                                                            label={WARRANTY_STATUS_LABEL[wc.status] || wc.status}
                                                        />
                                                    </div>
                                                    <span className="text-xs text-slate-500">{formatDateVi(wc.createdAt, true)}</span>
                                                </div>
                                                <p className="text-xs sm:text-sm font-semibold text-slate-800">
                                                    {wc.productName || 'Thiết bị bảo hành'}{' '}
                                                    {wc.serialNumber && (
                                                        <span className="font-mono text-xs text-slate-500">({wc.serialNumber})</span>
                                                    )}
                                                </p>
                                                {wc.issueDescription && (
                                                    <p className="text-xs text-[#5C606C] bg-[#FCFCFD] rounded-xl p-3 border border-[#F0F1F3]">
                                                        {wc.issueDescription}
                                                    </p>
                                                )}
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C606C] pt-1">
                                                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                                        {wc.serviceCenter && <span>Trung tâm: <strong>{wc.serviceCenter}</strong></span>}
                                                        {wc.staffName && <span>Kỹ thuật viên: <strong>{wc.staffName}</strong></span>}
                                                        <span className="font-mono">
                                                            Phí dự kiến: <strong>{wc.repairFee ? formatVnd(wc.repairFee) : 'Miễn phí'}</strong>
                                                        </span>
                                                    </div>
                                                    {wc.ticketCode && (
                                                        <Link
                                                            href={`/user/tickets?q=${encodeURIComponent(wc.ticketCode)}`}
                                                            className="inline-flex items-center gap-1 font-semibold text-[#5B3DF5] hover:underline"
                                                        >
                                                            <span>Vé {wc.ticketCode}</span>
                                                            <ArrowRight size={12} />
                                                        </Link>
                                                    )}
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
                                title="Chưa có khiếu nại nào"
                                desc="Nếu gặp sự cố về giao hàng, sản phẩm hoặc dịch vụ, bạn có thể gửi phản ánh để được xử lý ưu tiên."
                                actionHref="/user/complaint"
                                actionLabel="Gửi khiếu nại"
                            />
                        ) : (
                            <div className="space-y-4">
                                {filteredComplaints.map((c) => (
                                    <article key={c.id} className="p-4 sm:p-5 rounded-2xl border border-[#EAECEF] bg-white space-y-3">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-sm font-bold text-[#0F1115]">{c.complaintCode}</span>
                                                <StatusBadge
                                                    status={c.status}
                                                    label={COMPLAINT_STATUS_LABEL[c.status] || c.status}
                                                />
                                                <StatusBadge
                                                    status={c.severity}
                                                    label={SEVERITY_LABEL[c.severity] || c.severity}
                                                />
                                            </div>
                                            <span className="text-xs font-medium text-[#5C606C]">
                                                {COMPLAINT_TYPE_LABEL[c.type] || c.type}
                                            </span>
                                        </div>
                                        {c.description && (
                                            <p className="text-xs sm:text-sm text-slate-700 bg-[#FCFCFD] rounded-xl p-3 border border-[#F0F1F3]">
                                                {c.description}
                                            </p>
                                        )}
                                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5C606C]">
                                            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                                                {c.departmentName && (
                                                    <span className="inline-flex items-center gap-1">
                                                        <Building2 size={12} /> {c.departmentName}
                                                    </span>
                                                )}
                                                {c.staffName && <span>Phụ trách: <strong>{c.staffName}</strong></span>}
                                                {c.dueAt && <span>Hạn xử lý: <strong className="font-mono">{formatDateVi(c.dueAt, true)}</strong></span>}
                                            </div>
                                            {c.ticketCode && (
                                                <Link
                                                    href={`/user/tickets?q=${encodeURIComponent(c.ticketCode)}`}
                                                    className="inline-flex items-center gap-1 font-semibold text-[#5B3DF5] hover:underline"
                                                >
                                                    <span>Vé {c.ticketCode}</span>
                                                    <ArrowRight size={12} />
                                                </Link>
                                            )}
                                        </div>
                                    </article>
                                ))}
                            </div>
                        )
                    ) : filteredTickets.length === 0 ? (
                        <EmptyState
                            icon={Ticket}
                            title="Chưa có vé hỗ trợ nào"
                            desc="Mọi yêu cầu tư vấn, hoàn tiền, bảo hành và khiếu nại đều được tạo thành vé hỗ trợ để dễ theo dõi."
                            actionHref="/user/new"
                            actionLabel="Tạo vé hỗ trợ mới"
                        />
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-left text-xs sm:text-sm min-w-[640px]">
                                <thead>
                                    <tr className="border-b border-[#EAECEF] text-xs text-slate-500">
                                        <th className="py-2.5 pr-3 font-semibold">Mã vé</th>
                                        <th className="py-2.5 pr-3 font-semibold">Chủ đề</th>
                                        <th className="py-2.5 pr-3 font-semibold">Trạng thái</th>
                                        <th className="py-2.5 pr-3 font-semibold">Ngày tạo</th>
                                        <th className="py-2.5 text-right font-semibold">Thao tác</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-[#F0F1F3]">
                                    {filteredTickets.map((t) => (
                                        <tr key={t.id} className="hover:bg-[#FCFCFD] transition-colors">
                                            <td className="py-3 pr-3 font-mono font-bold text-[#0F1115] whitespace-nowrap">
                                                {t.ticketCode}
                                            </td>
                                            <td className="py-3 pr-3 text-slate-700 max-w-xs truncate">{t.subject}</td>
                                            <td className="py-3 pr-3">
                                                <StatusBadge
                                                    status={t.status}
                                                    label={TICKET_STATUS_LABEL[t.status] || t.status}
                                                />
                                            </td>
                                            <td className="py-3 pr-3 text-xs text-slate-500 whitespace-nowrap">
                                                {formatDateVi(t.createdAt, true)}
                                            </td>
                                            <td className="py-3 text-right whitespace-nowrap">
                                                <Link
                                                    href={`/user/tickets?q=${encodeURIComponent(t.ticketCode)}`}
                                                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#5B3DF5] hover:underline"
                                                >
                                                    <span>Xem trao đổi</span>
                                                    <ArrowRight size={12} />
                                                </Link>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                </div>
            </div>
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
}: {
    icon: typeof Package;
    title: string;
    desc: string;
    actionHref: string;
    actionLabel: string;
}) {
    return (
        <div className="py-12 px-4 text-center space-y-3 rounded-2xl bg-[#FCFCFD] border border-dashed border-slate-300">
            <div className="w-12 h-12 rounded-2xl bg-white border border-[#EAECEF] text-slate-500 flex items-center justify-center mx-auto">
                <Icon size={22} />
            </div>
            <h3 className="text-sm font-bold text-[#0F1115]">{title}</h3>
            <p className="text-xs text-[#5C606C] max-w-sm mx-auto">{desc}</p>
            <div className="pt-1">
                <Link
                    href={actionHref}
                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#5B3DF5] hover:bg-[#4C30DC] text-white text-xs font-semibold transition-colors cursor-pointer"
                >
                    <span>{actionLabel}</span>
                    <ArrowRight size={13} />
                </Link>
            </div>
        </div>
    );
}

export default function UserOrdersPage() {
    return (
        <Suspense
            fallback={
                <div className="space-y-4 py-8">
                    <div className="h-10 w-64 bg-slate-200 rounded-xl animate-pulse" />
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
                        {[1, 2, 3, 4, 5].map((i) => (
                            <div key={i} className="h-24 bg-slate-200 rounded-2xl animate-pulse" />
                        ))}
                    </div>
                </div>
            }
        >
            <UserOrdersHubContent />
        </Suspense>
    );
}
