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
    RotateCcw,
    Shield,
    AlertTriangle,
    CheckSquare,
    Award,
    Sparkles,
    Bell,
    Send,
    ShieldAlert,
    Users,
    Globe,
    ShieldCheck,
} from 'lucide-react';
import { API_BASE, clearAuthSession, getAuthHeaders, getAuthToken } from '@/utils/api';
import { WorkspaceShell, WorkspaceNavGroup, WorkspaceSwitchLink } from '@/components/workspace/WorkspaceShell';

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
    } else if (d === 'WAREHOUSE') {
        allowed.add('/staff/complaints');
        allowed.add('/staff/refunds');
    } else if (d === 'DELIVERY' || d === 'LEGAL' || r.includes('LEGAL')) {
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
    const [dutyInfo, setDutyInfo] = useState<{
        hasStaffProfile: boolean;
        onDuty: boolean;
        currentLoad: number;
        maxLoad: number;
    } | null>(null);
    const [dutySaving, setDutySaving] = useState(false);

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

            fetch(`${API_BASE}/api/staff/me/duty`, { headers: getAuthHeaders() })
                .then((res) => (res.ok ? res.json() : null))
                .then((duty) => {
                    if (duty && duty.hasStaffProfile) {
                        setDutyInfo({
                            hasStaffProfile: true,
                            onDuty: Boolean(duty.onDuty),
                            currentLoad: Number(duty.currentLoad ?? 0),
                            maxLoad: Number(duty.maxLoad ?? 10),
                        });
                    }
                })
                .catch(() => {});
        }
    }, [pathname, router]);

    const handleToggleDuty = async () => {
        if (!dutyInfo || dutySaving) return;
        const nextDuty = !dutyInfo.onDuty;
        setDutySaving(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/me/duty`, {
                method: 'PATCH',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ onDuty: nextDuty }),
            });
            if (res.ok) {
                const updated = await res.json().catch(() => null);
                setDutyInfo({
                    hasStaffProfile: true,
                    onDuty: updated ? Boolean(updated.onDuty) : nextDuty,
                    currentLoad: Number(updated?.currentLoad ?? dutyInfo.currentLoad),
                    maxLoad: Number(updated?.maxLoad ?? dutyInfo.maxLoad),
                });
            }
        } catch {
            // Keep existing state on network failure
        } finally {
            setDutySaving(false);
        }
    };

    const handleLogout = () => {
        if (confirm('Bạn có chắc chắn muốn đăng xuất khỏi Cổng CSKH?')) {
            clearAuthSession();
            router.push('/staff/login');
        }
    };

    const allowedPaths = useMemo(() => getAllowedPaths(roleStr, deptCode), [roleStr, deptCode]);
    const isFullAccess = allowedPaths === 'ALL';
    const isAdmin = roleStr.includes('ADMIN') || roleStr === '1';

    const navigationGroups: WorkspaceNavGroup[] = useMemo(() => {
        const allGroups: WorkspaceNavGroup[] = [
            {
                label: 'Phân tích',
                items: [
                    { label: 'Tổng quan', href: '/staff/dashboard', icon: LayoutDashboard, exact: true },
                    { label: 'Hộp thư Ticket', href: '/staff/tickets', icon: Ticket },
                    { label: 'Live Chat CSKH', href: '/staff/chat', icon: MessageSquare, badge: 'Live', badgeTone: 'success' },
                    { label: 'Hồ sơ Khách hàng', href: '/staff/customers', icon: Users },
                ],
            },
            {
                label: 'Nghiệp vụ',
                items: [
                    { label: 'Khiếu nại', href: '/staff/complaints', icon: AlertTriangle, badge: 'L08' },
                    { label: 'Hoàn tiền', href: '/staff/refunds', icon: RotateCcw, badge: 'L09' },
                    { label: 'Bảo hành', href: '/staff/warranty', icon: Shield, badge: 'L10' },
                    { label: 'Hàng chờ duyệt', href: '/staff/approvals', icon: CheckSquare, badge: 'Duyệt', badgeTone: 'warning' },
                    { label: 'Giám sát gửi tin', href: '/staff/outbound', icon: Send, badge: 'L15' },
                ],
            },
            {
                label: 'Tri thức & Báo cáo',
                items: [
                    { label: 'Kho tri thức RAG', href: '/staff/knowledge', icon: BookOpen },
                    { label: 'Nháp FAQ', href: '/staff/faq-drafts', icon: Sparkles, badge: 'L18', badgeTone: 'blue' },
                    { label: 'Cảnh báo gian lận', href: '/staff/fraud', icon: ShieldAlert, badge: 'L20' },
                    { label: 'Đánh giá QA AI', href: '/staff/qa', icon: Award },
                    { label: 'Báo cáo L12', href: '/staff/reports', icon: BarChart3 },
                    { label: 'Thông báo chủ động', href: '/staff/notifications', icon: Bell, badge: 'L21', badgeTone: 'blue' },
                ],
            },
        ];

        if (allowedPaths === 'ALL') return allGroups;

        return allGroups
            .map((g) => ({
                ...g,
                items: g.items.filter((item) => allowedPaths.includes(item.href)),
            }))
            .filter((g) => g.items.length > 0);
    }, [allowedPaths]);

    const utilityLinks: WorkspaceSwitchLink[] = useMemo(() => {
        const links: WorkspaceSwitchLink[] = [];
        if (isAdmin) {
            links.push({ label: 'Quản trị Admin', href: '/admin', icon: ShieldCheck });
        }
        links.push({ label: 'Cổng Khách hàng', href: '/user', icon: Globe });
        return links;
    }, [isAdmin]);

    const isPathForbidden = useMemo(() => {
        if (!ready || pathname === '/staff/login' || allowedPaths === 'ALL') return false;
        return !allowedPaths.some((p) => pathname === p || (p !== '/staff/dashboard' && pathname.startsWith(`${p}/`)));
    }, [ready, pathname, allowedPaths]);

    if (pathname === '/staff/login') {
        return <>{children}</>;
    }

    const agentRoleTitle = getRoleTitle(roleStr, deptCode);

    return (
        <WorkspaceShell
            brandName="LotusCare"
            brandSubtitle={isFullAccess ? 'Trung tâm CSKH' : deptName || DEPT_LABELS[deptCode] || deptCode}
            brandTag={isFullAccess ? 'CSKH' : deptCode}
            groups={navigationGroups}
            utilityLinks={utilityLinks}
            userName={agentName}
            userRole={agentRoleTitle}
            onLogout={handleLogout}
            storageKey="lotuscare_staff_sidebar_collapsed"
            sidebarStatusSlot={
                dutyInfo?.hasStaffProfile
                    ? (isMini) => {
                          const on = dutyInfo.onDuty;
                          const label = on ? 'Đang trực' : 'Tạm bận';
                          const loadText = `${dutyInfo.currentLoad}/${dutyInfo.maxLoad}`;
                          if (isMini) {
                              return (
                                  <button
                                      type="button"
                                      disabled={dutySaving}
                                      onClick={handleToggleDuty}
                                      title={`${label} (Tải ${loadText}) — Nhấn để đổi ca trực`}
                                      aria-label={`Trạng thái ${label}, nhấn để chuyển`}
                                      className={`w-9 h-9 rounded-lg border flex items-center justify-center transition-colors cursor-pointer disabled:opacity-60 ${
                                          on
                                              ? 'bg-[#ECFDF5] border-[#A7F3D0] hover:bg-[#D1FAE5]'
                                              : 'bg-[#FFFBEB] border-[#FDE68A] hover:bg-[#FEF3C7]'
                                      }`}
                                  >
                                      <span
                                          className={`w-2.5 h-2.5 rounded-full ${
                                              on ? 'bg-emerald-500 ring-2 ring-emerald-200' : 'bg-amber-500 ring-2 ring-amber-200'
                                          }`}
                                      />
                                  </button>
                              );
                          }
                          return (
                              <button
                                  type="button"
                                  role="switch"
                                  aria-checked={on}
                                  disabled={dutySaving}
                                  onClick={handleToggleDuty}
                                  className={`w-full px-2.5 py-2 rounded-lg border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-60 ${
                                      on
                                          ? 'bg-[#ECFDF5]/80 border-[#A7F3D0] hover:bg-[#ECFDF5]'
                                          : 'bg-[#FFFBEB]/80 border-[#FDE68A] hover:bg-[#FFFBEB]'
                                  }`}
                              >
                                  <div className="flex items-center gap-2 min-w-0">
                                      <span
                                          className={`w-2 h-2 rounded-full shrink-0 ${
                                              on ? 'bg-emerald-500' : 'bg-amber-500'
                                          }`}
                                      />
                                      <div className="min-w-0">
                                          <div
                                              className={`text-[12px] font-semibold leading-tight truncate ${
                                                  on ? 'text-[#047857]' : 'text-[#B45309]'
                                              }`}
                                          >
                                              {dutySaving ? 'Đang cập nhật...' : label}
                                          </div>
                                          <div className="text-[10.5px] text-[#6B7280] leading-tight">
                                              Tải: <span className="font-mono font-semibold">{loadText}</span>
                                          </div>
                                      </div>
                                  </div>
                                  <span
                                      className={`relative inline-flex h-4 w-7 shrink-0 items-center rounded-full transition-colors ${
                                          on ? 'bg-emerald-500' : 'bg-amber-400/70'
                                      }`}
                                  >
                                      <span
                                          className={`inline-block h-3 w-3 transform rounded-full bg-white shadow transition-transform ${
                                              on ? 'translate-x-3.5' : 'translate-x-0.5'
                                          }`}
                                      />
                                  </span>
                              </button>
                          );
                      }
                    : undefined
            }
            mobileHeaderSlot={
                dutyInfo?.hasStaffProfile ? (
                    <button
                        type="button"
                        disabled={dutySaving}
                        onClick={handleToggleDuty}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-semibold cursor-pointer ${
                            dutyInfo.onDuty
                                ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857]'
                                : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309]'
                        }`}
                    >
                        <span
                            className={`w-1.5 h-1.5 rounded-full ${
                                dutyInfo.onDuty ? 'bg-emerald-500' : 'bg-amber-500'
                            }`}
                        />
                        <span>{dutyInfo.onDuty ? 'Đang trực' : 'Tạm bận'}</span>
                    </button>
                ) : undefined
            }
        >
            <div className="page-enter">
                {isPathForbidden ? (
                    <div className="max-w-md mx-auto my-24 p-8 bg-white rounded-xl border border-[#E5E7EB] text-center space-y-4">
                        <div className="w-11 h-11 mx-auto rounded-lg bg-[#FEF2F2] text-[#DC2626] border border-[#FECACA] flex items-center justify-center">
                            <ShieldAlert size={22} />
                        </div>
                        <h1 className="text-[18px] font-semibold text-[#111827]">Không có quyền truy cập</h1>
                        <p className="text-[13px] text-[#6B7280] leading-relaxed">
                            Tài khoản <strong className="text-[#111827]">{agentRoleTitle}</strong> ({deptName || deptCode}) chỉ được xem các nghiệp vụ thuộc phạm vi phụ trách.
                        </p>
                        <Link
                            href="/staff/dashboard"
                            className="inline-flex items-center justify-center px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-medium transition-colors"
                        >
                            Về Dashboard của tôi
                        </Link>
                    </div>
                ) : (
                    children
                )}
            </div>
        </WorkspaceShell>
    );
}
