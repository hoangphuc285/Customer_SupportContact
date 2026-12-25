'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import {
    Package,
    Shield,
    Ticket,
    Search,
    CheckCircle2,
    LogIn,
    AlertCircle,
    ChevronDown,
    ChevronUp,
    Calendar,
    Hash,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import StatusBadge from './StatusBadge';
import {
    PortalOrder,
    PortalWarranty,
    PortalWarrantyCase,
    PortalTicket,
    PortalRefund,
    ORDER_STATUS_LABEL,
    WARRANTY_STATUS_LABEL,
    TICKET_STATUS_LABEL,
    formatDateVi,
    formatVnd,
    getDaysRemaining,
} from './types';

export type OrderPickerMode = 'refund' | 'warranty' | 'complaint' | 'ticket';

interface OrderPickerProps {
    mode: OrderPickerMode;
    selectedCode?: string;
    onSelectOrder?: (order: PortalOrder) => void;
    onSelectWarranty?: (warranty: PortalWarranty, matchedOrder?: PortalOrder) => void;
    onSelectTicket?: (ticket: PortalTicket) => void;
    compact?: boolean;
}

const ACCENT: Record<OrderPickerMode, { ring: string; bg: string; badge: string; text: string }> = {
    refund: {
        ring: 'border-[#2563EB] ring-1 ring-[#2563EB]/20',
        bg: 'bg-[#EEF4FE]',
        badge: 'bg-[#2563EB] text-white',
        text: 'text-[#2563EB]',
    },
    warranty: {
        ring: 'border-[#2563EB] ring-1 ring-[#2563EB]/20',
        bg: 'bg-[#EEF4FE]',
        badge: 'bg-[#2563EB] text-white',
        text: 'text-[#2563EB]',
    },
    complaint: {
        ring: 'border-[#2563EB] ring-1 ring-[#2563EB]/20',
        bg: 'bg-[#EEF4FE]',
        badge: 'bg-[#2563EB] text-white',
        text: 'text-[#2563EB]',
    },
    ticket: {
        ring: 'border-[#2563EB] ring-1 ring-[#2563EB]/20',
        bg: 'bg-[#EEF4FE]',
        badge: 'bg-[#2563EB] text-white',
        text: 'text-[#2563EB]',
    },
};

export default function OrderPicker({
    mode,
    selectedCode = '',
    onSelectOrder,
    onSelectWarranty,
    onSelectTicket,
    compact = false,
}: OrderPickerProps) {
    const [orders, setOrders] = useState<PortalOrder[]>([]);
    const [warranties, setWarranties] = useState<PortalWarranty[]>([]);
    const [warrantyCases, setWarrantyCases] = useState<PortalWarrantyCase[]>([]);
    const [tickets, setTickets] = useState<PortalTicket[]>([]);
    const [refunds, setRefunds] = useState<PortalRefund[]>([]);
    const [returnWindowDays, setReturnWindowDays] = useState<number>(7);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [search, setSearch] = useState('');
    const [complaintSource, setComplaintSource] = useState<'orders' | 'tickets'>('orders');
    const [expanded, setExpanded] = useState(true);

    const accent = ACCENT[mode];

    useEffect(() => {
        let cancelled = false;
        const load = async () => {
            const token = getAuthToken();
            if (!token) {
                if (!cancelled) {
                    setNeedsLogin(true);
                    setLoading(false);
                }
                return;
            }
            setLoading(true);
            setError(null);
            setNeedsLogin(false);
            try {
                const headers = getAuthHeaders();
                const reqs: Promise<Response>[] = [fetch(`${API_BASE}/api/portal/orders`, { headers })];
                if (mode === 'refund') {
                    reqs.push(fetch(`${API_BASE}/api/portal/refunds`, { headers }));
                    reqs.push(fetch(`${API_BASE}/api/portal/policies`, { headers }));
                }
                if (mode === 'warranty') {
                    reqs.push(fetch(`${API_BASE}/api/portal/warranties`, { headers }));
                    reqs.push(fetch(`${API_BASE}/api/portal/refunds`, { headers }));
                    reqs.push(fetch(`${API_BASE}/api/portal/warranties/claims`, { headers }));
                }
                if (mode === 'complaint') {
                    reqs.push(fetch(`${API_BASE}/api/portal/tickets`, { headers }));
                }
                const responses = await Promise.all(reqs);
                if (responses.some((r) => r.status === 401)) {
                    if (!cancelled) {
                        setNeedsLogin(true);
                        setLoading(false);
                    }
                    return;
                }
                if (!responses[0].ok) {
                    throw new Error('Không thể tải danh sách đơn hàng của bạn.');
                }
                const oData = await responses[0].json();
                if (!cancelled) setOrders(Array.isArray(oData) ? oData : []);

                if (mode === 'refund') {
                    if (responses[1]?.ok) {
                        const rData = await responses[1].json();
                        if (!cancelled) setRefunds(Array.isArray(rData) ? rData : []);
                    }
                    if (responses[2]?.ok) {
                        const pData = await responses[2].json();
                        if (!cancelled && pData?.returnWindowDays) {
                            setReturnWindowDays(Number(pData.returnWindowDays) || 7);
                        }
                    }
                }
                if (mode === 'warranty') {
                    if (responses[1]?.ok) {
                        const wData = await responses[1].json();
                        if (!cancelled) setWarranties(Array.isArray(wData) ? wData : []);
                    }
                    if (responses[2]?.ok) {
                        const rData = await responses[2].json();
                        if (!cancelled) setRefunds(Array.isArray(rData) ? rData : []);
                    }
                    if (responses[3]?.ok) {
                        const wcData = await responses[3].json();
                        if (!cancelled) setWarrantyCases(Array.isArray(wcData) ? wcData : []);
                    }
                }
                if (mode === 'complaint' && responses[1]?.ok) {
                    const tData = await responses[1].json();
                    if (!cancelled) setTickets(Array.isArray(tData) ? tData : []);
                }
            } catch (err: any) {
                if (!cancelled) setError(err?.message || 'Lỗi tải dữ liệu đơn hàng.');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        load();
        return () => {
            cancelled = true;
        };
    }, [mode]);

    const q = search.trim().toLowerCase();

    const blockingRefundByOrderCode = new Map<string, PortalRefund>();
    const activeWarrantyCaseBySerial = new Map<string, PortalWarrantyCase>();
    if (mode === 'refund' || mode === 'warranty') {
        for (const r of refunds) {
            const st = (r.status || '').toUpperCase();
            if (
                ['PENDING_INFO', 'PENDING_APPROVAL', 'RETURN_APPROVED', 'ITEM_SHIPPED', 'ITEM_RECEIVED', 'APPROVED', 'PAID'].includes(st) &&
                r.orderCode
            ) {
                const key = r.orderCode.trim().toUpperCase();
                if (!blockingRefundByOrderCode.has(key)) {
                    blockingRefundByOrderCode.set(key, r);
                }
            }
        }
    }
    if (mode === 'warranty') {
        for (const wc of warrantyCases) {
            const st = (wc.status || '').toUpperCase();
            if (['CREATED', 'RECEIVED', 'REPAIRING'].includes(st) && wc.serialNumber) {
                const key = wc.serialNumber.trim().toUpperCase();
                if (!activeWarrantyCaseBySerial.has(key)) {
                    activeWarrantyCaseBySerial.set(key, wc);
                }
            }
        }
    }

    const getRefundIneligibleReason = (o: PortalOrder): string | null => {
        if (mode !== 'refund') return null;
        const st = (o.status || '').toUpperCase();
        const existing = blockingRefundByOrderCode.get((o.orderCode || '').trim().toUpperCase());
        if (st === 'REFUNDED' || existing?.status === 'PAID') {
            return existing?.refundCode
                ? `Đã hoàn tiền (${existing.refundCode}) — không thể gửi lại`
                : 'Đã hoàn tiền — không thể gửi lại';
        }
        if (existing) {
            const label =
                existing.status === 'APPROVED'
                    ? 'Đã duyệt hoàn tiền'
                    : existing.status === 'RETURN_APPROVED'
                    ? 'Đã duyệt trả hàng (chờ gửi hàng)'
                    : existing.status === 'ITEM_SHIPPED'
                    ? 'Đang vận chuyển hàng hoàn'
                    : existing.status === 'ITEM_RECEIVED'
                    ? 'Kho đã nhận hàng hoàn'
                    : existing.status === 'PENDING_INFO'
                    ? 'Đang chờ bổ sung thông tin'
                    : 'Đang chờ duyệt hoàn tiền';
            return `${label} (${existing.refundCode})`;
        }
        if (st === 'CANCELLED') {
            return 'Đơn đã hủy — không thể hoàn tiền';
        }
        if (st !== 'DELIVERED') {
            return 'Chỉ áp dụng cho đơn đã giao thành công';
        }
        if (o.deliveredAt) {
            const deliveredMs = new Date(o.deliveredAt).getTime();
            if (!Number.isNaN(deliveredMs)) {
                const daysSince = Math.floor((Date.now() - deliveredMs) / (1000 * 60 * 60 * 24));
                if (daysSince > returnWindowDays) {
                    return `Đã quá hạn đổi trả ${returnWindowDays} ngày (đã giao ${daysSince} ngày trước)`;
                }
            }
        }
        return null;
    };

    const filteredOrders = orders
        .filter((o) => {
            if (!q) return true;
            return (
                o.orderCode?.toLowerCase().includes(q) ||
                o.items?.some(
                    (it) =>
                        it.productName?.toLowerCase().includes(q) ||
                        it.serialNumber?.toLowerCase().includes(q)
                )
            );
        })
        .sort((a, b) => {
            if (mode !== 'refund') return 0;
            const aBlocked = getRefundIneligibleReason(a) ? 1 : 0;
            const bBlocked = getRefundIneligibleReason(b) ? 1 : 0;
            return aBlocked - bBlocked;
        });

    const findOrderForSerial = (serial: string) =>
        orders.find((o) =>
            o.items?.some((it) => it.serialNumber && it.serialNumber.toUpperCase() === serial.toUpperCase())
        );

    const getWarrantyIneligibleReason = (w: PortalWarranty, matchedOrder?: PortalOrder): string | null => {
        const orderSt = (matchedOrder?.status || '').toUpperCase();
        const existingRefund = matchedOrder?.orderCode
            ? blockingRefundByOrderCode.get(matchedOrder.orderCode.trim().toUpperCase())
            : undefined;
        if (orderSt === 'REFUNDED' || existingRefund?.status === 'PAID' || existingRefund?.status === 'APPROVED') {
            return 'Đơn đã hoàn tiền — bảo hành đã hủy hiệu lực';
        }
        if (existingRefund) {
            return `Đang có yêu cầu hoàn tiền (${existingRefund.refundCode})`;
        }
        if (orderSt === 'CANCELLED') {
            return 'Đơn đã hủy — không đủ điều kiện bảo hành';
        }
        if (matchedOrder && orderSt !== 'DELIVERED') {
            return 'Đơn chưa giao thành công — chưa thể bảo hành';
        }
        if (w.status === 'VOID') {
            return 'Bảo hành mất hiệu lực (đơn đã trả/hoàn tiền)';
        }
        const daysLeft = getDaysRemaining(w.endDate);
        if (w.status === 'EXPIRED' || (daysLeft !== null && daysLeft < 0)) {
            return 'Thiết bị đã hết hạn bảo hành';
        }
        const activeClaim = w.serialNumber
            ? activeWarrantyCaseBySerial.get(w.serialNumber.trim().toUpperCase())
            : undefined;
        if (activeClaim) {
            return `Đang có phiếu bảo hành #${activeClaim.caseCode} chưa hoàn tất`;
        }
        return null;
    };

    const filteredWarranties = warranties
        .filter((w) => {
            if (!q) return true;
            return (
                w.serialNumber?.toLowerCase().includes(q) ||
                w.productName?.toLowerCase().includes(q)
            );
        })
        .sort((a, b) => {
            const aBlocked = getWarrantyIneligibleReason(a, findOrderForSerial(a.serialNumber)) ? 1 : 0;
            const bBlocked = getWarrantyIneligibleReason(b, findOrderForSerial(b.serialNumber)) ? 1 : 0;
            return aBlocked - bBlocked;
        });

    const filteredTickets = tickets.filter((t) => {
        if (!q) return true;
        return (
            t.ticketCode?.toLowerCase().includes(q) ||
            t.subject?.toLowerCase().includes(q)
        );
    });

    const headerTitle =
        mode === 'refund'
            ? 'Chọn đơn hàng của bạn để hoàn tiền'
            : mode === 'warranty'
            ? 'Chọn thiết bị / đơn hàng bảo hành của bạn'
            : mode === 'complaint'
            ? 'Chọn đơn hàng hoặc phiếu hỗ trợ liên quan'
            : 'Đính kèm đơn hàng của bạn (tùy chọn)';

    const headerDesc =
        mode === 'refund'
            ? 'Chọn nhanh một đơn hàng bên dưới để tự động điền mã đơn và số tiền dự kiến hoàn.'
            : mode === 'warranty'
            ? 'Chọn thiết bị đã mua để tự động điền số Serial và mã đơn hàng liên kết.'
            : mode === 'complaint'
            ? 'Giúp bộ phận phụ trách tra cứu đúng giao dịch hoặc phiếu hỗ trợ ngay lập tức.'
            : 'Chọn một đơn hàng để chuyên viên nắm rõ thông tin và hỗ trợ nhanh hơn.';

    return (
        <section className="rounded-xl border border-slate-200/80 bg-[#F4F7FB] overflow-hidden">
            <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="w-full px-4 py-3.5 sm:px-5 flex items-center justify-between gap-3 text-left hover:bg-[#EDF2FA] transition-colors cursor-pointer"
                aria-expanded={expanded}
            >
                <div className="flex items-start gap-3 min-w-0">
                    <div className="p-2 rounded-lg bg-[#E4EEFF] text-[#2563EB] shrink-0">
                        {mode === 'warranty' ? <Shield size={16} /> : <Package size={16} />}
                    </div>
                    <div className="min-w-0">
                        <p className="text-[13.5px] font-bold text-[#0B1B34] leading-snug">{headerTitle}</p>
                        <p className="text-[12px] text-[#64748B] mt-0.5">{headerDesc}</p>
                    </div>
                </div>
                <span className="p-1.5 rounded-lg text-[#6B707B] shrink-0" aria-hidden="true">
                    {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </span>
            </button>

            {expanded && (
                <div className="px-4 pb-4 sm:px-5 sm:pb-5 pt-1 space-y-3 border-t border-slate-200/70">
                    {needsLogin ? (
                        <div className="p-4 rounded-xl bg-white border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div className="flex items-start gap-2.5 text-xs text-slate-700">
                                <LogIn size={16} className="text-amber-600 shrink-0 mt-0.5" />
                                <div>
                                    <p className="font-bold text-slate-900">Đăng nhập để chọn từ danh sách đơn hàng của bạn</p>
                                    <p className="text-slate-600 mt-0.5">
                                        Bạn vẫn có thể nhập mã thủ công ở biểu mẫu bên dưới, hoặc đăng nhập để tự động điền thông tin.
                                    </p>
                                </div>
                            </div>
                            <Link
                                href="/login"
                                className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-xs font-semibold whitespace-nowrap transition-colors shrink-0 cursor-pointer"
                            >
                                <LogIn size={14} />
                                <span>Đăng nhập</span>
                            </Link>
                        </div>
                    ) : loading ? (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2">
                            {[1, 2].map((i) => (
                                <div key={i} className="h-24 rounded-xl bg-white border border-slate-200 animate-pulse p-3.5 space-y-2">
                                    <div className="h-3.5 w-24 bg-slate-200 rounded" />
                                    <div className="h-3 w-40 bg-slate-100 rounded" />
                                    <div className="h-3 w-20 bg-slate-100 rounded" />
                                </div>
                            ))}
                        </div>
                    ) : error ? (
                        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                            <AlertCircle size={15} className="shrink-0" />
                            <span>{error} Bạn có thể nhập mã thủ công bên dưới.</span>
                        </div>
                    ) : (
                        <>
                            {/* Mode switch for complaint (Orders vs Tickets) + search */}
                            <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2">
                                {mode === 'complaint' && (
                                    <div className="inline-flex p-1 rounded-xl bg-white border border-slate-200 shrink-0">
                                        <button
                                            type="button"
                                            onClick={() => setComplaintSource('orders')}
                                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                                complaintSource === 'orders'
                                                    ? 'bg-[#0B1C34] text-white'
                                                    : 'text-[#475569] hover:text-[#0B1B34]'
                                            }`}
                                        >
                                            <Package size={13} />
                                            <span>Đơn hàng ({orders.length})</span>
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setComplaintSource('tickets')}
                                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                                complaintSource === 'tickets'
                                                    ? 'bg-[#0B1C34] text-white'
                                                    : 'text-[#475569] hover:text-[#0B1B34]'
                                            }`}
                                        >
                                            <Ticket size={13} />
                                            <span>Phiếu hỗ trợ ({tickets.length})</span>
                                        </button>
                                    </div>
                                )}

                                {((mode === 'warranty' ? warranties.length : mode === 'complaint' && complaintSource === 'tickets' ? tickets.length : orders.length) > 2) && (
                                    <div className="relative flex-1">
                                        <Search size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                        <input
                                            type="search"
                                            value={search}
                                            onChange={(e) => setSearch(e.target.value)}
                                            aria-label="Tìm đơn hàng hoặc sản phẩm"
                                            placeholder={
                                                mode === 'warranty'
                                                    ? 'Lọc theo số Serial hoặc tên sản phẩm...'
                                                    : mode === 'complaint' && complaintSource === 'tickets'
                                                    ? 'Lọc theo mã phiếu hoặc tiêu đề...'
                                                    : 'Lọc theo mã đơn hoặc tên sản phẩm...'
                                            }
                                            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-xs text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB]"
                                        />
                                    </div>
                                )}
                            </div>

                            {/* Warranty devices list */}
                            {mode === 'warranty' ? (
                                filteredWarranties.length === 0 ? (
                                    <div className="p-5 rounded-xl bg-white border border-dashed border-slate-300 text-center text-xs text-slate-600">
                                        Chưa tìm thấy thiết bị bảo hành nào trong tài khoản. Bạn có thể nhập số Serial thủ công bên dưới hoặc{' '}
                                        <Link href="/user/orders" className="font-semibold text-blue-600 hover:underline">
                                            xem lịch sử đơn hàng
                                        </Link>
                                        .
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-72 overflow-y-auto pr-0.5">
                                        {filteredWarranties.map((w) => {
                                            const isSelected = selectedCode.trim().toUpperCase() === (w.serialNumber || '').toUpperCase();
                                            const daysLeft = getDaysRemaining(w.endDate);
                                            const matchedOrder = findOrderForSerial(w.serialNumber);
                                            const ineligibleReason = getWarrantyIneligibleReason(w, matchedOrder);
                                            const isDisabled = Boolean(ineligibleReason);
                                            return (
                                                <button
                                                    key={w.id}
                                                    type="button"
                                                    disabled={isDisabled}
                                                    title={ineligibleReason || undefined}
                                                    onClick={() => {
                                                        if (!isDisabled) onSelectWarranty?.(w, matchedOrder);
                                                    }}
                                                    className={`p-3.5 rounded-xl border text-left transition-all duration-200 flex flex-col justify-between gap-2 ${
                                                        isDisabled
                                                            ? 'bg-slate-50/90 border-slate-200/80 opacity-65 cursor-not-allowed'
                                                            : isSelected
                                                            ? `${accent.bg} ${accent.ring} cursor-pointer`
                                                            : 'bg-white border-slate-200 hover:border-blue-300 hover:shadow-sm cursor-pointer'
                                                    }`}
                                                >
                                                    <div className="space-y-1.5">
                                                        <div className="flex items-start justify-between gap-2">
                                                            <span className="font-mono text-xs font-bold text-slate-900 inline-flex items-center gap-1">
                                                                <Hash size={12} className="text-slate-400" />
                                                                {w.serialNumber}
                                                            </span>
                                                            <StatusBadge
                                                                status={w.status}
                                                                label={WARRANTY_STATUS_LABEL[w.status] || w.status}
                                                            />
                                                        </div>
                                                        <p className="text-xs font-semibold text-slate-800 line-clamp-2">
                                                            {w.productName}
                                                        </p>
                                                        {ineligibleReason && (
                                                            <p className="text-[11px] font-medium text-rose-600 line-clamp-1">
                                                                {ineligibleReason}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px] text-slate-600">
                                                        <span className="inline-flex items-center gap-1">
                                                            <Calendar size={11} />
                                                            Hạn: {formatDateVi(w.endDate)}
                                                            {daysLeft !== null && daysLeft >= 0 && !isDisabled ? ` (${daysLeft} ngày)` : ''}
                                                        </span>
                                                        {isSelected && !isDisabled && (
                                                            <span className={`inline-flex items-center gap-1 font-bold ${accent.text}`}>
                                                                <CheckCircle2 size={12} /> Đã chọn
                                                            </span>
                                                        )}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )
                            ) : mode === 'complaint' && complaintSource === 'tickets' ? (
                                filteredTickets.length === 0 ? (
                                    <div className="p-5 rounded-xl bg-white border border-dashed border-slate-300 text-center text-xs text-slate-600">
                                        Chưa có phiếu hỗ trợ nào. Bạn có thể chuyển sang mục Đơn hàng hoặc nhập mã thủ công.
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-64 overflow-y-auto pr-0.5">
                                        {filteredTickets.map((t) => {
                                            const isSelected = selectedCode.trim().toUpperCase() === (t.ticketCode || '').toUpperCase();
                                            return (
                                                <button
                                                    key={t.id}
                                                    type="button"
                                                    onClick={() => onSelectTicket?.(t)}
                                                    className={`p-3.5 rounded-xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2 ${
                                                        isSelected
                                                            ? `${accent.bg} ${accent.ring}`
                                                            : 'bg-white border-slate-200 hover:border-rose-300 hover:shadow-sm'
                                                    }`}
                                                >
                                                    <div className="flex items-start justify-between gap-2">
                                                        <span className="font-mono text-xs font-bold text-slate-900">{t.ticketCode}</span>
                                                        <StatusBadge
                                                            status={t.status}
                                                            label={TICKET_STATUS_LABEL[t.status] || t.status}
                                                        />
                                                    </div>
                                                    <p className="text-xs text-slate-700 line-clamp-2">{t.subject}</p>
                                                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                                                        <span>{formatDateVi(t.createdAt)}</span>
                                                        {isSelected && (
                                                            <span className={`inline-flex items-center gap-1 font-bold ${accent.text}`}>
                                                                <CheckCircle2 size={12} /> Đã chọn
                                                            </span>
                                                        )}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                )
                            ) : filteredOrders.length === 0 ? (
                                <div className="p-5 rounded-xl bg-white border border-dashed border-slate-300 text-center text-xs text-slate-600">
                                    Bạn chưa có đơn hàng nào khớp tìm kiếm. Bạn vẫn có thể nhập mã đơn hàng thủ công bên dưới.
                                </div>
                            ) : (
                                <div className={`grid grid-cols-1 ${compact ? 'sm:grid-cols-2' : 'sm:grid-cols-2'} gap-2.5 max-h-72 overflow-y-auto pr-0.5`}>
                                    {filteredOrders.map((o) => {
                                        const isSelected = selectedCode.trim().toUpperCase() === (o.orderCode || '').toUpperCase();
                                        const firstProduct = o.items?.[0]?.productName || 'Sản phẩm trong đơn';
                                        const extraCount = (o.items?.length || 0) - 1;
                                        const ineligibleReason = getRefundIneligibleReason(o);
                                        const isDisabled = Boolean(ineligibleReason);
                                        return (
                                            <button
                                                key={o.id}
                                                type="button"
                                                disabled={isDisabled}
                                                onClick={() => {
                                                    if (!isDisabled) onSelectOrder?.(o);
                                                }}
                                                title={ineligibleReason || undefined}
                                                className={`p-3.5 rounded-xl border text-left transition-all duration-200 flex flex-col justify-between gap-2 ${
                                                    isDisabled
                                                        ? 'bg-slate-50/90 border-slate-200/80 opacity-65 cursor-not-allowed'
                                                        : isSelected
                                                        ? `${accent.bg} ${accent.ring} cursor-pointer`
                                                        : 'bg-white border-slate-200 hover:border-blue-300 hover:shadow-sm cursor-pointer'
                                                }`}
                                            >
                                                <div className="space-y-1.5">
                                                    <div className="flex items-start justify-between gap-2">
                                                        <span className="font-mono text-xs font-bold text-slate-900">{o.orderCode}</span>
                                                        <StatusBadge
                                                            status={o.status}
                                                            label={ORDER_STATUS_LABEL[o.status] || o.status}
                                                        />
                                                    </div>
                                                    <p className="text-xs font-medium text-slate-700 line-clamp-1">
                                                        {firstProduct}
                                                        {extraCount > 0 ? ` (+${extraCount} sản phẩm)` : ''}
                                                    </p>
                                                    {ineligibleReason && (
                                                        <p className="text-[11px] font-medium text-rose-600 line-clamp-1">
                                                            {ineligibleReason}
                                                        </p>
                                                    )}
                                                </div>
                                                <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-100 text-[11px]">
                                                    <span className="text-slate-500">{formatDateVi(o.orderedAt)}</span>
                                                    <div className="flex items-center gap-2">
                                                        <span className="font-mono font-bold text-slate-900 tabular-nums">
                                                            {formatVnd(o.totalAmount)}
                                                        </span>
                                                        {isSelected && !isDisabled && (
                                                            <CheckCircle2 size={14} className={accent.text} aria-label="Đã chọn" />
                                                        )}
                                                    </div>
                                                </div>
                                            </button>
                                        );
                                    })}
                                </div>
                            )}

                            <div className="flex items-center justify-between pt-1 text-[11px] text-slate-500">
                                <span>Không thấy đơn cần tìm? Nhập mã thủ công vào ô bên dưới.</span>
                                <Link href="/user/orders" className="font-semibold text-[#2563EB] hover:underline whitespace-nowrap">
                                    Xem tất cả lịch sử
                                </Link>
                            </div>
                        </>
                    )}
                </div>
            )}
        </section>
    );
}
