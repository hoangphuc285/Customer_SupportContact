'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
    FileText,
    Send,
    CheckCircle2,
    Copy,
    Check,
    Clock,
    AlertCircle,
    ArrowRight,
    LogIn,
    User,
    RotateCcw,
    Shield,
    AlertTriangle,
    Package,
    X,
    ChevronRight,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import OrderPicker from '@/components/user/OrderPicker';
import StatusBadge from '@/components/user/StatusBadge';
import EvidenceUploadInput from '@/components/user/EvidenceUploadInput';
import {
    PortalOrder,
    TICKET_STATUS_LABEL,
    getStoredUser,
} from '@/components/user/types';

function NewTicketFormContent() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const initialOrderCode = searchParams.get('orderCode') || '';

    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [isLoggedIn, setIsLoggedIn] = useState(true);
    const [result, setResult] = useState<{
        id?: number;
        ticketCode: string;
        subject: string;
        status?: string;
        createdAt?: string;
    } | null>(null);
    const [copied, setCopied] = useState(false);
    const [countdown, setCountdown] = useState<number | null>(null);
    const [linkedOrderCode, setLinkedOrderCode] = useState(initialOrderCode);

    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        subject: '',
        content: '',
        attachmentUrl: '',
    });

    useEffect(() => {
        const token = getAuthToken();
        setIsLoggedIn(Boolean(token));
        const user = getStoredUser();
        if (user) {
            setFormData((prev) => ({
                ...prev,
                name: prev.name || user.name || user.fullName || '',
                email: prev.email || user.email || '',
                phone: prev.phone || user.phone || '',
            }));
        }
    }, []);

    useEffect(() => {
        if (initialOrderCode) setLinkedOrderCode(initialOrderCode);
    }, [initialOrderCode]);

    useEffect(() => {
        if (countdown === null) return;
        if (countdown <= 0) {
            if (result?.ticketCode) {
                router.push(`/user/tickets?q=${encodeURIComponent(result.ticketCode)}`);
            }
            return;
        }
        const timer = setTimeout(() => {
            setCountdown((prev) => (prev !== null ? prev - 1 : null));
        }, 1000);
        return () => clearTimeout(timer);
    }, [countdown, result, router]);

    const handleSelectOrder = (order: PortalOrder) => {
        setLinkedOrderCode((prev) => (prev === order.orderCode ? '' : order.orderCode));
    };

    const copyCode = (code: string) => {
        navigator.clipboard?.writeText(code);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setNeedsLogin(false);
        setLoading(true);

        const cleanOrder = linkedOrderCode.trim().toUpperCase();
        const rawSubject = formData.subject.trim();
        const rawContent = formData.content.trim();

        const finalSubject =
            cleanOrder && !rawSubject.toUpperCase().includes(cleanOrder)
                ? `[${cleanOrder}] ${rawSubject}`
                : rawSubject;

        const finalContent =
            cleanOrder && !rawContent.toUpperCase().includes(cleanOrder)
                ? `${rawContent}\n\nMã đơn hàng liên kết: ${cleanOrder}`
                : rawContent;

        const payload = {
            customerName: formData.name.trim(),
            customerEmail: formData.email.trim(),
            phone: formData.phone.trim(),
            subject: finalSubject,
            content: finalContent,
            attachmentUrl: formData.attachmentUrl.trim() || null,
        };

        try {
            const res = await fetch(`${API_BASE}/api/portal/tickets`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify(payload),
            });

            if (res.status === 401) {
                setNeedsLogin(true);
                setErrorMsg('Bạn cần đăng nhập để gửi phiếu yêu cầu hỗ trợ. Vui lòng đăng nhập rồi gửi lại.');
                return;
            }

            if (!res.ok) {
                const errData = await res.json().catch(() => null);
                throw new Error(errData?.message || errData?.error || `Máy chủ phản hồi mã lỗi ${res.status}`);
            }

            const data = await res.json();
            const createdTicketCode = data.ticketCode || `TK-${Date.now().toString().slice(-6)}`;

            setResult({
                id: data.id,
                ticketCode: createdTicketCode,
                subject: data.subject || finalSubject,
                status: data.status || 'OPEN',
                createdAt: data.createdAt || new Date().toISOString(),
            });
            setCountdown(5);
        } catch (err: any) {
            setErrorMsg(err?.message || 'Không thể kết nối đến máy chủ. Vui lòng thử lại sau giây lát.');
        } finally {
            setLoading(false);
        }
    };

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
                        <span className="text-[#475569] font-semibold">Gửi phiếu hỗ trợ</span>
                    </div>
                    <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight mt-1">
                        Gửi phiếu yêu cầu hỗ trợ
                    </h1>
                    <p className="text-[14px] text-[#64748B] mt-1">
                        Hệ thống cấp mã theo dõi ngay lập tức và tự động chuyển tới đúng chuyên viên phụ trách trong thời gian sớm nhất.
                    </p>
                </div>

                <Link
                    href="/user/tickets"
                    className="self-start sm:self-end inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-[#0B1B34] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors whitespace-nowrap"
                >
                    <Clock size={14} className="text-[#2563EB]" />
                    <span>Phiếu của tôi</span>
                </Link>
            </div>

            {result ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-7 sm:p-10 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] max-w-2xl mx-auto text-center space-y-6">
                    <div className="w-14 h-14 rounded-2xl bg-emerald-50 text-[#10B981] border border-emerald-200/80 flex items-center justify-center mx-auto">
                        <CheckCircle2 size={28} aria-hidden="true" />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-center">
                            <StatusBadge
                                status={result.status || 'OPEN'}
                                label={TICKET_STATUS_LABEL[result.status || 'OPEN'] || 'Đang xử lý'}
                            />
                        </div>
                        <h2 className="text-[22px] font-extrabold text-[#0B1B34] tracking-tight">
                            Gửi phiếu hỗ trợ thành công
                        </h2>
                        <p className="text-[14px] text-[#526077] max-w-lg mx-auto leading-relaxed">
                            Yêu cầu của bạn đã được ghi nhận và chuyển tới bộ phận phù hợp. Bạn có thể theo dõi tiến trình 5 bước ngay tại Phiếu của tôi.
                        </p>
                    </div>

                    <div className="p-5 rounded-xl bg-[#F4F7FB] border border-slate-200/70 text-left space-y-3 text-[13.5px]">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                            <span className="text-[#64748B]">Mã phiếu hỗ trợ</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-[15px] font-bold text-[#2563EB]">#{result.ticketCode}</span>
                                <button
                                    type="button"
                                    onClick={() => copyCode(result.ticketCode)}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-[#475569] hover:bg-slate-50 transition-colors cursor-pointer"
                                    aria-label="Sao chép mã phiếu hỗ trợ"
                                >
                                    {copied ? <Check size={14} className="text-[#10B981]" /> : <Copy size={14} />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-4">
                            <span className="text-[#64748B] shrink-0">Tiêu đề</span>
                            <span className="font-bold text-[#0B1B34] text-right truncate">{result.subject}</span>
                        </div>
                    </div>

                    {countdown !== null && countdown > 0 && (
                        <p className="text-[13px] text-[#64748B] flex items-center justify-center gap-2">
                            <Clock size={14} className="text-[#2563EB]" aria-hidden="true" />
                            <span>
                                Tự động chuyển tới trang theo dõi sau <strong className="text-[#0B1B34]">{countdown} giây</strong>
                            </span>
                            <button
                                type="button"
                                onClick={() => setCountdown(null)}
                                className="text-[#2563EB] hover:underline font-semibold ml-1 cursor-pointer"
                            >
                                Dừng
                            </button>
                        </p>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                        <Link
                            href={`/user/tickets?q=${encodeURIComponent(result.ticketCode)}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold transition-colors shadow-sm"
                        >
                            <span>Xem tiến trình phiếu này</span>
                            <ArrowRight size={15} />
                        </Link>
                        <Link
                            href="/user/orders?tab=tickets"
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[#0B1B34] text-[14px] font-semibold transition-colors"
                        >
                            Lịch sử tất cả yêu cầu
                        </Link>
                        <button
                            type="button"
                            onClick={() => {
                                setResult(null);
                                setCountdown(null);
                                setLinkedOrderCode('');
                                setFormData((prev) => ({
                                    ...prev,
                                    subject: '',
                                    content: '',
                                    attachmentUrl: '',
                                }));
                            }}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200/70 text-[#475569] text-[14px] font-semibold transition-colors cursor-pointer"
                        >
                            Gửi yêu cầu khác
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                    {/* MAIN FORM */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] overflow-hidden">
                        <div className="px-6 py-5 border-b border-slate-100">
                            <h2 className="text-[17px] font-bold text-[#0B1B34]">
                                Mô tả vấn đề bạn cần hỗ trợ
                            </h2>
                            <p className="text-[13px] text-[#64748B] mt-0.5">
                                Điền thông tin và đính kèm đơn hàng liên quan (nếu có) để chuyên viên nắm rõ thông tin và hỗ trợ nhanh hơn.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-6">
                            {!isLoggedIn && !errorMsg && (
                                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[13.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-start gap-2.5">
                                        <LogIn size={17} className="text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                                        <span>
                                            Vui lòng đăng nhập trước khi gửi phiếu để liên kết chính xác với tài khoản và đơn hàng của bạn.
                                        </span>
                                    </div>
                                    <Link
                                        href="/login"
                                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#0B1C34] hover:bg-[#172C4D] text-white text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                                    >
                                        <LogIn size={13} />
                                        <span>Đăng nhập</span>
                                    </Link>
                                </div>
                            )}

                            {errorMsg && (
                                <div
                                    role="alert"
                                    className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[13.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="flex items-start gap-2.5">
                                        <AlertCircle size={17} className="shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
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
                                mode="ticket"
                                selectedCode={linkedOrderCode}
                                onSelectOrder={handleSelectOrder}
                                compact
                            />

                            {linkedOrderCode && (
                                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg bg-[#EEF4FE] border border-[#D2E1FC] text-[13px] font-semibold text-[#2563EB]">
                                    <Package size={14} aria-hidden="true" />
                                    <span>
                                        Đã đính kèm đơn: <strong className="font-mono">#{linkedOrderCode}</strong>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setLinkedOrderCode('')}
                                        className="p-0.5 hover:bg-blue-100 rounded text-[#2563EB] cursor-pointer"
                                        aria-label="Gỡ đơn hàng đính kèm"
                                    >
                                        <X size={13} />
                                    </button>
                                </div>
                            )}

                            {/* Section 1 */}
                            <div className="space-y-4 pt-2 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <User size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>1. Thông tin người gửi</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="ticket-name" className="block text-[13px] font-semibold text-[#334155]">
                                            Họ và tên <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="ticket-name"
                                            type="text"
                                            required
                                            value={formData.name}
                                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                            placeholder="Nhập họ và tên"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="ticket-email" className="block text-[13px] font-semibold text-[#334155]">
                                            Địa chỉ Email <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="ticket-email"
                                            type="email"
                                            required
                                            value={formData.email}
                                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                            placeholder="email@example.com"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="ticket-phone" className="block text-[13px] font-semibold text-[#334155]">
                                            Số điện thoại
                                        </label>
                                        <input
                                            id="ticket-phone"
                                            type="tel"
                                            value={formData.phone}
                                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                            placeholder="0912345678"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Section 2 */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <FileText size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>2. Chi tiết yêu cầu hỗ trợ</span>
                                </h3>

                                <div className="space-y-1.5">
                                    <label htmlFor="ticket-subject" className="block text-[13px] font-semibold text-[#334155]">
                                        Tiêu đề yêu cầu <span className="text-rose-600">*</span>
                                    </label>
                                    <input
                                        id="ticket-subject"
                                        type="text"
                                        required
                                        value={formData.subject}
                                        onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                                        placeholder="Tóm tắt ngắn gọn vấn đề cần hỗ trợ"
                                        className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-medium text-[#0B1B34] placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="ticket-content" className="block text-[13px] font-semibold text-[#334155]">
                                        Nội dung chi tiết <span className="text-rose-600">*</span>
                                    </label>
                                    <textarea
                                        id="ticket-content"
                                        required
                                        rows={5}
                                        value={formData.content}
                                        onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                                        placeholder="Mô tả chi tiết tình trạng gặp phải, thời điểm phát sinh và mong muốn hỗ trợ..."
                                        className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors resize-y"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="ticket-attachment" className="flex items-center justify-between text-[13px] font-semibold text-[#334155]">
                                        <span>Ảnh hoặc tài liệu đính kèm</span>
                                        <span className="text-[12px] text-[#64748B] font-normal">Tùy chọn</span>
                                    </label>
                                    <EvidenceUploadInput
                                        id="ticket-attachment"
                                        value={formData.attachmentUrl}
                                        onChange={(url) => setFormData({ ...formData, attachmentUrl: url })}
                                        accent="violet"
                                        placeholder="Hoặc dán đường dẫn ảnh lỗi, hóa đơn liên quan..."
                                        helperText="Hỗ trợ tải trực tiếp ảnh (JPG, PNG) hoặc tệp PDF tối đa 5 MB."
                                    />
                                </div>
                            </div>

                            <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <span className="text-[12.5px] text-[#64748B]">
                                    Phiếu hỗ trợ sẽ tự động được phân loại tới đúng chuyên viên phụ trách.
                                </span>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold rounded-lg shadow-sm transition-colors disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                    {loading ? (
                                        <span>Đang gửi yêu cầu...</span>
                                    ) : (
                                        <>
                                            <span>Gửi phiếu hỗ trợ</span>
                                            <Send size={15} />
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* RIGHT SIDEBAR */}
                    <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
                        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] p-6 space-y-3.5">
                            <div>
                                <h2 className="text-[17px] font-bold text-[#0B1B34]">Biểu mẫu chuyên biệt</h2>
                                <p className="text-[13px] text-[#64748B] leading-relaxed mt-1">
                                    Chọn đúng loại yêu cầu để hồ sơ đi thẳng tới bộ phận chuyên trách nhanh hơn.
                                </p>
                            </div>

                            <div className="space-y-2 pt-1">
                                {[
                                    {
                                        href: '/user/refund',
                                        title: 'Đổi trả & Hoàn tiền',
                                        desc: 'Chọn đơn và nhập tài khoản nhận tiền',
                                        icon: RotateCcw,
                                    },
                                    {
                                        href: '/user/warranty',
                                        title: 'Bảo hành & Sửa chữa',
                                        desc: 'Chọn thiết bị theo Serial và gửi máy',
                                        icon: Shield,
                                    },
                                    {
                                        href: '/user/complaint',
                                        title: 'Khiếu nại dịch vụ',
                                        desc: 'Ưu tiên tiếp nhận và giải quyết sớm',
                                        icon: AlertTriangle,
                                    },
                                ].map((item) => {
                                    const Icon = item.icon;
                                    return (
                                        <Link
                                            key={item.href}
                                            href={item.href}
                                            className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200/80 hover:border-blue-300 hover:bg-[#F4F7FB] transition-colors"
                                        >
                                            <div className="flex items-center gap-3 min-w-0">
                                                <div className="p-2 rounded-lg bg-[#EEF4FE] text-[#2563EB] shrink-0">
                                                    <Icon size={16} aria-hidden="true" />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-[13.5px] font-bold text-[#0B1B34]">{item.title}</p>
                                                    <p className="text-[12px] text-[#64748B] truncate">{item.desc}</p>
                                                </div>
                                            </div>
                                            <ChevronRight size={15} className="text-slate-400 shrink-0" />
                                        </Link>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="bg-[#E3ECFD] border border-[#D2E1FC] rounded-2xl p-6">
                            <h3 className="text-[16.5px] font-bold text-[#0B1B34]">Cần phản hồi ngay?</h3>
                            <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                                Trò chuyện trực tiếp với Trợ lý AI 24/7 hoặc kết nối chuyên viên qua Live Chat.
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

export default function UserCreateTicketPage() {
    return (
        <Suspense
            fallback={
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center text-[14px] text-[#64748B]">
                    Đang tải biểu mẫu gửi phiếu...
                </div>
            }
        >
            <NewTicketFormContent />
        </Suspense>
    );
}
