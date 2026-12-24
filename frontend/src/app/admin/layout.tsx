'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
    BarChart3,
    Users,
    Headphones,
    Ticket,
    AlertTriangle,
    RotateCcw,
    ShieldCheck,
    Globe,
    CheckSquare,
    BookOpen,
    ShieldAlert,
    Award,
    FileBarChart2,
} from 'lucide-react';
import { WorkspaceShell, WorkspaceNavGroup, WorkspaceSwitchLink } from '@/components/workspace/WorkspaceShell';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const router = useRouter();
    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const savedAccount = localStorage.getItem('user_account') || localStorage.getItem('user_info');
        if (!savedAccount) {
            router.push('/login');
            return;
        }

        try {
            const parsed = JSON.parse(savedAccount);
            const roleStr = String(parsed.role || '').toUpperCase();
            const isAdmin = roleStr === 'ADMIN' || roleStr === 'ROLE_ADMIN' || roleStr === '1';

            if (!isAdmin) {
                alert('Truy cập bị từ chối: Chỉ tài khoản Quản trị viên (Role: ADMIN) mới có quyền vào Cổng Quản Trị Admin!');
                const isStaff = ['MANAGER', 'TEAM_LEAD', 'AGENT', 'TECHNICIAN', 'LEGAL', 'STAFF'].some((r) => roleStr.includes(r));
                if (isStaff) {
                    router.push('/staff/dashboard');
                } else {
                    router.push('/user');
                }
                return;
            }

            setUser(parsed);
        } catch {
            router.push('/login');
        } finally {
            setLoading(false);
        }
    }, [router]);

    const handleLogout = () => {
        if (confirm('Bạn có chắc chắn muốn đăng xuất khỏi Cổng Quản Trị Admin?')) {
            localStorage.removeItem('user_account');
            localStorage.removeItem('user_info');
            localStorage.removeItem('jwt_token');
            localStorage.removeItem('agent_token');
            router.push('/login');
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-white flex flex-col items-center justify-center text-[#4B5563] font-sans">
                <div className="w-7 h-7 border-2 border-[#2563EB] border-t-transparent rounded-full animate-spin mb-3" />
                <p className="text-[13px] font-medium text-[#111827]">Đang xác thực quyền Quản trị viên...</p>
                <p className="text-[12px] text-[#6B7280] mt-0.5">LotusCare Admin Console</p>
            </div>
        );
    }

    const navGroups: WorkspaceNavGroup[] = [
        {
            label: 'Hệ thống',
            items: [
                { href: '/admin', label: 'Tổng quan', icon: BarChart3, exact: true },
                { href: '/admin/staff', label: 'Nhân sự & Quyền', icon: Users, badge: 'RBAC', badgeTone: 'blue' },
            ],
        },
        {
            label: 'Vận hành',
            items: [
                { href: '/staff/dashboard', label: 'Bàn làm việc CSKH', icon: Headphones },
                { href: '/staff/tickets', label: 'Hộp thư Ticket', icon: Ticket },
                { href: '/staff/approvals', label: 'Hàng chờ duyệt', icon: CheckSquare },
                { href: '/staff/complaints', label: 'Khiếu nại', icon: AlertTriangle, badge: 'L08', badgeTone: 'neutral' },
                { href: '/staff/refunds', label: 'Hoàn tiền', icon: RotateCcw, badge: 'L09', badgeTone: 'neutral' },
                { href: '/staff/warranty', label: 'Bảo hành', icon: ShieldCheck, badge: 'L10', badgeTone: 'neutral' },
            ],
        },
        {
            label: 'Phân tích & Tri thức',
            items: [
                { href: '/staff/reports', label: 'Báo cáo L12', icon: FileBarChart2 },
                { href: '/staff/qa', label: 'Đánh giá QA', icon: Award },
                { href: '/staff/fraud', label: 'Cảnh báo gian lận', icon: ShieldAlert },
                { href: '/staff/knowledge', label: 'Kho tri thức RAG', icon: BookOpen },
            ],
        },
    ];

    const utilityLinks: WorkspaceSwitchLink[] = [
        { href: '/user', label: 'Cổng Khách hàng', icon: Globe },
    ];

    return (
        <WorkspaceShell
            brandName="LotusCare"
            brandSubtitle="Quản trị hệ thống"
            brandTag="Admin"
            groups={navGroups}
            utilityLinks={utilityLinks}
            userName={user?.fullName || user?.name || user?.email || 'Quản trị viên'}
            userRole="Super Admin"
            onLogout={handleLogout}
            storageKey="lotuscare_admin_sidebar_collapsed"
        >
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7">
                {children}
            </div>
        </WorkspaceShell>
    );
}
