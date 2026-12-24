'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import FloatingContactDock from '@/components/FloatingContactDock';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import {
    Package,
    Shield,
    RotateCcw,
    AlertTriangle,
    MessageSquare,
    LogOut,
    Menu,
    X,
    Bell,
    ChevronDown,
    FileText,
    Clock,
    HelpCircle,
    CheckCircle2,
    ShieldCheck,
    type LucideIcon,
} from 'lucide-react';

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

export default function UserPortalLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [openDropdown, setOpenDropdown] = useState<null | 'services' | 'solutions' | 'resources'>(null);
    const [unreadCount, setUnreadCount] = useState<number>(0);
    const navRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const saved = localStorage.getItem('user_account') || localStorage.getItem('user_info');
        if (saved) {
            try {
                const u = JSON.parse(saved);
                setUser(u);

                const token = getAuthToken();
                if (!token) return;

                const customerId = u.customerId || u.id;
                const email = u.email;
                const params = new URLSearchParams();
                if (customerId) params.set('customerId', String(customerId));
                if (email) params.set('email', email);

                fetch(`${API_BASE}/api/portal/notifications?${params.toString()}`, { headers: getAuthHeaders() })
                    .then((res) => (res.ok ? res.json() : []))
                    .then((data) => {
                        if (Array.isArray(data)) {
                            setUnreadCount(data.filter((n: any) => !n.isRead).length);
                        }
                    })
                    .catch(() => {});
            } catch {
                setUser(null);
            }
        } else {
            setUser(null);
            setUnreadCount(0);
        }
    }, [pathname]);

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

    const handleLogout = () => {
        if (confirm('Bạn có muốn đăng xuất khỏi Cổng Dịch Vụ Khách Hàng?')) {
            localStorage.removeItem('user_account');
            localStorage.removeItem('user_info');
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('agent_token');
            localStorage.removeItem('user_role');
            setUser(null);
            setUnreadCount(0);
            router.push('/login');
        }
    };

    if (pathname === '/user') {
        return <>{children}</>;
    }

    return (
        <div className="min-h-screen bg-[#FCFCFD] text-[#0F1115] font-sans flex flex-col antialiased selection:bg-[#5B3DF5]/15 selection:text-[#3A22B8]">
            {/* EDITORIAL STICKY NAVBAR (MATCHES HOMEPAGE) */}
            <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-sm border-b border-[#EAECEF]">
                <div className="max-w-[1160px] mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-4">
                    {/* Brand */}
                    <Link
                        href="/user"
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
                            const hasActiveChild = dd.items.some((i) => pathname.startsWith(i.href));
                            return (
                                <div key={key} className="relative">
                                    <button
                                        type="button"
                                        aria-expanded={isOpen}
                                        onClick={() => setOpenDropdown(isOpen ? null : key)}
                                        className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer ${
                                            hasActiveChild
                                                ? 'text-[#5B3DF5] bg-[#F4F3FF]'
                                                : 'text-[#4B4F5A] hover:text-[#0F1115] hover:bg-[#F5F6F8]'
                                        }`}
                                    >
                                        <span>{dd.label}</span>
                                        <ChevronDown size={13} className={`transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`} />
                                    </button>
                                    {isOpen && (
                                        <div className="absolute left-0 top-full mt-2 w-72 rounded-xl bg-white border border-[#EAECEF] shadow-[0_18px_40px_-14px_rgba(15,17,21,0.16)] p-2 z-50">
                                            {dd.items.map((item) => {
                                                const Icon = item.icon;
                                                const active = pathname.startsWith(item.href);
                                                return (
                                                    <Link
                                                        key={item.href}
                                                        href={item.href}
                                                        onClick={() => setOpenDropdown(null)}
                                                        className={`flex items-start gap-3 p-2.5 rounded-lg transition-colors ${
                                                            active ? 'bg-[#F4F3FF]' : 'hover:bg-[#F6F7F9]'
                                                        }`}
                                                    >
                                                        <div className="w-8 h-8 rounded-lg bg-[#F4F3FF] text-[#5B3DF5] flex items-center justify-center shrink-0 mt-0.5">
                                                            <Icon size={15} />
                                                        </div>
                                                        <div className="min-w-0">
                                                            <div className={`text-[13px] font-semibold ${active ? 'text-[#5B3DF5]' : 'text-[#0F1115]'}`}>
                                                                {item.label}
                                                            </div>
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
                            className={`px-3 py-1.5 rounded-lg text-[13.5px] font-medium transition-colors ${
                                pathname.startsWith('/user/tickets')
                                    ? 'text-[#5B3DF5] bg-[#F4F3FF]'
                                    : 'text-[#4B4F5A] hover:text-[#0F1115] hover:bg-[#F5F6F8]'
                            }`}
                        >
                            Tra cứu
                        </Link>

                        <div className="relative">
                            <button
                                type="button"
                                aria-expanded={openDropdown === 'resources'}
                                onClick={() => setOpenDropdown(openDropdown === 'resources' ? null : 'resources')}
                                className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-[13.5px] font-medium transition-colors cursor-pointer ${
                                    pathname.startsWith('/user/faq') || pathname.startsWith('/user/feedback')
                                        ? 'text-[#5B3DF5] bg-[#F4F3FF]'
                                        : 'text-[#4B4F5A] hover:text-[#0F1115] hover:bg-[#F5F6F8]'
                                }`}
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

                    {/* Right Actions */}
                    <div className="flex items-center gap-2 shrink-0">
                        <Link
                            href="/user/notifications"
                            title="Thông báo của tôi"
                            aria-label={`Thông báo của tôi${unreadCount > 0 ? ` (${unreadCount} chưa đọc)` : ''}`}
                            className={`relative p-2 rounded-lg transition-colors cursor-pointer ${
                                pathname.startsWith('/user/notifications')
                                    ? 'bg-[#F4F3FF] text-[#5B3DF5]'
                                    : 'text-[#4B4F5A] hover:text-[#0F1115] hover:bg-[#F5F6F8]'
                            }`}
                        >
                            <Bell size={17} />
                            {unreadCount > 0 && (
                                <span className="absolute top-1 right-1 min-w-[16px] h-[16px] px-1 bg-[#5B3DF5] text-white text-[9.5px] font-semibold rounded-full flex items-center justify-center border-2 border-white">
                                    {unreadCount > 9 ? '9+' : unreadCount}
                                </span>
                            )}
                        </Link>

                        {user ? (
                            <div className="hidden sm:flex items-center gap-1.5">
                                <Link
                                    href="/user/orders"
                                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E5E7EB] bg-white hover:bg-[#F6F7F9] text-[13px] font-medium text-[#0F1115] transition-colors max-w-[160px]"
                                    title="Xem đơn hàng & lịch sử"
                                >
                                    <span className="w-5 h-5 rounded-full bg-[#F4F3FF] text-[#5B3DF5] text-[10.5px] font-semibold flex items-center justify-center shrink-0">
                                        {(user.fullName || user.name || user.email || 'K').charAt(0).toUpperCase()}
                                    </span>
                                    <span className="truncate">
                                        {user.fullName || user.name || user.email?.split('@')[0]}
                                    </span>
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    title="Đăng xuất"
                                    aria-label="Đăng xuất"
                                    className="p-2 rounded-lg text-[#6B707B] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer"
                                >
                                    <LogOut size={15} />
                                </button>
                            </div>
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
                            className="inline-flex items-center justify-center px-3.5 py-2 rounded-lg bg-[#5B3DF5] hover:bg-[#4C30DC] text-white text-[13px] font-semibold transition-colors whitespace-nowrap"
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
                            { href: '/user', label: 'Trang chủ' },
                            { href: '/user/orders', label: 'Đơn hàng & Lịch sử' },
                            { href: '/user/refund', label: 'Đổi trả & Hoàn tiền' },
                            { href: '/user/warranty', label: 'Bảo hành thiết bị' },
                            { href: '/user/complaint', label: 'Khiếu nại dịch vụ' },
                            { href: '/user/tickets', label: 'Tra cứu vé hỗ trợ' },
                            { href: '/user/new', label: 'Gửi phiếu yêu cầu' },
                            { href: '/user/faq', label: 'Trung tâm trợ giúp' },
                            { href: '/user/notifications', label: `Thông báo${unreadCount > 0 ? ` (${unreadCount})` : ''}` },
                        ].map((link) => (
                            <Link
                                key={link.href}
                                href={link.href}
                                onClick={() => setMobileMenuOpen(false)}
                                className={`block px-3 py-2 rounded-lg text-[14px] font-medium ${
                                    pathname === link.href ? 'bg-[#F4F3FF] text-[#5B3DF5]' : 'text-[#374151] hover:bg-[#F6F7F9]'
                                }`}
                            >
                                {link.label}
                            </Link>
                        ))}
                        <div className="pt-2 mt-2 border-t border-[#EAECEF] flex items-center justify-between px-3">
                            {user ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        handleLogout();
                                    }}
                                    className="text-[13px] font-medium text-[#DC2626] inline-flex items-center gap-1.5 py-1.5 cursor-pointer"
                                >
                                    <LogOut size={14} /> Đăng xuất
                                </button>
                            ) : (
                                <Link
                                    href="/login"
                                    onClick={() => setMobileMenuOpen(false)}
                                    className="text-[13px] font-medium text-[#0F1115] py-1.5"
                                >
                                    Đăng nhập
                                </Link>
                            )}
                            <a href="tel:19006868" className="text-[13px] font-medium text-[#5B3DF5]">
                                Hotline: 1900 6868
                            </a>
                        </div>
                    </div>
                )}
            </header>

            {/* ARCHITECTURAL FRAME (MATCHES HOMEPAGE RAILS) */}
            <main className="flex-1 w-full max-w-[1160px] mx-auto bg-white border-x border-[#EAECEF]">
                {children}
            </main>

            <FloatingContactDock />

            {/* EDITORIAL FOOTER (MATCHES HOMEPAGE) */}
            <footer className="border-t border-[#EAECEF] bg-white">
                <div className="max-w-[1160px] mx-auto px-5 sm:px-8">
                    <div className="py-10 flex flex-col md:flex-row md:items-center justify-between gap-6 border-b border-[#EAECEF]">
                        <div className="space-y-2.5 max-w-sm">
                            <Link href="/user" className="inline-flex items-center gap-2.5">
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
