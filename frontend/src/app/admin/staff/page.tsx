'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
    Users,
    UserPlus,
    ShieldCheck,
    KeyRound,
    LockKeyhole,
    Unlock,
    Edit3,
    X,
    Check,
    AlertTriangle,
    Layers,
    Wrench,
    Headphones,
    Scale,
    ArrowLeft,
    RefreshCw,
} from 'lucide-react';
import { API_BASE } from '@/utils/api';
import {
    PageHeader,
    UnderlineTabs,
    StatusBadge,
    NoticeBanner,
    wsBtn,
    wsInputClass,
} from '@/components/workspace/ui';
import { DataTableCard, wsTable, exportRowsToCsv } from '@/components/workspace/DataTableCard';

interface StaffItem {
    id: number;
    fullName: string;
    email: string;
    role: string;
    active: boolean;
    onDuty?: boolean;
    currentLoad: number;
    maxLoad?: number;
    telegramChatId?: string | null;
    createdAt?: string;
    departmentId?: number;
    departmentCode?: string;
    departmentName?: string;
    accountId?: number;
    accountRole?: string;
    enabled?: boolean;
    lastLoginAt?: string | null;
}

const ROLE_CONFIG: Record<string, { label: string; desc: string; tone: 'neutral' | 'blue' | 'success' | 'warning' | 'danger' | 'dark'; icon: any }> = {
    ADMIN: {
        label: 'Quản trị hệ thống (ADMIN)',
        desc: 'Toàn quyền cấu hình, phân quyền nhân sự, duyệt chính sách và quản trị máy chủ.',
        tone: 'dark',
        icon: ShieldCheck,
    },
    MANAGER: {
        label: 'Quản lý CSKH (MANAGER)',
        desc: 'Quản lý chỉ số SLA, xem báo cáo toàn diện, phân công nhân sự và duyệt hoàn tiền cao cấp.',
        tone: 'blue',
        icon: Layers,
    },
    TEAM_LEAD: {
        label: 'Trưởng nhóm CSKH (TEAM_LEAD)',
        desc: 'Điều phối ca trực, xử lý leo thang P1/P2, giám sát nhân viên và đánh giá chất lượng QA.',
        tone: 'blue',
        icon: Users,
    },
    AGENT: {
        label: 'Chuyên viên CSKH (AGENT)',
        desc: 'Tiếp nhận ticket, tư vấn Live Chat, dùng gợi ý AI Draft và hỗ trợ đổi trả đơn hàng.',
        tone: 'success',
        icon: Headphones,
    },
    TECHNICIAN: {
        label: 'Kỹ thuật viên (TECHNICIAN)',
        desc: 'Tiếp nhận thiết bị lỗi, thẩm định kỹ thuật phần cứng, cập nhật tiến độ bảo hành.',
        tone: 'warning',
        icon: Wrench,
    },
    LEGAL: {
        label: 'Ban Pháp chế (LEGAL)',
        desc: 'Giải quyết khiếu nại tranh chấp hợp đồng, sự cố pháp lý và bồi thường đặc biệt.',
        tone: 'danger',
        icon: Scale,
    },
};

const DEFAULT_DEPARTMENTS = [
    { code: 'SUPPORT', name: 'Chăm sóc khách hàng' },
    { code: 'TECH', name: 'Kỹ thuật & Bảo hành' },
    { code: 'WAREHOUSE', name: 'Kho & Đóng gói' },
    { code: 'DELIVERY', name: 'Giao hàng' },
    { code: 'ACCOUNTING', name: 'Kế toán' },
    { code: 'SALES', name: 'Kinh doanh' },
    { code: 'LEGAL', name: 'Pháp chế' },
];

export default function AdminStaffPage() {
    const [staffList, setStaffList] = useState<StaffItem[]>([]);
    const [departments, setDepartments] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterRole, setFilterRole] = useState('ALL');
    const [page, setPage] = useState(1);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const pageSize = 15;

    const [showCreateModal, setShowCreateModal] = useState(false);
    const [createForm, setCreateForm] = useState({
        fullName: '',
        email: '',
        password: 'ChangeMe@123',
        role: 'AGENT',
        departmentCode: 'SUPPORT',
        telegramChatId: '',
    });
    const [creating, setCreating] = useState(false);
    const [createError, setCreateError] = useState('');
    const [createSuccess, setCreateSuccess] = useState('');

    const [roleModalStaff, setRoleModalStaff] = useState<StaffItem | null>(null);
    const [selectedNewRole, setSelectedNewRole] = useState('AGENT');
    const [roleUpdating, setRoleUpdating] = useState(false);

    const [editModalStaff, setEditModalStaff] = useState<StaffItem | null>(null);
    const [editForm, setEditForm] = useState({
        fullName: '',
        departmentCode: 'SUPPORT',
        telegramChatId: '',
        maxLoad: '20',
        onDuty: true,
    });
    const [editUpdating, setEditUpdating] = useState(false);
    const [togglingDutyId, setTogglingDutyId] = useState<number | null>(null);

    const [actionMsg, setActionMsg] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);
    const [authError, setAuthError] = useState<string | null>(null);

    const getAuthHeaders = (withJson = false): Record<string, string> => {
        const headers: Record<string, string> = {};
        if (withJson) headers['Content-Type'] = 'application/json';
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
            if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    };

    const fetchStaffList = async () => {
        setLoading(true);
        setAuthError(null);
        try {
            const headers = getAuthHeaders();
            const [resStaff, resDept] = await Promise.all([
                fetch(`${API_BASE}/api/admin/staff`, { headers }),
                fetch(`${API_BASE}/api/admin/departments`, { headers }),
            ]);

            if (resStaff.status === 401 || resStaff.status === 403) {
                setAuthError('Phiên đăng nhập Admin đã hết hạn hoặc tài khoản chưa được cấp quyền ADMIN. Vui lòng đăng nhập lại.');
                return;
            }
            if (resStaff.ok) {
                const data = await resStaff.json();
                setStaffList(Array.isArray(data) ? data : []);
            }
            if (resDept.ok) {
                const depts = await resDept.json();
                setDepartments(Array.isArray(depts) ? depts : []);
            }
        } catch (err) {
            console.error('Lỗi khi tải danh sách nhân sự:', err);
            setActionMsg({ tone: 'error', text: 'Không thể kết nối đến máy chủ backend.' });
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchStaffList();
    }, []);

    const handleCreateSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setCreateError('');
        setCreateSuccess('');
        setCreating(true);
        try {
            const res = await fetch(`${API_BASE}/api/admin/staff`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    fullName: createForm.fullName.trim(),
                    email: createForm.email.trim().toLowerCase(),
                    password: createForm.password,
                    role: createForm.role,
                    departmentCode: createForm.departmentCode,
                    telegramChatId: createForm.telegramChatId.trim() || undefined,
                }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                setCreateSuccess(`Đã tạo thành công tài khoản cho ${createForm.fullName} (${createForm.email}).`);
                setActionMsg({ tone: 'success', text: `Tạo tài khoản nhân sự ${createForm.fullName} thành công.` });
                setCreateForm({
                    fullName: '',
                    email: '',
                    password: 'ChangeMe@123',
                    role: 'AGENT',
                    departmentCode: 'SUPPORT',
                    telegramChatId: '',
                });
                fetchStaffList();
                setTimeout(() => {
                    setShowCreateModal(false);
                    setCreateSuccess('');
                }, 1200);
            } else {
                setCreateError(data?.error || data?.message || 'Không thể tạo nhân viên mới. Hãy kiểm tra lại email.');
            }
        } catch {
            setCreateError('Không thể kết nối đến máy chủ backend.');
        } finally {
            setCreating(false);
        }
    };

    const handleSaveRole = async () => {
        if (!roleModalStaff) return;
        setRoleUpdating(true);
        try {
            const res = await fetch(`${API_BASE}/api/admin/staff/${roleModalStaff.id}/role`, {
                method: 'PUT',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ role: selectedNewRole }),
            });
            if (res.ok) {
                setActionMsg({ tone: 'success', text: `Đã phân quyền cho ${roleModalStaff.fullName} sang vai trò ${selectedNewRole}.` });
                setRoleModalStaff(null);
                fetchStaffList();
            } else {
                const errData = await res.json().catch(() => null);
                setActionMsg({ tone: 'error', text: errData?.error || 'Phân quyền thất bại.' });
            }
        } catch {
            setActionMsg({ tone: 'error', text: 'Lỗi kết nối máy chủ.' });
        } finally {
            setRoleUpdating(false);
        }
    };

    const handleToggleStatus = async (staff: StaffItem) => {
        const action = staff.active ? 'khóa' : 'mở khóa kích hoạt';
        if (!confirm(`Bạn có chắc muốn ${action} tài khoản của "${staff.fullName}"?`)) return;
        try {
            const res = await fetch(`${API_BASE}/api/admin/staff/${staff.id}/toggle-status`, {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                setActionMsg({ tone: 'success', text: `Đã ${action} tài khoản "${staff.fullName}".` });
                fetchStaffList();
            } else {
                const errData = await res.json().catch(() => null);
                setActionMsg({ tone: 'error', text: errData?.error || 'Thao tác trạng thái thất bại.' });
            }
        } catch {
            setActionMsg({ tone: 'error', text: 'Lỗi kết nối máy chủ.' });
        }
    };

    const handleToggleDuty = async (staff: StaffItem) => {
        const nextDuty = !(staff.onDuty ?? true);
        setTogglingDutyId(staff.id);
        try {
            const res = await fetch(`${API_BASE}/api/admin/staff/${staff.id}/capacity`, {
                method: 'PATCH',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ onDuty: nextDuty }),
            });
            if (res.ok) {
                setActionMsg({
                    tone: 'success',
                    text: `Đã chuyển "${staff.fullName}" sang trạng thái ${nextDuty ? 'Đang trực' : 'Tạm bận'}.`,
                });
                fetchStaffList();
            } else {
                const errData = await res.json().catch(() => null);
                setActionMsg({ tone: 'error', text: errData?.error || 'Không thể cập nhật ca trực.' });
            }
        } catch {
            setActionMsg({ tone: 'error', text: 'Lỗi kết nối máy chủ.' });
        } finally {
            setTogglingDutyId(null);
        }
    };

    const handleSaveEdit = async () => {
        if (!editModalStaff) return;
        const parsedMaxLoad = Number(editForm.maxLoad);
        if (!Number.isInteger(parsedMaxLoad) || parsedMaxLoad < 1 || parsedMaxLoad > 100) {
            setActionMsg({ tone: 'error', text: 'Tải tối đa (maxLoad) phải là số nguyên từ 1 đến 100.' });
            return;
        }
        setEditUpdating(true);
        try {
            const res = await fetch(`${API_BASE}/api/admin/staff/${editModalStaff.id}`, {
                method: 'PUT',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    fullName: editForm.fullName,
                    departmentCode: editForm.departmentCode,
                    telegramChatId: editForm.telegramChatId,
                    maxLoad: String(parsedMaxLoad),
                    onDuty: String(editForm.onDuty),
                }),
            });
            if (res.ok) {
                setActionMsg({ tone: 'success', text: `Đã cập nhật thông tin nhân sự "${editModalStaff.fullName}".` });
                setEditModalStaff(null);
                fetchStaffList();
            } else {
                const errData = await res.json().catch(() => null);
                setActionMsg({ tone: 'error', text: errData?.error || 'Cập nhật thất bại.' });
            }
        } catch {
            setActionMsg({ tone: 'error', text: 'Lỗi kết nối máy chủ.' });
        } finally {
            setEditUpdating(false);
        }
    };

    const filteredStaff = useMemo(() => {
        return staffList.filter((s) => {
            if (filterRole !== 'ALL' && s.role !== filterRole) return false;
            if (!searchQuery.trim()) return true;
            const q = searchQuery.toLowerCase();
            return (
                (s.fullName && s.fullName.toLowerCase().includes(q)) ||
                (s.email && s.email.toLowerCase().includes(q)) ||
                (s.departmentName && s.departmentName.toLowerCase().includes(q)) ||
                (s.role && s.role.toLowerCase().includes(q))
            );
        });
    }, [staffList, filterRole, searchQuery]);

    const pagedStaff = useMemo(
        () => filteredStaff.slice((page - 1) * pageSize, page * pageSize),
        [filteredStaff, page]
    );

    const activeCount = useMemo(() => staffList.filter((s) => s.active).length, [staffList]);
    const totalLoad = useMemo(() => staffList.reduce((acc, s) => acc + (Number(s.currentLoad) || 0), 0), [staffList]);

    const toggleAllPage = () => {
        const allSelected = pagedStaff.length > 0 && pagedStaff.every((s) => selectedIds.has(s.id));
        const next = new Set(selectedIds);
        pagedStaff.forEach((s) => (allSelected ? next.delete(s.id) : next.add(s.id)));
        setSelectedIds(next);
    };

    const toggleOne = (id: number) => {
        const next = new Set(selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedIds(next);
    };

    const handleExportCsv = () => {
        exportRowsToCsv(
            'lotuscare-staff.csv',
            ['ID', 'Họ tên', 'Email', 'Vai trò', 'Mã phòng ban', 'Phòng ban', 'Tải hiện tại', 'Tải tối đa', 'Ca trực', 'Trạng thái'],
            filteredStaff.map((s) => [
                s.id,
                s.fullName,
                s.email,
                s.role,
                s.departmentCode || 'SUPPORT',
                s.departmentName || 'Chăm sóc khách hàng',
                s.currentLoad,
                s.maxLoad ?? 10,
                (s.onDuty ?? true) ? 'Đang trực' : 'Tạm bận',
                s.active ? 'Hoạt động' : 'Đã khóa',
            ])
        );
    };

    const deptOptions = departments.length > 0 ? departments : DEFAULT_DEPARTMENTS;

    return (
        <div className="space-y-6">
            {/* Page Header (Image 2 style: clean title left, primary blue button right) */}
            <PageHeader
                icon={Users}
                title="Nhân sự & Phân quyền"
                subtitle="Quản lý hồ sơ nhân viên, vai trò RBAC và trạng thái kích hoạt tài khoản."
                actions={
                    <>
                        <Link href="/admin" className={wsBtn.secondary}>
                            <ArrowLeft size={14} />
                            <span>Tổng quan</span>
                        </Link>
                        <button type="button" onClick={() => setShowCreateModal(true)} className={wsBtn.primary}>
                            <UserPlus size={14} />
                            <span>Thêm nhân viên</span>
                        </button>
                    </>
                }
            />

            {/* Underline Role Filter Tabs (Image 1 pattern) */}
            <UnderlineTabs
                tabs={[
                    { id: 'ALL', label: 'Tất cả', badge: staffList.length },
                    ...Object.keys(ROLE_CONFIG).map((rk) => ({
                        id: rk,
                        label: rk,
                        badge: staffList.filter((s) => s.role === rk).length,
                    })),
                ]}
                activeTab={filterRole}
                onChange={(id) => {
                    setFilterRole(id);
                    setPage(1);
                }}
            />

            {authError && (
                <div className="px-4 py-3 rounded-lg bg-[#FFFBEB] border border-[#FDE68A] text-[#92400E] text-[13px] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-center gap-2">
                        <AlertTriangle size={16} className="text-[#D97706] shrink-0" />
                        <span>{authError}</span>
                    </div>
                    <Link href="/staff/login" className={wsBtn.secondary}>
                        Đăng nhập lại
                    </Link>
                </div>
            )}

            {actionMsg && (
                <NoticeBanner
                    tone={actionMsg.tone === 'success' ? 'success' : 'error'}
                    message={actionMsg.text}
                    onClose={() => setActionMsg(null)}
                />
            )}

            {/* Enterprise Data Table Card (Image 2 signature layout) */}
            <DataTableCard
                searchValue={searchQuery}
                onSearchChange={(v) => {
                    setSearchQuery(v);
                    setPage(1);
                }}
                searchPlaceholder="Tìm theo tên, email, vai trò, phòng ban..."
                onExport={handleExportCsv}
                onRefresh={fetchStaffList}
                refreshing={loading}
                loading={loading}
                totalCount={filteredStaff.length}
                page={page}
                pageSize={pageSize}
                onPageChange={setPage}
                unitLabel="nhân sự"
                summaryLabel="Hoạt động / Tổng tải"
                summaryValue={`${activeCount}/${staffList.length} • ${totalLoad} ticket`}
                summaryInfo="Số tài khoản đang hoạt động và tổng số ticket đang xử lý"
                emptyState={
                    <div className="py-16 text-center space-y-1.5">
                        <Users size={28} className="mx-auto text-[#D1D5DB]" />
                        <p className="text-[14px] font-medium text-[#111827]">Không tìm thấy nhân viên phù hợp</p>
                        <p className="text-[12.5px] text-[#6B7280]">Thử xóa từ khóa hoặc chuyển tab vai trò khác.</p>
                    </div>
                }
            >
                <table className={wsTable.table}>
                    <thead>
                        <tr className={wsTable.theadRow}>
                            <th className="py-2.5 px-4 w-10 border-r border-[#F0F1F3]">
                                <input
                                    type="checkbox"
                                    aria-label="Chọn tất cả nhân sự trên trang"
                                    checked={pagedStaff.length > 0 && pagedStaff.every((s) => selectedIds.has(s.id))}
                                    onChange={toggleAllPage}
                                    className="w-3.5 h-3.5 rounded border-[#D1D5DB] accent-[#2563EB] cursor-pointer"
                                />
                            </th>
                            <th className={wsTable.th}>Nhân viên</th>
                            <th className={wsTable.th}>Email</th>
                            <th className={wsTable.th}>Phòng ban</th>
                            <th className={wsTable.th}>Vai trò</th>
                            <th className={wsTable.thRight}>Tải / Giới hạn</th>
                            <th className={wsTable.th}>Ca trực</th>
                            <th className={wsTable.th}>Tài khoản</th>
                            <th className={wsTable.thRight}>Thao tác</th>
                        </tr>
                    </thead>
                    <tbody className={wsTable.tbody}>
                        {pagedStaff.map((staff) => {
                            const roleCfg = ROLE_CONFIG[staff.role] || ROLE_CONFIG.AGENT;
                            return (
                                <tr key={staff.id} className={wsTable.tr}>
                                    <td className="py-3 px-4">
                                        <input
                                            type="checkbox"
                                            aria-label={`Chọn ${staff.fullName}`}
                                            checked={selectedIds.has(staff.id)}
                                            onChange={() => toggleOne(staff.id)}
                                            className="w-3.5 h-3.5 rounded border-[#D1D5DB] accent-[#2563EB] cursor-pointer"
                                        />
                                    </td>
                                    <td className={wsTable.td}>
                                        <div className="font-semibold text-[#111827]">{staff.fullName}</div>
                                        <div className="text-[11.5px] text-[#6B7280] font-mono">
                                            #{staff.id}
                                            {staff.telegramChatId ? ` • TG ${staff.telegramChatId}` : ''}
                                        </div>
                                    </td>
                                    <td className={`${wsTable.td} text-[#4B5563]`}>{staff.email}</td>
                                    <td className={wsTable.td}>
                                        <span className="text-[#6B7280] font-mono text-[12px]">
                                            {staff.departmentCode || 'SUPPORT'}
                                        </span>
                                        <span className="text-[#9CA3AF] mx-1.5">&rsaquo;</span>
                                        <span className="text-[#111827] font-medium">
                                            {staff.departmentName || 'Chăm sóc khách hàng'}
                                        </span>
                                    </td>
                                    <td className={wsTable.td}>
                                        <StatusBadge tone={roleCfg.tone}>{staff.role}</StatusBadge>
                                    </td>
                                    <td className={`${wsTable.tdRight} font-mono font-semibold`}>
                                        <span
                                            className={
                                                staff.currentLoad >= (staff.maxLoad ?? 10)
                                                    ? 'text-[#DC2626]'
                                                    : 'text-[#111827]'
                                            }
                                        >
                                            {staff.currentLoad}
                                        </span>
                                        <span className="text-[#9CA3AF] font-normal">/{staff.maxLoad ?? 10}</span>
                                    </td>
                                    <td className={wsTable.td}>
                                        <button
                                            type="button"
                                            disabled={togglingDutyId === staff.id}
                                            onClick={() => handleToggleDuty(staff)}
                                            title="Nhấn để đổi trạng thái ca trực (Đang trực / Tạm bận)"
                                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11.5px] font-medium transition-colors cursor-pointer disabled:opacity-60 ${
                                                (staff.onDuty ?? true)
                                                    ? 'bg-[#ECFDF5] border-[#A7F3D0] text-[#047857] hover:bg-[#D1FAE5]'
                                                    : 'bg-[#FFFBEB] border-[#FDE68A] text-[#B45309] hover:bg-[#FEF3C7]'
                                            }`}
                                        >
                                            <span
                                                className={`w-1.5 h-1.5 rounded-full ${
                                                    (staff.onDuty ?? true) ? 'bg-emerald-500' : 'bg-amber-500'
                                                }`}
                                            />
                                            <span>{(staff.onDuty ?? true) ? 'Đang trực' : 'Tạm bận'}</span>
                                        </button>
                                    </td>
                                    <td className={wsTable.td}>
                                        <StatusBadge dot tone={staff.active ? 'success' : 'danger'}>
                                            {staff.active ? 'Hoạt động' : 'Đã khóa'}
                                        </StatusBadge>
                                    </td>
                                    <td className={`${wsTable.tdRight} whitespace-nowrap`}>
                                        <div className="inline-flex items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setRoleModalStaff(staff);
                                                    setSelectedNewRole(staff.role);
                                                }}
                                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[12px] font-medium text-[#374151] cursor-pointer transition-colors"
                                            >
                                                <KeyRound size={12} />
                                                <span>Phân quyền</span>
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditModalStaff(staff);
                                                    setEditForm({
                                                        fullName: staff.fullName,
                                                        departmentCode: staff.departmentCode || 'SUPPORT',
                                                        telegramChatId: staff.telegramChatId || '',
                                                        maxLoad: String(staff.maxLoad ?? 10),
                                                        onDuty: staff.onDuty ?? true,
                                                    });
                                                }}
                                                className="p-1.5 rounded-md border border-[#E5E7EB] bg-white hover:bg-[#F9FAFB] text-[#4B5563] cursor-pointer transition-colors"
                                                title="Sửa thông tin"
                                                aria-label={`Sửa ${staff.fullName}`}
                                            >
                                                <Edit3 size={13} />
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => handleToggleStatus(staff)}
                                                className={`p-1.5 rounded-md border cursor-pointer transition-colors ${
                                                    staff.active
                                                        ? 'border-[#FECACA] bg-white hover:bg-[#FEF2F2] text-[#B91C1C]'
                                                        : 'border-[#D1FAE5] bg-white hover:bg-[#ECFDF5] text-[#047857]'
                                                }`}
                                                title={staff.active ? 'Khóa tài khoản' : 'Mở khóa tài khoản'}
                                                aria-label={staff.active ? `Khóa ${staff.fullName}` : `Mở khóa ${staff.fullName}`}
                                            >
                                                {staff.active ? <LockKeyhole size={13} /> : <Unlock size={13} />}
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            );
                        })}
                    </tbody>
                </table>
            </DataTableCard>

            {/* MODAL 1: ROLE ASSIGNMENT */}
            {roleModalStaff && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/35 backdrop-blur-[2px]"
                    onClick={() => setRoleModalStaff(null)}
                >
                    <div
                        className="w-full max-w-lg rounded-xl bg-white border border-[#E5E7EB] shadow-xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                            <div>
                                <h3 className="text-[15px] font-semibold text-[#111827]">Phân quyền vai trò nhân sự</h3>
                                <p className="text-[12.5px] text-[#6B7280] mt-0.5">
                                    {roleModalStaff.fullName} ({roleModalStaff.email})
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setRoleModalStaff(null)}
                                className="p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-5 space-y-2 max-h-80 overflow-y-auto">
                            {Object.keys(ROLE_CONFIG).map((rk) => {
                                const cfg = ROLE_CONFIG[rk];
                                const isSelected = selectedNewRole === rk;
                                const Icon = cfg.icon;
                                return (
                                    <button
                                        key={rk}
                                        type="button"
                                        onClick={() => setSelectedNewRole(rk)}
                                        className={`w-full text-left p-3 rounded-lg border transition-colors flex items-start gap-3 cursor-pointer ${
                                            isSelected
                                                ? 'bg-[#EFF6FF] border-[#2563EB] text-[#111827]'
                                                : 'bg-white border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB]'
                                        }`}
                                    >
                                        <div
                                            className={`w-7 h-7 rounded-md flex items-center justify-center shrink-0 mt-0.5 ${
                                                isSelected ? 'bg-[#2563EB] text-white' : 'bg-[#F3F4F6] text-[#4B5563]'
                                            }`}
                                        >
                                            <Icon size={14} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center justify-between">
                                                <span className="text-[13px] font-semibold">{cfg.label}</span>
                                                {isSelected && <Check size={14} className="text-[#2563EB] shrink-0" />}
                                            </div>
                                            <p className="text-[12px] text-[#6B7280] mt-0.5 leading-snug">{cfg.desc}</p>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                        <div className="px-5 py-3.5 bg-[#FCFCFD] border-t border-[#E5E7EB] flex justify-end gap-2">
                            <button type="button" onClick={() => setRoleModalStaff(null)} className={wsBtn.secondary}>
                                Hủy
                            </button>
                            <button type="button" onClick={handleSaveRole} disabled={roleUpdating} className={wsBtn.primary}>
                                {roleUpdating ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}
                                <span>{roleUpdating ? 'Đang lưu...' : 'Xác nhận phân quyền'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL 2: CREATE STAFF */}
            {showCreateModal && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/35 backdrop-blur-[2px]"
                    onClick={() => setShowCreateModal(false)}
                >
                    <form
                        onSubmit={handleCreateSubmit}
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-lg rounded-xl bg-white border border-[#E5E7EB] shadow-xl overflow-hidden"
                    >
                        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                            <div>
                                <h3 className="text-[15px] font-semibold text-[#111827]">Thêm nhân viên mới</h3>
                                <p className="text-[12.5px] text-[#6B7280] mt-0.5">
                                    Khởi tạo hồ sơ nhân sự và cấp tài khoản đăng nhập.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setShowCreateModal(false)}
                                className="p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            {createError && <NoticeBanner tone="error" message={createError} />}
                            {createSuccess && <NoticeBanner tone="success" message={createSuccess} />}
                            <div>
                                <label className="text-[12px] font-medium text-[#374151] block mb-1">Họ và tên nhân viên *</label>
                                <input
                                    type="text"
                                    required
                                    value={createForm.fullName}
                                    onChange={(e) => setCreateForm({ ...createForm, fullName: e.target.value })}
                                    placeholder="Ví dụ: Lê Thị Mai"
                                    className={wsInputClass}
                                />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div>
                                    <label className="text-[12px] font-medium text-[#374151] block mb-1">Email tài khoản *</label>
                                    <input
                                        type="email"
                                        required
                                        value={createForm.email}
                                        onChange={(e) => setCreateForm({ ...createForm, email: e.target.value })}
                                        placeholder="mai.le@support.local"
                                        className={wsInputClass}
                                    />
                                </div>
                                <div>
                                    <label className="text-[12px] font-medium text-[#374151] block mb-1">Mật khẩu khởi tạo *</label>
                                    <input
                                        type="text"
                                        required
                                        value={createForm.password}
                                        onChange={(e) => setCreateForm({ ...createForm, password: e.target.value })}
                                        className={`${wsInputClass} font-mono`}
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                <div>
                                    <label className="text-[12px] font-medium text-[#374151] block mb-1">Vai trò *</label>
                                    <select
                                        value={createForm.role}
                                        onChange={(e) => setCreateForm({ ...createForm, role: e.target.value })}
                                        className={wsInputClass}
                                    >
                                        <option value="AGENT">AGENT (Chuyên viên CSKH)</option>
                                        <option value="TEAM_LEAD">TEAM_LEAD (Trưởng nhóm)</option>
                                        <option value="MANAGER">MANAGER (Quản lý CSKH)</option>
                                        <option value="TECHNICIAN">TECHNICIAN (Kỹ thuật viên)</option>
                                        <option value="ADMIN">ADMIN (Quản trị viên)</option>
                                        <option value="LEGAL">LEGAL (Pháp chế)</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="text-[12px] font-medium text-[#374151] block mb-1">Phòng ban *</label>
                                    <select
                                        value={createForm.departmentCode}
                                        onChange={(e) => setCreateForm({ ...createForm, departmentCode: e.target.value })}
                                        className={wsInputClass}
                                    >
                                        {deptOptions.map((dept: any) => (
                                            <option key={dept.code} value={dept.code}>
                                                {dept.code} ({dept.name})
                                            </option>
                                        ))}
                                    </select>
                                </div>
                            </div>
                            <div>
                                <label className="text-[12px] font-medium text-[#374151] block mb-1">Telegram Chat ID (tùy chọn)</label>
                                <input
                                    type="text"
                                    value={createForm.telegramChatId}
                                    onChange={(e) => setCreateForm({ ...createForm, telegramChatId: e.target.value })}
                                    placeholder="Ví dụ: 7919420845"
                                    className={wsInputClass}
                                />
                            </div>
                        </div>
                        <div className="px-5 py-3.5 bg-[#FCFCFD] border-t border-[#E5E7EB] flex justify-end gap-2">
                            <button type="button" onClick={() => setShowCreateModal(false)} className={wsBtn.secondary}>
                                Đóng
                            </button>
                            <button type="submit" disabled={creating} className={wsBtn.primary}>
                                {creating ? <RefreshCw size={13} className="animate-spin" /> : <UserPlus size={13} />}
                                <span>{creating ? 'Đang tạo...' : 'Tạo tài khoản'}</span>
                            </button>
                        </div>
                    </form>
                </div>
            )}

            {/* MODAL 3: EDIT STAFF */}
            {editModalStaff && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#111827]/35 backdrop-blur-[2px]"
                    onClick={() => setEditModalStaff(null)}
                >
                    <div
                        className="w-full max-w-md rounded-xl bg-white border border-[#E5E7EB] shadow-xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                            <h3 className="text-[15px] font-semibold text-[#111827]">Sửa thông tin nhân sự</h3>
                            <button
                                type="button"
                                onClick={() => setEditModalStaff(null)}
                                className="p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div>
                                <label className="text-[12px] font-medium text-[#374151] block mb-1">Họ và tên</label>
                                <input
                                    type="text"
                                    value={editForm.fullName}
                                    onChange={(e) => setEditForm({ ...editForm, fullName: e.target.value })}
                                    className={wsInputClass}
                                />
                            </div>
                            <div>
                                <label className="text-[12px] font-medium text-[#374151] block mb-1">Phòng ban</label>
                                <select
                                    value={editForm.departmentCode}
                                    onChange={(e) => setEditForm({ ...editForm, departmentCode: e.target.value })}
                                    className={wsInputClass}
                                >
                                    {deptOptions.map((dept: any) => (
                                        <option key={dept.code} value={dept.code}>
                                            {dept.code} ({dept.name})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="text-[12px] font-medium text-[#374151] block mb-1">Telegram Chat ID</label>
                                <input
                                    type="text"
                                    value={editForm.telegramChatId}
                                    onChange={(e) => setEditForm({ ...editForm, telegramChatId: e.target.value })}
                                    placeholder="Telegram Chat ID"
                                    className={wsInputClass}
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3.5 items-end">
                                <div>
                                    <label className="text-[12px] font-medium text-[#374151] block mb-1">
                                        Tải tối đa (maxLoad)
                                    </label>
                                    <input
                                        type="number"
                                        min={1}
                                        max={100}
                                        value={editForm.maxLoad}
                                        onChange={(e) => setEditForm({ ...editForm, maxLoad: e.target.value })}
                                        className={`${wsInputClass} font-mono`}
                                    />
                                </div>
                                <label className="flex items-center gap-2.5 px-3 py-2 rounded-lg border border-[#E5E7EB] bg-[#FCFCFD] cursor-pointer select-none h-[38px]">
                                    <input
                                        type="checkbox"
                                        checked={editForm.onDuty}
                                        onChange={(e) => setEditForm({ ...editForm, onDuty: e.target.checked })}
                                        className="w-4 h-4 rounded border-[#D1D5DB] accent-[#10B981] cursor-pointer"
                                    />
                                    <span className="text-[12.5px] font-medium text-[#111827]">
                                        {editForm.onDuty ? 'Đang trực' : 'Tạm bận'}
                                    </span>
                                </label>
                            </div>
                        </div>
                        <div className="px-5 py-3.5 bg-[#FCFCFD] border-t border-[#E5E7EB] flex justify-end gap-2">
                            <button type="button" onClick={() => setEditModalStaff(null)} className={wsBtn.secondary}>
                                Hủy
                            </button>
                            <button type="button" onClick={handleSaveEdit} disabled={editUpdating} className={wsBtn.primary}>
                                {editUpdating ? <RefreshCw size={13} className="animate-spin" /> : <Check size={13} />}
                                <span>{editUpdating ? 'Đang lưu...' : 'Lưu thay đổi'}</span>
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
