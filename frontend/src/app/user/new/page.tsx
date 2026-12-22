'use client';

import { useState, useEffect, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
    FileText,
    Send,
    ArrowLeft,
    Upload,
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
    MessageSquare,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import OrderPicker from '@/components/user/OrderPicker';
import StatusBadge from '@/components/user/StatusBadge';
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
        <div className="max-w-6xl mx-auto space-y-6 pb-16">
            {/* Header */}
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
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                <FileText size={11} aria-hidden="true" />
                                Phiếu hỗ trợ tổng hợp
                            </span>
                            <span className="text-xs text-slate-500">Đội ngũ LotusCare tiếp nhận và phản hồi theo SLA</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                            Gửi phiếu yêu cầu hỗ trợ
                        </h1>
                    </div>
                </div>

                <Link
                    href="/user/tickets"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-center cursor-pointer"
                >
                    <Clock size={14} aria-hidden="true" />
                    <span>Xem vé hỗ trợ của tôi</span>
                </Link>
            </div>

            {result ? (
                <div className="bg-white rounded-2xl border border-emerald-200 p-6 sm:p-10 shadow-sm max-w-2xl mx-auto text-center space-y-6">
                    <div className="w-16 h-16 rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-100 flex items-center justify-center mx-auto">
                        <CheckCircle2 size={32} aria-hidden="true" />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-center">
                            <StatusBadge
                                status={result.status || 'OPEN'}
                                label={TICKET_STATUS_LABEL[result.status || 'OPEN'] || 'Đang mở'}
                            />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                            Gửi yêu cầu hỗ trợ thành công
                        </h2>
                        <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                            Yêu cầu của bạn đã được ghi nhận và chuyển tới bộ phận phù hợp. Chuyên viên sẽ phản hồi sớm nhất theo cam kết thời gian.
                        </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-3 text-sm">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                            <span className="text-xs text-slate-600 font-medium">Mã phiếu hỗ trợ</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono text-base font-bold text-blue-700">{result.ticketCode}</span>
                                <button
                                    type="button"
                                    onClick={() => copyCode(result.ticketCode)}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                                    aria-label="Sao chép mã phiếu hỗ trợ"
                                >
                                    {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-4 text-xs sm:text-sm">
                            <span className="text-slate-600 shrink-0">Tiêu đề</span>
                            <span className="font-semibold text-slate-900 text-right truncate">{result.subject}</span>
                        </div>
                    </div>

                    {countdown !== null && countdown > 0 && (
                        <p className="text-xs text-slate-600 flex items-center justify-center gap-2">
                            <Clock size={13} className="text-blue-600" aria-hidden="true" />
                            <span>
                                Tự động chuyển tới trang theo dõi sau <strong>{countdown} giây</strong>
                            </span>
                            <button
                                type="button"
                                onClick={() => setCountdown(null)}
                                className="text-blue-600 hover:underline font-semibold ml-1 cursor-pointer"
                            >
                                Dừng chuyển
                            </button>
                        </p>
                    )}

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                        <Link
                            href={`/user/tickets?q=${encodeURIComponent(result.ticketCode)}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                        >
                            <span>Xem tiến trình phiếu này</span>
                            <ArrowRight size={15} />
                        </Link>
                        <Link
                            href="/user/orders?tab=tickets"
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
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
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-semibold transition-colors cursor-pointer"
                        >
                            Gửi yêu cầu khác
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Main Form */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/60">
                            <h2 className="text-base font-bold text-slate-900">
                                Mô tả vấn đề bạn cần hỗ trợ
                            </h2>
                            <p className="text-xs text-slate-600 mt-0.5">
                                Điền đầy đủ thông tin và đính kèm đơn hàng liên quan (nếu có) để được xử lý nhanh hơn.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
                            {!isLoggedIn && !errorMsg && (
                                <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <div className="flex items-start gap-2.5">
                                        <LogIn size={17} className="text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
                                        <span>
                                            Vui lòng đăng nhập trước khi gửi yêu cầu để hệ thống liên kết chính xác với tài khoản và đơn hàng của bạn.
                                        </span>
                                    </div>
                                    <Link
                                        href="/login"
                                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                                    >
                                        <LogIn size={13} />
                                        <span>Đăng nhập</span>
                                    </Link>
                                </div>
                            )}

                            {errorMsg && (
                                <div
                                    role="alert"
                                    className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="flex items-start gap-2.5">
                                        <AlertCircle size={18} className="shrink-0 text-rose-600 mt-0.5" aria-hidden="true" />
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

                            {/* Optional Order Attachment */}
                            <OrderPicker
                                mode="ticket"
                                selectedCode={linkedOrderCode}
                                onSelectOrder={handleSelectOrder}
                                compact
                            />

                            {linkedOrderCode && (
                                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-50 border border-blue-200 text-xs font-semibold text-blue-700">
                                    <Package size={13} aria-hidden="true" />
                                    <span>
                                        Đã đính kèm đơn: <strong className="font-mono">{linkedOrderCode}</strong>
                                    </span>
                                    <button
                                        type="button"
                                        onClick={() => setLinkedOrderCode('')}
                                        className="p-0.5 hover:bg-blue-100 rounded text-blue-600 cursor-pointer"
                                        aria-label="Gỡ đơn hàng đính kèm"
                                    >
                                        <X size={13} />
                                    </button>
                                </div>
                            )}

                            {/* Section 1: Sender */}
                            <div className="space-y-4 pt-2 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <User size={15} className="text-blue-600" aria-hidden="true" />
                                    <span>1. Thông tin người gửi</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="ticket-name" className="block text-xs font-semibold text-slate-700">
                                            Họ và tên <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="ticket-name"
                                            type="text"
                                            required
                                            value={formData.name}
                                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                            placeholder="Nhập họ và tên"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="ticket-email" className="block text-xs font-semibold text-slate-700">
                                            Địa chỉ Email <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="ticket-email"
                                            type="email"
                                            required
                                            value={formData.email}
                                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                            placeholder="email@example.com"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="ticket-phone" className="block text-xs font-semibold text-slate-700">
                                            Số điện thoại
                                        </label>
                                        <input
                                            id="ticket-phone"
                                            type="tel"
                                            value={formData.phone}
                                            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                            placeholder="0912345678"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Section 2: Ticket Details */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <FileText size={15} className="text-blue-600" aria-hidden="true" />
                                    <span>2. Chi tiết yêu cầu hỗ trợ</span>
                                </h3>

                                <div className="space-y-1.5">
                                    <label htmlFor="ticket-subject" className="block text-xs font-semibold text-slate-700">
                                        Tiêu đề yêu cầu <span className="text-rose-600">*</span>
                                    </label>
                                    <input
                                        id="ticket-subject"
                                        type="text"
                                        required
                                        value={formData.subject}
                                        onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
                                        placeholder="Tóm tắt ngắn gọn vấn đề cần hỗ trợ"
                                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-medium text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="ticket-content" className="block text-xs font-semibold text-slate-700">
                                        Nội dung chi tiết <span className="text-rose-600">*</span>
                                    </label>
                                    <textarea
                                        id="ticket-content"
                                        required
                                        rows={5}
                                        value={formData.content}
                                        onChange={(e) => setFormData({ ...formData, content: e.target.value })}
                                        placeholder="Mô tả chi tiết tình trạng gặp phải, thời điểm phát sinh và mong muốn hỗ trợ..."
                                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors resize-y"
                                    />
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="ticket-attachment" className="flex items-center justify-between text-xs font-semibold text-slate-700">
                                        <span>Link ảnh hoặc tài liệu đính kèm</span>
                                        <span className="text-[11px] text-slate-500 font-normal">Tùy chọn</span>
                                    </label>
                                    <div className="relative">
                                        <input
                                            id="ticket-attachment"
                                            type="text"
                                            value={formData.attachmentUrl}
                                            onChange={(e) => setFormData({ ...formData, attachmentUrl: e.target.value })}
                                            placeholder="Dán đường dẫn ảnh lỗi hoặc chứng từ liên quan..."
                                            className="w-full pl-3.5 pr-10 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                                        />
                                        <Upload size={16} className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" aria-hidden="true" />
                                    </div>
                                </div>
                            </div>

                            <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <span className="text-xs text-slate-500">
                                    Phiếu hỗ trợ sẽ tự động được phân loại tới đúng chuyên viên phụ trách.
                                </span>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold rounded-xl shadow-sm transition-colors disabled:opacity-50 cursor-pointer"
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

                    {/* Quick Specialized Forms Sidebar */}
                    <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-3">
                            <h2 className="text-sm font-bold text-slate-900">Biểu mẫu chuyên biệt</h2>
                            <p className="text-xs text-slate-600 leading-relaxed">
                                Chọn đúng loại yêu cầu để hồ sơ được chuyển thẳng tới bộ phận chuyên trách nhanh hơn.
                            </p>

                            <div className="space-y-2 pt-1">
                                <Link
                                    href="/user/refund"
                                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-emerald-300 hover:bg-emerald-50/50 transition-colors cursor-pointer"
                                >
                                    <div className="p-2 rounded-lg bg-emerald-50 text-emerald-700 shrink-0">
                                        <RotateCcw size={16} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">Đổi trả & Hoàn tiền</p>
                                        <p className="text-[11px] text-slate-600 truncate">Chọn đơn và nhập tài khoản nhận tiền</p>
                                    </div>
                                </Link>

                                <Link
                                    href="/user/warranty"
                                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-blue-300 hover:bg-blue-50/50 transition-colors cursor-pointer"
                                >
                                    <div className="p-2 rounded-lg bg-blue-50 text-blue-700 shrink-0">
                                        <Shield size={16} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">Bảo hành & Sửa chữa</p>
                                        <p className="text-[11px] text-slate-600 truncate">Chọn thiết bị theo Serial và gửi máy</p>
                                    </div>
                                </Link>

                                <Link
                                    href="/user/complaint"
                                    className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-rose-300 hover:bg-rose-50/50 transition-colors cursor-pointer"
                                >
                                    <div className="p-2 rounded-lg bg-rose-50 text-rose-700 shrink-0">
                                        <AlertTriangle size={16} aria-hidden="true" />
                                    </div>
                                    <div className="min-w-0">
                                        <p className="text-xs font-bold text-slate-900">Khiếu nại dịch vụ</p>
                                        <p className="text-[11px] text-slate-600 truncate">Xử lý ưu tiên với cam kết SLA</p>
                                    </div>
                                </Link>
                            </div>
                        </div>

                        <div className="bg-slate-900 text-white rounded-2xl p-5 space-y-3">
                            <div className="flex items-center gap-2 text-sm font-bold">
                                <MessageSquare size={16} className="text-sky-400" aria-hidden="true" />
                                <span>Cần phản hồi ngay?</span>
                            </div>
                            <p className="text-xs text-slate-300 leading-relaxed">
                                Trò chuyện trực tiếp với Trợ lý AI 24/7 hoặc kết nối chuyên viên qua Live Chat.
                            </p>
                            <Link
                                href="/user/chat"
                                className="inline-flex items-center justify-center gap-2 w-full py-2.5 rounded-xl bg-white hover:bg-slate-100 text-slate-900 text-xs font-semibold transition-colors cursor-pointer"
                            >
                                <span>Mở Live Chat ngay</span>
                                <ArrowRight size={14} />
                            </Link>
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
                <div className="max-w-6xl mx-auto py-10">
                    <div className="h-96 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                </div>
            }
        >
            <NewTicketFormContent />
        </Suspense>
    );
}
