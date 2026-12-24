'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { EditorialPageHeader } from '@/components/user/EditorialHeader';
import {
    Send,
    CheckCircle2,
    AlertCircle,
    Star,
    LogIn,
    ArrowLeft,
    MessageSquareHeart,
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

function FeedbackForm() {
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
                // Khách có thể nhập mã thủ công
            }
        };
        loadMyTickets();
    }, [urlTicketId]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setNeedsLogin(false);

        if (!ticketInput.trim()) {
            setErrorMsg('Vui lòng chọn hoặc nhập mã vé hỗ trợ (ví dụ: TK-659021).');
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

    if (submitted) {
        return (
            <div className="bg-white p-8 sm:p-10 rounded-2xl shadow-sm border border-emerald-200 text-center space-y-5 max-w-md w-full">
                <div className="w-16 h-16 bg-emerald-50 text-emerald-600 border border-emerald-100 rounded-2xl flex items-center justify-center mx-auto">
                    <CheckCircle2 size={32} aria-hidden="true" />
                </div>
                <div className="space-y-2">
                    <h2 className="text-xl font-bold text-[#0F1115] tracking-tight">
                        Cảm ơn bạn đã gửi đánh giá!
                    </h2>
                    <p className="text-sm text-[#5C606C] leading-relaxed">
                        Bạn đã chấm <strong>{rating}/5 sao</strong> ({RATING_LABELS[rating]}). Ý kiến của bạn giúp LotusCare cải thiện chất lượng phục vụ mỗi ngày.
                    </p>
                </div>
                <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
                    <Link
                        href={`/user/tickets?q=${encodeURIComponent(ticketInput)}`}
                        className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 bg-[#5B3DF5] hover:bg-[#4C30DC] text-white rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                    >
                        Xem vé hỗ trợ
                    </Link>
                    <Link
                        href="/user/orders"
                        className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 bg-white border border-[#EAECEF] hover:bg-[#FCFCFD] text-slate-700 rounded-xl text-sm font-semibold transition-colors cursor-pointer"
                    >
                        Lịch sử đơn hàng
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full max-w-lg space-y-4">
            <Link
                href="/user"
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#5C606C] hover:text-[#5B3DF5] transition-colors cursor-pointer"
            >
                <ArrowLeft size={14} />
                <span>Quay lại trang chủ</span>
            </Link>

            <div className="bg-white p-6 sm:p-8 rounded-2xl shadow-sm border border-[#EAECEF] space-y-6">
                <div className="text-center space-y-2">
                    <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-[#F4F3FF] text-[#4C30DC] border border-[#DDD6FE]">
                        <MessageSquareHeart size={14} aria-hidden="true" />
                        <span>Khảo sát mức độ hài lòng</span>
                    </div>
                    <h1 className="text-2xl font-bold text-[#0F1115] tracking-tight">
                        Đánh giá chất lượng hỗ trợ
                    </h1>
                    {ticketInput && (
                        <p className="text-xs font-medium text-[#5C606C]">
                            Phiếu đang đánh giá:{' '}
                            <span className="font-mono text-[#4C30DC] font-bold">{ticketInput}</span>
                        </p>
                    )}
                </div>

                {errorMsg && (
                    <div
                        role="alert"
                        className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
                    >
                        <div className="flex items-start gap-2">
                            <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-600" aria-hidden="true" />
                            <span>{errorMsg}</span>
                        </div>
                        {needsLogin && (
                            <Link
                                href="/login"
                                className="inline-flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                            >
                                <LogIn size={12} />
                                <span>Đăng nhập</span>
                            </Link>
                        )}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                    {myTickets.length > 0 && (
                        <div className="space-y-1.5">
                            <label htmlFor="feedback-ticket-select" className="block text-xs font-semibold text-slate-700">
                                Chọn phiếu hỗ trợ của bạn
                            </label>
                            <select
                                id="feedback-ticket-select"
                                value={ticketInput}
                                onChange={(e) => setTicketInput(e.target.value)}
                                className="w-full px-3.5 py-2.5 bg-[#FCFCFD] border border-[#EAECEF] rounded-xl text-sm text-[#0F1115] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/15 focus:border-[#5B3DF5] cursor-pointer"
                            >
                                {myTickets.map((t) => (
                                    <option key={t.id} value={t.ticketCode || String(t.id)}>
                                        {t.ticketCode || t.id} ({TICKET_STATUS_LABEL[t.status] || t.status}) — {t.subject || 'Phiếu hỗ trợ'}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    <div className="space-y-1.5">
                        <label htmlFor="feedback-ticket-code" className="block text-xs font-semibold text-slate-700">
                            Mã phiếu hỗ trợ <span className="text-rose-600">*</span>
                        </label>
                        <input
                            id="feedback-ticket-code"
                            type="text"
                            required
                            placeholder="Ví dụ: TK-659021"
                            value={ticketInput}
                            onChange={(e) => setTicketInput(e.target.value)}
                            className="w-full px-3.5 py-2.5 bg-[#FCFCFD] border border-[#EAECEF] rounded-xl text-sm font-mono font-semibold text-[#0F1115] placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/15 focus:border-[#5B3DF5] transition-colors"
                        />
                    </div>

                    <div className="space-y-2 text-center p-4 bg-[#FCFCFD] rounded-2xl border border-[#EAECEF]">
                        <span className="block text-xs font-semibold text-slate-700">
                            Chấm điểm mức độ hài lòng (1 – 5 sao)
                        </span>
                        <div className="flex items-center justify-center gap-1.5 py-1" role="radiogroup" aria-label="Chọn số sao">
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
                                    className="p-1.5 rounded-lg transition-colors hover:bg-amber-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 cursor-pointer"
                                >
                                    <Star
                                        size={28}
                                        className={`transition-colors ${
                                            star <= activeRating ? 'fill-amber-400 text-amber-500' : 'text-slate-300'
                                        }`}
                                    />
                                </button>
                            ))}
                        </div>
                        <span className="block text-xs font-semibold text-amber-700">
                            {activeRating}/5 sao — {RATING_LABELS[activeRating]}
                        </span>
                    </div>

                    <div className="space-y-1.5">
                        <label htmlFor="feedback-message" className="block text-xs font-semibold text-slate-700">
                            Nhận xét & góp ý <span className="text-rose-600">*</span>
                        </label>
                        <textarea
                            id="feedback-message"
                            rows={4}
                            required
                            placeholder="Chia sẻ cảm nhận của bạn về thời gian xử lý và thái độ phục vụ..."
                            value={message}
                            onChange={(e) => setMessage(e.target.value)}
                            className="w-full px-3.5 py-2.5 bg-[#FCFCFD] border border-[#EAECEF] rounded-xl text-sm text-[#0F1115] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#5B3DF5]/15 focus:border-[#5B3DF5] transition-colors resize-y"
                        />
                    </div>

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3 bg-[#5B3DF5] hover:bg-[#4C30DC] text-white font-semibold rounded-xl text-sm flex items-center justify-center gap-2 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                        <Send size={15} />
                        <span>{loading ? 'Đang gửi đánh giá...' : 'Gửi đánh giá'}</span>
                    </button>
                </form>
            </div>
        </div>
    );
}

export default function UserFeedbackPage() {
    return (
        <div className="pb-14">
            <EditorialPageHeader
                crumb="Đánh giá dịch vụ"
                badge="Khảo sát hài lòng"
                badgeIcon={MessageSquareHeart}
                title="Đánh giá chất lượng"
                accentTitle="hỗ trợ LotusCare."
                description="Mọi phản hồi của bạn giúp đội ngũ CSKH cải thiện thời gian và trải nghiệm phục vụ mỗi ngày."
            />
            <div className="px-6 sm:px-10 lg:px-14 py-12 flex items-center justify-center">
                <Suspense
                    fallback={
                        <div className="w-full max-w-lg h-96 rounded-[18px] bg-white border border-[#EAECEF] animate-pulse" />
                    }
                >
                    <FeedbackForm />
                </Suspense>
            </div>
        </div>
    );
}
