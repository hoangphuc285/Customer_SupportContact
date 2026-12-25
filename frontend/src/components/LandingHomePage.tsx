'use client';

import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
    Package,
    RotateCcw,
    ShieldCheck,
    AlertTriangle,
    ArrowRight,
    ChevronDown,
    Menu,
    X,
    Plus,
    Minus,
    CheckCircle2,
    BookOpen,
    LogOut,
    type LucideIcon,
} from 'lucide-react';
import { API_BASE, clearAuthSession, getAuthHeaders, getAuthToken } from '@/utils/api';
import { getStoredUser, ORDER_STATUS_LABEL, type PortalOrder } from '@/components/user/types';
import { LotusLogoMark } from '@/components/BrandLogo';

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
        desc: 'Tiếp nhận sự cố và ưu tiên xử lý nhanh chóng',
        icon: AlertTriangle,
    },
];

const HELP_CARDS = [
    {
        imageUrl: '/images/home/card-orders.svg',
        title: 'Đơn hàng & Giao nhận',
        desc: 'Theo dõi hành trình giao nhận, mã vận đơn và lịch sử mua hàng của bạn.',
        cta: 'Tra cứu đơn',
        href: '/user/orders',
    },
    {
        imageUrl: '/images/home/card-refund.svg',
        title: 'Đổi trả & Hoàn tiền',
        desc: 'Gửi yêu cầu đổi trả trong 7 ngày và theo dõi tiến độ hoàn tiền minh bạch.',
        cta: 'Yêu cầu đổi trả',
        href: '/user/refund',
    },
    {
        imageUrl: '/images/home/card-warranty.svg',
        title: 'Bảo hành chính hãng',
        desc: 'Kiểm tra hạn bảo hành 12–24 tháng theo số Serial và đặt lịch sửa chữa.',
        cta: 'Kiểm tra bảo hành',
        href: '/user/warranty',
    },
    {
        imageUrl: '/images/home/card-complaint.svg',
        title: 'Khiếu nại & Phản ánh',
        desc: 'Báo sự cố đơn hàng hoặc chất lượng phục vụ để được ưu tiên xử lý sớm.',
        cta: 'Gửi phản ánh',
        href: '/user/complaint',
    },
];

const ORDER_PROGRESS_STEPS = ['Đã đặt', 'Đã đóng gói', 'Đang giao', 'Đã nhận'];

function getHeroOrderStepIndex(status?: string): number {
    switch ((status || '').toUpperCase()) {
        case 'PENDING':
        case 'CONFIRMED':
            return 0;
        case 'PACKING':
            return 1;
        case 'SHIPPING':
            return 2;
        case 'DELIVERED':
        case 'COMPLETED':
        case 'RETURNED':
        case 'REFUNDED':
            return 3;
        default:
            return 2;
    }
}

const STATS_ITEMS = [
    { value: '24/7', label: 'Trò chuyện & tiếp nhận yêu cầu' },
    { value: '≤ 15 phút', label: 'Phản hồi sự cố khẩn cấp' },
    { value: '7 ngày', label: 'Đổi trả & hoàn tiền minh bạch' },
    { value: '12–24 tháng', label: 'Bảo hành chính hãng theo mã máy' },
];

const PLATFORM_FEATURES = [
    {
        step: '01',
        title: 'Trò chuyện & hỗ trợ đa kênh 24/7',
        desc: 'Trò chuyện trực tuyến 24/7 cùng Trợ lý AI tra cứu đơn hàng, bảo hành tức thì hoặc kết nối chuyên viên qua Web và Tổng đài 1900 6868.',
        href: '/user/chat',
    },
    {
        step: '02',
        title: 'Chuyển đúng chuyên viên phụ trách',
        desc: 'Mọi yêu cầu hoàn tiền, bảo hành kỹ thuật, giao vận hay khiếu nại đều được tự động chuyển đúng chuyên viên phụ trách.',
        href: '/user/new',
    },
    {
        step: '03',
        title: 'Theo dõi tiến độ & thời gian xử lý',
        desc: 'Cấp mã phiếu rõ ràng cho từng yêu cầu, cập nhật thông báo tự động và ghi nhận đánh giá hài lòng theo thời gian thực.',
        href: '/user/tickets',
    },
];

type FaqCategory = 'ALL' | 'ORDER' | 'REFUND' | 'WARRANTY' | 'TICKET';

interface FaqItem {
    id: string;
    category: Exclude<FaqCategory, 'ALL'>;
    question: string;
    answer: string;
}

const FAQ_TABS: { key: FaqCategory; label: string }[] = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'ORDER', label: 'Đơn hàng' },
    { key: 'REFUND', label: 'Hoàn tiền' },
    { key: 'WARRANTY', label: 'Bảo hành' },
    { key: 'TICKET', label: 'Phiếu & Tài khoản' },
];

const FAQ_ITEMS: FaqItem[] = [
    {
        id: 'track-ticket',
        category: 'TICKET',
        question: 'Làm sao để theo dõi phiếu hỗ trợ?',
        answer: 'Vào mục "Phiếu của tôi" và nhập mã phiếu (VD: TK-...) để xem trạng thái xử lý, bộ phận phụ trách và phản hồi mới nhất theo thời gian thực.',
    },
    {
        id: 'sla-time',
        category: 'TICKET',
        question: 'Bao lâu thì yêu cầu của tôi được phản hồi?',
        answer: 'LotusCare cam kết thời gian phản hồi rõ ràng: sự cố khẩn cấp phản hồi trong 15 phút, yêu cầu ưu tiên cao (như hoàn tiền) trong 1 giờ, và yêu cầu thông thường trong vòng 24 giờ.',
    },
    {
        id: 'late-order',
        category: 'ORDER',
        question: 'Đơn hàng giao chậm hoặc gặp sự cố, tôi cần làm gì?',
        answer: 'Bạn hãy kiểm tra mã vận đơn trong mục "Đơn hàng & Lịch sử" hoặc nhắn mã đơn (VD: DH-2103) vào Live Chat 24/7 để bộ phận giao vận kiểm tra lộ trình và hỗ trợ kịp thời.',
    },
    {
        id: 'refund-time',
        category: 'REFUND',
        question: 'Khi nào tôi nhận được tiền hoàn sau khi yêu cầu đổi trả?',
        answer: 'Khách hàng được đổi trả hoặc hoàn tiền 100% trong vòng 7 ngày nếu sản phẩm lỗi từ nhà sản xuất. Sau khi phê duyệt, tiền sẽ về tài khoản trong 24–48 giờ (tối đa 3–5 ngày làm việc tùy ngân hàng).',
    },
    {
        id: 'warranty-serial',
        category: 'WARRANTY',
        question: 'Cách kiểm tra thời hạn bảo hành của thiết bị?',
        answer: 'Truy cập mục "Bảo hành chính hãng", chọn trực tiếp thiết bị từ đơn hàng của bạn hoặc nhập số Serial / mã máy (VD: SN-...) để xem thời hạn bảo hành 12–24 tháng và gửi phiếu sửa chữa.',
    },
    {
        id: 'complaint-guide',
        category: 'TICKET',
        question: 'Tôi muốn gửi khiếu nại về dịch vụ hoặc sản phẩm thì làm thế nào?',
        answer: 'Bạn có thể tạo phản ánh tại mục "Khiếu nại dịch vụ" và đính kèm mã đơn hàng hoặc mã phiếu liên quan. Yêu cầu sẽ được chuyển thẳng tới bộ phận phụ trách và Ban Quản lý.',
    },
];

interface PolicyItem {
    id: string;
    title: string;
    summary: string;
    details: string[];
    actionLabel: string;
    actionHref: string;
}

const POLICY_ITEMS: PolicyItem[] = [
    {
        id: 'refund-policy',
        title: 'Chính sách đổi trả & hoàn tiền',
        summary: 'Đổi trả hoặc hoàn tiền 100% trong 7 ngày nếu sản phẩm lỗi từ nhà sản xuất.',
        details: [
            'Áp dụng đổi mới hoặc hoàn tiền 100% trong vòng 7 ngày kể từ ngày nhận hàng đối với sản phẩm lỗi kỹ thuật từ nhà sản xuất.',
            'Hạn mức phê duyệt minh bạch: đơn ≤ 500.000đ duyệt tự động khi hợp lệ; từ > 500.000đ đến 5.000.000đ duyệt bởi Trưởng nhóm Chăm sóc khách hàng; trên 5.000.000đ duyệt bởi Quản lý.',
            'Thời gian tiền hoàn về phương thức thanh toán ban đầu từ 24–48 giờ (tối đa 3–5 ngày làm việc tùy ngân hàng).',
        ],
        actionLabel: 'Gửi yêu cầu đổi trả',
        actionHref: '/user/refund',
    },
    {
        id: 'warranty-policy',
        title: 'Chính sách bảo hành chính hãng',
        summary: 'Bảo hành tiêu chuẩn 12–24 tháng theo số Serial, hỗ trợ 100% phí vận chuyển hai chiều.',
        details: [
            'Thời hạn bảo hành tiêu chuẩn từ 12 đến 24 tháng theo từng thiết bị và số Serial (SN-...).',
            'Hỗ trợ 3 hình thức tiếp nhận linh hoạt: gửi qua bưu điện, mang trực tiếp tới trạm LotusCare hoặc kỹ thuật viên hỗ trợ tận nơi.',
            'Cửa hàng hỗ trợ 100% phí vận chuyển hai chiều đối với sản phẩm đủ điều kiện bảo hành.',
            'Từ chối bảo hành với thiết bị có dấu hiệu rơi vỡ, ngấm nước hoặc rách tem bảo hành.',
        ],
        actionLabel: 'Đăng ký bảo hành',
        actionHref: '/user/warranty',
    },
    {
        id: 'sla-policy',
        title: 'Cam kết thời gian xử lý',
        summary: 'Phản hồi nhanh từ 15 phút đến 1 giờ, giải quyết đúng hẹn theo mức độ ưu tiên.',
        details: [
            'Mức Khẩn cấp: Phản hồi trong 15 phút, giải quyết trong 4 giờ (riêng khiếu nại khẩn cấp trong 2 giờ).',
            'Mức Ưu tiên cao: Phản hồi trong 1 giờ, giải quyết trong 24 giờ (riêng yêu cầu hoàn tiền trong 12 giờ).',
            'Mức Thông thường: Phản hồi trong 24 giờ, giải quyết trong 72 giờ.',
            'Mức Thấp: Phản hồi trong 48 giờ, giải quyết trong 120 giờ.',
        ],
        actionLabel: 'Theo dõi phiếu hỗ trợ',
        actionHref: '/user/tickets',
    },
    {
        id: 'privacy-complaint-policy',
        title: 'Chính sách bảo mật & khiếu nại',
        summary: 'Bảo vệ dữ liệu đơn hàng của bạn và đảm bảo quy trình tiếp nhận khiếu nại công khai.',
        details: [
            'Thông tin cá nhân, lịch sử đơn hàng và bằng chứng đính kèm chỉ được sử dụng cho mục đích xác minh và xử lý yêu cầu hỗ trợ.',
            'Phản ánh chất lượng dịch vụ hoặc sự cố nhân sự được kiểm soát bảo mật chặt chẽ và chuyển trực tiếp tới Ban Quản lý.',
            'Khách hàng có thể bật/tắt thông báo tự động và gửi đánh giá mức độ hài lòng sau mỗi lần xử lý.',
        ],
        actionLabel: 'Gửi khiếu nại dịch vụ',
        actionHref: '/user/complaint',
    },
];

export default function LandingHomePage() {
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [unreadCount, setUnreadCount] = useState(0);
    const [latestOrder, setLatestOrder] = useState<PortalOrder | null>(null);
    const [servicesOpen, setServicesOpen] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
    const navRef = useRef<HTMLDivElement>(null);

    // FAQ & Policy interactive state
    const [faqSearch, setFaqSearch] = useState('');
    const [activeCategory, setActiveCategory] = useState<FaqCategory>('ALL');
    const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);
    const [selectedPolicy, setSelectedPolicy] = useState<PolicyItem | null>(null);

    useEffect(() => {
        const stored = getStoredUser();
        if (stored) {
            setUser(stored);
            const token = getAuthToken();
            if (token) {
                const params = new URLSearchParams();
                const customerId = stored.customerId || stored.id;
                if (customerId) params.set('customerId', String(customerId));
                if (stored.email) params.set('email', stored.email);
                fetch(`${API_BASE}/api/portal/notifications?${params.toString()}`, { headers: getAuthHeaders() })
                    .then((res) => (res.ok ? res.json() : []))
                    .then((data) => {
                        if (Array.isArray(data)) {
                            setUnreadCount(data.filter((n: any) => !n.isRead).length);
                        }
                    })
                    .catch(() => {});

                fetch(`${API_BASE}/api/portal/orders`, { headers: getAuthHeaders() })
                    .then((res) => (res.ok ? res.json() : []))
                    .then((data) => {
                        if (Array.isArray(data) && data.length > 0) {
                            const activeOrder =
                                data.find((o: PortalOrder) => o.status === 'SHIPPING' || o.status === 'PACKING') ||
                                data[0];
                            setLatestOrder(activeOrder);
                        }
                    })
                    .catch(() => {});
            }
        }
    }, []);

    const handleLogout = () => {
        if (confirm('Bạn có muốn đăng xuất khỏi Cổng Dịch Vụ Khách Hàng?')) {
            clearAuthSession();
            setUser(null);
            setUnreadCount(0);
            router.push('/login');
        }
    };

    useEffect(() => {
        const onClickOutside = (e: MouseEvent) => {
            if (navRef.current && !navRef.current.contains(e.target as Node)) {
                setServicesOpen(false);
            }
        };
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setServicesOpen(false);
                setMobileMenuOpen(false);
                setSelectedPolicy(null);
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        document.addEventListener('keydown', onKeyDown);
        return () => {
            document.removeEventListener('mousedown', onClickOutside);
            document.removeEventListener('keydown', onKeyDown);
        };
    }, []);

    const normalizedQuery = faqSearch.trim().toLowerCase();

    const filteredFaqs = FAQ_ITEMS.filter((item) => {
        const matchCat = activeCategory === 'ALL' || item.category === activeCategory;
        const matchQuery =
            !normalizedQuery ||
            item.question.toLowerCase().includes(normalizedQuery) ||
            item.answer.toLowerCase().includes(normalizedQuery);
        return matchCat && matchQuery;
    });

    const filteredPolicies = POLICY_ITEMS.filter((policy) => {
        if (!normalizedQuery) return true;
        return (
            policy.title.toLowerCase().includes(normalizedQuery) ||
            policy.summary.toLowerCase().includes(normalizedQuery) ||
            policy.details.some((d) => d.toLowerCase().includes(normalizedQuery))
        );
    });

    const handleFaqSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const q = faqSearch.trim();
        if (!q) return;
        if (/^DH-/i.test(q)) {
            router.push(`/user/orders?q=${encodeURIComponent(q.toUpperCase())}`);
            return;
        }
        if (/^TK-/i.test(q)) {
            router.push(`/user/tickets?q=${encodeURIComponent(q.toUpperCase())}`);
            return;
        }
        const resultsEl = document.getElementById('faq-results');
        if (resultsEl) {
            resultsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    };

    return (
        <div className="min-h-screen bg-white text-[#0B1B34] font-sans antialiased">
            {/* STICKY HEADER — CLEAN WHITE STYLE WITH ORIGINAL LOTUSCARE LOGO */}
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

                    {/* Center Clean Navigation */}
                    <nav ref={navRef} aria-label="Điều hướng chính" className="hidden lg:flex items-center gap-7">
                        <div className="relative">
                            <button
                                type="button"
                                aria-expanded={servicesOpen}
                                onClick={() => setServicesOpen((prev) => !prev)}
                                className={`inline-flex items-center gap-1 text-[14.5px] font-medium whitespace-nowrap transition-colors cursor-pointer ${
                                    servicesOpen ? 'text-[#2563EB]' : 'text-[#475569] hover:text-[#0B1B34]'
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
                                        return (
                                            <Link
                                                key={item.href}
                                                href={item.href}
                                                onClick={() => setServicesOpen(false)}
                                                className="flex items-start gap-3 p-2.5 rounded-xl hover:bg-[#F4F7FB] transition-colors"
                                            >
                                                <div className="w-8 h-8 rounded-lg bg-[#E6EFFF] text-[#2563EB] flex items-center justify-center shrink-0 mt-0.5">
                                                    <Icon size={15} />
                                                </div>
                                                <div className="min-w-0">
                                                    <div className="text-[13.5px] font-semibold text-[#0B1B34]">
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
                            className="text-[14.5px] font-medium text-[#475569] hover:text-[#0B1B34] transition-colors whitespace-nowrap"
                        >
                            Phiếu của tôi
                        </Link>
                        <a
                            href="#faq-chinh-sach"
                            className="text-[14.5px] font-medium text-[#475569] hover:text-[#0B1B34] transition-colors whitespace-nowrap"
                        >
                            Trung tâm trợ giúp
                        </a>
                        <Link
                            href="/user/notifications"
                            className="text-[14.5px] font-medium text-[#475569] hover:text-[#0B1B34] transition-colors whitespace-nowrap"
                        >
                            {unreadCount > 0 ? `Thông báo (${unreadCount})` : 'Thông báo'}
                        </Link>
                        <Link
                            href="/user/feedback"
                            className="text-[14.5px] font-medium text-[#475569] hover:text-[#0B1B34] transition-colors whitespace-nowrap"
                        >
                            Đánh giá
                        </Link>
                    </nav>

                    {/* Right Actions */}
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
                            { href: '/user/orders', label: 'Đơn hàng & Lịch sử' },
                            { href: '/user/refund', label: 'Đổi trả & Hoàn tiền' },
                            { href: '/user/warranty', label: 'Bảo hành chính hãng' },
                            { href: '/user/complaint', label: 'Khiếu nại dịch vụ' },
                            { href: '/user/tickets', label: 'Phiếu của tôi' },
                            { href: '/user/new', label: 'Gửi phiếu hỗ trợ' },
                            {
                                href: '/user/notifications',
                                label: unreadCount > 0 ? `Thông báo (${unreadCount})` : 'Thông báo',
                            },
                            { href: '/user/faq', label: 'Trung tâm trợ giúp' },
                            { href: '/user/feedback', label: 'Đánh giá dịch vụ' },
                            { href: user ? '/user/orders' : '/login', label: user ? 'Tài khoản của tôi' : 'Đăng nhập' },
                        ].map((item) => (
                            <Link
                                key={item.href + item.label}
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

            <main>
                {/* SECTION 1: HERO (ILLUSTRATED IMAGE URL BACKGROUND + SUPPORT ILLUSTRATION & LIVE ORDER CARD) */}
                <section
                    className="bg-[#F3F7FE] bg-cover bg-center"
                    style={{ backgroundImage: "url('/images/home/hero-bg.svg')" }}
                >
                    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
                        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
                            {/* Left Copy */}
                            <div className="lg:col-span-6 space-y-5">
                                <p className="text-[11.5px] font-bold tracking-[0.09em] uppercase text-[#2563EB]">
                                    LOTUSCARE · TRUNG TÂM CHĂM SÓC KHÁCH HÀNG
                                </p>

                                <h1 className="text-[36px] sm:text-[44px] lg:text-[46px] font-extrabold text-[#0B1B34] tracking-[-0.028em] leading-[1.15]">
                                    Đơn hàng có vấn đề?
                                    <br />
                                    LotusCare hỗ trợ bạn.
                                </h1>

                                <p className="text-[15.5px] sm:text-[16.5px] text-[#526077] leading-[1.68] max-w-[500px]">
                                    Tra cứu đơn hàng, đổi trả hoàn tiền, bảo hành chính hãng và trò chuyện trực tiếp cùng Trợ lý AI hoặc chuyên viên — tất cả ở một nơi.
                                </p>

                                <div className="flex flex-wrap items-center gap-3 pt-2">
                                    <Link
                                        href="/user/new"
                                        className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14.5px] font-semibold transition-colors shadow-sm"
                                    >
                                        Gửi yêu cầu
                                    </Link>
                                    <Link
                                        href="/user/orders"
                                        className="inline-flex items-center justify-center px-6 py-3 rounded-full bg-white hover:bg-slate-50 text-[#0B1B34] border border-slate-300/90 text-[14.5px] font-semibold transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.04)]"
                                    >
                                        Tra cứu đơn hàng
                                    </Link>
                                </div>
                            </div>

                            {/* Right Illustrated Support Specialist + Live Order Progress Card */}
                            <div className="lg:col-span-6">
                                {(() => {
                                    const displayCode = latestOrder?.orderCode || 'DH-2103';
                                    const displayStepIdx = latestOrder
                                        ? getHeroOrderStepIndex(latestOrder.status)
                                        : 2;
                                    const firstItemName = latestOrder?.items?.[0]?.productName;
                                    const displayStatusLine = latestOrder
                                        ? `${ORDER_STATUS_LABEL[latestOrder.status] || latestOrder.status}${firstItemName ? ` · ${firstItemName}` : ''}`
                                        : 'Đang giao, dự kiến đến hôm nay';

                                    return (
                                        <div className="max-w-[460px] mx-auto">
                                            {/* Custom Vector Illustration via Image URL */}
                                            <div
                                                role="img"
                                                aria-label="Chuyên viên chăm sóc khách hàng LotusCare hỗ trợ đơn hàng và bảo hành"
                                                className="h-[185px] sm:h-[210px] w-full bg-contain bg-bottom bg-no-repeat"
                                                style={{ backgroundImage: "url('/images/home/hero-support.svg')" }}
                                            />

                                            {/* Floating Latest Order Card */}
                                            <div className="-mt-3 relative z-10 bg-white rounded-[20px] p-5 sm:p-6 shadow-[0_20px_50px_-16px_rgba(11,27,52,0.14)] border border-slate-200/80">
                                                <div className="flex items-start justify-between gap-3">
                                                    <div className="min-w-0">
                                                        <p className="text-[12px] font-medium text-[#64748B]">
                                                            Đơn hàng gần nhất
                                                        </p>
                                                        <Link
                                                            href={`/user/orders?q=${encodeURIComponent(displayCode)}`}
                                                            className="inline-block text-[20px] sm:text-[22px] font-extrabold text-[#0B1B34] hover:text-[#2563EB] tracking-tight mt-0.5 transition-colors"
                                                        >
                                                            #{displayCode}
                                                        </Link>
                                                        <p className="text-[13px] text-[#526077] mt-0.5 truncate">
                                                            {displayStatusLine}
                                                        </p>
                                                    </div>
                                                    <Link
                                                        href={`/user/orders?q=${encodeURIComponent(displayCode)}`}
                                                        className="text-[12.5px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] whitespace-nowrap shrink-0 mt-1"
                                                    >
                                                        Chi tiết →
                                                    </Link>
                                                </div>

                                                {/* 4-Step Progress Bar */}
                                                <div className="grid grid-cols-4 gap-2 mt-4">
                                                    {ORDER_PROGRESS_STEPS.map((label, idx) => {
                                                        const isDone = idx < displayStepIdx;
                                                        const isCurrent = idx === displayStepIdx;
                                                        return (
                                                            <div key={label} className="space-y-1.5">
                                                                <div
                                                                    className={`h-1.5 rounded-full ${
                                                                        isCurrent
                                                                            ? 'bg-[#2563EB]'
                                                                            : isDone
                                                                            ? 'bg-[#0B1C34]'
                                                                            : 'bg-slate-200'
                                                                    }`}
                                                                />
                                                                <p
                                                                    className={`text-[11px] truncate ${
                                                                        isCurrent
                                                                            ? 'font-bold text-[#0B1B34]'
                                                                            : isDone
                                                                            ? 'font-medium text-[#475569]'
                                                                            : 'font-medium text-[#94A3B8]'
                                                                    }`}
                                                                >
                                                                    {label}
                                                                </p>
                                                            </div>
                                                        );
                                                    })}
                                                </div>

                                                {/* 2 Quick Action Pills */}
                                                <div className="grid grid-cols-2 gap-2.5 mt-4">
                                                    <Link
                                                        href={`/user/complaint?relatedCode=${encodeURIComponent(displayCode)}`}
                                                        className="py-2.5 px-3 rounded-xl bg-[#EEF4FE] hover:bg-[#E1ECFE] text-[#2563EB] text-[12.5px] font-semibold text-center transition-colors"
                                                    >
                                                        Báo sự cố đơn này
                                                    </Link>
                                                    <Link
                                                        href="/user/chat"
                                                        className="py-2.5 px-3 rounded-xl bg-[#F4F7FB] hover:bg-slate-200/75 text-[#0B1B34] text-[12.5px] font-semibold text-center transition-colors"
                                                    >
                                                        Hỏi trợ lý AI
                                                    </Link>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })()}
                            </div>
                        </div>
                    </div>
                </section>

                {/* SECTION 2: "BẠN CẦN HỖ TRỢ VIỆC GÌ?" (4 ILLUSTRATED CARDS) */}
                <section id="dich-vu" className="bg-white py-16 sm:py-20">
                    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="max-w-2xl">
                            <h2 className="text-[26px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.02em]">
                                Bạn cần hỗ trợ việc gì?
                            </h2>
                            <p className="text-[14.5px] text-[#64748B] mt-1.5">
                                Chọn dịch vụ hậu mãi phù hợp nhất với nhu cầu của bạn
                            </p>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-6 mt-8">
                            {HELP_CARDS.map((card) => (
                                <Link
                                    key={card.href}
                                    href={card.href}
                                    className="group bg-white rounded-2xl border border-slate-200/80 hover:border-blue-300 shadow-[0_8px_24px_-14px_rgba(11,27,52,0.12)] hover:shadow-[0_14px_32px_-14px_rgba(37,99,235,0.18)] overflow-hidden flex flex-col transition-all duration-200 cursor-pointer"
                                >
                                    {/* Top Illustration Banner via background-image: url(...) */}
                                    <div
                                        role="img"
                                        aria-label={card.title}
                                        className="h-[148px] w-full bg-cover bg-center shrink-0 transition-transform duration-300 group-hover:scale-[1.03]"
                                        style={{ backgroundImage: `url('${card.imageUrl}')` }}
                                    />

                                    {/* Bottom Copy & Action Pill */}
                                    <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                                        <div>
                                            <h3 className="text-[16px] font-bold text-[#0B1B34] group-hover:text-[#2563EB] transition-colors">
                                                {card.title}
                                            </h3>
                                            <p className="text-[13px] text-[#526077] leading-relaxed mt-1.5">
                                                {card.desc}
                                            </p>
                                        </div>

                                        <span className="w-full inline-flex items-center justify-center py-2.5 px-4 rounded-full bg-[#0B1C34] group-hover:bg-[#2563EB] text-white text-[13px] font-semibold transition-colors">
                                            {card.cta}
                                        </span>
                                    </div>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>

                {/* SECTION 3: DARK NAVY STATS BAR */}
                <section className="bg-[#0B1C34] py-14 sm:py-16">
                    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-8 sm:gap-10 text-center">
                            {STATS_ITEMS.map((stat) => (
                                <div key={stat.label}>
                                    <div className="text-[30px] sm:text-[38px] font-extrabold text-white tracking-[-0.02em] leading-tight">
                                        {stat.value}
                                    </div>
                                    <div className="text-[13.5px] text-slate-300 mt-1.5">
                                        {stat.label}
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </section>

                {/* SECTION 4: UNIFIED PLATFORM CAPABILITIES (3 NUMBERED CARDS) */}
                <section className="bg-[#F4F7FB] py-20 lg:py-24">
                    <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                        <div className="text-center max-w-3xl mx-auto">
                            <h2 className="text-[28px] sm:text-[34px] font-extrabold text-[#0B1B34] tracking-[-0.02em]">
                                Một nền tảng cho toàn bộ chăm sóc khách hàng
                            </h2>
                            <p className="text-[15px] text-[#64748B] mt-2.5">
                                Kết nối đa kênh, tự động chuyển đúng chuyên viên và theo dõi tiến trình hỗ trợ rõ ràng
                            </p>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-12">
                            {PLATFORM_FEATURES.map((item) => (
                                <Link
                                    key={item.step}
                                    href={item.href}
                                    className="group bg-white rounded-2xl p-7 border border-slate-200/75 hover:border-blue-200 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.05)] transition-colors duration-200 cursor-pointer"
                                >
                                    <span className="inline-flex items-center justify-center px-2.5 py-1 rounded-md bg-[#E6EFFF] text-[#2563EB] text-[12px] font-bold">
                                        {item.step}
                                    </span>
                                    <h3 className="text-[17px] font-bold text-[#0B1B34] mt-4 group-hover:text-[#2563EB] transition-colors">
                                        {item.title}
                                    </h3>
                                    <p className="text-[13.5px] text-[#64748B] leading-relaxed mt-2">
                                        {item.desc}
                                    </p>
                                </Link>
                            ))}
                        </div>
                    </div>
                </section>

                {/* SECTION 5: CÂU HỎI THƯỜNG GẶP & CHÍNH SÁCH (AT THE END OF HOMEPAGE BEFORE FOOTER) */}
                <section id="faq-chinh-sach" className="scroll-mt-[72px]">
                    {/* Dark Navy Search Header */}
                    <div className="bg-[#0B1C34] py-14 sm:py-16 px-4">
                        <div className="max-w-3xl mx-auto text-center">
                            <h2 className="text-[28px] sm:text-[36px] font-extrabold text-white tracking-[-0.02em]">
                                Câu hỏi thường gặp &amp; Chính sách
                            </h2>
                            <p className="text-[14.5px] text-slate-300 mt-2.5">
                                Tìm câu trả lời nhanh trước khi gửi phiếu hỗ trợ
                            </p>

                            <form
                                onSubmit={handleFaqSearchSubmit}
                                className="max-w-[600px] mx-auto mt-7 bg-white rounded-xl p-1.5 pl-4 sm:pl-5 flex items-center gap-2 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.45)]"
                            >
                                <input
                                    type="text"
                                    value={faqSearch}
                                    onChange={(e) => setFaqSearch(e.target.value)}
                                    aria-label="Tìm kiếm câu hỏi thường gặp và chính sách"
                                    placeholder="Nhập từ khóa: đơn hàng, hoàn tiền, bảo hành, tài khoản..."
                                    className="flex-1 min-w-0 bg-transparent text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none py-2"
                                />
                                {faqSearch && (
                                    <button
                                        type="button"
                                        onClick={() => setFaqSearch('')}
                                        aria-label="Xóa từ khóa"
                                        className="p-1.5 rounded-md text-slate-400 hover:text-slate-700 cursor-pointer"
                                    >
                                        <X size={16} />
                                    </button>
                                )}
                                <button
                                    type="submit"
                                    className="px-5 sm:px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold transition-colors shrink-0 cursor-pointer"
                                >
                                    Tìm kiếm
                                </button>
                            </form>
                        </div>
                    </div>

                    {/* 2-Column FAQ & Policies Body */}
                    <div id="faq-results" className="bg-[#F4F7FB] py-14 sm:py-16">
                        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
                                {/* Left Column: FAQ Accordion */}
                                <div className="lg:col-span-7">
                                    <h3 className="text-[22px] font-extrabold text-[#0B1B34] tracking-[-0.015em]">
                                        Câu hỏi thường gặp
                                    </h3>

                                    {/* Filter Tabs */}
                                    <div className="flex flex-wrap items-center gap-2 mt-4 mb-5">
                                        {FAQ_TABS.map((tab) => {
                                            const active = activeCategory === tab.key;
                                            return (
                                                <button
                                                    key={tab.key}
                                                    type="button"
                                                    onClick={() => setActiveCategory(tab.key)}
                                                    className={`px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                                                        active
                                                            ? 'bg-[#2563EB] text-white shadow-xs'
                                                            : 'bg-white text-[#475569] hover:text-[#0B1B34] border border-slate-200/80 hover:border-slate-300'
                                                    }`}
                                                >
                                                    {tab.label}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    {/* Accordion List */}
                                    {filteredFaqs.length === 0 ? (
                                        <div className="bg-white rounded-xl border border-slate-200/80 p-8 text-center space-y-3">
                                            <p className="text-[14.5px] font-semibold text-[#0B1B34]">
                                                Không tìm thấy câu hỏi phù hợp với &ldquo;{faqSearch}&rdquo;
                                            </p>
                                            <p className="text-[13px] text-[#64748B]">
                                                Thử từ khóa khác hoặc mở Trung tâm trợ giúp để xem đầy đủ tài liệu.
                                            </p>
                                            <div className="flex items-center justify-center gap-3 pt-1">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setFaqSearch('');
                                                        setActiveCategory('ALL');
                                                    }}
                                                    className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0B1B34] cursor-pointer"
                                                >
                                                    Xem tất cả câu hỏi
                                                </button>
                                                <Link
                                                    href="/user/faq"
                                                    className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold"
                                                >
                                                    Mở Trung tâm trợ giúp
                                                </Link>
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="space-y-3">
                                            {filteredFaqs.map((item) => {
                                                const isOpen = openFaqId === item.id;
                                                return (
                                                    <div
                                                        key={item.id}
                                                        className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-slate-300/90 transition-colors"
                                                    >
                                                        <button
                                                            type="button"
                                                            aria-expanded={isOpen}
                                                            onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                                                            className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                                                        >
                                                            <span className="text-[14.5px] font-bold text-[#0B1B34]">
                                                                {item.question}
                                                            </span>
                                                            <span className="text-[#2563EB] shrink-0">
                                                                {isOpen ? <Minus size={17} /> : <Plus size={17} />}
                                                            </span>
                                                        </button>

                                                        {isOpen && (
                                                            <div className="px-5 sm:px-6 pb-5 pt-0 text-[13.5px] text-[#526077] leading-relaxed">
                                                                {item.answer}
                                                            </div>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>

                                {/* Right Column: Policies */}
                                <div className="lg:col-span-5">
                                    <h3 className="text-[22px] font-extrabold text-[#0B1B34] tracking-[-0.015em]">
                                        Chính sách
                                    </h3>

                                    <div className="space-y-3.5 mt-4">
                                        {(filteredPolicies.length > 0 ? filteredPolicies : POLICY_ITEMS).map((policy) => (
                                            <div
                                                key={policy.id}
                                                className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-blue-200 transition-colors"
                                            >
                                                <h4 className="text-[15px] font-bold text-[#0B1B34]">
                                                    {policy.title}
                                                </h4>
                                                <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                                                    {policy.summary}
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedPolicy(policy)}
                                                    className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                                                >
                                                    <span>Xem chi tiết</span>
                                                    <ArrowRight size={14} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Soft Blue Bottom Strip — Exact Image 2 Callout */}
                    <div className="bg-[#E3ECFD] py-12 px-4 text-center">
                        <div className="max-w-xl mx-auto">
                            <h3 className="text-[20px] sm:text-[22px] font-extrabold text-[#0B1B34] tracking-[-0.015em]">
                                Chưa tìm thấy câu trả lời?
                            </h3>
                            <div className="mt-4">
                                <Link
                                    href="/user/new"
                                    className="inline-flex items-center justify-center px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold shadow-sm transition-colors"
                                >
                                    Gửi phiếu hỗ trợ
                                </Link>
                            </div>
                        </div>
                    </div>
                </section>
            </main>

            {/* POLICY DETAIL MODAL */}
            {selectedPolicy && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="policy-modal-title"
                    onClick={() => setSelectedPolicy(null)}
                    className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-scale-in"
                    >
                        <div className="px-6 py-5 bg-[#0B1C34] text-white flex items-start justify-between gap-4">
                            <div>
                                <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-blue-300 uppercase tracking-wider">
                                    <BookOpen size={13} />
                                    <span>Chính sách LotusCare</span>
                                </div>
                                <h3 id="policy-modal-title" className="text-[18px] font-bold mt-1">
                                    {selectedPolicy.title}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedPolicy(null)}
                                aria-label="Đóng cửa sổ chính sách"
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                            >
                                <X size={17} />
                            </button>
                        </div>

                        <div className="p-6 space-y-4">
                            <p className="text-[14px] text-[#526077] leading-relaxed">
                                {selectedPolicy.summary}
                            </p>

                            <ul className="space-y-2.5">
                                {selectedPolicy.details.map((line) => (
                                    <li key={line} className="flex items-start gap-2.5 text-[13.5px] text-[#0B1B34] leading-relaxed">
                                        <CheckCircle2 size={16} className="text-[#2563EB] shrink-0 mt-0.5" />
                                        <span>{line}</span>
                                    </li>
                                ))}
                            </ul>

                            <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                                <Link
                                    href="/user/faq"
                                    onClick={() => setSelectedPolicy(null)}
                                    className="text-[13.5px] font-semibold text-[#475569] hover:text-[#0B1B34] transition-colors"
                                >
                                    Xem toàn bộ Trung tâm trợ giúp
                                </Link>
                                <Link
                                    href={selectedPolicy.actionHref}
                                    onClick={() => setSelectedPolicy(null)}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13.5px] font-semibold transition-colors"
                                >
                                    <span>{selectedPolicy.actionLabel}</span>
                                    <ArrowRight size={14} />
                                </Link>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* SOLID SLATE FOOTER — EXACTLY PRESERVING IMAGE 3 INFO & LINKS */}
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
                    <p>Hotline: 1900 6868 · support@lotuscare.vn</p>
                </div>
            </footer>
        </div>
    );
}
