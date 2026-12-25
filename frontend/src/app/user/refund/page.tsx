'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    RotateCcw,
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
} from 'lucide-react';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import OrderPicker from '@/components/user/OrderPicker';
import StatusBadge from '@/components/user/StatusBadge';
import EvidenceUploadInput from '@/components/user/EvidenceUploadInput';
import {
    PortalOrder,
    PortalSystemPolicy,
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

    const [selectedOrder, setSelectedOrder] = useState<PortalOrder | null>(null);

    const [orderCode, setOrderCode] = useState(initialOrderCode);
    const [amount, setAmount] = useState(initialAmount);
    const [selectedReason, setSelectedReason] = useState(REASONS[0]);
    const [customReason, setCustomReason] = useState('');
    const [bankName, setBankName] = useState('Vietcombank');
    const [accountNumber, setAccountNumber] = useState('');
    const [accountHolder, setAccountHolder] = useState('');
    const [evidenceUrl, setEvidenceUrl] = useState('');

    const [refundResult, setRefundResult] = useState<any | null>(null);
    const [policy, setPolicy] = useState<PortalSystemPolicy>({
        returnWindowDays: 7,
        refundAutoMaxAmount: 500000,
        refundTeamLeadMaxAmount: 5000000,
        rmaEnabled: true,
        complaintCriticalHours: 2,
        complaintMajorHours: 12,
        complaintMinorHours: 24,
    });

    useEffect(() => {
        const u = getStoredUser();
        if (u) {
            setUser(u);
            if (u.fullName || u.name) {
                setAccountHolder(String(u.fullName || u.name));
            }
        }
        fetch(`${API_BASE}/api/portal/policies`)
            .then((r) => (r.ok ? r.json() : null))
            .then((p) => {
                if (p && p.returnWindowDays) {
                    setPolicy((prev) => ({ ...prev, ...p }));
                }
            })
            .catch(() => {});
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
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-7">
            {/* TOP HEADER ROW */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[#64748B]">
                        <Link href="/" className="hover:text-[#2563EB] transition-colors">
                            Trang chủ
                        </Link>
                        <span className="text-slate-400">/</span>
                        <span className="text-[#475569] font-semibold">Đổi trả &amp; Hoàn tiền</span>
                    </div>
                    <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight mt-1">
                        Yêu cầu đổi trả &amp; hoàn tiền
                    </h1>
                    <p className="text-[14px] text-[#64748B] mt-1">
                        Chọn trực tiếp đơn hàng đã mua, đính kèm bằng chứng và nhận hoàn tiền minh bạch trong 24–48 giờ sau phê duyệt.
                    </p>
                </div>

                <Link
                    href="/user/orders?tab=refunds"
                    className="self-start sm:self-end inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-[#0B1B34] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors whitespace-nowrap"
                >
                    <Clock size={14} className="text-[#2563EB]" />
                    <span>Lịch sử hoàn tiền</span>
                </Link>
            </div>

            {refundResult ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-7 sm:p-10 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] max-w-2xl mx-auto text-center space-y-6">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#10B981] border border-emerald-200/80 flex items-center justify-center mx-auto">
                        <CheckCircle2 size={28} aria-hidden="true" />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-center">
                            <StatusBadge
                                status={refundResult.status || 'PENDING_APPROVAL'}
                                label={REFUND_STATUS_LABEL[refundResult.status] || 'Đang chờ duyệt'}
                            />
                        </div>
                        <h2 className="text-[22px] font-extrabold text-[#0B1B34] tracking-tight">
                            Đã tiếp nhận yêu cầu hoàn tiền
                        </h2>
                        <p className="text-[14px] text-[#526077] max-w-lg mx-auto leading-relaxed">
                            Yêu cầu của bạn đã được chuyển tới bộ phận Kế toán để kiểm tra và phê duyệt. Tiến độ chuyển tiền hoàn sẽ được cập nhật tại Lịch sử hoàn tiền và Thông báo.
                        </p>
                    </div>

                    <div className="p-5 rounded-xl bg-[#F4F7FB] border border-slate-200/70 text-left space-y-3 text-[13.5px]">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                            <span className="text-[#64748B]">Mã hoàn tiền</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-[#2563EB] text-[15px]">
                                    #{refundResult.refundCode}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => copyToClipboard(refundResult.refundCode)}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[#475569] transition-colors cursor-pointer"
                                    aria-label="Sao chép mã hoàn tiền"
                                >
                                    {copied ? <Check size={14} className="text-[#10B981]" /> : <Copy size={14} />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#64748B]">Mã đơn hàng</span>
                            <span className="font-mono font-bold text-[#0B1B34]">{refundResult.orderCode || orderCode}</span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#64748B]">Số tiền đề nghị hoàn</span>
                            <span className="font-mono font-bold text-[#059669] tabular-nums">
                                {formatVnd(refundResult.amount ?? numericAmount)}
                            </span>
                        </div>

                        {refundResult.ticketCode && (
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[#64748B]">Mã phiếu liên kết</span>
                                <span className="font-mono font-bold text-[#2563EB]">{refundResult.ticketCode}</span>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                        <Link
                            href="/user/orders?tab=refunds"
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[14px] transition-colors shadow-sm"
                        >
                            <span>Xem lịch sử hoàn tiền</span>
                            <ArrowRight size={15} />
                        </Link>
                        <Link
                            href={`/user/tickets?q=${encodeURIComponent(refundResult.ticketCode || refundResult.refundCode)}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[#0B1B34] font-semibold text-[14px] transition-colors"
                        >
                            Theo dõi phiếu hỗ trợ
                        </Link>
                        <button
                            type="button"
                            onClick={handleReset}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200/70 text-[#475569] font-semibold text-[14px] transition-colors cursor-pointer"
                        >
                            Tạo yêu cầu khác
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                    {/* MAIN FORM COLUMN */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] overflow-hidden">
                        <div className="px-6 py-5 border-b border-slate-100">
                            <h2 className="text-[17px] font-bold text-[#0B1B34]">
                                Thông tin đơn hàng &amp; tài khoản nhận tiền
                            </h2>
                            <p className="text-[13px] text-[#64748B] mt-0.5">
                                Chọn nhanh một đơn hàng bên dưới để tự động điền thông tin, hoặc nhập mã đơn thủ công.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-6">
                            {errorMsg && (
                                <div
                                    role="alert"
                                    className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[13.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="flex items-start gap-2.5">
                                        <AlertCircle size={17} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                                        <span>{errorMsg}</span>
                                    </div>
                                    {needsLogin && (
                                        <Link
                                            href="/login"
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                                        >
                                            <LogIn size={13} />
                                            <span>Đăng nhập</span>
                                        </Link>
                                    )}
                                </div>
                            )}

                            <OrderPicker
                                mode="refund"
                                selectedCode={orderCode}
                                onSelectOrder={handleSelectOrder}
                            />

                            {/* Section 1 */}
                            <div className="space-y-4 pt-2 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <Package size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>1. Chi tiết hoàn tiền</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-order-code" className="block text-[13px] font-semibold text-[#334155]">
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
                                            placeholder="VD: DH-1001"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-mono font-semibold text-[#0B1B34] uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-amount" className="block text-[13px] font-semibold text-[#334155]">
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
                                            placeholder="VD: 500000"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-mono font-semibold text-[#0B1B34] tabular-nums placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                        {numericAmount > 0 && (
                                            <p className="text-[12px] text-[#64748B]">
                                                Tương ứng: <strong className="font-mono text-[#059669] tabular-nums">{formatVnd(numericAmount)}</strong>
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="refund-reason" className="block text-[13px] font-semibold text-[#334155]">
                                        Lý do hoàn tiền <span className="text-rose-600">*</span>
                                    </label>
                                    <select
                                        id="refund-reason"
                                        value={selectedReason}
                                        onChange={(e) => setSelectedReason(e.target.value)}
                                        className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors cursor-pointer"
                                    >
                                        {REASONS.map((r) => (
                                            <option key={r} value={r}>
                                                {r}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="refund-note" className="block text-[13px] font-semibold text-[#334155]">
                                        Mô tả chi tiết tình trạng hàng hóa
                                    </label>
                                    <textarea
                                        id="refund-note"
                                        rows={3}
                                        value={customReason}
                                        onChange={(e) => setCustomReason(e.target.value)}
                                        placeholder="Nêu rõ lỗi phát sinh, thời điểm nhận hàng hoặc mong muốn đổi trả..."
                                        className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors resize-y"
                                    />
                                </div>
                            </div>

                            {/* Section 2 */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <CreditCard size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>2. Tài khoản nhận tiền hoàn</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-bank" className="block text-[13px] font-semibold text-[#334155]">
                                            Ngân hàng / Ví <span className="text-rose-600">*</span>
                                        </label>
                                        <select
                                            id="refund-bank"
                                            value={bankName}
                                            onChange={(e) => setBankName(e.target.value)}
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors cursor-pointer"
                                        >
                                            {BANK_LIST.map((b) => (
                                                <option key={b} value={b}>
                                                    {b}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-account-number" className="block text-[13px] font-semibold text-[#334155]">
                                            Số tài khoản <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="refund-account-number"
                                            type="text"
                                            required
                                            value={accountNumber}
                                            onChange={(e) => setAccountNumber(e.target.value)}
                                            placeholder="Nhập số tài khoản"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-mono font-semibold text-[#0B1B34] placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="refund-account-holder" className="block text-[13px] font-semibold text-[#334155]">
                                            Tên chủ tài khoản <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="refund-account-holder"
                                            type="text"
                                            required
                                            value={accountHolder}
                                            onChange={(e) => setAccountHolder(e.target.value)}
                                            placeholder="NGUYEN VAN A"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-semibold text-[#0B1B34] uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Section 3 */}
                            <div className="space-y-3 pt-5 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <Upload size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>3. Hình ảnh / tài liệu bằng chứng (tùy chọn)</span>
                                </h3>
                                <label htmlFor="refund-evidence" className="sr-only">
                                    Tải ảnh/PDF hoặc dán đường dẫn bằng chứng
                                </label>
                                <EvidenceUploadInput
                                    id="refund-evidence"
                                    value={evidenceUrl}
                                    onChange={setEvidenceUrl}
                                    accent="violet"
                                    placeholder="Hoặc dán đường dẫn ảnh, video mở hộp sản phẩm..."
                                    helperText="Hỗ trợ tải trực tiếp ảnh (JPG, PNG) hoặc tệp PDF tối đa 5 MB để Kế toán duyệt nhanh hơn."
                                />
                            </div>

                            {/* Submit */}
                            <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <p className="text-[12.5px] text-[#64748B] flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-[#10B981] shrink-0" aria-hidden="true" />
                                    <span>Thông tin ngân hàng được bảo mật và chỉ dùng để chuyển khoản hoàn tiền.</span>
                                </p>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[14px] transition-colors shadow-sm disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                    {loading ? (
                                        <>
                                            <RotateCcw size={15} className="animate-spin motion-reduce:animate-none" />
                                            <span>Đang gửi yêu cầu...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Gửi yêu cầu hoàn tiền</span>
                                            <ArrowRight size={15} />
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* RIGHT SIDEBAR */}
                    <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
                        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] p-6 space-y-4">
                            <h2 className="text-[17px] font-bold text-[#0B1B34]">Tóm tắt yêu cầu</h2>

                            {selectedOrder ? (
                                <div className="p-4 rounded-xl bg-[#EEF4FE] border border-[#D2E1FC] space-y-2 text-[13px]">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono font-bold text-[#0B1B34]">#{selectedOrder.orderCode}</span>
                                        <StatusBadge
                                            status={selectedOrder.status}
                                            label={ORDER_STATUS_LABEL[selectedOrder.status] || selectedOrder.status}
                                        />
                                    </div>
                                    <p className="text-[#334155] font-medium line-clamp-2">
                                        {selectedOrder.items?.[0]?.productName || 'Sản phẩm trong đơn'}
                                        {(selectedOrder.items?.length || 0) > 1
                                            ? ` (+${selectedOrder.items.length - 1} sản phẩm)`
                                            : ''}
                                    </p>
                                    <p className="text-[12px] text-[#64748B]">Ngày đặt: {formatDateVi(selectedOrder.orderedAt)}</p>
                                </div>
                            ) : (
                                <div className="p-4 rounded-xl bg-[#F4F7FB] border border-slate-200/70 text-[13px] text-[#64748B]">
                                    Chưa chọn đơn hàng từ danh sách. Bạn có thể chọn nhanh ở khung trên hoặc nhập mã thủ công.
                                </div>
                            )}

                            <dl className="space-y-3 text-[13.5px] pt-2 border-t border-slate-100">
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Mã đơn hàng</dt>
                                    <dd className="font-mono font-bold text-[#0B1B34]">{orderCode.trim().toUpperCase() || '—'}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Số tiền hoàn</dt>
                                    <dd className="font-mono font-bold text-[#059669] tabular-nums">
                                        {numericAmount > 0 ? formatVnd(numericAmount) : '—'}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Kênh nhận tiền</dt>
                                    <dd className="font-bold text-[#0B1B34]">{bankName}</dd>
                                </div>
                            </dl>
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] p-6 space-y-3">
                            <h3 className="text-[16px] font-bold text-[#0B1B34]">Chính sách đổi trả &amp; phê duyệt</h3>
                            <ul className="space-y-2.5 text-[13px] text-[#526077] leading-relaxed">
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Áp dụng đổi trả trong vòng <strong>{policy.returnWindowDays} ngày</strong> kể từ ngày giao hàng thành công.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Đơn từ <strong>{formatVnd(policy.refundAutoMaxAmount)}</strong> trở xuống được ưu tiên tự duyệt nhanh; trên <strong>{formatVnd(policy.refundTeamLeadMaxAmount)}</strong> cần Quản lý thẩm định.</span>
                                </li>
                                {policy.rmaEnabled && (
                                    <li className="flex items-start gap-2">
                                        <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                                        <span>Quy trình trả hàng RMA 4 bước: Duyệt trả → Gửi mã vận đơn → Kho nhận &amp; kiểm tra → Chi tiền hoàn.</span>
                                    </li>
                                )}
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Tiền hoàn về tài khoản trong 24–48 giờ làm việc sau phê duyệt chi trả.</span>
                                </li>
                            </ul>
                        </div>

                        <div className="bg-[#E3ECFD] border border-[#D2E1FC] rounded-2xl p-6">
                            <h3 className="text-[16.5px] font-bold text-[#0B1B34]">Cần hỗ trợ gấp?</h3>
                            <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                                Trò chuyện trực tiếp hoặc gọi tổng đài 1900 6868 để được kiểm tra đơn hàng ngay.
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
            )}
        </div>
    );
}

export default function UserRefundPage() {
    return (
        <Suspense
            fallback={
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center text-[14px] text-[#64748B]">
                    Đang tải biểu mẫu hoàn tiền...
                </div>
            }
        >
            <RefundFormContent />
        </Suspense>
    );
}
