'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    MessageSquare,
    Search,
    ArrowRight,
    RotateCcw,
    Shield,
    AlertTriangle,
    Package,
    ChevronDown,
    Ticket,
    FileText,
    ShieldCheck,
    Clock,
    LogIn,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import StatusBadge from '@/components/user/StatusBadge';
import {
    PortalOrder,
    ORDER_STATUS_LABEL,
    formatDateVi,
    formatVnd,
    getStoredUser,
} from '@/components/user/types';

const QUICK_SERVICES = [
    {
        href: '/user/orders',
        title: 'Đơn hàng & Lịch sử',
        desc: 'Xem toàn bộ đơn đã mua, tiến độ hoàn tiền, bảo hành và khiếu nại ở một nơi.',
        icon: Package,
        iconBg: 'bg-blue-50 text-blue-600',
        borderHover: 'hover:border-blue-300',
    },
    {
        href: '/user/refund',
        title: 'Đổi trả & Hoàn tiền',
        desc: 'Chọn đơn hàng cần hoàn, đính kèm bằng chứng và theo dõi xét duyệt nhanh chóng.',
        icon: RotateCcw,
        iconBg: 'bg-emerald-50 text-emerald-600',
        borderHover: 'hover:border-emerald-300',
    },
    {
        href: '/user/warranty',
        title: 'Bảo hành & Sửa chữa',
        desc: 'Chọn thiết bị còn hạn bảo hành theo Serial và đăng ký gửi máy dễ dàng.',
        icon: Shield,
        iconBg: 'bg-indigo-50 text-indigo-600',
        borderHover: 'hover:border-indigo-300',
    },
    {
        href: '/user/complaint',
        title: 'Khiếu nại & Phản ánh',
        desc: 'Gắn đơn hàng hoặc mã vé gặp sự cố để được ưu tiên xử lý đúng thời hạn cam kết.',
        icon: AlertTriangle,
        iconBg: 'bg-rose-50 text-rose-600',
        borderHover: 'hover:border-rose-300',
    },
];

const FAQS_TOP = [
    {
        q: 'Tôi muốn yêu cầu hoàn tiền đơn hàng thì cần chuẩn bị gì?',
        a: 'Bạn chỉ cần đăng nhập và vào mục Hoàn tiền, chọn trực tiếp đơn hàng trong danh sách, nêu rõ lý do và đính kèm link ảnh bằng chứng (nếu có). Thời gian đối soát và hoàn tiền thông thường là 24–48 giờ làm việc.',
    },
    {
        q: 'Chính sách bảo hành thiết bị tại LotusCare như thế nào?',
        a: 'Thiết bị chính hãng được bảo hành theo số Serial Number từ 12–24 tháng. Hỗ trợ đổi mới lỗi nhà sản xuất theo chính sách và theo dõi tiến độ sửa chữa trực tiếp trong mục Đơn hàng & Lịch sử.',
    },
    {
        q: 'Nếu giao hàng trễ hoặc gặp vấn đề phục vụ, tôi gửi phản ánh ở đâu?',
        a: 'Chọn mục Khiếu nại & Phản ánh, chọn đơn hàng hoặc vé liên quan và mô tả sự cố. Hệ thống tự phân chuyển đúng bộ phận phụ trách và cam kết phản hồi đúng hạn SLA.',
    },
    {
        q: 'Làm sao để theo dõi tiến trình xử lý yêu cầu đã gửi?',
        a: 'Mỗi yêu cầu đều có một mã riêng (DH-..., TK-..., REF-..., WAR-..., CMP-...). Bạn có thể xem toàn bộ trong mục Đơn hàng & Lịch sử hoặc dán mã vé vào ô tìm kiếm phía trên.',
    },
];

export default function UserPortalHomePage() {
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [expandedFaq, setExpandedFaq] = useState<number | null>(0);
    const [summary, setSummary] = useState({ orders: 0, refunds: 0, warranties: 0, complaints: 0, tickets: 0 });
    const [recentOrders, setRecentOrders] = useState<PortalOrder[]>([]);
    const [loadingSummary, setLoadingSummary] = useState(false);

    useEffect(() => {
        const u = getStoredUser();
        setUser(u);
        const token = getAuthToken();
        if (!token) return;

        setLoadingSummary(true);
        const headers = getAuthHeaders();
        Promise.all([
            fetch(`${API_BASE}/api/portal/orders`, { headers }).then((r) => (r.ok ? r.json() : [])),
            fetch(`${API_BASE}/api/portal/refunds`, { headers }).then((r) => (r.ok ? r.json() : [])),
            fetch(`${API_BASE}/api/portal/warranties`, { headers }).then((r) => (r.ok ? r.json() : [])),
            fetch(`${API_BASE}/api/portal/complaints`, { headers }).then((r) => (r.ok ? r.json() : [])),
            fetch(`${API_BASE}/api/portal/tickets`, { headers }).then((r) => (r.ok ? r.json() : [])),
        ])
            .then(([o, rf, w, c, t]) => {
                const oArr = Array.isArray(o) ? o : [];
                setRecentOrders(oArr.slice(0, 3));
                setSummary({
                    orders: oArr.length,
                    refunds: Array.isArray(rf) ? rf.length : 0,
                    warranties: Array.isArray(w) ? w.length : 0,
                    complaints: Array.isArray(c) ? c.length : 0,
                    tickets: Array.isArray(t) ? t.length : 0,
                });
            })
            .catch(() => {})
            .finally(() => setLoadingSummary(false));
    }, []);

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        const q = searchQuery.trim();
        if (!q) return;
        router.push(`/user/tickets?q=${encodeURIComponent(q)}`);
    };

    return (
        <div className="space-y-12 pb-12">
            {/* HERO SECTION */}
            <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-blue-700 via-blue-800 to-slate-900 text-white p-7 sm:p-10 lg:p-14 shadow-lg">
                <div
                    className="absolute -top-24 -right-24 w-80 h-80 rounded-full bg-sky-400/20 blur-3xl pointer-events-none"
                    aria-hidden="true"
                />
                <div
                    className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-orange-400/15 blur-3xl pointer-events-none"
                    aria-hidden="true"
                />

                <div className="relative max-w-3xl space-y-6">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/20 text-xs font-semibold">
                        <span className="w-2 h-2 rounded-full bg-emerald-400" aria-hidden="true" />
                        <span>Trung tâm Hỗ trợ &amp; Hậu mãi LotusCare</span>
                    </div>

                    <h1 className="text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight leading-[1.15]">
                        {user
                            ? `Xin chào ${user.fullName || user.name || ''}, chúng tôi có thể giúp gì?`
                            : 'Chúng tôi có thể hỗ trợ gì cho bạn hôm nay?'}
                    </h1>

                    <p className="text-sm sm:text-base text-blue-100 leading-relaxed max-w-2xl">
                        Theo dõi đơn hàng, yêu cầu hoàn tiền, bảo hành thiết bị, gửi khiếu nại và trò chuyện cùng chuyên viên 24/7.
                    </p>

                    <form onSubmit={handleSearch} className="flex flex-col sm:flex-row gap-2.5 max-w-2xl pt-1">
                        <div className="relative flex-1">
                            <Search
                                size={18}
                                className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-400"
                                aria-hidden="true"
                            />
                            <input
                                type="search"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                aria-label="Tìm mã vé hoặc chủ đề hỗ trợ"
                                placeholder="Nhập mã vé (vd: TK-882194) hoặc nội dung cần tra cứu..."
                                className="w-full pl-11 pr-4 py-3.5 rounded-2xl bg-white text-slate-900 placeholder:text-slate-400 text-sm font-medium focus:outline-none focus:ring-4 focus:ring-sky-400/30 shadow-sm"
                            />
                        </div>
                        <button
                            type="submit"
                            className="px-6 py-3.5 rounded-2xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-bold transition-colors whitespace-nowrap shadow-sm cursor-pointer inline-flex items-center justify-center gap-2"
                        >
                            <span>Tra cứu</span>
                            <ArrowRight size={16} />
                        </button>
                    </form>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-blue-100 pt-1">
                        <span className="inline-flex items-center gap-1.5">
                            <ShieldCheck size={14} className="text-emerald-300" /> Bảo vệ quyền lợi khách hàng
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                            <Clock size={14} className="text-sky-300" /> Hoàn tiền dự kiến 24–48 giờ
                        </span>
                    </div>
                </div>
            </section>

            {/* LOGGED-IN PERSONAL OVERVIEW */}
            {user ? (
                <section className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-lg font-bold text-slate-900">Tổng quan tài khoản của bạn</h2>
                        <Link
                            href="/user/orders"
                            className="text-sm font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                        >
                            <span>Xem tất cả</span>
                            <ArrowRight size={14} />
                        </Link>
                    </div>
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
                        {[
                            { label: 'Đơn hàng', value: summary.orders, href: '/user/orders?tab=orders', icon: Package, tone: 'text-blue-600 bg-blue-50' },
                            { label: 'Hoàn tiền', value: summary.refunds, href: '/user/orders?tab=refunds', icon: RotateCcw, tone: 'text-emerald-600 bg-emerald-50' },
                            { label: 'Bảo hành', value: summary.warranties, href: '/user/orders?tab=warranties', icon: Shield, tone: 'text-indigo-600 bg-indigo-50' },
                            { label: 'Khiếu nại', value: summary.complaints, href: '/user/orders?tab=complaints', icon: AlertTriangle, tone: 'text-rose-600 bg-rose-50' },
                            { label: 'Vé hỗ trợ', value: summary.tickets, href: '/user/tickets', icon: Ticket, tone: 'text-slate-700 bg-slate-100' },
                        ].map((s) => {
                            const Icon = s.icon;
                            return (
                                <Link
                                    key={s.label}
                                    href={s.href}
                                    className="p-4 rounded-2xl bg-white border border-slate-200 hover:border-blue-300 hover:shadow-sm transition-all duration-200 cursor-pointer flex items-center justify-between gap-3"
                                >
                                    <div>
                                        <p className="text-xs font-medium text-slate-600">{s.label}</p>
                                        <p className="text-2xl font-bold text-slate-900 font-mono tabular-nums mt-0.5">
                                            {loadingSummary ? '—' : s.value}
                                        </p>
                                    </div>
                                    <div className={`p-2.5 rounded-xl shrink-0 ${s.tone}`}>
                                        <Icon size={18} />
                                    </div>
                                </Link>
                            );
                        })}
                    </div>
                </section>
            ) : (
                <section className="p-5 sm:p-6 rounded-2xl bg-white border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm">
                    <div className="space-y-1">
                        <h2 className="text-base font-bold text-slate-900">Đăng nhập để theo dõi toàn bộ đơn hàng của bạn</h2>
                        <p className="text-sm text-slate-600">
                            Xem lịch sử mua hàng, bảo hành, hoàn tiền và chọn nhanh đơn hàng khi gửi yêu cầu.
                        </p>
                    </div>
                    <Link
                        href="/login"
                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                        <LogIn size={16} />
                        <span>Đăng nhập</span>
                    </Link>
                </section>
            )}

            {/* QUICK SERVICES */}
            <section className="space-y-4">
                <h2 className="text-lg font-bold text-slate-900">Dịch vụ khách hàng</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {QUICK_SERVICES.map((svc) => {
                        const Icon = svc.icon;
                        return (
                            <Link
                                key={svc.href}
                                href={svc.href}
                                className={`group p-6 rounded-2xl bg-white border border-slate-200 shadow-sm ${svc.borderHover} hover:shadow-md transition-all duration-200 cursor-pointer flex flex-col justify-between gap-4`}
                            >
                                <div className="space-y-3">
                                    <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${svc.iconBg}`}>
                                        <Icon size={21} />
                                    </div>
                                    <h3 className="text-base font-bold text-slate-900 group-hover:text-blue-700 transition-colors">
                                        {svc.title}
                                    </h3>
                                    <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">{svc.desc}</p>
                                </div>
                                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-blue-600">
                                    <span>Mở ngay</span>
                                    <ArrowRight size={13} />
                                </span>
                            </Link>
                        );
                    })}
                </div>
            </section>

            {/* RECENT ORDERS PREVIEW */}
            {user && recentOrders.length > 0 && (
                <section className="space-y-4">
                    <div className="flex items-center justify-between gap-2">
                        <h2 className="text-lg font-bold text-slate-900">Đơn hàng gần đây</h2>
                        <Link
                            href="/user/orders?tab=orders"
                            className="text-sm font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
                        >
                            <span>Xem đầy đủ</span>
                            <ArrowRight size={14} />
                        </Link>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {recentOrders.map((o) => {
                            const firstItem = o.items?.[0];
                            return (
                                <article
                                    key={o.id}
                                    className="p-5 rounded-2xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between gap-4"
                                >
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-sm font-bold text-slate-900">{o.orderCode}</span>
                                            <StatusBadge status={o.status} label={ORDER_STATUS_LABEL[o.status] || o.status} />
                                        </div>
                                        <p className="text-sm font-medium text-slate-800 line-clamp-2">
                                            {firstItem?.productName || 'Sản phẩm trong đơn hàng'}
                                        </p>
                                        <div className="flex items-center justify-between text-xs text-slate-600">
                                            <span>{formatDateVi(o.orderedAt)}</span>
                                            <span className="font-mono font-bold text-slate-900 tabular-nums">
                                                {formatVnd(o.totalAmount)}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="pt-3 border-t border-slate-100 flex items-center gap-2">
                                        <Link
                                            href={`/user/refund?orderCode=${encodeURIComponent(o.orderCode)}&amount=${encodeURIComponent(String(o.totalAmount || 0))}`}
                                            className="flex-1 text-center px-3 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors"
                                        >
                                            Hoàn tiền
                                        </Link>
                                        <Link
                                            href={`/user/warranty?orderCode=${encodeURIComponent(o.orderCode)}${firstItem?.serialNumber ? `&serial=${encodeURIComponent(firstItem.serialNumber)}` : ''}`}
                                            className="flex-1 text-center px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-800 text-xs font-semibold transition-colors"
                                        >
                                            Bảo hành
                                        </Link>
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                </section>
            )}

            {/* FAQ & CONTACT */}
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                <div className="lg:col-span-8 space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-bold text-slate-900">Câu hỏi thường gặp</h2>
                        <Link href="/user/faq" className="text-xs font-semibold text-blue-600 hover:underline">
                            Xem tất cả
                        </Link>
                    </div>
                    <div className="space-y-2.5">
                        {FAQS_TOP.map((faq, idx) => {
                            const open = expandedFaq === idx;
                            return (
                                <div key={faq.q} className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                                    <button
                                        type="button"
                                        onClick={() => setExpandedFaq(open ? null : idx)}
                                        aria-expanded={open}
                                        className="w-full px-5 py-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors cursor-pointer"
                                    >
                                        <span className="text-sm font-semibold text-slate-900">{faq.q}</span>
                                        <ChevronDown
                                            size={18}
                                            className={`text-slate-400 shrink-0 transition-transform duration-200 ${
                                                open ? 'rotate-180 text-blue-600' : ''
                                            }`}
                                        />
                                    </button>
                                    {open && (
                                        <div className="px-5 pb-4 text-sm text-slate-600 leading-relaxed border-t border-slate-100 pt-3">
                                            {faq.a}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>

                <aside className="lg:col-span-4 bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                    <h2 className="text-base font-bold text-slate-900">Cần hỗ trợ trực tiếp?</h2>
                    <p className="text-sm text-slate-600 leading-relaxed">
                        Nếu chưa tìm được câu trả lời phù hợp, hãy gửi phiếu hỗ trợ hoặc nhắn tin ngay với đội ngũ LotusCare.
                    </p>
                    <div className="space-y-2.5 pt-1">
                        <Link
                            href="/user/chat"
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                        >
                            <MessageSquare size={16} />
                            <span>Trò chuyện trực tuyến</span>
                        </Link>
                        <Link
                            href="/user/new"
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-800 text-sm font-semibold transition-colors cursor-pointer"
                        >
                            <FileText size={16} />
                            <span>Gửi phiếu yêu cầu mới</span>
                        </Link>
                    </div>
                </aside>
            </section>
        </div>
    );
}
