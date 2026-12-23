'use client';

import { useState, useEffect, useMemo } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    LayoutDashboard,
    Ticket,
    MessageSquare,
    BarChart3,
    BookOpen,
    LogOut,
    Headphones,
    ExternalLink,
    RotateCcw,
    Shield,
    AlertTriangle,
    CheckSquare,
    Award,
    Activity,
    ChevronRight,
    Sparkles,
    Bell,
    Send,
    ShieldAlert,
    Users,
} from 'lucide-react';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';

interface NavItem {
    name: string;
    path: string;
    icon: typeof LayoutDashboard;
    badge?: string;
    badgeColor?: string;
}

const DEPT_LABELS: Record<string, string> = {
    SUPPORT: 'Chăm sóc khách hàng',
    WAREHOUSE: 'Kho vận',
    DELIVERY: 'Giao hàng',
    TECH: 'Kỹ thuật',
    ACCOUNTING: 'Kế toán',
    SALES: 'Kinh doanh',
    LEGAL: 'Pháp chế',
};

function inferDepartmentCode(user: any): string {
    const raw = String(user?.departmentCode || '').toUpperCase();
    if (raw) return raw;
    const r = String(user?.role || '').toUpperCase();
    const email = String(user?.email || '').toLowerCase();
    if (r.includes('TECH') || email.includes('tech')) return 'TECH';
    if (r.includes('LEGAL') || email.includes('legal')) return 'LEGAL';
    if (email.includes('accounting')) return 'ACCOUNTING';
    if (email.includes('delivery')) return 'DELIVERY';
    if (email.includes('warehouse')) return 'WAREHOUSE';
    if (email.includes('sales')) return 'SALES';
    return 'SUPPORT';
}

function getAllowedPaths(roleStr: string, deptCode: string): string[] | 'ALL' {
    const r = roleStr.toUpperCase();
    const d = deptCode.toUpperCase();

    // Chỉ ADMIN và MANAGER thấy toàn bộ nghiệp vụ của hệ thống
    if (r === 'ADMIN' || r === 'ROLE_ADMIN' || r.includes('ADMIN') || r === 'MANAGER' || r === 'ROLE_MANAGER' || r.includes('MANAGER')) {
        return 'ALL';
    }

    const allowed = new Set<string>(['/staff/dashboard', '/staff/tickets']);

    if (r.includes('TEAM_LEAD') && d === 'SUPPORT') {
        allowed.add('/staff/chat');
        allowed.add('/staff/complaints');
        allowed.add('/staff/approvals');
        return Array.from(allowed);
    }

    if (d === 'TECH' || r.includes('TECH')) {
        allowed.add('/staff/warranty');
    } else if (d === 'ACCOUNTING') {
        allowed.add('/staff/refunds');
        allowed.add('/staff/approvals');
        allowed.add('/staff/fraud');
    } else if (d === 'DELIVERY' || d === 'WAREHOUSE' || d === 'LEGAL' || r.includes('LEGAL')) {
        allowed.add('/staff/complaints');
    } else if (d === 'SALES' || d === 'SUPPORT') {
        allowed.add('/staff/chat');
    }

    return Array.from(allowed);
}

function getRoleTitle(roleStr: string, deptCode: string): string {
    const r = roleStr.toUpperCase();
    const d = deptCode.toUpperCase();
    if (r.includes('ADMIN')) return 'Quản trị hệ thống';
    if (r.includes('MANAGER')) return 'Quản lý CSKH';
    if (r.includes('TEAM_LEAD')) return 'Trưởng nhóm CSKH';
    if (r.includes('TECH') || d === 'TECH') return 'Kỹ thuật viên';
    if (r.includes('LEGAL') || d === 'LEGAL') return 'Ban Pháp chế';
    if (d === 'DELIVERY') return 'Điều phối Giao hàng';
    if (d === 'ACCOUNTING') return 'Kế toán viên';
    if (d === 'WAREHOUSE') return 'Nhân viên Kho';
    if (d === 'SALES') return 'Nhân viên Kinh doanh';
    return 'Chuyên viên CSKH';
}

export default function StaffLayout({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const router = useRouter();
    const [agentName, setAgentName] = useState('Chuyên viên CSKH');
    const [roleStr, setRoleStr] = useState('');
    const [deptCode, setDeptCode] = useState('SUPPORT');
    const [deptName, setDeptName] = useState('');
    const [ready, setReady] = useState(false);

    useEffect(() => {
        if (pathname === '/staff/login') {
            setReady(true);
            return;
        }

        const savedInfo = localStorage.getItem('user_account') || localStorage.getItem('user_info');
        if (!savedInfo) {
            router.push('/staff/login');
            return;
        }

        const applyUser = (user: any) => {
            const r = String(user?.role || '').toUpperCase();
            const staffRoles = ['STAFF', 'AGENT', 'ADMIN', 'MANAGER', 'TEAM_LEAD', 'TECHNICIAN', 'LEGAL', '1'];
            const isStaff = staffRoles.some((sr) => r.includes(sr));
            if (!isStaff) {
                router.push('/staff/login');
                return false;
            }
            const inferredDept = inferDepartmentCode(user);
            setAgentName(user.fullName || user.name || user.email || 'Chuyên viên');
            setRoleStr(r);
            setDeptCode(inferredDept);
            setDeptName(user.departmentName || DEPT_LABELS[inferredDept] || inferredDept);
            setReady(true);
            return true;
        };

        let parsed: any = null;
        try {
            parsed = JSON.parse(savedInfo);
            if (!applyUser(parsed)) return;
        } catch {
            router.push('/staff/login');
            return;
        }

        // Đồng bộ lại departmentCode mới nhất từ /api/auth/me (tránh cache cũ thiếu phòng ban)
        const token = getAuthToken();
        if (token) {
            fetch(`${API_BASE}/api/auth/me`, { headers: getAuthHeaders() })
                .then((res) => (res.ok ? res.json() : null))
                .then((me) => {
                    if (!me) return;
                    const merged = {
                        ...parsed,
                        ...me,
                        id: me.staffId ?? parsed?.staffId ?? me.accountId,
                        accountId: me.accountId,
                        staffId: me.staffId ?? null,
                        name: me.fullName || parsed?.name,
                    };
                    localStorage.setItem('user_account', JSON.stringify(merged));
                    localStorage.setItem('user_info', JSON.stringify(merged));
                    applyUser(merged);
                })
                .catch(() => {});
        }
    }, [pathname, router]);

    const handleLogout = () => {
        if (confirm('Bạn có chắc chắn muốn đăng xuất khỏi Cổng CSKH?')) {
            localStorage.removeItem('user_account');
            localStorage.removeItem('user_info');
            localStorage.removeItem('agent_token');
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('user_role');
            sessionStorage.removeItem('support_chat_id');
            router.push('/staff/login');
        }
    };

    const allowedPaths = useMemo(() => getAllowedPaths(roleStr, deptCode), [roleStr, deptCode]);
    const isFullAccess = allowedPaths === 'ALL';

    const navigationGroups: { group: string; items: NavItem[] }[] = useMemo(() => {
        const allGroups: { group: string; items: NavItem[] }[] = [
            {
                group: 'Tổng quan & Hộp thư',
                items: [
                    { name: 'Dashboard', path: '/staff/dashboard', icon: LayoutDashboard },
                    { name: 'Inbox Ticket (L01, L02)', path: '/staff/tickets', icon: Ticket },
                    {
                        name: 'Live Chat CSKH',
                        path: '/staff/chat',
                        icon: MessageSquare,
                        badge: 'Live',
                        badgeColor: 'bg-emerald-100 text-emerald-700',
                    },
                ],
            },
            {
                group: 'Nghiệp vụ Xử lý',
                items: [
                    { name: 'Xử lý Khiếu nại (L08)', path: '/staff/complaints', icon: AlertTriangle },
                    { name: 'Phê duyệt Hoàn tiền (L09)', path: '/staff/refunds', icon: RotateCcw },
                    { name: 'Tiếp nhận Bảo hành (L10)', path: '/staff/warranty', icon: Shield },
                    {
                        name: 'Hàng chờ duyệt (L05, L09)',
                        path: '/staff/approvals',
                        icon: CheckSquare,
                        badge: 'Duyệt',
                        badgeColor: 'bg-amber-100 text-amber-700',
                    },
                    {
                        name: 'Giám sát Gửi Tin (L15)',
                        path: '/staff/outbound',
                        icon: Send,
                        badge: 'Dispatch',
                        badgeColor: 'bg-purple-100 text-purple-700',
                    },
                ],
            },
            {
                group: 'Công cụ & Báo cáo',
                items: [
                    { name: 'Kho Tri thức RAG (L04)', path: '/staff/knowledge', icon: BookOpen },
                    { name: 'Duyệt bản nháp FAQ (L18)', path: '/staff/faq-drafts', icon: Sparkles },
                    { name: 'Cảnh báo Gian lận (L20)', path: '/staff/fraud', icon: ShieldAlert },
                    { name: 'Hồ sơ Khách hàng', path: '/staff/customers', icon: Users },
                    { name: 'Đánh giá QA AI (L11)', path: '/staff/qa', icon: Award },
                    { name: 'Báo cáo & Thống kê (L12)', path: '/staff/reports', icon: BarChart3 },
                    {
                        name: 'Thông báo chủ động (L21)',
                        path: '/staff/notifications',
                        icon: Bell,
                        badge: 'L21',
                        badgeColor: 'bg-indigo-100 text-indigo-700 font-bold',
                    },
                ],
            },
        ];

        if (allowedPaths === 'ALL') return allGroups;

        return allGroups
            .map((g) => ({
                ...g,
                items: g.items.filter((item) => allowedPaths.includes(item.path)),
            }))
            .filter((g) => g.items.length > 0);
    }, [allowedPaths]);

    const isPathForbidden = useMemo(() => {
        if (!ready || pathname === '/staff/login' || allowedPaths === 'ALL') return false;
        return !allowedPaths.some((p) => pathname === p || (p !== '/staff/dashboard' && pathname.startsWith(`${p}/`)));
    }, [ready, pathname, allowedPaths]);

    if (pathname === '/staff/login') {
        return <>{children}</>;
    }

    const agentRoleTitle = getRoleTitle(roleStr, deptCode);

    return (
        <div className="min-h-screen bg-slate-50/80 flex font-sans text-slate-800 antialiased selection:bg-blue-600 selection:text-white">
            {/* LEFT CLEAN BLUE-WHITE SIDEBAR */}
            <aside className="w-68 sticky top-0 h-screen bg-white border-r border-slate-200/90 flex flex-col justify-between shrink-0 shadow-sm z-20">
                <div className="flex flex-col h-full overflow-hidden">
                    {/* SIDEBAR LOGO */}
                    <div className="h-18 px-5 flex items-center gap-3 border-b border-slate-100 bg-white">
                        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-blue-700 via-blue-600 to-sky-500 flex items-center justify-center text-white shadow-md shadow-blue-500/25 shrink-0">
                            <Headphones size={20} className="stroke-[2.5]" />
                        </div>
                        <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                                <span className="font-extrabold text-blue-900 text-base tracking-tight block leading-none">
                                    LotusCare
                                </span>
                                <span className="text-[10px] font-black uppercase tracking-wider px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-200">
                                    {isFullAccess ? 'ALL' : deptCode}
                                </span>
                            </div>
                            <span className="text-[11px] text-slate-500 font-medium block mt-1 truncate">
                                {isFullAccess ? 'Trung tâm Điều phối CSKH' : `Phòng ${deptName || DEPT_LABELS[deptCode] || deptCode}`}
                            </span>
                        </div>
                    </div>

                    {/* NAVIGATION MENU */}
                    <nav className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5">
                        {navigationGroups.map((group, gIdx) => (
                            <div key={gIdx} className="space-y-1">
                                <div className="px-3 text-[11px] font-bold uppercase tracking-wider text-slate-400">
                                    {group.group}
                                </div>
                                <div className="space-y-0.5 pt-1">
                                    {group.items.map((item) => {
                                        const Icon = item.icon;
                                        const isActive =
                                            pathname === item.path ||
                                            (item.path !== '/staff/dashboard' && pathname.startsWith(item.path));
                                        return (
                                            <Link
                                                key={item.path}
                                                href={item.path}
                                                className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl text-xs font-semibold transition-all group ${
                                                    isActive
                                                        ? 'bg-blue-600 text-white shadow-sm shadow-blue-600/30 font-bold'
                                                        : 'text-slate-600 hover:text-blue-700 hover:bg-blue-50/70'
                                                }`}
                                            >
                                                <div className="flex items-center gap-2.5 min-w-0">
                                                    <Icon
                                                        size={17}
                                                        className={`shrink-0 transition-colors ${
                                                            isActive ? 'text-white' : 'text-slate-400 group-hover:text-blue-600'
                                                        }`}
                                                    />
                                                    <span className="truncate">{item.name}</span>
                                                </div>
                                                {item.badge && (
                                                    <span
                                                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                                                            item.badgeColor || 'bg-blue-100 text-blue-700'
                                                        }`}
                                                    >
                                                        {item.badge}
                                                    </span>
                                                )}
                                            </Link>
                                        );
                                    })}
                                </div>
                            </div>
                        ))}
                    </nav>

                    {/* BOTTOM AGENT CARD & ACTIONS */}
                    <div className="p-3.5 border-t border-slate-100 bg-slate-50/60 space-y-2.5 shrink-0">
                        <Link
                            href="/user"
                            className="flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-blue-700 hover:text-blue-800 bg-blue-50/80 hover:bg-blue-100/80 border border-blue-200/70 transition group"
                        >
                            <span className="flex items-center gap-1.5">
                                <Sparkles size={13} className="text-blue-600" />
                                Cổng Khách Hàng
                            </span>
                            <ExternalLink size={13} className="opacity-70 group-hover:opacity-100" />
                        </Link>

                        <div className="flex items-center justify-between bg-white p-2.5 rounded-xl border border-slate-200/80 shadow-2xs">
                            <div className="flex items-center gap-2.5 min-w-0">
                                <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-blue-600 to-sky-500 text-white flex items-center justify-center font-bold text-xs shrink-0 shadow-xs">
                                    {agentName ? agentName.charAt(0).toUpperCase() : 'A'}
                                </div>
                                <div className="min-w-0">
                                    <div className="text-xs font-bold text-slate-800 truncate max-w-[125px]" title={agentName}>
                                        {agentName}
                                    </div>
                                    <div className="text-[10px] text-blue-600 font-medium truncate max-w-[125px]">
                                        {agentRoleTitle}
                                    </div>
                                </div>
                            </div>

                            <button
                                onClick={handleLogout}
                                className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition cursor-pointer"
                                title="Đăng xuất"
                            >
                                <LogOut size={15} />
                            </button>
                        </div>
                    </div>
                </div>
            </aside>

            {/* MAIN CONTENT AREA */}
            <div className="flex-1 flex flex-col bg-slate-50/70 text-slate-900 overflow-y-auto min-w-0">
                {/* TOP CLEAN STATUS BAR */}
                <header className="h-14 px-6 md:px-8 bg-white/95 backdrop-blur-xs border-b border-slate-200/80 flex items-center justify-between shrink-0 sticky top-0 z-10 shadow-2xs">
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                        <span className="font-semibold text-blue-800 flex items-center gap-1.5">
                            <Activity size={14} className="text-emerald-500" />
                            {isFullAccess ? 'Hệ thống CSKH Đa Kênh' : `Không gian làm việc: ${deptName || DEPT_LABELS[deptCode] || deptCode}`}
                        </span>
                        <ChevronRight size={13} className="text-slate-300" />
                        <span className="font-medium text-slate-700 capitalize">
                            {pathname.replace('/staff/', '').replace('-', ' ') || 'Tổng quan'}
                        </span>
                    </div>

                    <div className="flex items-center gap-3">
                        <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                            {isFullAccess ? 'Toàn quyền hệ thống' : 'Chỉ hiển thị công việc của bạn'}
                        </div>
                    </div>
                </header>

                <main className="flex-1 page-enter">
                    {isPathForbidden ? (
                        <div className="max-w-lg mx-auto my-20 p-8 bg-white rounded-2xl border border-rose-200 shadow-sm text-center space-y-4">
                            <div className="w-14 h-14 mx-auto rounded-2xl bg-rose-50 text-rose-600 flex items-center justify-center">
                                <ShieldAlert size={28} />
                            </div>
                            <h1 className="text-xl font-bold text-slate-900">Không có quyền truy cập</h1>
                            <p className="text-sm text-slate-600 leading-relaxed">
                                Tài khoản <strong>{agentRoleTitle}</strong> ({deptName || deptCode}) chỉ được xem các nghiệp vụ thuộc phạm vi phụ trách. Toàn bộ hệ thống chỉ hiển thị cho Quản trị viên và Quản lý.
                            </p>
                            <Link
                                href="/staff/dashboard"
                                className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors cursor-pointer"
                            >
                                Về Dashboard của tôi
                            </Link>
                        </div>
                    ) : (
                        children
                    )}
                </main>
            </div>
        </div>
    );
}
