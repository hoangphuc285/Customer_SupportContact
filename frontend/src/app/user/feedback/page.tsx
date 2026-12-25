'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
    Send,
    CheckCircle2,
    AlertCircle,
    Star,
    LogIn,
    Clock,
    ArrowRight,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import { TICKET_STATUS_LABEL, getStoredUser } from '@/components/user/types';

const RATING_LABELS: Record<number, string> = {
    5: 'Rất hài lòng',
    4: 'Hài lòng',
    3: 'Bình thường',
    2: 'Chưa hài lòng',
    1: 'Rất không hài lòng',
};

function FeedbackContent() {
    const searchParams = useSearchParams();
    const urlTicketId = searchParams.get('ticketId') || '';
    const customerId = searchParams.get('customerId') || '';

    const [ticketInput, setTicketInput] = useState(urlTicketId);
    const [myTickets, setMyTickets] = useState<any[]>([]);
    const [rating, setRating] = useState(5);
    const [hoverRating, setHoverRating] = useState<number | null>(null);
    const [message, setMessage] = useState('');
    const [loading, setLoading] = useState(false);
    const [submitted, setSubmitted] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [needsLogin, setNeedsLogin] = useState(false);

    useEffect(() => {
        if (urlTicketId) {
            setTicketInput(urlTicketId);
        }
    }, [urlTicketId]);

    useEffect(() => {
        const loadMyTickets = async () => {
            if (!getAuthToken()) return;
            const u = getStoredUser();
            if (!u) return;
            try {
                const params = new URLSearchParams();
                if (u.email) params.set('email', u.email);
                if (u.customerId || u.id) params.set('customerId', String(u.customerId || u.id));

                const res = await fetch(`${API_BASE}/api/portal/tickets?${params.toString()}`, {
                    headers: getAuthHeaders(),
                });
                if (res.ok) {
                    const data = await res.json();
                    if (Array.isArray(data)) {
                        setMyTickets(data);
                        if (!urlTicketId && data.length > 0) {
                            const preferred =
                                data.find((t: any) => t.status === 'RESOLVED' || t.status === 'CLOSED') || data[0];
                            setTicketInput(String(preferred.ticketCode || preferred.id));
                        }
                    }
                }
            } catch {
                // Allow manual entry
            }
        };
        loadMyTickets();
    }, [urlTicketId]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setNeedsLogin(false);

        if (!ticketInput.trim()) {
            setErrorMsg('Vui lòng chọn hoặc nhập mã phiếu hỗ trợ (VD: TK-659021).');
            return;
        }
        if (!message.trim()) {
            setErrorMsg('Vui lòng nhập nhận xét của bạn.');
            return;
        }

        setLoading(true);
        try {
            const res = await fetch(
                `${API_BASE}/api/portal/tickets/${encodeURIComponent(ticketInput.trim())}/customer-feedback`,
                {
                    method: 'POST',
                    headers: getAuthHeaders(true),
                    body: JSON.stringify({
                        customerId: customerId ? Number(customerId) : null,
                        rating,
                        message: message.trim(),
                    }),
                }
            );

            if (res.status === 401) {
                setNeedsLogin(true);
                setErrorMsg('Vui lòng đăng nhập để gửi đánh giá cho phiếu hỗ trợ.');
                return;
            }

            const data = await res.json().catch(() => null);
            if (res.ok && data?.success !== false) {
                setSubmitted(true);
            } else {
                setErrorMsg(data?.error || data?.message || `Gửi đánh giá thất bại (mã lỗi ${res.status}).`);
            }
        } catch {
            setErrorMsg('Không thể kết nối đến máy chủ. Vui lòng thử lại sau giây lát.');
        } finally {
            setLoading(false);
        }
    };

    const activeRating = hoverRating || rating;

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
                        <span className="text-[#475569] font-semibold">Đánh giá dịch vụ</span>
                    </div>
                    <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight mt-1">
                        Đánh giá chất lượng hỗ trợ
                    </h1>
                    <p className="text-[14px] text-[#64748B] mt-1">
                        Mọi phản hồi của bạn giúp đội ngũ LotusCare nâng cao tốc độ xử lý và chất lượng phục vụ mỗi ngày.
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

            {submitted ? (
                <div className="bg-white p-8 sm:p-10 rounded-2xl shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] border border-slate-200/80 text-center space-y-5 max-w-xl mx-auto">
                    <div className="w-14 h-14 bg-emerald-50 text-[#10B981] border border-emerald-200/80 rounded-2xl flex items-center justify-center mx-auto">
                        <CheckCircle2 size={28} aria-hidden="true" />
                    </div>
                    <div className="space-y-2">
                        <h2 className="text-[22px] font-extrabold text-[#0B1B34] tracking-tight">
                            Cảm ơn bạn đã gửi đánh giá!
                        </h2>
                        <p className="text-[14px] text-[#526077] leading-relaxed">
                            Bạn đã chấm <strong className="text-[#0B1B34]">{rating}/5 sao</strong> ({RATING_LABELS[rating]}) cho phiếu{' '}
                            <span className="font-mono font-bold text-[#2563EB]">#{ticketInput}</span>. Ý kiến của bạn đã được LotusCare ghi nhận để nâng cao chất lượng phục vụ.
                        </p>
                    </div>
                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                        <Link
                            href={`/user/tickets?q=${encodeURIComponent(ticketInput)}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 px-6 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white rounded-lg text-[14px] font-semibold transition-colors shadow-sm"
                        >
                            <span>Xem phiếu hỗ trợ</span>
                            <ArrowRight size={15} />
                        </Link>
                        <Link
                            href="/user/orders"
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 bg-white border border-slate-200 hover:bg-slate-50 text-[#0B1B34] rounded-lg text-[14px] font-semibold transition-colors"
                        >
                            Đơn hàng &amp; Lịch sử
                        </Link>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                    {/* LEFT FORM COLUMN */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] p-6 sm:p-7 space-y-6">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-100">
                            <div>
                                <h2 className="text-[17px] font-bold text-[#0B1B34]">
                                    Khảo sát mức độ hài lòng
                                </h2>
                                <p className="text-[13px] text-[#64748B] mt-0.5">
                                    Chọn phiếu đã được hỗ trợ và chia sẻ cảm nhận của bạn.
                                </p>
                            </div>
                            {ticketInput && (
                                <span className="px-3 py-1 rounded-lg bg-[#EEF4FE] text-[#2563EB] font-mono text-[12.5px] font-bold">
                                    #{ticketInput}
                                </span>
                            )}
                        </div>

                        {errorMsg && (
                            <div
                                role="alert"
                                className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[13.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                                <div className="flex items-start gap-2.5">
                                    <AlertCircle size={17} className="shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                                    <span>{errorMsg}</span>
                                </div>
                                {needsLogin && (
                                    <Link
                                        href="/login"
                                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold whitespace-nowrap shrink-0"
                                    >
                                        <LogIn size={13} />
                                        <span>Đăng nhập</span>
                                    </Link>
                                )}
                            </div>
                        )}

                        <form onSubmit={handleSubmit} className="space-y-5">
                            {myTickets.length > 0 && (
                                <div className="space-y-1.5">
                                    <label htmlFor="feedback-ticket-select" className="block text-[13px] font-semibold text-[#334155]">
                                        Chọn nhanh từ phiếu hỗ trợ của bạn
                                    </label>
                                    <select
                                        id="feedback-ticket-select"
                                        value={ticketInput}
                                        onChange={(e) => setTicketInput(e.target.value)}
                                        className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] cursor-pointer"
                                    >
                                        {myTickets.map((t) => (
                                            <option key={t.id} value={t.ticketCode || String(t.id)}>
                                                #{t.ticketCode || t.id} ({TICKET_STATUS_LABEL[t.status] || t.status}) — {t.subject || 'Phiếu hỗ trợ'}
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div className="space-y-1.5">
                                <label htmlFor="feedback-ticket-code" className="block text-[13px] font-semibold text-[#334155]">
                                    Mã phiếu hỗ trợ <span className="text-rose-600">*</span>
                                </label>
                                <input
                                    id="feedback-ticket-code"
                                    type="text"
                                    required
                                    placeholder="VD: TK-659021"
                                    value={ticketInput}
                                    onChange={(e) => setTicketInput(e.target.value)}
                                    className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-mono font-semibold text-[#0B1B34] placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                />
                            </div>

                            <div className="space-y-2.5 text-center p-5 bg-[#F4F7FB] rounded-2xl border border-slate-200/70">
                                <span className="block text-[13px] font-semibold text-[#334155]">
                                    Chấm điểm mức độ hài lòng (1 – 5 sao)
                                </span>
                                <div className="flex items-center justify-center gap-2 py-1" role="radiogroup" aria-label="Chọn số sao">
                                    {[1, 2, 3, 4, 5].map((star) => (
                                        <button
                                            key={star}
                                            type="button"
                                            role="radio"
                                            aria-checked={rating === star}
                                            aria-label={`${star} sao - ${RATING_LABELS[star]}`}
                                            onClick={() => setRating(star)}
                                            onMouseEnter={() => setHoverRating(star)}
                                            onMouseLeave={() => setHoverRating(null)}
                                            className="p-2 rounded-xl transition-colors hover:bg-white cursor-pointer"
                                        >
                                            <Star
                                                size={30}
                                                className={`transition-colors ${
                                                    star <= activeRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                                                }`}
                                            />
                                        </button>
                                    ))}
                                </div>
                                <span className="inline-block px-3 py-1 rounded-full bg-white border border-slate-200/80 text-[13px] font-bold text-[#0B1B34]">
                                    {activeRating}/5 sao — {RATING_LABELS[activeRating]}
                                </span>
                            </div>

                            <div className="space-y-1.5">
                                <label htmlFor="feedback-message" className="block text-[13px] font-semibold text-[#334155]">
                                    Nhận xét &amp; góp ý <span className="text-rose-600">*</span>
                                </label>
                                <textarea
                                    id="feedback-message"
                                    rows={4}
                                    required
                                    placeholder="Chia sẻ cảm nhận của bạn về thời gian xử lý, chất lượng giải đáp và thái độ phục vụ..."
                                    value={message}
                                    onChange={(e) => setMessage(e.target.value)}
                                    className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors resize-y"
                                />
                            </div>

                            <div className="pt-2 flex justify-end">
                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto px-6 py-2.5 bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold rounded-lg text-[14px] inline-flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                                >
                                    <Send size={15} />
                                    <span>{loading ? 'Đang gửi đánh giá...' : 'Gửi đánh giá'}</span>
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* RIGHT SIDEBAR */}
                    <aside className="lg:col-span-4 space-y-5">
                        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] p-6 space-y-3">
                            <h3 className="text-[16px] font-bold text-[#0B1B34]">Ý kiến của bạn rất quan trọng</h3>
                            <ul className="space-y-2.5 text-[13px] text-[#526077] leading-relaxed">
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" />
                                    <span>Điểm đánh giá được tính trực tiếp vào chỉ số chất lượng của chuyên viên xử lý.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" />
                                    <span>Các đánh giá chưa hài lòng sẽ được Trưởng nhóm Chăm sóc khách hàng rà soát và liên hệ lại.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" />
                                    <span>Mọi góp ý giúp hoàn thiện dịch vụ hậu mãi của LotusCare tốt hơn.</span>
                                </li>
                            </ul>
                        </div>

                        <div className="bg-[#E3ECFD] border border-[#D2E1FC] rounded-2xl p-6">
                            <h3 className="text-[16.5px] font-bold text-[#0B1B34]">Vấn đề vẫn chưa được xử lý?</h3>
                            <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                                Liên hệ trực tiếp chuyên viên hoặc gửi khiếu nại ưu tiên để chúng tôi hỗ trợ ngay.
                            </p>
                            <div className="mt-4 flex flex-wrap gap-2.5">
                                <Link
                                    href="/user/chat"
                                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-white hover:bg-slate-50 text-[#2563EB] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors"
                                >
                                    Chat ngay
                                </Link>
                                <Link
                                    href="/user/complaint"
                                    className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13.5px] font-semibold transition-colors"
                                >
                                    Gửi khiếu nại
                                </Link>
                            </div>
                        </div>
                    </aside>
                </div>
            )}
        </div>
    );
}

export default function UserFeedbackPage() {
    return (
        <Suspense
            fallback={
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center text-[14px] text-[#64748B]">
                    Đang tải biểu mẫu đánh giá...
                </div>
            }
        >
            <FeedbackContent />
        </Suspense>
    );
}
