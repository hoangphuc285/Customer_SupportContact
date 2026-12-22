'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    RotateCcw,
    ArrowLeft,
    CreditCard,
    Package,
    CheckCircle2,
    AlertCircle,
    Upload,
    ArrowRight,
    Copy,
    Check,
    ShieldCheck,
    Clock,
    LogIn,
    Info,
    Landmark,
} from 'lucide-react';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import OrderPicker from '@/components/user/OrderPicker';
import StatusBadge from '@/components/user/StatusBadge';
import {
    PortalOrder,
    ORDER_STATUS_LABEL,
    REFUND_STATUS_LABEL,
    formatDateVi,
    formatVnd,
    getStoredUser,
} from '@/components/user/types';

const REASONS = [
    'Sản phẩm bị lỗi kỹ thuật / không hoạt động',
    'Giao sai sản phẩm / thiếu phụ kiện so với đơn hàng',
    'Bao bì hộp bị móp méo, hư hỏng trong quá trình giao vận',
    'Hàng không đúng mô tả trên website',
    'Đổi ý không còn nhu cầu sử dụng (trong chính sách 7 ngày)',
];

const BANK_LIST = [
    'Vietcombank',
    'MB Bank',
    'Techcombank',
    'BIDV',
    'VietinBank',
    'ACB',
    'VPBank',
    'TPBank',
    'MoMo',
];

function RefundFormContent() {
    const searchParams = useSearchParams();
    const initialOrderCode = searchParams.get('orderCode') || '';
    const initialAmount = searchParams.get('amount') || '';

    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [copied, setCopied] = useState(false);

    // Selected order object from picker (for summary card)
    const [selectedOrder, setSelectedOrder] = useState<PortalOrder | null>(null);

    // Form inputs
    const [orderCode, setOrderCode] = useState(initialOrderCode);
    const [amount, setAmount] = useState(initialAmount);
    const [selectedReason, setSelectedReason] = useState(REASONS[0]);
    const [customReason, setCustomReason] = useState('');
    const [bankName, setBankName] = useState('Vietcombank');
    const [accountNumber, setAccountNumber] = useState('');
    const [accountHolder, setAccountHolder] = useState('');
    const [evidenceUrl, setEvidenceUrl] = useState('');

    // Submission result
    const [refundResult, setRefundResult] = useState<any | null>(null);

    useEffect(() => {
        const u = getStoredUser();
        if (u) {
            setUser(u);
            if (u.fullName || u.name) {
                setAccountHolder(String(u.fullName || u.name));
            }
        }
    }, []);

    useEffect(() => {
        if (initialOrderCode) setOrderCode(initialOrderCode);
        if (initialAmount) setAmount(initialAmount);
    }, [initialOrderCode, initialAmount]);

    const handleSelectOrder = (order: PortalOrder) => {
        setSelectedOrder(order);
        setOrderCode(order.orderCode);
        if (order.totalAmount !== undefined && order.totalAmount !== null) {
            setAmount(String(order.totalAmount));
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleReset = () => {
        setRefundResult(null);
        setErrorMsg(null);
        setNeedsLogin(false);
        setSelectedOrder(null);
        setOrderCode('');
        setAmount('');
        setCustomReason('');
        setEvidenceUrl('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setNeedsLogin(false);
        setLoading(true);

        const fullReason = customReason.trim()
            ? `${selectedReason} - Ghi chú thêm: ${customReason.trim()}`
            : selectedReason;

        const bankInfo = accountNumber.trim()
            ? ` | Nhận hoàn tiền qua: ${bankName} - STK: ${accountNumber.trim()} (Chủ TK: ${accountHolder.trim() || 'Khách hàng'})`
            : '';

        const payload: Record<string, any> = {
            orderCode: orderCode.trim().toUpperCase(),
            amount: Number(amount) || 0,
            reason: fullReason + bankInfo,
            evidenceUrl: evidenceUrl.trim(),
        };
        if (user?.customerId || user?.id) {
            payload.customerId = user.customerId || user.id;
        }

        try {
            const res = await fetch(`${API_BASE}/api/portal/refunds`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify(payload),
            });

            if (res.status === 401) {
                setNeedsLogin(true);
                setErrorMsg('Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng đăng nhập để gửi yêu cầu hoàn tiền.');
                return;
            }

            const data = await res.json().catch(() => null);

            if (res.ok && data) {
                setRefundResult(data);
            } else {
                setErrorMsg(data?.message || data?.error || 'Không thể gửi yêu cầu hoàn tiền. Vui lòng kiểm tra lại thông tin đơn hàng.');
            }
        } catch {
            setErrorMsg('Không thể kết nối đến máy chủ. Vui lòng thử lại sau giây lát.');
        } finally {
            setLoading(false);
        }
    };

    const numericAmount = Number(amount) || 0;

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-16">
            {/* Breadcrumb & Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-3">
                    <Link
                        href="/user"
                        className="mt-1 p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
                        aria-label="Quay lại trang chủ"
                    >
                        <ArrowLeft size={16} />
                    </Link>
                    <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <RotateCcw size={11} aria-hidden="true" />
                                Đổi trả & Hoàn tiền
                            </span>
                            <span className="text-xs text-slate-500">Hỗ trợ xử lý trong 24 – 48 giờ làm việc</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                            Yêu cầu đổi trả & hoàn tiền
                        </h1>
                    </div>
                </div>

                <Link
                    href="/user/orders?tab=refunds"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-emerald-300 text-slate-700 hover:text-emerald-700 text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-center cursor-pointer"
                >
                    <Clock size={14} aria-hidden="true" />
                    <span>Xem lịch sử hoàn tiền</span>
                </Link>
            </div>

            {refundResult ? (
                /* Confirmation Screen */
                <div className="bg-white rounded-2xl border border-emerald-200 p-6 sm:p-10 shadow-sm max-w-2xl mx-auto text-center space-y-6">
                    <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center mx-auto">
                        <CheckCircle2 size={32} aria-hidden="true" />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-center">
                            <StatusBadge
                                status={refundResult.status || 'PENDING_APPROVAL'}
                                label={REFUND_STATUS_LABEL[refundResult.status] || 'Đang chờ duyệt'}
                            />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                            Đã tiếp nhận yêu cầu hoàn tiền
                        </h2>
                        <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                            Yêu cầu của bạn đã được chuyển tới bộ phận Kế toán để đối soát và phê duyệt. Tiến độ giải ngân sẽ được cập nhật trực tiếp trong mục Lịch sử hoàn tiền và Thông báo.
                        </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-3 text-sm">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                            <span className="text-slate-600 text-xs font-medium">Mã hoàn tiền</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-emerald-700 text-base">
                                    {refundResult.refundCode}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => copyToClipboard(refundResult.refundCode)}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                                    aria-label="Sao chép mã hoàn tiền"
                                >
                                    {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="text-slate-600">Mã đơn hàng</span>
                            <span className="font-mono font-bold text-slate-900">{refundResult.orderCode || orderCode}</span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="text-slate-600">Số tiền đề nghị hoàn</span>
                            <span className="font-mono font-bold text-emerald-700 tabular-nums">
                                {formatVnd(refundResult.amount ?? numericAmount)}
                            </span>
                        </div>

                        {refundResult.ticketCode && (
                            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                                <span className="text-slate-600">Mã vé hỗ trợ liên kết</span>
                                <span className="font-mono font-semibold text-blue-700">{refundResult.ticketCode}</span>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                        <Link
                            href="/user/orders?tab=refunds"
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition-colors cursor-pointer"
                        >
                            <span>Xem lịch sử hoàn tiền</span>
                            <ArrowRight size={15} />
                        </Link>
                        <Link
                            href={`/user/tickets?q=${encodeURIComponent(refundResult.ticketCode || refundResult.refundCode)}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors cursor-pointer"
                        >
                            Theo dõi vé hỗ trợ
                        </Link>
                        <button
                            type="button"
                            onClick={handleReset}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition-colors cursor-pointer"
                        >
                            Tạo yêu cầu khác
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Main Form Column */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/60">
                            <h2 className="text-base font-bold text-slate-900">
                                Thông tin đơn hàng & tài khoản nhận tiền
                            </h2>
                            <p className="text-xs text-slate-600 mt-0.5">
                                Chọn nhanh một đơn hàng của bạn bên dưới để tự động điền thông tin, hoặc nhập mã đơn thủ công.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
                            {errorMsg && (
                                <div
                                    role="alert"
                                    className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="flex items-start gap-2.5">
                                        <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                                        <span>{errorMsg}</span>
                                    </div>
                                    {needsLogin && (
                                        <Link
                                            href="/login"
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                                        >
                                            <LogIn size={13} />
                                            <span>Đăng nhập</span>
                                        </Link>
                                    )}
                                </div>
                            )}

                            {/* Reusable Order Picker */}
                            <OrderPicker
                                mode="refund"
                                selectedCode={orderCode}
                                onSelectOrder={handleSelectOrder}
                            />

                            {/* Section 1: Order Details */}
                            <div className="space-y-4 pt-2 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <Package size={15} className="text-emerald-600" aria-hidden="true" />
                                    <span>1. Chi tiết hoàn tiền</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-order-code" className="block text-xs font-semibold text-slate-700">
                                            Mã đơn hàng <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="refund-order-code"
                                            type="text"
                                            required
                                            value={orderCode}
                                            onChange={(e) => {
                                                const v = e.target.value;
                                                setOrderCode(v);
                                                if (selectedOrder && selectedOrder.orderCode.toUpperCase() !== v.trim().toUpperCase()) {
                                                    setSelectedOrder(null);
                                                }
                                            }}
                                            placeholder="Ví dụ: DH-1001"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold text-slate-900 uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-amount" className="block text-xs font-semibold text-slate-700">
                                            Số tiền yêu cầu hoàn (VNĐ) <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="refund-amount"
                                            type="number"
                                            required
                                            min="1000"
                                            step="1000"
                                            value={amount}
                                            onChange={(e) => setAmount(e.target.value)}
                                            placeholder="Ví dụ: 500000"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold text-slate-900 tabular-nums placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors"
                                        />
                                        {numericAmount > 0 && (
                                            <p className="text-[11px] text-slate-600">
                                                Số tiền: <strong className="font-mono text-emerald-700 tabular-nums">{formatVnd(numericAmount)}</strong>
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="refund-reason" className="block text-xs font-semibold text-slate-700">
                                        Lý do hoàn tiền <span className="text-rose-600">*</span>
                                    </label>
                                    <select
                                        id="refund-reason"
                                        value={selectedReason}
                                        onChange={(e) => setSelectedReason(e.target.value)}
                                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors cursor-pointer"
                                    >
                                        {REASONS.map((r) => (
                                            <option key={r} value={r}>
                                                {r}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="refund-note" className="block text-xs font-semibold text-slate-700">
                                        Mô tả chi tiết tình trạng hàng hóa
                                    </label>
                                    <textarea
                                        id="refund-note"
                                        rows={3}
                                        value={customReason}
                                        onChange={(e) => setCustomReason(e.target.value)}
                                        placeholder="Nêu rõ lỗi phát sinh, thời điểm nhận hàng hoặc mong muốn đổi trả..."
                                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors resize-y"
                                    />
                                </div>
                            </div>

                            {/* Section 2: Bank Account */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <CreditCard size={15} className="text-emerald-600" aria-hidden="true" />
                                    <span>2. Tài khoản nhận tiền hoàn</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-bank" className="block text-xs font-semibold text-slate-700">
                                            Ngân hàng / Ví <span className="text-rose-600">*</span>
                                        </label>
                                        <select
                                            id="refund-bank"
                                            value={bankName}
                                            onChange={(e) => setBankName(e.target.value)}
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors cursor-pointer"
                                        >
                                            {BANK_LIST.map((b) => (
                                                <option key={b} value={b}>
                                                    {b}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-account-number" className="block text-xs font-semibold text-slate-700">
                                            Số tài khoản <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="refund-account-number"
                                            type="text"
                                            required
                                            value={accountNumber}
                                            onChange={(e) => setAccountNumber(e.target.value)}
                                            placeholder="Nhập số tài khoản"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-account-holder" className="block text-xs font-semibold text-slate-700">
                                            Tên chủ tài khoản <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="refund-account-holder"
                                            type="text"
                                            required
                                            value={accountHolder}
                                            onChange={(e) => setAccountHolder(e.target.value)}
                                            placeholder="NGUYEN VAN A"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-semibold text-slate-900 uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Section 3: Evidence */}
                            <div className="space-y-3 pt-5 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <Upload size={15} className="text-emerald-600" aria-hidden="true" />
                                    <span>3. Hình ảnh / video bằng chứng (tùy chọn)</span>
                                </h3>
                                <div className="space-y-1.5">
                                    <label htmlFor="refund-evidence" className="sr-only">
                                        Đường dẫn ảnh hoặc video bằng chứng
                                    </label>
                                    <input
                                        id="refund-evidence"
                                        type="url"
                                        value={evidenceUrl}
                                        onChange={(e) => setEvidenceUrl(e.target.value)}
                                        placeholder="Dán link ảnh Google Drive, Imgur hoặc video mở hộp..."
                                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-600 transition-colors"
                                    />
                                    <p className="text-xs text-slate-500">
                                        Đính kèm ảnh rõ tình trạng sản phẩm giúp bộ phận Kế toán duyệt yêu cầu nhanh hơn.
                                    </p>
                                </div>
                            </div>

                            {/* Submit */}
                            <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <p className="text-xs text-slate-600 flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-emerald-600 shrink-0" aria-hidden="true" />
                                    <span>Thông tin ngân hàng chỉ dùng để chuyển khoản hoàn tiền.</span>
                                </p>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-sm transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                                >
                                    {loading ? (
                                        <>
                                            <RotateCcw size={16} className="animate-spin motion-reduce:animate-none" />
                                            <span>Đang gửi yêu cầu...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Gửi yêu cầu hoàn tiền</span>
                                            <ArrowRight size={16} />
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Sticky Summary & Policy Sidebar */}
                    <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-4">
                            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Landmark size={16} className="text-emerald-600" aria-hidden="true" />
                                <span>Tóm tắt yêu cầu</span>
                            </h2>

                            {selectedOrder ? (
                                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-2 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono font-bold text-slate-900">{selectedOrder.orderCode}</span>
                                        <StatusBadge
                                            status={selectedOrder.status}
                                            label={ORDER_STATUS_LABEL[selectedOrder.status] || selectedOrder.status}
                                        />
                                    </div>
                                    <p className="text-slate-700 line-clamp-2">
                                        {selectedOrder.items?.[0]?.productName || 'Sản phẩm trong đơn'}
                                        {(selectedOrder.items?.length || 0) > 1
                                            ? ` (+${selectedOrder.items.length - 1} sản phẩm)`
                                            : ''}
                                    </p>
                                    <p className="text-slate-500">Ngày đặt: {formatDateVi(selectedOrder.orderedAt)}</p>
                                </div>
                            ) : (
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-600">
                                    Chưa chọn đơn hàng từ danh sách. Bạn có thể chọn ở khung phía trên hoặc nhập mã thủ công.
                                </div>
                            )}

                            <dl className="space-y-2.5 text-xs pt-2 border-t border-slate-100">
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Mã đơn hàng</dt>
                                    <dd className="font-mono font-bold text-slate-900">{orderCode.trim().toUpperCase() || '—'}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Số tiền đề nghị hoàn</dt>
                                    <dd className="font-mono font-bold text-emerald-700 tabular-nums">
                                        {numericAmount > 0 ? formatVnd(numericAmount) : '—'}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Kênh nhận tiền</dt>
                                    <dd className="font-semibold text-slate-800">{bankName}</dd>
                                </div>
                            </dl>
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-3">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Info size={16} className="text-blue-600" aria-hidden="true" />
                                <span>Quy trình phê duyệt hoàn tiền</span>
                            </h3>
                            <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Đơn từ 500.000 đ trở xuống được ưu tiên kiểm tra và duyệt nhanh.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Đơn trên 500.000 đ được Trưởng nhóm hoặc Quản lý xác minh chứng từ.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Tiền hoàn về tài khoản trong vòng 24 – 48 giờ sau khi được duyệt.</span>
                                </li>
                            </ul>
                        </div>
                    </aside>
                </div>
            )}
        </div>
    );
}

export default function UserRefundPage() {
    return (
        <Suspense
            fallback={
                <div className="max-w-6xl mx-auto py-10">
                    <div className="h-96 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                </div>
            }
        >
            <RefundFormContent />
        </Suspense>
    );
}
