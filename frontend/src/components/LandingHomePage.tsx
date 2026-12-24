'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import {
    ChevronDown,
    ChevronRight,
    Mail,
    Send,
    ArrowRight,
    ArrowUpRight,
    Search,
    ShieldCheck,
    Clock,
    Lock,
    CheckCircle2,
    AlertCircle,
    Menu,
    X,
    LogIn,
    Package,
    RotateCcw,
    Shield,
    AlertTriangle,
    MessageSquare,
    FileText,
    HelpCircle,
    type LucideIcon,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import { getStoredUser } from '@/components/user/types';

const BRAND_MARK = (
    <div className="w-7 h-7 rounded-[8px] bg-[#5B3DF5] text-white flex items-center justify-center shrink-0">
        <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M12 3.5C12 7.8 7.8 12 3.5 12C7.8 12 12 16.2 12 20.5C12 16.2 16.2 12 20.5 12C16.2 12 12 7.8 12 3.5Z" fill="currentColor" fillOpacity="0.22" />
            <circle cx="12" cy="12" r="2.1" fill="currentColor" />
        </svg>
    </div>
);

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
            { href: '/user/warranty', label: 'Bảo hành thiết bị', desc: 'Kiểm tra serial và gửi bảo hành', icon: Shield },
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

const TOPIC_OPTIONS = [
    { value: 'GENERAL', label: 'Câu hỏi sản phẩm & dịch vụ' },
    { value: 'ORDER_STATUS', label: 'Tra cứu trạng thái đơn hàng' },
    { value: 'REFUND', label: 'Đổi trả & Hoàn tiền' },
    { value: 'WARRANTY', label: 'Bảo hành & Sửa chữa' },
    { value: 'COMPLAINT', label: 'Khiếu nại & Phản ánh' },
];

export default function LandingHomePage() {
    const [user, setUser] = useState<any>(null);
    const [openDropdown, setOpenDropdown] = useState<null | 'services' | 'solutions' | 'resources'>(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const navRef = useRef<HTMLDivElement>(null);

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
        <div className="min-h-screen bg-[#FCFCFD] text-[#0F1115] font-sans antialiased selection:bg-[#5B3DF5]/15 selection:text-[#3A22B8]">
            {/* STICKY TOP NAVBAR */}
            <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#EAECEF]">
                <div className="max-w-[1160px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
                    {/* Brand */}
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2.5 shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5]/40 rounded-lg"
                    >
                        {BRAND_MARK}
                        <span className="text-[15.5px] font-semibold tracking-[-0.02em] text-[#0F1115]">
                            LotusCare
                        </span>
                    </Link>

                    {/* Center Navigation */}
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
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[13.5px] font-medium text-[#4B4F5A] hover:text-[#0F1115] hover:bg-[#F5F6F8] transition-colors cursor-pointer"
                                    >
                                        <span>{dd.label}</span>
                                        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
                                    </button>
                                    {isOpen && (
                                        <div className="absolute left-0 top-full mt-2 w-72 rounded-xl bg-white border border-[#EAECEF] shadow-[0_18px_40px_-14px_rgba(15,17,21,0.16)] p-2 z-50">
                                            {dd.items.map((item) => {
                                                const Icon = item.icon;
                                                return (
                                                    <Link
                                                        key={item.href}
                                                        href={item.href}
                                                        onClick={() => setOpenDropdown(null)}
                                                        className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-[#F6F7F9] transition-colors"
                                                    >
                                                        <div className="w-8 h-8 rounded-lg bg-[#F4F3FF] text-[#5B3DF5] flex items-center justify-center shrink-0 mt-0.5">
                                                            <Icon size={15} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className="text-[13px] font-semibold text-[#0F1115]">{item.label}</div>
                                                            <div className="text-[11.5px] text-[#6B707B] leading-snug">{item.desc}</div>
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
                            className="px-3 py-1.5 rounded-lg text-[13.5px] font-medium text-[#4B4F5A] hover:text-[#0F1115] hover:bg-[#F5F6F8] transition-colors"
                        >
                            Tra cứu
                        </Link>

                        <div className="relative">
                            <button
                                type="button"
                                aria-expanded={openDropdown === 'resources'}
                                onClick={() => setOpenDropdown(openDropdown === 'resources' ? null : 'resources')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[13.5px] font-medium text-[#4B4F5A] hover:text-[#0F1115] hover:bg-[#F5F6F8] transition-colors cursor-pointer"
                            >
                                <span>{NAV_DROPDOWNS.resources.label}</span>
                                <ChevronDown size={13} className={`transition-transform duration-150 ${openDropdown === 'resources' ? 'rotate-180' : ''}`} />
                            </button>
                            {openDropdown === 'resources' && (
                                <div className="absolute right-0 top-full mt-2 w-72 rounded-xl bg-white border border-[#EAECEF] shadow-[0_18px_40px_-14px_rgba(15,17,21,0.16)] p-2 z-50">
                                    {NAV_DROPDOWNS.resources.items.map((item) => {
                                        const Icon = item.icon;
                                        return (
                                            <Link
                                                key={item.href}
                                                href={item.href}
                                                onClick={() => setOpenDropdown(null)}
                                                className="flex items-start gap-3 p-2.5 rounded-lg hover:bg-[#F6F7F9] transition-colors"
                                            >
                                                <div className="w-8 h-8 rounded-lg bg-[#F4F3FF] text-[#5B3DF5] flex items-center justify-center shrink-0 mt-0.5">
                                                    <Icon size={15} />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-[13px] font-semibold text-[#0F1115]">{item.label}</div>
                                                    <div className="text-[11.5px] text-[#6B707B] leading-snug">{item.desc}</div>
                                                </div>
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </nav>

                    {/* Right CTA Buttons */}
                    <div className="flex items-center gap-2 shrink-0">
                        {user ? (
                            <Link
                                href="/user/orders"
                                className="hidden sm:inline-flex items-center justify-center px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F6F7F9] text-[13px] font-medium text-[#0F1115] transition-colors"
                            >
                                {user.fullName || user.name || 'Tài khoản'}
                            </Link>
                        ) : (
                            <Link
                                href="/login"
                                className="hidden sm:inline-flex items-center justify-center px-3.5 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F6F7F9] text-[13px] font-medium text-[#0F1115] transition-colors"
                            >
                                Đăng nhập
                            </Link>
                        )}
                        <Link
                            href="/user/chat"
                            className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-[#5B3DF5] hover:bg-[#4C30DC] text-white text-[13px] font-semibold transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5]/40 whitespace-nowrap"
                        >
                            Tư vấn ngay
                        </Link>
                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen((v) => !v)}
                            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
                            className="md:hidden p-2 rounded-lg text-[#4B4F5A] hover:bg-[#F5F6F8] cursor-pointer"
                        >
                            {mobileMenuOpen ? <X size={19} /> : <Menu size={19} />}
                        </button>
                    </div>
                </div>

                {/* Mobile drawer */}
                {mobileMenuOpen && (
                    <div className="md:hidden border-t border-[#EAECEF] bg-white px-5 py-4 space-y-1">
                        {[
                            { href: '/user/orders', label: 'Đơn hàng & Lịch sử' },
                            { href: '/user/refund', label: 'Đổi trả & Hoàn tiền' },
                            { href: '/user/warranty', label: 'Bảo hành thiết bị' },
                            { href: '/user/complaint', label: 'Khiếu nại dịch vụ' },
                            { href: '/user/tickets', label: 'Tra cứu vé hỗ trợ' },
                            { href: '/user/faq', label: 'Trung tâm trợ giúp' },
                            { href: '/login', label: user ? 'Tài khoản của tôi' : 'Đăng nhập' },
                        ].map((link) => (
                            <Link
                                key={link.href}
                                href={link.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className="block px-3 py-2 rounded-lg text-[14px] font-medium text-[#374151] hover:bg-[#F6F7F9]"
                            >
                                {link.label}
                            </Link>
                        ))}
                    </div>
                )}
            </header>

            {/* ARCHITECTURAL FRAME WITH CONTINUOUS VERTICAL HAIRLINE RAILS */}
            <main className="max-w-[1160px] mx-auto bg-white border-x border-[#EAECEF]">
                {/* BAND 1: HERO SPLIT (Headline + Floating Contact Form Card) */}
                <section className="px-6 sm:px-10 lg:px-14 pt-10 sm:pt-14 pb-16 sm:pb-24 border-b border-[#EAECEF]">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
                        {/* Left Editorial Copy */}
                        <div className="lg:col-span-6 space-y-6 pt-1">
                            {/* Breadcrumb */}
                            <div className="flex items-center gap-1.5 text-[12.5px] text-[#6B707B]">
                                <span>LotusCare</span>
                                <ChevronRight size={13} className="text-[#B4B8C2]" />
                                <span className="font-medium text-[#0F1115]">Liên hệ</span>
                            </div>

                            {/* Pill badge */}
                            <div>
                                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-[#E5E7EB] bg-white text-[12px] font-medium text-[#374151]">
                                    <Mail size={12.5} className="text-[#6B707B]" />
                                    <span>Liên hệ</span>
                                </span>
                            </div>

                            {/* Dual-tone H1 headline */}
                            <h1 className="text-[42px] sm:text-[56px] font-semibold tracking-[-0.04em] leading-[1.04]">
                                <span className="block text-[#0F1115]">Có câu hỏi?</span>
                                <span className="block text-[#8C909A]">Nhắn cho chúng tôi.</span>
                            </h1>

                            <p className="text-[15.5px] text-[#5C606C] leading-[1.6] max-w-[440px]">
                                Hoàn tiền, bảo hành, khiếu nại hay tra cứu đơn hàng: mọi tin nhắn đều được đội ngũ LotusCare tiếp nhận và phản hồi tận tình.
                            </p>

                            {/* Left-accented metadata lines */}
                            <div className="pt-3 space-y-4">
                                <div className="border-l-2 border-[#E5E7EB] pl-4">
                                    <a
                                        href="mailto:support@lotuscare.vn"
                                        className="text-[13.5px] font-semibold text-[#0F1115] hover:text-[#5B3DF5] transition-colors"
                                    >
                                        support@lotuscare.vn
                                    </a>
                                    <p className="text-[12.5px] text-[#6B707B] mt-0.5">
                                        Email trực tiếp nếu bạn muốn gửi từ hòm thư riêng
                                    </p>
                                </div>
                                <div className="border-l-2 border-[#E5E7EB] pl-4">
                                    <p className="text-[13.5px] font-semibold text-[#0F1115]">
                                        Tiếng Việt &amp; English
                                    </p>
                                    <p className="text-[12.5px] text-[#6B707B] mt-0.5">
                                        Phản hồi trực tuyến 24/7 qua Live Chat và ticket
                                    </p>
                                </div>
                            </div>
                        </div>

                        {/* Right Floating White Contact Form Card */}
                        <div className="lg:col-span-6">
                            <div className="bg-white rounded-[18px] border border-[#EAECEF] p-6 sm:p-7 shadow-[0_24px_60px_-24px_rgba(15,17,21,0.18),0_6px_18px_-6px_rgba(15,17,21,0.06)]">
                                {createdTicket ? (
                                    <div className="py-10 text-center space-y-4">
                                        <div className="w-12 h-12 rounded-xl bg-[#ECFDF5] border border-[#D1FAE5] text-[#059669] flex items-center justify-center mx-auto">
                                            <CheckCircle2 size={24} />
                                        </div>
                                        <div className="space-y-1.5">
                                            <h2 className="text-[18px] font-semibold text-[#0F1115]">
                                                Đã tiếp nhận yêu cầu
                                            </h2>
                                            <p className="text-[13.5px] text-[#5C606C] max-w-sm mx-auto">
                                                Mã phiếu hỗ trợ của bạn là{' '}
                                                <strong className="font-mono text-[#0F1115]">{createdTicket.ticketCode}</strong>.
                                            </p>
                                        </div>
                                        <div className="flex flex-wrap items-center justify-center gap-2.5 pt-2">
                                            <Link
                                                href={`/user/tickets?q=${encodeURIComponent(createdTicket.ticketCode)}`}
                                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#5B3DF5] hover:bg-[#4C30DC] text-white text-[13px] font-semibold transition-colors"
                                            >
                                                <span>Theo dõi tiến trình</span>
                                                <ArrowRight size={14} />
                                            </Link>
                                            <button
                                                type="button"
                                                onClick={() => setCreatedTicket(null)}
                                                className="px-4 py-2 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F6F7F9] text-[13px] font-medium text-[#374151] cursor-pointer transition-colors"
                                            >
                                                Gửi thêm tin nhắn
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <form onSubmit={handleSubmit} className="space-y-4">
                                        {errorMsg && (
                                            <div
                                                role="alert"
                                                className="px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[12.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                                            >
                                                <span className="inline-flex items-start gap-2">
                                                    <AlertCircle size={15} className="shrink-0 mt-0.5" />
                                                    <span>{errorMsg}</span>
                                                </span>
                                                {needsLogin && (
                                                    <Link
                                                        href="/login"
                                                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-[#FECACA] text-[#991B1B] font-semibold text-[12px] shrink-0 hover:bg-[#FEE2E2]"
                                                    >
                                                        <LogIn size={12} /> Đăng nhập
                                                    </Link>
                                                )}
                                            </div>
                                        )}

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <label htmlFor="home-name" className="block text-[12.5px] font-medium text-[#0F1115] mb-1.5">
                                                    Họ và tên
                                                </label>
                                                <input
                                                    id="home-name"
                                                    type="text"
                                                    required
                                                    value={name}
                                                    onChange={(e) => setName(e.target.value)}
                                                    placeholder="Nguyễn Văn A"
                                                    className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] bg-white text-[13.5px] text-[#0F1115] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#5B3DF5] focus:ring-2 focus:ring-[#5B3DF5]/15 transition-colors"
                                                />
                                            </div>
                                            <div>
                                                <label htmlFor="home-email" className="block text-[12.5px] font-medium text-[#0F1115] mb-1.5">
                                                    Email liên hệ
                                                </label>
                                                <input
                                                    id="home-email"
                                                    type="email"
                                                    required
                                                    value={email}
                                                    onChange={(e) => setEmail(e.target.value)}
                                                    placeholder="ban@example.com"
                                                    className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] bg-white text-[13.5px] text-[#0F1115] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#5B3DF5] focus:ring-2 focus:ring-[#5B3DF5]/15 transition-colors"
                                                />
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                            <div>
                                                <label htmlFor="home-order" className="block text-[12.5px] font-medium text-[#0F1115] mb-1.5">
                                                    Mã đơn hàng{' '}
                                                    <span className="font-normal text-[#8C909A]">tùy chọn</span>
                                                </label>
                                                <input
                                                    id="home-order"
                                                    type="text"
                                                    value={orderCode}
                                                    onChange={(e) => setOrderCode(e.target.value)}
                                                    placeholder="DH-1026"
                                                    className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] bg-white text-[13.5px] text-[#0F1115] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#5B3DF5] focus:ring-2 focus:ring-[#5B3DF5]/15 transition-colors"
                                                />
                                            </div>
                                            <div>
                                                <label htmlFor="home-topic" className="block text-[12.5px] font-medium text-[#0F1115] mb-1.5">
                                                    Chủ đề
                                                </label>
                                                <select
                                                    id="home-topic"
                                                    value={topic}
                                                    onChange={(e) => setTopic(e.target.value)}
                                                    className="w-full h-10 px-3 rounded-lg border border-[#E5E7EB] bg-white text-[13.5px] text-[#0F1115] focus:outline-none focus:border-[#5B3DF5] focus:ring-2 focus:ring-[#5B3DF5]/15 transition-colors cursor-pointer"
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
                                            <label htmlFor="home-message" className="block text-[12.5px] font-medium text-[#0F1115] mb-1.5">
                                                Nội dung
                                            </label>
                                            <textarea
                                                id="home-message"
                                                rows={5}
                                                required
                                                value={message}
                                                onChange={(e) => setMessage(e.target.value)}
                                                placeholder="Chúng tôi có thể hỗ trợ gì cho bạn?"
                                                className="w-full px-3 py-2.5 rounded-lg border border-[#E5E7EB] bg-white text-[13.5px] text-[#0F1115] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#5B3DF5] focus:ring-2 focus:ring-[#5B3DF5]/15 transition-colors resize-y"
                                            />
                                        </div>

                                        <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                            <p className="text-[11.5px] text-[#6B707B] leading-snug max-w-[240px]">
                                                Thông tin chỉ được dùng để phản hồi yêu cầu. Xem{' '}
                                                <Link href="/user/faq" className="font-medium text-[#0F1115] underline decoration-[#D1D5DB] underline-offset-2 hover:decoration-[#0F1115]">
                                                    chính sách bảo mật
                                                </Link>
                                                .
                                            </p>
                                            <button
                                                type="submit"
                                                disabled={submitting}
                                                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#5B3DF5] hover:bg-[#4C30DC] text-white text-[13px] font-semibold transition-colors disabled:opacity-60 cursor-pointer shrink-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#5B3DF5]/40"
                                            >
                                                <Send size={13.5} />
                                                <span>{submitting ? 'Đang gửi...' : 'Gửi tin nhắn'}</span>
                                            </button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        </div>
                    </div>
                </section>

                {/* BAND 2: "OTHER WAYS TO GET HELP" 4-CARD GRID WITH MINI UI MOCKUPS */}
                <section className="px-6 sm:px-10 lg:px-14 py-16 sm:py-20 border-b border-[#EAECEF]">
                    <h2 className="text-[26px] sm:text-[32px] font-semibold tracking-[-0.03em] text-[#0F1115] mb-8">
                        Các cách khác để được hỗ trợ
                    </h2>

                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        {/* Card 1: Help Center */}
                        <Link
                            href="/user/faq"
                            className="group rounded-2xl border border-[#EAECEF] bg-white p-4 hover:border-[#D0D3DA] transition-colors flex flex-col justify-between gap-5"
                        >
                            <div className="space-y-4">
                                <div className="h-[112px] rounded-xl bg-[#F6F7F9] border border-[#ECEEF2] p-3.5 flex flex-col justify-center overflow-hidden">
                                    <span className="text-[10px] font-medium text-[#8C909A] mb-1.5">Tìm tài liệu</span>
                                    <div className="bg-white border border-[#E5E7EB] rounded-lg px-2.5 py-2 flex items-center gap-1.5 shadow-[0_2px_6px_rgba(15,17,21,0.04)]">
                                        <Search size={11.5} className="text-[#8C909A] shrink-0" />
                                        <span className="text-[11px] font-medium text-[#374151] truncate">
                                            Chính sách hoàn tiền
                                        </span>
                                    </div>
                                </div>
                                <div className="px-1 space-y-1.5">
                                    <h3 className="text-[15px] font-semibold text-[#0F1115]">Trung tâm trợ giúp</h3>
                                    <p className="text-[12.5px] text-[#5C606C] leading-relaxed">
                                        Hướng dẫn từng bước cho mọi dịch vụ. Hầu hết câu hỏi được giải đáp trong một phút.
                                    </p>
                                </div>
                            </div>
                            <span className="px-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0F1115] group-hover:text-[#5B3DF5] transition-colors">
                                <span>Mở trợ giúp</span>
                                <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                            </span>
                        </Link>

                        {/* Card 2: Already a customer? */}
                        <Link
                            href={user ? '/user/orders' : '/login'}
                            className="group rounded-2xl border border-[#EAECEF] bg-white p-4 hover:border-[#D0D3DA] transition-colors flex flex-col justify-between gap-5"
                        >
                            <div className="space-y-4">
                                <div className="h-[112px] rounded-xl bg-[#F6F7F9] border border-[#ECEEF2] flex items-center justify-center p-4">
                                    <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#14151A] text-white text-[11.5px] font-medium shadow-[0_10px_22px_-8px_rgba(15,17,21,0.45)]">
                                        <ArrowUpRight size={12.5} className="text-white/80" />
                                        <span>Liên hệ hỗ trợ</span>
                                    </span>
                                </div>
                                <div className="px-1 space-y-1.5">
                                    <h3 className="text-[15px] font-semibold text-[#0F1115]">Đã có tài khoản?</h3>
                                    <p className="text-[12.5px] text-[#5C606C] leading-relaxed">
                                        Đăng nhập để gắn trực tiếp đơn hàng, lịch sử bảo hành và hoàn tiền vào yêu cầu của bạn.
                                    </p>
                                </div>
                            </div>
                            <span className="px-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0F1115] group-hover:text-[#5B3DF5] transition-colors">
                                <span>{user ? 'Xem đơn hàng' : 'Đăng nhập'}</span>
                                <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                            </span>
                        </Link>

                        {/* Card 3: Email */}
                        <a
                            href="mailto:support@lotuscare.vn"
                            className="group rounded-2xl border border-[#EAECEF] bg-white p-4 hover:border-[#D0D3DA] transition-colors flex flex-col justify-between gap-5"
                        >
                            <div className="space-y-4">
                                <div className="h-[112px] rounded-xl bg-[#F6F7F9] border border-[#ECEEF2] flex items-center justify-center p-4">
                                    <div className="bg-white border border-[#E5E7EB] rounded-xl px-3 py-2.5 flex items-center gap-2.5 shadow-[0_8px_20px_-10px_rgba(15,17,21,0.16)] max-w-full">
                                        <Mail size={14} className="text-[#5C606C] shrink-0" />
                                        <div className="min-w-0">
                                            <div className="text-[11px] font-semibold text-[#0F1115] truncate">
                                                support@lotuscare.vn
                                            </div>
                                            <div className="text-[10px] text-[#8C909A]">Tiếng Việt &amp; English</div>
                                        </div>
                                    </div>
                                </div>
                                <div className="px-1 space-y-1.5">
                                    <h3 className="text-[15px] font-semibold text-[#0F1115]">Email trực tiếp</h3>
                                    <p className="text-[12.5px] text-[#5C606C] leading-relaxed">
                                        Ưa thích dùng hòm thư riêng? Gửi trực tiếp cho đội ngũ bằng tiếng Việt hoặc tiếng Anh.
                                    </p>
                                </div>
                            </div>
                            <span className="px-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0F1115] group-hover:text-[#5B3DF5] transition-colors">
                                <span>Gửi email</span>
                                <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                            </span>
                        </a>

                        {/* Card 4: Warranty / Security */}
                        <Link
                            href="/user/warranty"
                            className="group rounded-2xl border border-[#EAECEF] bg-white p-4 hover:border-[#D0D3DA] transition-colors flex flex-col justify-between gap-5"
                        >
                            <div className="space-y-4">
                                <div className="h-[112px] rounded-xl bg-[#F6F7F9] border border-[#ECEEF2] flex items-center justify-center p-4">
                                    <div className="bg-white border border-[#E5E7EB] rounded-xl px-3 py-2.5 flex items-center justify-between gap-2.5 shadow-[0_8px_20px_-10px_rgba(15,17,21,0.16)] w-full max-w-[200px]">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <Lock size={13} className="text-[#5C606C] shrink-0" />
                                            <div className="min-w-0">
                                                <div className="text-[11px] font-semibold text-[#0F1115] truncate">bao-hanh</div>
                                                <div className="text-[9.5px] text-[#8C909A]">theo số Serial</div>
                                            </div>
                                        </div>
                                        <span className="px-1.5 py-0.5 rounded bg-[#E6F8EE] text-[#057A55] text-[10px] font-semibold shrink-0">
                                            24 tháng
                                        </span>
                                    </div>
                                </div>
                                <div className="px-1 space-y-1.5">
                                    <h3 className="text-[15px] font-semibold text-[#0F1115]">Bảo hành &amp; An toàn</h3>
                                    <p className="text-[12.5px] text-[#5C606C] leading-relaxed">
                                        Tra cứu thời hạn bảo hành theo Serial hoặc gửi yêu cầu kiểm định thiết bị chính hãng.
                                    </p>
                                </div>
                            </div>
                            <span className="px-1 inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#0F1115] group-hover:text-[#5B3DF5] transition-colors">
                                <span>Kiểm tra bảo hành</span>
                                <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
                            </span>
                        </Link>
                    </div>
                </section>

                {/* BAND 3: DRAMATIC DARK VIOLET GLOW CTA BANNER */}
                <section className="px-6 sm:px-10 lg:px-14 py-14 sm:py-20">
                    <div
                        className="relative overflow-hidden rounded-[22px] bg-[#0B0A10] px-6 py-20 sm:py-24 text-center flex flex-col items-center justify-center"
                        style={{
                            backgroundImage:
                                'radial-gradient(ellipse 68% 72% at 50% 4%, rgba(110, 74, 245, 0.72) 0%, rgba(75, 48, 178, 0.34) 38%, rgba(11, 10, 16, 0) 76%)',
                        }}
                    >
                        <h2 className="relative text-[32px] sm:text-[48px] font-semibold tracking-[-0.035em] leading-[1.08] max-w-2xl">
                            <span className="text-white">Sẵn sàng hỗ trợ </span>
                            <span className="text-[#8E8B9E]">mọi lúc bạn cần.</span>
                        </h2>
                        <p className="relative text-[14.5px] sm:text-[15.5px] text-[#A4A1B2] mt-4 max-w-[440px] leading-relaxed">
                            Bắt đầu với mã đơn hàng hoặc cuộc trò chuyện trực tiếp. Chuyên viên LotusCare phản hồi nhanh, minh bạch và không rườm rà.
                        </p>
                        <div className="relative mt-7">
                            <Link
                                href={user ? '/user/chat' : '/register'}
                                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white hover:bg-[#F3F4F6] text-[#0F1115] text-[13.5px] font-semibold transition-colors shadow-sm"
                            >
                                Bắt đầu ngay
                            </Link>
                        </div>
                    </div>
                </section>
            </main>

            {/* EDITORIAL FOOTER */}
            <footer className="border-t border-[#EAECEF] bg-white">
                <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
                    {/* Top row */}
                    <div className="py-10 flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-[#EAECEF]">
                        <div className="space-y-2.5 max-w-sm">
                            <Link href="/" className="inline-flex items-center gap-2.5">
                                {BRAND_MARK}
                                <span className="text-[15.5px] font-semibold tracking-[-0.02em] text-[#0F1115]">
                                    LotusCare
                                </span>
                            </Link>
                            <p className="text-[12.5px] text-[#5C606C] leading-relaxed">
                                Cổng chăm sóc khách hàng minh bạch. Theo dõi đơn hàng, hoàn tiền, bảo hành và khiếu nại trong một không gian duy nhất.
                            </p>
                        </div>

                        <div className="flex flex-wrap items-center gap-2.5">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#EAECEF] bg-[#FAFAFB] text-[11.5px] font-medium text-[#4B4F5A]">
                                <ShieldCheck size={13} className="text-[#6B707B]" />
                                Bảo mật dữ liệu khách hàng
                            </span>
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-md border border-[#EAECEF] bg-[#FAFAFB] text-[11.5px] font-medium text-[#4B4F5A]">
                                <Clock size={13} className="text-[#6B707B]" />
                                Hỗ trợ trực tuyến 24/7
                            </span>
                            <Link
                                href="/user/chat"
                                className="inline-flex items-center justify-center px-3.5 py-1.5 rounded-lg bg-[#5B3DF5] hover:bg-[#4C30DC] text-white text-[12.5px] font-semibold transition-colors"
                            >
                                Tư vấn ngay
                            </Link>
                        </div>
                    </div>

                    {/* Sitemap columns */}
                    <div className="py-10 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-8 text-[12.5px]">
                        <div className="space-y-2.5">
                            <h3 className="font-semibold text-[#0F1115]">Dịch vụ</h3>
                            <ul className="space-y-2 text-[#5C606C]">
                                <li><Link href="/user/orders" className="hover:text-[#0F1115] transition-colors">Đơn hàng &amp; Lịch sử</Link></li>
                                <li><Link href="/user/refund" className="hover:text-[#0F1115] transition-colors">Đổi trả &amp; Hoàn tiền</Link></li>
                                <li><Link href="/user/warranty" className="hover:text-[#0F1115] transition-colors">Bảo hành thiết bị</Link></li>
                                <li><Link href="/user/complaint" className="hover:text-[#0F1115] transition-colors">Khiếu nại &amp; Phản ánh</Link></li>
                            </ul>
                        </div>

                        <div className="space-y-2.5">
                            <h3 className="font-semibold text-[#0F1115]">Hỗ trợ</h3>
                            <ul className="space-y-2 text-[#5C606C]">
                                <li><Link href="/user/chat" className="hover:text-[#0F1115] transition-colors">Live Chat 24/7</Link></li>
                                <li><Link href="/user/new" className="hover:text-[#0F1115] transition-colors">Gửi phiếu yêu cầu</Link></li>
                                <li><Link href="/user/tickets" className="hover:text-[#0F1115] transition-colors">Theo dõi vé hỗ trợ</Link></li>
                                <li><Link href="/user/notifications" className="hover:text-[#0F1115] transition-colors">Thông báo của tôi</Link></li>
                            </ul>
                        </div>

                        <div className="space-y-2.5">
                            <h3 className="font-semibold text-[#0F1115]">Tài nguyên</h3>
                            <ul className="space-y-2 text-[#5C606C]">
                                <li><Link href="/user/faq" className="hover:text-[#0F1115] transition-colors">Trung tâm trợ giúp</Link></li>
                                <li><Link href="/user/feedback" className="hover:text-[#0F1115] transition-colors">Khảo sát hài lòng</Link></li>
                                <li><a href="mailto:support@lotuscare.vn" className="hover:text-[#0F1115] transition-colors">support@lotuscare.vn</a></li>
                                <li><a href="tel:19006868" className="hover:text-[#0F1115] transition-colors">Hotline: 1900 6868</a></li>
                            </ul>
                        </div>

                        <div className="space-y-2.5">
                            <h3 className="font-semibold text-[#0F1115]">Tài khoản</h3>
                            <ul className="space-y-2 text-[#5C606C]">
                                <li><Link href="/login" className="hover:text-[#0F1115] transition-colors">Đăng nhập</Link></li>
                                <li><Link href="/register" className="hover:text-[#0F1115] transition-colors">Tạo tài khoản</Link></li>
                                <li><Link href="/user/orders" className="hover:text-[#0F1115] transition-colors">Quản lý đơn hàng</Link></li>
                            </ul>
                        </div>

                        <div className="space-y-2.5">
                            <h3 className="font-semibold text-[#0F1115]">Nội bộ</h3>
                            <ul className="space-y-2 text-[#5C606C]">
                                <li><Link href="/staff/login" className="hover:text-[#0F1115] transition-colors">Cổng nhân viên</Link></li>
                                <li><Link href="/staff/dashboard" className="hover:text-[#0F1115] transition-colors">Bàn làm việc CSKH</Link></li>
                                <li><Link href="/admin" className="hover:text-[#0F1115] transition-colors">Quản trị hệ thống</Link></li>
                            </ul>
                        </div>
                    </div>

                    <div className="py-5 border-t border-[#F0F1F3] flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-[#8C909A]">
                        <p>© 2026 LotusCare. Cổng dịch vụ khách hàng.</p>
                        <div className="flex items-center gap-4">
                            <Link href="/user/faq" className="hover:text-[#0F1115] transition-colors">Chính sách bảo mật</Link>
                            <Link href="/user/faq" className="hover:text-[#0F1115] transition-colors">Điều khoản sử dụng</Link>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}
