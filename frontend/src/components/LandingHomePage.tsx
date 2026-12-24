'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    Search,
    Package,
    RotateCcw,
    ShieldCheck,
    AlertTriangle,
    MessageSquare,
    FileText,
    Clock,
    Mail,
    Phone,
    Send,
    CheckCircle2,
    AlertCircle,
    ArrowRight,
    ChevronDown,
    LogIn,
    Menu,
    X,
    HelpCircle,
    type LucideIcon,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import { getStoredUser } from '@/components/user/types';
import { LotusLogoMark } from '@/components/BrandLogo';

interface DropdownItem {
    href: string;
    label: string;
    desc: string;
    icon: LucideIcon;
}

const NAV_DROPDOWNS: Record<'services' | 'solutions' | 'resources', { label: string; items: DropdownItem[] }> = {
    services: {
        label: 'Dịch vụ',
        items: [
            { href: '/user/orders', label: 'Đơn hàng & Lịch sử', desc: 'Tra cứu toàn bộ đơn mua và tiến trình', icon: Package },
            { href: '/user/refund', label: 'Đổi trả & Hoàn tiền', desc: 'Hoàn tiền nhanh trong 24–48 giờ', icon: RotateCcw },
            { href: '/user/warranty', label: 'Bảo hành thiết bị', desc: 'Kiểm tra serial và gửi bảo hành', icon: ShieldCheck },
            { href: '/user/complaint', label: 'Khiếu nại dịch vụ', desc: 'Ưu tiên xử lý đúng cam kết SLA', icon: AlertTriangle },
        ],
    },
    solutions: {
        label: 'Hỗ trợ',
        items: [
            { href: '/user/chat', label: 'Live Chat 24/7', desc: 'Trò chuyện cùng AI và chuyên viên', icon: MessageSquare },
            { href: '/user/new', label: 'Gửi phiếu yêu cầu', desc: 'Tạo ticket mới có mã theo dõi', icon: FileText },
            { href: '/user/tickets', label: 'Theo dõi vé hỗ trợ', desc: 'Xem trạng thái xử lý theo thời gian thực', icon: Clock },
        ],
    },
    resources: {
        label: 'Tài nguyên',
        items: [
            { href: '/user/faq', label: 'Trung tâm trợ giúp', desc: 'Câu hỏi thường gặp và chính sách', icon: HelpCircle },
            { href: '/user/feedback', label: 'Đánh giá dịch vụ', desc: 'Gửi phản hồi chất lượng hỗ trợ', icon: CheckCircle2 },
            { href: '/staff/login', label: 'Cổng nhân viên', desc: 'Đăng nhập bàn làm việc CSKH nội bộ', icon: ShieldCheck },
        ],
    },
};

const SERVICES_BG_IMAGE_URL = '/images/botanical-bg.jpg';

const CORE_SERVICES = [
    {
        href: '/user/orders',
        title: 'Đơn hàng & Vận chuyển',
        desc: 'Theo dõi hành trình giao nhận, mã vận đơn và hóa đơn mua hàng.',
        icon: Package,
        iconBg: 'bg-blue-50 text-blue-600',
    },
    {
        href: '/user/refund',
        title: 'Đổi trả & Hoàn tiền',
        desc: 'Gửi yêu cầu hoàn tiền trực tiếp từ đơn hàng, xử lý trong 24–48h.',
        icon: RotateCcw,
        iconBg: 'bg-emerald-50 text-emerald-600',
    },
    {
        href: '/user/warranty',
        title: 'Bảo hành chính hãng',
        desc: 'Tra cứu hạn bảo hành theo số Serial và đặt lịch kiểm định.',
        icon: ShieldCheck,
        iconBg: 'bg-sky-50 text-sky-600',
    },
    {
        href: '/user/complaint',
        title: 'Khiếu nại & Phản ánh',
        desc: 'Ghi nhận sự cố đơn hàng hoặc chất lượng phục vụ để xử lý ưu tiên.',
        icon: AlertTriangle,
        iconBg: 'bg-orange-50 text-orange-600',
    },
];

const QUICK_FAQS = [
    {
        q: 'Thời gian hoàn tiền về tài khoản mất bao lâu?',
        a: 'Sau khi yêu cầu được phê duyệt, tiền sẽ được hoàn về phương thức thanh toán ban đầu trong vòng 24–48 giờ làm việc.',
    },
    {
        q: 'Cách kiểm tra thời hạn bảo hành theo số Serial?',
        a: 'Truy cập mục Bảo hành chính hãng, chọn thiết bị từ đơn hàng của bạn hoặc nhập số Serial (SN-...) để xem chi tiết.',
    },
    {
        q: 'Làm sao theo dõi tiến độ phiếu hỗ trợ đã gửi?',
        a: 'Nhập mã phiếu (TK-...) vào thanh tra cứu ở đầu trang hoặc mở mục Theo dõi vé hỗ trợ để xem phản hồi mới nhất.',
    },
];

const TOPIC_OPTIONS = [
    { value: 'GENERAL', label: 'Câu hỏi sản phẩm & dịch vụ' },
    { value: 'ORDER_STATUS', label: 'Tra cứu trạng thái đơn hàng' },
    { value: 'REFUND', label: 'Đổi trả & Hoàn tiền' },
    { value: 'WARRANTY', label: 'Bảo hành & Sửa chữa' },
    { value: 'COMPLAINT', label: 'Khiếu nại & Phản ánh' },
];

export default function LandingHomePage() {
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [openDropdown, setOpenDropdown] = useState<null | 'services' | 'solutions' | 'resources'>(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const navRef = useRef<HTMLDivElement>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);

    // Form state (mapped to real POST /api/portal/tickets)
    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [orderCode, setOrderCode] = useState('');
    const [topic, setTopic] = useState('GENERAL');
    const [message, setMessage] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [createdTicket, setCreatedTicket] = useState<{ ticketCode: string; subject: string } | null>(null);

    useEffect(() => {
        const stored = getStoredUser();
        if (stored) {
            setUser(stored);
            setName((prev) => prev || stored.fullName || stored.name || '');
            setEmail((prev) => prev || stored.email || '');
        }
    }, []);

    useEffect(() => {
        const onClickOutside = (e: MouseEvent) => {
            if (navRef.current && !navRef.current.contains(e.target as Node)) {
                setOpenDropdown(null);
            }
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setOpenDropdown(null);
                setMobileMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onClickOutside);
            document.removeEventListener('keydown', onKey);
        };
    }, []);

    const handleQuickLookup = (e: React.FormEvent) => {
        e.preventDefault();
        const q = searchQuery.trim();
        if (!q) {
            router.push('/user/tickets');
            return;
        }
        if (/^DH-/i.test(q)) {
            router.push(`/user/orders?q=${encodeURIComponent(q.toUpperCase())}`);
            return;
        }
        if (/^TK-/i.test(q)) {
            router.push(`/user/tickets?q=${encodeURIComponent(q.toUpperCase())}`);
            return;
        }
        router.push(`/user/faq?q=${encodeURIComponent(q)}`);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setNeedsLogin(false);

        if (!name.trim() || !email.trim() || !message.trim()) {
            setErrorMsg('Vui lòng điền đầy đủ Họ tên, Email và Nội dung.');
            return;
        }

        const token = getAuthToken();
        if (!token) {
            setNeedsLogin(true);
            setErrorMsg('Vui lòng đăng nhập để hệ thống tạo phiếu hỗ trợ và theo dõi tiến trình phản hồi.');
            return;
        }

        setSubmitting(true);
        const topicLabel = TOPIC_OPTIONS.find((t) => t.value === topic)?.label || 'Hỗ trợ khách hàng';
        const cleanOrder = orderCode.trim().toUpperCase();
        const subject = cleanOrder ? `[${cleanOrder}] ${topicLabel}` : topicLabel;
        const content = cleanOrder
            ? `${message.trim()}\n\nMã đơn hàng liên kết: ${cleanOrder}`
            : message.trim();

        try {
            const res = await fetch(`${API_BASE}/api/portal/tickets`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    customerName: name.trim(),
                    customerEmail: email.trim(),
                    subject,
                    content,
                }),
            });

            if (res.status === 401) {
                setNeedsLogin(true);
                setErrorMsg('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để gửi yêu cầu.');
                return;
            }

            if (!res.ok) {
                const err = await res.json().catch(() => null);
                throw new Error(err?.message || err?.error || `Máy chủ phản hồi mã lỗi ${res.status}`);
            }

            const data = await res.json();
            setCreatedTicket({
                ticketCode: data.ticketCode || `TK-${Date.now().toString().slice(-6)}`,
                subject: data.subject || subject,
            });
            setMessage('');
            setOrderCode('');
        } catch (err: any) {
            setErrorMsg(err?.message || 'Không thể kết nối máy chủ. Vui lòng thử lại sau giây lát.');
        } finally {
            setSubmitting(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#F8FAFC] text-[#0F172A] font-sans antialiased">
            {/* STICKY HEADER */}
            <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
                    <Link href="/" className="inline-flex items-center gap-3 shrink-0 group">
                        <LotusLogoMark className="w-10 h-10 group-hover:brightness-110 transition-all" iconClassName="w-[26px] h-[26px]" />
                        <span className="text-[20px] font-extrabold tracking-tight leading-none text-slate-900">
                            Lotus<span className="text-blue-600">Care</span>
                        </span>
                    </Link>

                    <nav ref={navRef} aria-label="Điều hướng chính" className="hidden md:flex items-center gap-1">
                        {(['services', 'solutions'] as const).map((key) => {
                            const dd = NAV_DROPDOWNS[key];
                            const isOpen = openDropdown === key;
                            return (
                                <div key={key} className="relative">
                                    <button
                                        type="button"
                                        aria-expanded={isOpen}
                                        onClick={() => setOpenDropdown(isOpen ? null : key)}
                                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[13.5px] font-bold transition-colors cursor-pointer ${
                                            isOpen
                                                ? 'bg-blue-50 text-blue-600'
                                                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                                        }`}
                                    >
                                        <span>{dd.label}</span>
                                        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
                                    </button>
                                    {isOpen && (
                                        <div className="absolute left-0 top-full mt-2 w-72 rounded-xl bg-white border border-slate-200 shadow-lg p-2 z-50">
                                            {dd.items.map((item) => {
                                                const Icon = item.icon;
                                                return (
                                                    <Link
                                                        key={item.href}
                                                        href={item.href}
                                                        onClick={() => setOpenDropdown(null)}
                                                        className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors"
                                                    >
                                                        <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                                                            <Icon size={15} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="text-[13px] font-semibold text-slate-900">{item.label}</div>
                                                            <div className="text-[11.5px] text-slate-500 leading-snug">{item.desc}</div>
                                                        </div>
                                                    </Link>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            );
                        })}

                        <Link
                            href="/user/tickets"
                            className="px-3 py-1.5 rounded-lg text-[13.5px] font-bold text-slate-600 hover:text-slate-900 hover:bg-slate-100 transition-colors"
                        >
                            Tra cứu
                        </Link>

                        <div className="relative">
                            <button
                                type="button"
                                aria-expanded={openDropdown === 'resources'}
                                onClick={() => setOpenDropdown(openDropdown === 'resources' ? null : 'resources')}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[13.5px] font-bold transition-colors cursor-pointer ${
                                    openDropdown === 'resources'
                                        ? 'bg-blue-50 text-blue-600'
                                        : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                                }`}
                            >
                                <span>{NAV_DROPDOWNS.resources.label}</span>
                                <ChevronDown size={13} className={`transition-transform duration-150 ${openDropdown === 'resources' ? 'rotate-180' : ''}`} />
                            </button>
                            {openDropdown === 'resources' && (
                                <div className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-white border border-slate-200 shadow-lg p-2 z-50">
                                    {NAV_DROPDOWNS.resources.items.map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <Link
                                                key={item.href}
                                                href={item.href}
                                                onClick={() => setOpenDropdown(null)}
                                                className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-slate-50 transition-colors"
                                            >
                                                <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-600 flex items-center justify-center shrink-0 mt-0.5">
                                                    <Icon size={15} />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-[13px] font-semibold text-slate-900">{item.label}</div>
                                                    <div className="text-[11.5px] text-slate-500 leading-snug">{item.desc}</div>
                                                </div>
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </nav>

                    <div className="flex items-center gap-2.5 shrink-0">
                        {user ? (
                            <Link
                                href="/user/orders"
                                className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-800 transition-colors"
                            >
                                {user.fullName || user.name || 'Tài khoản'}
                            </Link>
                        ) : (
                            <Link
                                href="/login"
                                className="hidden sm:inline-flex items-center px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-slate-800 transition-colors"
                            >
                                Đăng nhập
                            </Link>
                        )}
                        <Link
                            href="/user/chat"
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[13px] font-semibold transition-colors shadow-sm whitespace-nowrap"
                        >
                            <MessageSquare size={14} />
                            <span>Chat 24/7</span>
                        </Link>
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen((v) => !v)}
                            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
                            className="md:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
                        </button>
                    </div>
                </div>

                {mobileMenuOpen && (
                    <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
                        {[
                            { href: '/user/orders', label: 'Đơn hàng & Lịch sử' },
                            { href: '/user/refund', label: 'Đổi trả & Hoàn tiền' },
                            { href: '/user/warranty', label: 'Bảo hành chính hãng' },
                            { href: '/user/complaint', label: 'Khiếu nại dịch vụ' },
                            { href: '/user/tickets', label: 'Theo dõi vé hỗ trợ' },
                            { href: '/user/faq', label: 'Trung tâm trợ giúp' },
                            { href: '/login', label: user ? 'Tài khoản của tôi' : 'Đăng nhập' },
                        ].map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className="block px-3 py-2 rounded-lg text-[14px] font-medium text-slate-700 hover:bg-slate-100"
                            >
                                {item.label}
                            </Link>
                        ))}
                    </div>
                )}
            </header>

            {/* HERO SECTION WITH REAL PHOTOGRAPHY */}
            <section className="relative bg-white border-b border-slate-200 overflow-hidden">
                {/* Left outer margin staff */}
                <div className="hidden xl:block pointer-events-none select-none absolute left-0 2xl:left-4 bottom-0 z-0">
                    <img
                        src="/images/agent-left.png"
                        alt="Nhân viên tư vấn LotusCare"
                        className="w-[155px] 2xl:w-[215px] h-auto object-contain object-bottom"
                    />
                </div>
                {/* Right outer margin staff */}
                <div className="hidden xl:block pointer-events-none select-none absolute right-0 2xl:right-4 bottom-0 z-0">
                    <img
                        src="/images/agent-right.png"
                        alt="Chuyên viên hỗ trợ LotusCare"
                        className="w-[155px] 2xl:w-[215px] h-auto object-contain object-bottom"
                    />
                </div>

                <div className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
                        {/* Left Copy + Lookup */}
                        <div className="lg:col-span-7 space-y-6">
                            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-50 border border-blue-100 text-blue-700 text-[12.5px] font-semibold">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                                <span>Hỗ trợ khách hàng trực tuyến 24/7</span>
                            </div>

                            <h1 className="text-[32px] sm:text-[44px] font-bold text-slate-900 tracking-tight leading-[1.15]">
                                Tra cứu nhanh &amp; giải quyết mọi yêu cầu hậu mãi.
                            </h1>

                            <p className="text-[16px] text-slate-600 leading-relaxed max-w-xl">
                                Kiểm tra tiến độ đơn hàng, đăng ký bảo hành theo số Serial, yêu cầu hoàn tiền hoặc kết nối trực tiếp với chuyên viên LotusCare chỉ trong một nơi.
                            </p>

                            {/* Quick Lookup Form */}
                            <form onSubmit={handleQuickLookup} className="flex flex-col sm:flex-row gap-2.5 max-w-xl">
                                <div className="relative flex-1">
                                    <Search
                                        size={18}
                                        className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none"
                                    />
                                    <input
                                        type="text"
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        placeholder="Nhập mã đơn (DH-...), mã phiếu (TK-...) hoặc câu hỏi..."
                                        className="w-full h-12 pl-10 pr-4 rounded-xl border border-slate-300 bg-white text-[14px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                                    />
                                </div>
                                <button
                                    type="submit"
                                    className="h-12 px-6 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[14px] font-semibold transition-colors cursor-pointer shrink-0 shadow-sm"
                                >
                                    Tra cứu ngay
                                </button>
                            </form>

                            {/* Quick Action Links */}
                            <div className="flex flex-wrap items-center gap-2.5 pt-1">
                                <Link
                                    href="/user/orders"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-[13px] font-semibold text-slate-800 transition-colors"
                                >
                                    <Package size={14} className="text-blue-600" />
                                    <span>Đơn hàng của tôi</span>
                                </Link>
                                <Link
                                    href="/user/warranty"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-[13px] font-semibold text-slate-800 transition-colors"
                                >
                                    <ShieldCheck size={14} className="text-sky-600" />
                                    <span>Gửi bảo hành</span>
                                </Link>
                                <Link
                                    href="/user/refund"
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-100 hover:bg-slate-200/70 text-[13px] font-semibold text-slate-800 transition-colors"
                                >
                                    <RotateCcw size={14} className="text-emerald-600" />
                                    <span>Yêu cầu hoàn tiền</span>
                                </Link>
                            </div>
                        </div>

                        {/* Right Real Image Showcase */}
                        <div className="lg:col-span-5">
                            <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-lg bg-slate-100">
                                <img
                                    src="/images/support-hero.jpg"
                                    alt="Đội ngũ chăm sóc khách hàng LotusCare"
                                    className="w-full h-[300px] sm:h-[360px] object-cover"
                                />
                                <div className="absolute inset-x-3 bottom-3 rounded-xl bg-white/95 backdrop-blur border border-slate-200/90 p-3.5 shadow-md flex items-center justify-between gap-3">
                                    <div className="flex items-center gap-3 min-w-0">
                                        <img
                                            src="/images/agent.jpg"
                                            alt="Chuyên viên CSKH"
                                            className="w-10 h-10 rounded-full object-cover border border-slate-200 shrink-0"
                                        />
                                        <div className="min-w-0">
                                            <div className="text-[13px] font-bold text-slate-900 truncate">
                                                Chuyên viên đang trực tuyến
                                            </div>
                                            <div className="text-[12px] text-slate-600 truncate">
                                                Phản hồi trung bình dưới 5 phút
                                            </div>
                                        </div>
                                    </div>
                                    <Link
                                        href="/user/chat"
                                        className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-[12px] font-semibold shrink-0 transition-colors"
                                    >
                                        Nhắn ngay
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            </section>

            {/* DEDICATED FULL-WIDTH SERVICES SECTION WITH BACKGROUND IMAGE */}
            <section
                className="relative bg-cover bg-center border-b border-slate-200"
                style={{ backgroundImage: `url('${SERVICES_BG_IMAGE_URL}')` }}
            >
                <div className="absolute inset-0 bg-slate-900/60 backdrop-blur-[1px]" aria-hidden="true" />
                <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-16">
                    <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 mb-7">
                        <div>
                            <h2 className="text-[22px] sm:text-[26px] font-bold text-white tracking-tight">
                                Dịch vụ hỗ trợ sau bán hàng
                            </h2>
                            <p className="text-[14px] text-slate-200 mt-1">
                                Chọn đúng danh mục để yêu cầu của bạn được chuyển thẳng tới bộ phận phụ trách.
                            </p>
                        </div>
                        <Link
                            href="/user/tickets"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/15 hover:bg-white/25 backdrop-blur-sm border border-white/20 text-[13.5px] font-semibold text-white transition-colors"
                        >
                            <FileText size={15} />
                            <span>Xem tất cả phiếu của tôi</span>
                            <ArrowRight size={14} />
                        </Link>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {CORE_SERVICES.map((item) => {
                            const Icon = item.icon;
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className="group bg-white/95 backdrop-blur-sm rounded-2xl border border-white/80 p-5 hover:bg-white hover:shadow-lg transition-all flex flex-col justify-between gap-5"
                                >
                                    <div className="space-y-3.5">
                                        <div className={`w-11 h-11 rounded-xl flex items-center justify-center ${item.iconBg}`}>
                                            <Icon size={20} />
                                        </div>
                                        <div>
                                            <h3 className="text-[15.5px] font-bold text-slate-900 group-hover:text-blue-600 transition-colors">
                                                {item.title}
                                            </h3>
                                            <p className="text-[13px] text-slate-600 leading-relaxed mt-1.5">
                                                {item.desc}
                                            </p>
                                        </div>
                                    </div>
                                    <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-blue-600">
                                        <span>Thực hiện</span>
                                        <ArrowRight size={13.5} className="transition-transform group-hover:translate-x-0.5" />
                                    </span>
                                </Link>
                            );
                        })}
                    </div>
                </div>
            </section>

            {/* MAIN CONTENT */}
            <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-14">
                {/* FORM + CONTACT & FAQ */}
                <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                    {/* Left: Ticket Form */}
                    <div className="lg:col-span-7 bg-white rounded-2xl border border-slate-200 p-6 sm:p-8 shadow-sm">
                        <div className="mb-6">
                            <h2 className="text-[20px] sm:text-[22px] font-bold text-slate-900">
                                Gửi yêu cầu hỗ trợ trực tiếp
                            </h2>
                            <p className="text-[13.5px] text-slate-600 mt-1">
                                Điền thông tin bên dưới để hệ thống cấp mã theo dõi và phân công chuyên viên xử lý.
                            </p>
                        </div>

                        {createdTicket ? (
                            <div className="py-10 text-center space-y-4">
                                <div className="w-12 h-12 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto">
                                    <CheckCircle2 size={24} />
                                </div>
                                <div className="space-y-1">
                                    <h3 className="text-[18px] font-bold text-slate-900">
                                        Đã tiếp nhận yêu cầu
                                    </h3>
                                    <p className="text-[14px] text-slate-600">
                                        Mã phiếu hỗ trợ của bạn là{' '}
                                        <strong className="font-mono text-slate-900">{createdTicket.ticketCode}</strong>
                                    </p>
                                </div>
                                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                                    <Link
                                        href={`/user/tickets?q=${encodeURIComponent(createdTicket.ticketCode)}`}
                                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[13.5px] font-semibold transition-colors"
                                    >
                                        <span>Theo dõi tiến trình</span>
                                        <ArrowRight size={14} />
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => setCreatedTicket(null)}
                                        className="px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-[13.5px] font-semibold text-slate-700 cursor-pointer"
                                    >
                                        Gửi yêu cầu khác
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <form onSubmit={handleSubmit} className="space-y-4">
                                {errorMsg && (
                                    <div
                                        role="alert"
                                        className="px-4 py-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[13px] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                    >
                                        <span className="inline-flex items-start gap-2">
                                            <AlertCircle size={16} className="shrink-0 mt-0.5" />
                                            <span>{errorMsg}</span>
                                        </span>
                                        {needsLogin && (
                                            <Link
                                                href="/login"
                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-800 font-semibold text-[12px] shrink-0 hover:bg-rose-100"
                                            >
                                                <LogIn size={13} /> Đăng nhập
                                            </Link>
                                        )}
                                    </div>
                                )}

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label htmlFor="home-name" className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                                            Họ và tên
                                        </label>
                                        <input
                                            id="home-name"
                                            type="text"
                                            required
                                            value={name}
                                            onChange={(e) => setName(e.target.value)}
                                            placeholder="Nguyễn Văn A"
                                            className="w-full h-10 px-3.5 rounded-xl border border-slate-300 bg-white text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="home-email" className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                                            Email liên hệ
                                        </label>
                                        <input
                                            id="home-email"
                                            type="email"
                                            required
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            placeholder="ban@example.com"
                                            className="w-full h-10 px-3.5 rounded-xl border border-slate-300 bg-white text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label htmlFor="home-order" className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                                            Mã đơn hàng <span className="font-normal text-slate-400">(tùy chọn)</span>
                                        </label>
                                        <input
                                            id="home-order"
                                            type="text"
                                            value={orderCode}
                                            onChange={(e) => setOrderCode(e.target.value)}
                                            placeholder="VD: DH-1026"
                                            className="w-full h-10 px-3.5 rounded-xl border border-slate-300 bg-white text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="home-topic" className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                                            Chủ đề hỗ trợ
                                        </label>
                                        <select
                                            id="home-topic"
                                            value={topic}
                                            onChange={(e) => setTopic(e.target.value)}
                                            className="w-full h-10 px-3.5 rounded-xl border border-slate-300 bg-white text-[13.5px] text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 cursor-pointer"
                                        >
                                            {TOPIC_OPTIONS.map((t) => (
                                                <option key={t.value} value={t.value}>
                                                    {t.label}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label htmlFor="home-message" className="block text-[12.5px] font-semibold text-slate-700 mb-1.5">
                                        Nội dung chi tiết
                                    </label>
                                    <textarea
                                        id="home-message"
                                        rows={4}
                                        required
                                        value={message}
                                        onChange={(e) => setMessage(e.target.value)}
                                        placeholder="Mô tả ngắn gọn vấn đề bạn cần hỗ trợ..."
                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-300 bg-white text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15 resize-y"
                                    />
                                </div>

                                <div className="pt-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <p className="text-[12px] text-slate-500">
                                        Thông tin được bảo mật và chỉ dùng để xử lý yêu cầu của bạn.
                                    </p>
                                    <button
                                        type="submit"
                                        disabled={submitting}
                                        className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-[13.5px] font-semibold transition-colors disabled:opacity-60 cursor-pointer shrink-0 shadow-sm"
                                    >
                                        <Send size={14} />
                                        <span>{submitting ? 'Đang gửi...' : 'Gửi yêu cầu'}</span>
                                    </button>
                                </div>
                            </form>
                        )}
                    </div>

                    {/* Right: Direct Channels + FAQ */}
                    <div className="lg:col-span-5 space-y-6">
                        {/* Contact Card */}
                        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm space-y-4">
                            <h3 className="text-[16px] font-bold text-slate-900">
                                Kênh liên hệ trực tiếp
                            </h3>
                            <div className="space-y-3.5 text-[13.5px]">
                                <a href="tel:19006868" className="flex items-start gap-3 group">
                                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                                        <Phone size={16} />
                                    </div>
                                    <div>
                                        <div className="font-semibold text-slate-900 group-hover:text-blue-600">
                                            Hotline 1900 6868
                                        </div>
                                        <div className="text-[12.5px] text-slate-500">
                                            08:00 – 22:00 hàng ngày (kể cả cuối tuần)
                                        </div>
                                    </div>
                                </a>
                                <a href="mailto:support@lotuscare.vn" className="flex items-start gap-3 group">
                                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0 group-hover:bg-blue-50 group-hover:text-blue-600 transition-colors">
                                        <Mail size={16} />
                                    </div>
                                    <div>
                                        <div className="font-semibold text-slate-900 group-hover:text-blue-600">
                                            support@lotuscare.vn
                                        </div>
                                        <div className="text-[12.5px] text-slate-500">
                                            Hỗ trợ Tiếng Việt &amp; English qua Email
                                        </div>
                                    </div>
                                </a>
                                <div className="flex items-start gap-3">
                                    <div className="w-9 h-9 rounded-lg bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
                                        <Clock size={16} />
                                    </div>
                                    <div>
                                        <div className="font-semibold text-slate-900">
                                            Live Chat &amp; AI Voice 24/7
                                        </div>
                                        <div className="text-[12.5px] text-slate-500">
                                            Tra cứu đơn hàng &amp; giải đáp chính sách tức thì
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Quick FAQ */}
                        <div className="bg-white rounded-2xl border border-slate-200 p-6 shadow-sm">
                            <div className="flex items-center justify-between gap-2 mb-3">
                                <h3 className="text-[16px] font-bold text-slate-900">
                                    Câu hỏi thường gặp
                                </h3>
                                <Link href="/user/faq" className="text-[12.5px] font-semibold text-blue-600 hover:underline">
                                    Xem thêm
                                </Link>
                            </div>
                            <div className="divide-y divide-slate-200">
                                {QUICK_FAQS.map((item, idx) => {
                                    const isOpen = openFaqIdx === idx;
                                    return (
                                        <div key={item.q} className="py-3 first:pt-1 last:pb-0">
                                            <button
                                                type="button"
                                                onClick={() => setOpenFaqIdx(isOpen ? null : idx)}
                                                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
                                            >
                                                <span className="text-[13.5px] font-semibold text-slate-900">
                                                    {item.q}
                                                </span>
                                                <ChevronDown
                                                    size={15}
                                                    className={`text-slate-400 shrink-0 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
                                                />
                                            </button>
                                            {isOpen && (
                                                <p className="mt-2 text-[13px] text-slate-600 leading-relaxed">
                                                    {item.a}
                                                </p>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            {/* SOLID SLATE FOOTER */}
            <footer className="bg-slate-900 text-slate-300 mt-10">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-5 gap-8 text-[13px]">
                    <div className="col-span-2 sm:col-span-4 lg:col-span-1 space-y-2.5">
                        <div className="inline-flex items-center gap-2.5 text-white font-extrabold text-[18px]">
                            <LotusLogoMark className="w-8 h-8" iconClassName="w-[21px] h-[21px]" />
                            <span>
                                Lotus<span className="text-blue-400">Care</span>
                            </span>
                        </div>
                        <p className="text-[12.5px] text-slate-400 leading-relaxed">
                            Cổng chăm sóc khách hàng, bảo hành và xử lý hậu mãi minh bạch.
                        </p>
                    </div>

                    <div className="space-y-2.5">
                        <h3 className="font-semibold text-white">Dịch vụ</h3>
                        <ul className="space-y-2 text-slate-400">
                            <li><Link href="/user/orders" className="hover:text-white transition-colors">Đơn hàng &amp; Lịch sử</Link></li>
                            <li><Link href="/user/refund" className="hover:text-white transition-colors">Đổi trả &amp; Hoàn tiền</Link></li>
                            <li><Link href="/user/warranty" className="hover:text-white transition-colors">Bảo hành chính hãng</Link></li>
                            <li><Link href="/user/complaint" className="hover:text-white transition-colors">Khiếu nại dịch vụ</Link></li>
                        </ul>
                    </div>

                    <div className="space-y-2.5">
                        <h3 className="font-semibold text-white">Hỗ trợ</h3>
                        <ul className="space-y-2 text-slate-400">
                            <li><Link href="/user/chat" className="hover:text-white transition-colors">Live Chat 24/7</Link></li>
                            <li><Link href="/user/new" className="hover:text-white transition-colors">Gửi phiếu yêu cầu</Link></li>
                            <li><Link href="/user/tickets" className="hover:text-white transition-colors">Theo dõi vé hỗ trợ</Link></li>
                            <li><Link href="/user/notifications" className="hover:text-white transition-colors">Thông báo của tôi</Link></li>
                        </ul>
                    </div>

                    <div className="space-y-2.5">
                        <h3 className="font-semibold text-white">Tài khoản</h3>
                        <ul className="space-y-2 text-slate-400">
                            <li><Link href="/login" className="hover:text-white transition-colors">Đăng nhập</Link></li>
                            <li><Link href="/register" className="hover:text-white transition-colors">Đăng ký tài khoản</Link></li>
                            <li><Link href="/user/faq" className="hover:text-white transition-colors">Trung tâm trợ giúp</Link></li>
                            <li><Link href="/user/feedback" className="hover:text-white transition-colors">Đánh giá dịch vụ</Link></li>
                        </ul>
                    </div>

                    <div className="space-y-2.5">
                        <h3 className="font-semibold text-white">Nội bộ</h3>
                        <ul className="space-y-2 text-slate-400">
                            <li><Link href="/staff/login" className="hover:text-white transition-colors">Cổng nhân viên</Link></li>
                            <li><Link href="/staff/dashboard" className="hover:text-white transition-colors">Bàn làm việc CSKH</Link></li>
                            <li><Link href="/admin" className="hover:text-white transition-colors">Quản trị hệ thống</Link></li>
                        </ul>
                    </div>
                </div>

                <div className="border-t border-slate-800 py-5 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-slate-400">
                    <p>© 2026 LotusCare. Trung tâm chăm sóc khách hàng.</p>
                    <p>Hotline: 1900 6868 · support@lotuscare.vn</p>
                </div>
            </footer>
        </div>
    );
}
