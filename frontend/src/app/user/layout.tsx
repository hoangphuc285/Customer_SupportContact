'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import BrandLogo from '@/components/BrandLogo';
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
    PhoneCall,
    ArrowRight,
    Bell,
    User,
    LogIn,
} from 'lucide-react';

export default function UserPortalLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const [unreadCount, setUnreadCount] = useState<number>(0);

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
                            const unread = data.filter((n: any) => !n.isRead).length;
                            setUnreadCount(unread);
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

    const mainNavLinks = [
        { href: '/user', label: 'Trang chủ', exact: true },
        { href: '/user/orders', label: 'Đơn & Lịch sử' },
        { href: '/user/tickets', label: 'Vé hỗ trợ' },
        { href: '/user/faq', label: 'Trợ giúp' },
        { href: '/user/new', label: 'Gửi yêu cầu' },
    ];

    const isActiveLink = (href: string, exact?: boolean) =>
        exact ? pathname === href : pathname.startsWith(href);

    return (
        <div className="min-h-screen bg-slate-50 text-slate-900 font-sans flex flex-col selection:bg-blue-100 selection:text-blue-900">
            {/* STICKY GLASS HEADER */}
            <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-md border-b border-slate-200/90 shadow-sm">
                <div className="w-full max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
                    <div className="shrink-0 flex items-center">
                        <BrandLogo />
                    </div>

                    <nav className="hidden xl:flex items-center gap-1" aria-label="Điều hướng chính">
                        {mainNavLinks.map((item) => {
                            const active = isActiveLink(item.href, item.exact);
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    aria-current={active ? 'page' : undefined}
                                    className={`relative px-3.5 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors duration-200 shrink-0 cursor-pointer ${
                                        active
                                            ? 'text-blue-700 bg-blue-50'
                                            : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/80'
                                    }`}
                                >
                                    {item.label}
                                    {active && (
                                        <span
                                            className="absolute bottom-0.5 left-3.5 right-3.5 h-0.5 rounded-full bg-blue-600"
                                            aria-hidden="true"
                                        />
                                    )}
                                </Link>
                            );
                        })}
                    </nav>

                    <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                        <a
                            href="tel:19006868"
                            className="hidden md:inline-flex items-center gap-1.5 text-sm font-semibold text-slate-700 hover:text-blue-600 transition-colors whitespace-nowrap shrink-0 px-2"
                        >
                            <PhoneCall size={15} className="text-emerald-600 shrink-0" aria-hidden="true" />
                            <span className="font-mono font-bold tabular-nums">1900 6868</span>
                        </a>

                        <Link
                            href="/user/chat"
                            className="inline-flex items-center gap-1.5 px-4 sm:px-5 py-2.5 rounded-full bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold shadow-sm transition-colors duration-200 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2"
                        >
                            <span>Tư vấn ngay</span>
                            <ArrowRight size={14} className="shrink-0" aria-hidden="true" />
                        </Link>

                        <Link
                            href="/user/notifications"
                            title="Thông báo của tôi"
                            aria-label={`Thông báo của tôi${unreadCount > 0 ? ` (${unreadCount} chưa đọc)` : ''}`}
                            className={`relative p-2.5 rounded-xl transition-colors duration-200 shrink-0 cursor-pointer ${
                                pathname.startsWith('/user/notifications')
                                    ? 'bg-blue-50 text-blue-700'
                                    : 'text-slate-600 hover:text-blue-700 hover:bg-slate-100'
                            }`}
                        >
                            <Bell size={19} />
                            {unreadCount > 0 && (
                                <span className="absolute top-1 right-1 min-w-[18px] h-[18px] px-1 bg-rose-600 text-white text-[10px] font-bold rounded-full flex items-center justify-center border-2 border-white">
                                    {unreadCount > 9 ? '9+' : unreadCount}
                                </span>
                            )}
                        </Link>

                        {user ? (
                            <div className="flex items-center gap-2 pl-2.5 border-l border-slate-200 shrink-0">
                                <Link
                                    href="/user/orders"
                                    className="hidden sm:flex items-center gap-2 rounded-xl px-2 py-1 hover:bg-slate-100 transition-colors cursor-pointer"
                                    title="Xem đơn hàng & lịch sử"
                                >
                                    <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-700 flex items-center justify-center text-xs font-bold shrink-0">
                                        {(user.fullName || user.name || user.email || 'K').charAt(0).toUpperCase()}
                                    </div>
                                    <div className="text-left leading-tight">
                                        <p className="text-xs font-bold text-slate-900 whitespace-nowrap max-w-[120px] truncate">
                                            {user.fullName || user.name || user.email?.split('@')[0]}
                                        </p>
                                        <span className="text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                                            Khách hàng
                                        </span>
                                    </div>
                                </Link>
                                <button
                                    type="button"
                                    onClick={handleLogout}
                                    title="Đăng xuất"
                                    aria-label="Đăng xuất"
                                    className="p-2 rounded-xl text-slate-500 hover:text-rose-600 hover:bg-rose-50 transition-colors cursor-pointer shrink-0"
                                >
                                    <LogOut size={17} />
                                </button>
                            </div>
                        ) : (
                            <Link
                                href="/login"
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                            >
                                <LogIn size={15} />
                                <span className="hidden sm:inline">Đăng nhập</span>
                            </Link>
                        )}

                        <button
                            type="button"
                            onClick={() => setMobileMenuOpen((v) => !v)}
                            aria-label={mobileMenuOpen ? 'Đóng menu' : 'Mở menu'}
                            aria-expanded={mobileMenuOpen}
                            className="p-2 text-slate-600 hover:text-slate-900 xl:hidden rounded-xl hover:bg-slate-100 shrink-0 cursor-pointer"
                        >
                            {mobileMenuOpen ? <X size={22} /> : <Menu size={22} />}
                        </button>
                    </div>
                </div>

                {/* MOBILE DRAWER */}
                {mobileMenuOpen && (
                    <div className="xl:hidden bg-white border-t border-slate-200 px-4 py-3 space-y-1 shadow-lg">
                        {mainNavLinks.map((item) => {
                            const active = isActiveLink(item.href, item.exact);
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    onClick={() => setMobileMenuOpen(false)}
                                    className={`block px-4 py-2.5 rounded-xl text-sm font-semibold transition-colors ${
                                        active ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
                                    }`}
                                >
                                    {item.label}
                                </Link>
                            );
                        })}
                        <Link
                            href="/user/notifications"
                            onClick={() => setMobileMenuOpen(false)}
                            className="flex items-center justify-between px-4 py-2.5 rounded-xl text-sm font-semibold text-slate-700 hover:bg-slate-50"
                        >
                            <span>Thông báo</span>
                            {unreadCount > 0 && (
                                <span className="px-2 py-0.5 rounded-full text-xs font-bold bg-rose-600 text-white">
                                    {unreadCount}
                                </span>
                            )}
                        </Link>
                        <div className="pt-2 mt-2 border-t border-slate-100 flex items-center justify-between px-4 py-1.5">
                            <a href="tel:19006868" className="text-sm font-semibold text-blue-700 flex items-center gap-1.5">
                                <PhoneCall size={15} />
                                <span>Hotline: 1900 6868</span>
                            </a>
                            {!user && (
                                <Link
                                    href="/login"
                                    onClick={() => setMobileMenuOpen(false)}
                                    className="inline-flex items-center gap-1 text-sm font-semibold text-slate-700"
                                >
                                    <User size={14} /> Đăng nhập
                                </Link>
                            )}
                        </div>
                    </div>
                )}
            </header>

            {/* MAIN CONTENT */}
            <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8">
                {children}
            </main>

            <FloatingContactDock />

            {/* FOOTER */}
            <footer className="bg-white text-slate-600 border-t border-slate-200 mt-16 text-sm">
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
                    <div className="grid grid-cols-1 md:grid-cols-4 gap-8 pb-10 border-b border-slate-100">
                        <div className="space-y-3">
                            <BrandLogo />
                            <p className="text-xs text-slate-600 leading-relaxed pt-1">
                                Cổng Chăm sóc &amp; Hậu mãi Khách hàng LotusCare — theo dõi đơn hàng, hoàn tiền, bảo hành và khiếu nại minh bạch 24/7.
                            </p>
                            <div className="flex items-center gap-2 text-xs text-emerald-700 font-semibold">
                                <span className="w-2 h-2 rounded-full bg-emerald-500" aria-hidden="true" />
                                <span>Hệ thống hỗ trợ đang trực tuyến</span>
                            </div>
                        </div>

                        <div className="space-y-2.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Dịch vụ hậu mãi</h4>
                            <ul className="space-y-2 text-xs">
                                <li>
                                    <Link href="/user/orders" className="hover:text-blue-600 transition-colors flex items-center gap-2">
                                        <Package size={14} className="text-blue-600" />
                                        <span>Đơn hàng &amp; Lịch sử giao dịch</span>
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/user/refund" className="hover:text-blue-600 transition-colors flex items-center gap-2">
                                        <RotateCcw size={14} className="text-emerald-600" />
                                        <span>Đổi trả &amp; Hoàn tiền</span>
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/user/warranty" className="hover:text-blue-600 transition-colors flex items-center gap-2">
                                        <Shield size={14} className="text-blue-600" />
                                        <span>Bảo hành &amp; Sửa chữa</span>
                                    </Link>
                                </li>
                                <li>
                                    <Link href="/user/complaint" className="hover:text-blue-600 transition-colors flex items-center gap-2">
                                        <AlertTriangle size={14} className="text-rose-600" />
                                        <span>Khiếu nại &amp; Phản ánh</span>
                                    </Link>
                                </li>
                            </ul>
                        </div>

                        <div className="space-y-2.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Tra cứu &amp; Tiện ích</h4>
                            <ul className="space-y-2 text-xs">
                                <li>
                                    <Link href="/user/chat" className="hover:text-blue-600 transition-colors flex items-center gap-2">
                                        <MessageSquare size={14} className="text-blue-600" />
                                        <span>Tư vấn trực tuyến 24/7</span>
                                    </Link>
                                </li>
                                <li><Link href="/user/tickets" className="hover:text-blue-600 transition-colors">Theo dõi vé hỗ trợ</Link></li>
                                <li><Link href="/user/new" className="hover:text-blue-600 transition-colors">Gửi phiếu yêu cầu mới</Link></li>
                                <li><Link href="/user/faq" className="hover:text-blue-600 transition-colors">Câu hỏi thường gặp</Link></li>
                                <li><Link href="/staff/login" className="hover:text-blue-600 transition-colors text-slate-500">Cổng nhân viên nội bộ</Link></li>
                            </ul>
                        </div>

                        <div className="space-y-2.5">
                            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-900">Liên hệ hỗ trợ</h4>
                            <div className="space-y-1.5 text-xs text-slate-600">
                                <p className="font-bold text-slate-900 flex items-center gap-1.5">
                                    <PhoneCall size={14} className="text-emerald-600" />
                                    <span>Hotline: 1900 6868</span>
                                </p>
                                <p>Email: <a href="mailto:support@lotuscare.vn" className="text-blue-600 hover:underline">support@lotuscare.vn</a></p>
                                <p>Hỗ trợ thoại: 08:00 – 22:00 (Thứ 2 – Chủ nhật)</p>
                                <p className="text-slate-500">Tiếp nhận Live Chat &amp; yêu cầu trực tuyến 24/7.</p>
                            </div>
                        </div>
                    </div>

                    <div className="pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
                        <p>© 2026 LotusCare. Cổng Dịch Vụ Khách Hàng.</p>
                        <div className="flex items-center gap-4">
                            <span>Chính sách bảo mật</span>
                            <span aria-hidden="true">•</span>
                            <span>Điều khoản dịch vụ</span>
                            <span aria-hidden="true">•</span>
                            <span>Cam kết xử lý đúng hạn</span>
                        </div>
                    </div>
                </div>
            </footer>
        </div>
    );
}
