'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import FloatingContactDock from '@/components/FloatingContactDock';
import { LotusLogoMark } from '@/components/BrandLogo';
import { API_BASE, clearAuthSession, getAuthHeaders, getAuthToken } from '@/utils/api';
import {
    Package,
    ShieldCheck,
    RotateCcw,
    AlertTriangle,
    LogOut,
    Menu,
    X,
    ChevronDown,
    Clock,
    type LucideIcon,
} from 'lucide-react';

interface DropdownItem {
    href: string;
    label: string;
    desc: string;
    icon: LucideIcon;
}

const SERVICE_MENU_ITEMS: DropdownItem[] = [
    {
        href: '/user/orders',
        label: 'Đơn hàng & Lịch sử',
        desc: 'Tra cứu toàn bộ đơn mua và lộ trình giao nhận',
        icon: Package,
    },
    {
        href: '/user/refund',
        label: 'Đổi trả & Hoàn tiền',
        desc: 'Đổi trả trong 7 ngày, xử lý hoàn tiền minh bạch',
        icon: RotateCcw,
    },
    {
        href: '/user/warranty',
        label: 'Bảo hành chính hãng',
        desc: 'Kiểm tra hạn bảo hành theo số Serial và sửa chữa',
        icon: ShieldCheck,
    },
    {
        href: '/user/complaint',
        label: 'Khiếu nại dịch vụ',
        desc: 'Tiếp nhận sự cố và xử lý ưu tiên theo SLA',
        icon: AlertTriangle,
    },
];

export default function UserPortalLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [servicesOpen, setServicesOpen] = useState(false);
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
        const onNotificationsUpdated = (e: Event) => {
            const custom = e as CustomEvent<{ unreadCount?: number }>;
            if (typeof custom.detail?.unreadCount === 'number') {
                setUnreadCount(custom.detail.unreadCount);
            }
        };
        window.addEventListener('lotuscare:notifications-updated', onNotificationsUpdated);
        return () => window.removeEventListener('lotuscare:notifications-updated', onNotificationsUpdated);
    }, []);

    useEffect(() => {
        const onClickOutside = (e: MouseEvent) => {
            if (navRef.current && !navRef.current.contains(e.target as Node)) {
                setServicesOpen(false);
            }
        };
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setServicesOpen(false);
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
            clearAuthSession();
            setUser(null);
            setUnreadCount(0);
            router.push('/login');
        }
    };

    if (pathname === '/user') {
        return <>{children}</>;
    }

    const isServiceRoute = SERVICE_MENU_ITEMS.some((item) => pathname.startsWith(item.href));
    const isFullBleedPage =
        pathname === '/user/notifications' ||
        pathname.startsWith('/user/tickets') ||
        pathname.startsWith('/user/orders') ||
        pathname.startsWith('/user/faq');

    return (
        <div className="min-h-screen bg-[#F4F7FB] text-[#0B1B34] font-sans flex flex-col antialiased">
            {/* STICKY HEADER — SYNCHRONIZED WITH HOMEPAGE */}
            <header className="sticky top-0 z-40 bg-white/95 backdrop-blur border-b border-slate-200/80">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
                    {/* Original LotusCare Logo */}
                    <Link
                        href="/"
                        className="inline-flex items-center gap-3 shrink-0 group focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600/40 rounded-lg"
                    >
                        <LotusLogoMark
                            className="w-10 h-10 group-hover:brightness-110 transition-all"
                            iconClassName="w-[26px] h-[26px]"
                        />
                        <span className="text-[20px] font-extrabold tracking-tight leading-none text-slate-900">
                            Lotus<span className="text-blue-600">Care</span>
                        </span>
                    </Link>

                    {/* Center Clean Navigation (Matches Homepage) */}
                    <nav ref={navRef} aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-7">
                        <div className="relative">
                            <button
                                type="button"
                                aria-expanded={servicesOpen}
                                onClick={() => setServicesOpen((prev) => !prev)}
                                className={`inline-flex items-center gap-1 text-[14.5px] whitespace-nowrap transition-colors cursor-pointer ${
                                    isServiceRoute || servicesOpen
                                        ? 'text-[#2563EB] font-semibold'
                                        : 'text-[#475569] hover:text-[#0B1B34] font-medium'
                                }`}
                            >
                                <span>Dịch vụ</span>
                                <ChevronDown
                                    size={14}
                                    className={`transition-transform duration-150 ${servicesOpen ? 'rotate-180' : ''}`}
                                />
                            </button>

                            {servicesOpen && (
                                <div className="absolute left-0 top-full mt-3 w-80 rounded-2xl bg-white border border-slate-200/90 shadow-xl p-2 z-50">
                                    {SERVICE_MENU_ITEMS.map((item) => {
                                        const Icon = item.icon;
                                        const active = pathname.startsWith(item.href);
                                        return (
                                            <Link
                                                key={item.href}
                                                href={item.href}
                                                onClick={() => setServicesOpen(false)}
                                                className={`flex items-start gap-3 p-2.5 rounded-xl transition-colors ${
                                                    active ? 'bg-[#EEF4FE]' : 'hover:bg-[#F4F7FB]'
                                                }`}
                                            >
                                                <div className="w-8 h-8 rounded-lg bg-[#E6EFFF] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                                                    <Icon size={15} />
                                                </div>
                                                <div className="min-w-0">
                                                    <div
                                                        className={`text-[13.5px] font-semibold ${
                                                            active ? 'text-[#2563EB]' : 'text-[#0B1B34]'
                                                        }`}
                                                    >
                                                        {item.label}
                                                    </div>
                                                    <div className="text-[12px] text-[#64748B] leading-snug mt-0.5">
                                                        {item.desc}
                                                    </div>
                                                </div>
                                            </Link>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        <Link
                            href="/user/tickets"
                            className={`text-[14.5px] whitespace-nowrap transition-colors ${
                                pathname.startsWith('/user/tickets')
                                    ? 'text-[#2563EB] font-semibold'
                                    : 'text-[#475569] hover:text-[#0B1B34] font-medium'
                            }`}
                        >
                            Phiếu của tôi
                        </Link>

                        <Link
                            href="/user/faq"
                            className={`text-[14.5px] whitespace-nowrap transition-colors ${
                                pathname.startsWith('/user/faq')
                                    ? 'text-[#2563EB] font-semibold'
                                    : 'text-[#475569] hover:text-[#0B1B34] font-medium'
                            }`}
                        >
                            Trung tâm trợ giúp
                        </Link>

                        <Link
                            href="/user/notifications"
                            className={`text-[14.5px] whitespace-nowrap transition-colors ${
                                pathname.startsWith('/user/notifications')
                                    ? 'text-[#2563EB] font-semibold'
                                    : 'text-[#475569] hover:text-[#0B1B34] font-medium'
                            }`}
                        >
                            {unreadCount > 0 ? `Thông báo (${unreadCount})` : 'Thông báo'}
                        </Link>

                        <Link
                            href="/user/feedback"
                            className={`text-[14.5px] whitespace-nowrap transition-colors ${
                                pathname.startsWith('/user/feedback')
                                    ? 'text-[#2563EB] font-semibold'
                                    : 'text-[#475569] hover:text-[#0B1B34] font-medium'
                            }`}
                        >
                            Đánh giá
                        </Link>
                    </nav>

                    {/* Right Actions (Matches Homepage) */}
                    <div className="flex items-center gap-3 shrink-0">
                        {user ? (
                            <div className="hidden sm:flex items-center gap-1.5">
                                <Link
                                    href="/user/orders"
                                    className="inline-flex items-center px-3.5 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13.5px] font-semibold text-[#0B1B34] transition-colors max-w-[160px] truncate"
                                    title="Xem đơn hàng & lịch sử"
                                >
                                    {user.fullName || user.name || user.email?.split('@')[0] || 'Tài khoản'}
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    title="Đăng xuất"
                                    aria-label="Đăng xuất"
                                    className="p-2 rounded-lg text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer"
                                >
                                    <LogOut size={16} />
                                </button>
                            </div>
                        ) : (
                            <Link
                                href="/login"
                                className="hidden sm:inline-flex items-center px-3 py-2 rounded-lg text-[14px] font-semibold text-[#475569] hover:text-[#0B1B34] transition-colors"
                            >
                                Đăng nhập
                            </Link>
                        )}

                        <Link
                            href="/user/chat"
                            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold transition-colors shadow-sm whitespace-nowrap"
                        >
                            Live Chat 24/7
                        </Link>

                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen((v) => !v)}
                            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
                            className="lg:hidden p-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
                        >
                            {mobileMenuOpen ? <X size={20} /> : <Menu size={20} />}
                        </button>
                    </div>
                </div>

                {/* Mobile Drawer */}
                {mobileMenuOpen && (
                    <div className="lg:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1">
                        {[
                            { href: '/', label: 'Trang chủ' },
                            { href: '/user/orders', label: 'Đơn hàng & Lịch sử' },
                            { href: '/user/refund', label: 'Đổi trả & Hoàn tiền' },
                            { href: '/user/warranty', label: 'Bảo hành chính hãng' },
                            { href: '/user/complaint', label: 'Khiếu nại dịch vụ' },
                            { href: '/user/tickets', label: 'Phiếu của tôi' },
                            { href: '/user/new', label: 'Gửi phiếu hỗ trợ' },
                            { href: '/user/faq', label: 'Trung tâm trợ giúp' },
                            {
                                href: '/user/notifications',
                                label: unreadCount > 0 ? `Thông báo (${unreadCount})` : 'Thông báo',
                            },
                            { href: '/user/feedback', label: 'Đánh giá dịch vụ' },
                        ].map((link) => {
                            const active = pathname === link.href;
                            return (
                                <Link
                                    key={link.href}
                                    href={link.href}
                                    onClick={() => setMobileMenuOpen(false)}
                                    className={`block px-3 py-2 rounded-lg text-[14px] font-medium ${
                                        active
                                            ? 'bg-[#EEF4FE] text-[#2563EB] font-semibold'
                                            : 'text-slate-700 hover:bg-slate-100'
                                    }`}
                                >
                                    {link.label}
                                </Link>
                            );
                        })}
                        <div className="pt-2 mt-2 border-t border-slate-200 flex items-center justify-between px-3">
                            {user ? (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setMobileMenuOpen(false);
                                        handleLogout();
                                    }}
                                    className="text-[13.5px] font-semibold text-rose-600 inline-flex items-center gap-1.5 py-1.5 cursor-pointer"
                                >
                                    <LogOut size={14} /> Đăng xuất
                                </button>
                            ) : (
                                <Link
                                    href="/login"
                                    onClick={() => setMobileMenuOpen(false)}
                                    className="text-[13.5px] font-semibold text-[#0B1B34] py-1.5"
                                >
                                    Đăng nhập
                                </Link>
                            )}
                            <a href="tel:19006868" className="text-[13px] font-semibold text-[#2563EB]">
                                Hotline: 1900 6868
                            </a>
                        </div>
                    </div>
                )}
            </header>

            {/* MAIN CONTENT */}
            {isFullBleedPage ? (
                <main className="flex-1 w-full bg-[#F4F7FB]">{children}</main>
            ) : (
                <main className="flex-1 w-full max-w-[1160px] mx-auto bg-white border-x border-[#EAECEF]">
                    {children}
                </main>
            )}

            <FloatingContactDock />

            {/* FOOTER — CONSISTENT WITH HOMEPAGE */}
            <footer className="bg-slate-900 text-slate-300">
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
                            <li>
                                <Link href="/user/orders" className="hover:text-white transition-colors">
                                    Đơn hàng &amp; Lịch sử
                                </Link>
                            </li>
                            <li>
                                <Link href="/user/refund" className="hover:text-white transition-colors">
                                    Đổi trả &amp; Hoàn tiền
                                </Link>
                            </li>
                            <li>
                                <Link href="/user/warranty" className="hover:text-white transition-colors">
                                    Bảo hành chính hãng
                                </Link>
                            </li>
                            <li>
                                <Link href="/user/complaint" className="hover:text-white transition-colors">
                                    Khiếu nại dịch vụ
                                </Link>
                            </li>
                        </ul>
                    </div>

                    <div className="space-y-2.5">
                        <h3 className="font-semibold text-white">Hỗ trợ</h3>
                        <ul className="space-y-2 text-slate-400">
                            <li>
                                <Link href="/user/chat" className="hover:text-white transition-colors">
                                    Live Chat 24/7
                                </Link>
                            </li>
                            <li>
                                <Link href="/user/new" className="hover:text-white transition-colors">
                                    Gửi phiếu yêu cầu
                                </Link>
                            </li>
                            <li>
                                <Link href="/user/tickets" className="hover:text-white transition-colors">
                                    Theo dõi vé hỗ trợ
                                </Link>
                            </li>
                            <li>
                                <Link href="/user/notifications" className="hover:text-white transition-colors">
                                    Thông báo của tôi
                                </Link>
                            </li>
                        </ul>
                    </div>

                    <div className="space-y-2.5">
                        <h3 className="font-semibold text-white">Tài khoản</h3>
                        <ul className="space-y-2 text-slate-400">
                            <li>
                                <Link href="/login" className="hover:text-white transition-colors">
                                    Đăng nhập
                                </Link>
                            </li>
                            <li>
                                <Link href="/register" className="hover:text-white transition-colors">
                                    Đăng ký tài khoản
                                </Link>
                            </li>
                            <li>
                                <Link href="/user/faq" className="hover:text-white transition-colors">
                                    Trung tâm trợ giúp
                                </Link>
                            </li>
                            <li>
                                <Link href="/user/feedback" className="hover:text-white transition-colors">
                                    Đánh giá dịch vụ
                                </Link>
                            </li>
                        </ul>
                    </div>

                    <div className="space-y-2.5">
                        <h3 className="font-semibold text-white">Nội bộ</h3>
                        <ul className="space-y-2 text-slate-400">
                            <li>
                                <Link href="/staff/login" className="hover:text-white transition-colors">
                                    Cổng nhân viên
                                </Link>
                            </li>
                            <li>
                                <Link href="/staff/dashboard" className="hover:text-white transition-colors">
                                    Bàn làm việc CSKH
                                </Link>
                            </li>
                            <li>
                                <Link href="/admin" className="hover:text-white transition-colors">
                                    Quản trị hệ thống
                                </Link>
                            </li>
                        </ul>
                    </div>
                </div>

                <div className="border-t border-slate-800 py-5 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-slate-400">
                    <p>© 2026 LotusCare. Trung tâm chăm sóc khách hàng.</p>
                    <p className="inline-flex items-center gap-1.5">
                        <Clock size={12} className="text-slate-500" />
                        <span>Hotline: 1900 6868 · support@lotuscare.vn</span>
                    </p>
                </div>
            </footer>
        </div>
    );
}
