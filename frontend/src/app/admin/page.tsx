'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import {
    ShieldCheck,
    Zap,
    KeyRound,
    Check,
    Building2,
    Clock,
    Plus,
    ChevronRight,
    Download,
    RefreshCw,
    X,
    Users,
    ArrowUpRight,
    Layers,
} from 'lucide-react';
import { API_BASE } from '@/utils/api';
import {
    PageHeader,
    UnderlineTabs,
    SectionHeading,
    SplitAnalyticsCard,
    KpiMetric,
    RankList,
    StatusBadge,
    NoticeBanner,
    wsBtn,
    wsSelectClass,
    wsInputClass,
} from '@/components/workspace/ui';
import { TrendChart } from '@/components/workspace/TrendChart';
import { DataTableCard, wsTable, exportRowsToCsv } from '@/components/workspace/DataTableCard';
import { buildTicketTrend } from '@/components/workspace/analytics';

type AdminTab = 'overview' | 'sla' | 'rbac' | 'config';

export default function AdminDashboardPage() {
    const [activeTab, setActiveTab] = useState<AdminTab>('overview');
    const [rangeDays, setRangeDays] = useState<number>(7);
    const [stats, setStats] = useState<any>(null);
    const [departments, setDepartments] = useState<any[]>([]);
    const [slaRules, setSlaRules] = useState<any[]>([]);
    const [tickets, setTickets] = useState<any[]>([]);
    const [slaOverview, setSlaOverview] = useState<any>(null);
    const [slaSearch, setSlaSearch] = useState('');
    const [slaPage, setSlaPage] = useState(1);
    const [loading, setLoading] = useState(true);
    const [triggeringSla, setTriggeringSla] = useState(false);
    const [notice, setNotice] = useState<{ tone: 'info' | 'success' | 'warning' | 'error'; text: string } | null>(null);

    const [editingRule, setEditingRule] = useState<any | null>(null);
    const [ruleForm, setRuleForm] = useState({ priority: 'P2', category: 'DEFAULT', firstResponseMinutes: '60', resolutionMinutes: '720' });
    const [ruleModalOpen, setRuleModalOpen] = useState(false);
    const [savingRule, setSavingRule] = useState(false);

    const [policyForm, setPolicyForm] = useState({
        returnWindowDays: '7',
        refundAutoMaxAmount: '500000',
        refundTeamLeadMaxAmount: '5000000',
        rmaEnabled: true,
        complaintCriticalHours: '2',
        complaintMajorHours: '12',
        complaintMinorHours: '24',
    });
    const [savingPolicy, setSavingPolicy] = useState(false);

    const getAuthHeaders = (withJson = false): Record<string, string> => {
        const headers: Record<string, string> = {};
        if (withJson) headers['Content-Type'] = 'application/json';
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
            if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    };

    const showNotice = (tone: 'info' | 'success' | 'warning' | 'error', text: string) => {
        setNotice({ tone, text });
        setTimeout(() => setNotice(null), 6000);
    };

    const fetchAdminData = async () => {
        setLoading(true);
        try {
            const headers = getAuthHeaders();
            const [resStats, resDepts, resSla, resRules, resTickets, resPolicy] = await Promise.all([
                fetch(`${API_BASE}/api/admin/stats`, { headers }),
                fetch(`${API_BASE}/api/admin/departments`, { headers }),
                fetch(`${API_BASE}/api/sla/overview`, { headers }),
                fetch(`${API_BASE}/api/admin/sla-rules`, { headers }),
                fetch(`${API_BASE}/api/staff/tickets`, { headers }).catch(() => null),
                fetch(`${API_BASE}/api/admin/policies`, { headers }).catch(() => null),
            ]);

            if (resStats.ok) setStats(await resStats.json());
            if (resDepts.ok) {
                const dp = await resDepts.json();
                setDepartments(Array.isArray(dp) ? dp : []);
            }
            if (resSla.ok) setSlaOverview(await resSla.json());
            if (resRules.ok) {
                const rl = await resRules.json();
                setSlaRules(Array.isArray(rl) ? rl : []);
            }
            if (resTickets && resTickets.ok) {
                const tks = await resTickets.json();
                setTickets(Array.isArray(tks) ? tks : []);
            }
            if (resPolicy && resPolicy.ok) {
                const pol = await resPolicy.json();
                if (pol) {
                    setPolicyForm({
                        returnWindowDays: String(pol.returnWindowDays ?? 7),
                        refundAutoMaxAmount: String(pol.refundAutoMaxAmount ?? 500000),
                        refundTeamLeadMaxAmount: String(pol.refundTeamLeadMaxAmount ?? 5000000),
                        rmaEnabled: pol.rmaEnabled !== false,
                        complaintCriticalHours: String(pol.complaintCriticalHours ?? 2),
                        complaintMajorHours: String(pol.complaintMajorHours ?? 12),
                        complaintMinorHours: String(pol.complaintMinorHours ?? 24),
                    });
                }
            }
        } catch (err) {
            console.error('Lỗi tải dữ liệu admin:', err);
            showNotice('error', 'Không thể kết nối máy chủ để tải dữ liệu quản trị.');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchAdminData();
    }, []);

    const handleTriggerSla = async () => {
        setTriggeringSla(true);
        setNotice(null);
        try {
            const res = await fetch(`${API_BASE}/api/sla/trigger`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ actor: 'ADMIN_CONSOLE', reason: 'Kích hoạt từ giao diện Quản trị' }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
                showNotice('success', data.message || 'Đã kích hoạt quét giám sát SLA L07 thành công.');
                if (data.overview) setSlaOverview(data.overview);
                await fetchAdminData();
            } else {
                showNotice('warning', data?.error || data?.message || `Lỗi quét SLA (HTTP ${res.status})`);
            }
        } catch (err: any) {
            showNotice('error', 'Lỗi kết nối tới Backend SLA: ' + (err?.message || 'Unknown error'));
        } finally {
            setTriggeringSla(false);
        }
    };

    const handleSaveRule = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingRule(true);
        try {
            const url = editingRule
                ? `${API_BASE}/api/admin/sla-rules/${editingRule.id}`
                : `${API_BASE}/api/admin/sla-rules`;
            const res = await fetch(url, {
                method: editingRule ? 'PUT' : 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    priority: ruleForm.priority,
                    category: ruleForm.category.trim().toUpperCase(),
                    firstResponseMinutes: Number(ruleForm.firstResponseMinutes),
                    resolutionMinutes: Number(ruleForm.resolutionMinutes),
                }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                setRuleModalOpen(false);
                setEditingRule(null);
                showNotice('success', editingRule ? 'Đã cập nhật quy tắc SLA.' : 'Đã thêm quy tắc SLA mới.');
                await fetchAdminData();
            } else {
                showNotice('error', `Lỗi lưu SLA: ${data?.error || `HTTP ${res.status}`}`);
            }
        } catch {
            showNotice('error', 'Lỗi kết nối khi lưu quy tắc SLA.');
        } finally {
            setSavingRule(false);
        }
    };

    const handleSavePolicy = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingPolicy(true);
        try {
            const res = await fetch(`${API_BASE}/api/admin/policies`, {
                method: 'PUT',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    returnWindowDays: Number(policyForm.returnWindowDays),
                    refundAutoMaxAmount: Number(policyForm.refundAutoMaxAmount),
                    refundTeamLeadMaxAmount: Number(policyForm.refundTeamLeadMaxAmount),
                    rmaEnabled: policyForm.rmaEnabled,
                    complaintCriticalHours: Number(policyForm.complaintCriticalHours),
                    complaintMajorHours: Number(policyForm.complaintMajorHours),
                    complaintMinorHours: Number(policyForm.complaintMinorHours),
                }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                showNotice('success', 'Đã lưu cấu hình chính sách Đổi trả, Hoàn tiền & SLA Khiếu nại.');
                await fetchAdminData();
            } else {
                showNotice('error', `Lỗi lưu chính sách: ${data?.error || data?.message || `HTTP ${res.status}`}`);
            }
        } catch {
            showNotice('error', 'Lỗi kết nối khi lưu chính sách hệ thống.');
        } finally {
            setSavingPolicy(false);
        }
    };

    const handleDeleteRule = async (rule: any) => {
        if (!confirm(`Xóa quy tắc SLA ${rule.priority} / ${rule.category}?`)) return;
        try {
            const res = await fetch(`${API_BASE}/api/admin/sla-rules/${rule.id}`, {
                method: 'DELETE',
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                setSlaRules((prev) => prev.filter((r) => r.id !== rule.id));
                showNotice('success', 'Đã xóa quy tắc SLA.');
            } else {
                showNotice('error', `Không thể xóa quy tắc SLA (HTTP ${res.status})`);
            }
        } catch {
            showNotice('error', 'Lỗi kết nối khi xóa quy tắc SLA.');
        }
    };

    const formatMinutes = (mins?: number) => {
        if (!mins && mins !== 0) return '—';
        if (mins < 60) return `${mins} phút`;
        const h = Math.floor(mins / 60);
        const m = mins % 60;
        return m === 0 ? `${h} giờ` : `${h}g ${m}p`;
    };

    const permissionMatrix = [
        { feature: 'Tiếp nhận & Trả lời Ticket khách hàng', admin: true, manager: true, lead: true, agent: true, tech: true, legal: true },
        { feature: 'Sử dụng Live Chat đa kênh (Web, Telegram, Zalo)', admin: true, manager: true, lead: true, agent: true, tech: false, legal: false },
        { feature: 'Dùng AI Draft gợi ý phản hồi tự động (L05)', admin: true, manager: true, lead: true, agent: true, tech: true, legal: true },
        { feature: 'Phân công & Điều phối nhân sự phụ trách (L14)', admin: true, manager: true, lead: true, agent: false, tech: false, legal: false },
        { feature: 'Duyệt yêu cầu Hoàn tiền ≤ 5.000.000đ (L09)', admin: true, manager: true, lead: true, agent: false, tech: false, legal: false },
        { feature: 'Duyệt yêu cầu Hoàn tiền hạn mức cao (> 5tr)', admin: true, manager: true, lead: false, agent: false, tech: false, legal: false },
        { feature: 'Kiểm định & Cập nhật biên bản Bảo hành (L10)', admin: true, manager: false, lead: false, agent: false, tech: true, legal: false },
        { feature: 'Xử lý Khiếu nại leo thang P1 & Pháp chế (L08)', admin: true, manager: true, lead: true, agent: false, tech: false, legal: true },
        { feature: 'Xem Báo cáo Tổng hợp SLA & CSAT (L12)', admin: true, manager: true, lead: true, agent: false, tech: false, legal: false },
        { feature: 'Thêm mới & Sửa thông tin Nhân viên', admin: true, manager: false, lead: false, agent: false, tech: false, legal: false },
        { feature: 'Phân quyền & Khóa/Mở tài khoản hệ thống', admin: true, manager: false, lead: false, agent: false, tech: false, legal: false },
    ];

    const trend = useMemo(() => buildTicketTrend(tickets, rangeDays), [tickets, rangeDays]);

    const slaDetails: any[] = useMemo(() => {
        const raw: any[] = Array.isArray(slaOverview?.details) ? slaOverview.details : [];
        if (!slaSearch.trim()) return raw;
        const q = slaSearch.toLowerCase();
        return raw.filter(
            (i) =>
                String(i.ticketCode || '').toLowerCase().includes(q) ||
                String(i.subject || i.customer || '').toLowerCase().includes(q) ||
                String(i.assignee || '').toLowerCase().includes(q) ||
                String(i.category || '').toLowerCase().includes(q)
        );
    }, [slaOverview, slaSearch]);

    const slaPageSize = 10;
    const pagedSla = slaDetails.slice((slaPage - 1) * slaPageSize, slaPage * slaPageSize);

    const roleRankItems = useMemo(
        () => [
            {
                id: 'AGENT',
                label: 'Chuyên viên CSKH',
                tag: 'AGENT',
                value: stats?.agentsCount ?? '—',
                icon: <span className="w-5 h-5 rounded bg-[#ECFDF5] text-[#047857] text-[10px] font-bold inline-flex items-center justify-center">AG</span>,
            },
            {
                id: 'MANAGER',
                label: 'Trưởng nhóm / Quản lý',
                tag: 'LEAD',
                value: stats?.managersCount ?? '—',
                icon: <span className="w-5 h-5 rounded bg-[#EFF6FF] text-[#1D4ED8] text-[10px] font-bold inline-flex items-center justify-center">MG</span>,
            },
            {
                id: 'TECH',
                label: 'Kỹ thuật viên bảo hành',
                tag: 'TECH',
                value: stats?.techniciansCount ?? '—',
                icon: <span className="w-5 h-5 rounded bg-[#FFFBEB] text-[#B45309] text-[10px] font-bold inline-flex items-center justify-center">TK</span>,
            },
            {
                id: 'ADMIN',
                label: 'Quản trị hệ thống',
                tag: 'Owned',
                value: stats?.adminsCount ?? '—',
                icon: <span className="w-5 h-5 rounded bg-[#111827] text-white text-[10px] font-bold inline-flex items-center justify-center">AD</span>,
            },
        ],
        [stats]
    );

    const handleExportOverview = () => {
        exportRowsToCsv(
            'lotuscare-sla-overview.csv',
            ['Ticket', 'Tiêu đề', 'Ưu tiên', 'Phân loại', 'SLA %', 'Mức cảnh báo', 'Phụ trách'],
            slaDetails.map((i) => [
                i.ticketCode,
                i.subject || i.customer,
                i.priority,
                i.category,
                `${i.percentUsed}%`,
                i.alertLevelName,
                i.assignee || 'Chưa gán',
            ])
        );
    };

    const complianceRate = slaOverview?.slaComplianceRate ?? null;
    const breachedTotal = (slaOverview?.breached100Count ?? 0) + (slaOverview?.critical150Count ?? 0);

    return (
        <div className="space-y-6">
            {/* Page Header (Image 1 style) */}
            <PageHeader
                icon={ShieldCheck}
                title="Quản trị hệ thống"
                subtitle="Kiểm soát nhân sự, ma trận phân quyền RBAC, định tuyến phòng ban và giám sát SLA."
                actions={
                    <>
                        <button type="button" onClick={fetchAdminData} disabled={loading} className={wsBtn.secondary}>
                            <RefreshCw size={14} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                            <span>Làm mới</span>
                        </button>
                        <button type="button" onClick={handleExportOverview} className={wsBtn.secondary}>
                            <Download size={14} />
                            <span>Export SLA</span>
                        </button>
                        <button type="button" onClick={handleTriggerSla} disabled={triggeringSla} className={wsBtn.primary}>
                            <Zap size={14} className={triggeringSla ? 'animate-spin' : ''} />
                            <span>{triggeringSla ? 'Đang quét SLA...' : 'Quét SLA (L07)'}</span>
                        </button>
                    </>
                }
            />

            {/* Underline Tabs (Image 1 style) */}
            <UnderlineTabs
                tabs={[
                    { id: 'overview', label: 'Tổng quan' },
                    { id: 'sla', label: 'Giám sát SLA', badge: breachedTotal > 0 ? breachedTotal : undefined, badgeTone: breachedTotal > 0 ? 'blue' : 'neutral' },
                    { id: 'rbac', label: 'Phân quyền RBAC', badge: 6 },
                    { id: 'config', label: 'Chính sách, SLA & Phòng ban', badge: slaRules.length },
                ]}
                activeTab={activeTab}
                onChange={setActiveTab}
                right={
                    <Link href="/admin/staff" className={wsBtn.ghost}>
                        <KeyRound size={14} />
                        <span>Quản lý nhân sự</span>
                        <ArrowUpRight size={13} />
                    </Link>
                }
            />

            {notice && <NoticeBanner tone={notice.tone} message={notice.text} onClose={() => setNotice(null)} />}

            {/* Filter Pill Row (Image 1 style) */}
            {activeTab === 'overview' && (
                <div className="flex flex-wrap items-center justify-between gap-2.5">
                    <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#6B7280]">
                        <select
                            aria-label="Khoảng thời gian"
                            value={rangeDays}
                            onChange={(e) => setRangeDays(Number(e.target.value))}
                            className={wsSelectClass}
                        >
                            <option value={7}>7 ngày qua</option>
                            <option value={14}>14 ngày qua</option>
                            <option value={30}>30 ngày qua</option>
                        </select>
                        <span>so với kỳ trước</span>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-[12.5px] font-medium text-[#374151]">
                            <Building2 size={13.5} className="text-[#6B7280]" />
                            {departments.length || 0} phòng ban
                        </span>
                        <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-[#E5E7EB] bg-white text-[12.5px] font-medium text-[#374151]">
                            <Users size={13.5} className="text-[#6B7280]" />
                            {stats?.activeStaff ?? '—'} nhân sự hoạt động
                        </span>
                    </div>
                </div>
            )}

            {/* TAB 1: OVERVIEW */}
            {activeTab === 'overview' && (
                <div className="space-y-6">
                    {/* KPI Strip */}
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                        <KpiMetric
                            label="Tổng nhân sự"
                            value={stats?.totalStaff ?? '—'}
                            delta={stats?.activeStaff !== undefined ? `${stats.activeStaff} hoạt động` : undefined}
                            deltaTone="positive"
                            sublabel="Đồng bộ từ bảng nhân sự MySQL"
                        />
                        <KpiMetric
                            label="Tổng Ticket"
                            value={stats?.totalTickets ?? '—'}
                            delta={trend.currentTotal > 0 ? `+${trend.currentTotal} (${rangeDays} ngày)` : undefined}
                            deltaTone="neutral"
                            sublabel="Toàn bộ kênh tiếp nhận"
                        />
                        <KpiMetric
                            label="Tuân thủ SLA"
                            value={complianceRate !== null ? `${complianceRate}%` : '—'}
                            delta={breachedTotal > 0 ? `${breachedTotal} quá hạn` : 'Ổn định'}
                            deltaTone={breachedTotal > 0 ? 'negative' : 'positive'}
                            sublabel="Luồng giám sát SLA L07"
                        />
                        <KpiMetric
                            label="Phòng ban & Quy tắc"
                            value={departments.length || '—'}
                            delta={`${slaRules.length} quy tắc SLA`}
                            deltaTone="neutral"
                            sublabel="Định tuyến tự động L14"
                        />
                    </div>

                    {/* Split Analytics Card (Image 1 signature layout) */}
                    <div className="space-y-3">
                        <SectionHeading
                            title="Lưu lượng Ticket & Cơ cấu Nhân sự"
                            info="Thống kê số lượng ticket tạo mới mỗi ngày từ cơ sở dữ liệu thật"
                            subtitle={`Biểu đồ số ticket phát sinh trong ${rangeDays} ngày qua so với kỳ liền trước`}
                            action={
                                <Link href="/admin/staff" className={wsBtn.secondary}>
                                    <Users size={13.5} />
                                    <span>Cấu hình nhân sự</span>
                                </Link>
                            }
                        />
                        <SplitAnalyticsCard
                            left={
                                <div className="space-y-4">
                                    <div>
                                        <div className="text-[12px] font-medium text-[#6B7280]">
                                            Ticket mới trong {rangeDays} ngày
                                        </div>
                                        <div className="mt-1 flex items-baseline gap-2">
                                            <span className="text-[28px] font-semibold text-[#111827] tracking-[-0.025em] tabular-nums leading-none">
                                                {trend.currentTotal}
                                            </span>
                                            {trend.deltaPct !== null && (
                                                <span
                                                    className={`text-[13px] font-medium tabular-nums ${
                                                        trend.deltaPct > 0 ? 'text-[#059669]' : trend.deltaPct < 0 ? 'text-[#DC2626]' : 'text-[#6B7280]'
                                                    }`}
                                                >
                                                    {trend.deltaPct > 0 ? '+' : ''}
                                                    {trend.deltaPct}%
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                    <TrendChart
                                        data={trend.points}
                                        primaryLabel="Kỳ hiện tại"
                                        secondaryLabel="Kỳ trước"
                                        height={200}
                                    />
                                </div>
                            }
                            right={
                                <div className="space-y-3 flex-1 flex flex-col">
                                    <div>
                                        <div className="text-[12px] font-medium text-[#6B7280]">Phân bổ vai trò</div>
                                        <div className="mt-1 flex items-baseline gap-2">
                                            <span className="text-[28px] font-semibold text-[#111827] tracking-[-0.025em] tabular-nums leading-none">
                                                {stats?.totalStaff ?? '—'}
                                            </span>
                                            <span className="text-[12.5px] text-[#6B7280]">tài khoản</span>
                                        </div>
                                    </div>
                                    <RankList
                                        headerLeft="Nhóm vai trò"
                                        headerRight="Nhân sự"
                                        items={roleRankItems}
                                        footerAction={
                                            <Link href="/admin/staff" className={wsBtn.secondary}>
                                                Mở danh sách
                                            </Link>
                                        }
                                    />
                                </div>
                            }
                        />
                    </div>

                    {/* Departments Preview Table */}
                    <div className="space-y-3">
                        <SectionHeading
                            title="Phòng ban chuyên trách (L14)"
                            subtitle="Các bộ phận nhận điều phối ticket tự động"
                            action={
                                <button type="button" onClick={() => setActiveTab('config')} className={wsBtn.secondary}>
                                    <Layers size={13.5} />
                                    <span>Quản lý SLA</span>
                                </button>
                            }
                        />
                        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className={wsTable.table}>
                                    <thead>
                                        <tr className={wsTable.theadRow}>
                                            <th className={wsTable.th}>Phòng ban</th>
                                            <th className={wsTable.th}>Mã bộ phận</th>
                                            <th className={wsTable.th}>Mô tả phụ trách</th>
                                            <th className={wsTable.thRight}>ID</th>
                                        </tr>
                                    </thead>
                                    <tbody className={wsTable.tbody}>
                                        {departments.length === 0 ? (
                                            <tr>
                                                <td colSpan={4} className="py-10 text-center text-[13px] text-[#6B7280]">
                                                    {loading ? 'Đang tải danh sách phòng ban...' : 'Chưa có phòng ban nào.'}
                                                </td>
                                            </tr>
                                        ) : (
                                            departments.map((dept) => (
                                                <tr key={dept.code || dept.id} className={wsTable.tr}>
                                                    <td className={`${wsTable.td} font-semibold text-[#111827]`}>{dept.name}</td>
                                                    <td className={wsTable.td}>
                                                        <StatusBadge tone="neutral">{dept.code}</StatusBadge>
                                                    </td>
                                                    <td className={`${wsTable.td} text-[#6B7280]`}>
                                                        {dept.description || 'Bộ phận chuyên trách tiếp nhận xử lý'}
                                                    </td>
                                                    <td className={`${wsTable.tdRight} font-mono text-[#6B7280]`}>#{dept.id}</td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 2: SLA MONITORING (Image 2 table style) */}
            {activeTab === 'sla' && (
                <div className="space-y-4">
                    <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                        <KpiMetric label="An toàn (<80%)" value={slaOverview?.safeCount ?? 0} deltaTone="positive" />
                        <KpiMetric label="Cảnh báo (80–100%)" value={slaOverview?.warning80Count ?? 0} deltaTone="warning" />
                        <KpiMetric label="Quá hạn (100–150%)" value={slaOverview?.breached100Count ?? 0} deltaTone="negative" />
                        <KpiMetric label="Nghiêm trọng (>150%)" value={slaOverview?.critical150Count ?? 0} deltaTone="negative" />
                    </div>

                    <DataTableCard
                        searchValue={slaSearch}
                        onSearchChange={(v) => {
                            setSlaSearch(v);
                            setSlaPage(1);
                        }}
                        searchPlaceholder="Tìm mã ticket, khách hàng, phụ trách..."
                        onExport={handleExportOverview}
                        onRefresh={fetchAdminData}
                        refreshing={loading}
                        loading={loading}
                        totalCount={slaDetails.length}
                        page={slaPage}
                        pageSize={slaPageSize}
                        onPageChange={setSlaPage}
                        unitLabel="ticket"
                        summaryLabel="Tuân thủ SLA"
                        summaryValue={complianceRate !== null ? `${complianceRate}%` : '—'}
                        summaryInfo="Tỷ lệ ticket đang mở hoặc đã xử lý đúng cam kết SLA"
                        emptyState={
                            <div className="py-14 text-center text-[13px] text-[#6B7280]">
                                Không có ticket nào đang mở cần cảnh báo SLA.
                            </div>
                        }
                    >
                        <table className={wsTable.table}>
                            <thead>
                                <tr className={wsTable.theadRow}>
                                    <th className={wsTable.th}>Ticket</th>
                                    <th className={wsTable.th}>Ưu tiên / Phân loại</th>
                                    <th className={wsTable.thRight}>Tiến độ</th>
                                    <th className={wsTable.th}>Mức cảnh báo</th>
                                    <th className={wsTable.th}>Phụ trách</th>
                                    <th className={wsTable.thRight}>Chi tiết</th>
                                </tr>
                            </thead>
                            <tbody className={wsTable.tbody}>
                                {pagedSla.map((item: any) => (
                                    <tr key={item.ticketId} className={wsTable.tr}>
                                        <td className={wsTable.td}>
                                            <div className="font-semibold text-[#111827]">#{item.ticketCode}</div>
                                            <div className="text-[12px] text-[#6B7280] truncate max-w-[260px]">
                                                {item.subject || item.customer}
                                            </div>
                                        </td>
                                        <td className={wsTable.td}>
                                            <span className="font-semibold text-[#111827]">{item.priority}</span>
                                            <span className="text-[#9CA3AF] mx-1.5">&rsaquo;</span>
                                            <span className="text-[#6B7280]">{item.category}</span>
                                        </td>
                                        <td className={wsTable.tdRight}>
                                            <span className="font-semibold text-[#111827]">{item.percentUsed}%</span>
                                            <span className="text-[11.5px] text-[#6B7280] ml-1.5">
                                                ({item.elapsedMinutes}/{item.slaResolutionMinutes}p)
                                            </span>
                                        </td>
                                        <td className={wsTable.td}>
                                            <StatusBadge
                                                dot
                                                tone={
                                                    item.alertLevel >= 4
                                                        ? 'danger'
                                                        : item.alertLevel === 3
                                                            ? 'warning'
                                                            : item.alertLevel === 2
                                                                ? 'warning'
                                                                : 'success'
                                                }
                                            >
                                                {item.alertLevelName}
                                            </StatusBadge>
                                        </td>
                                        <td className={wsTable.td}>{item.assignee || 'Chưa gán'}</td>
                                        <td className={wsTable.tdRight}>
                                            <Link
                                                href={`/staff/tickets/${item.ticketId}`}
                                                className="inline-flex items-center gap-0.5 text-[12.5px] font-medium text-[#2563EB] hover:text-[#1D4ED8]"
                                            >
                                                <span>Mở</span>
                                                <ChevronRight size={13} />
                                            </Link>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </DataTableCard>
                </div>
            )}

            {/* TAB 3: RBAC MATRIX */}
            {activeTab === 'rbac' && (
                <div className="space-y-3">
                    <SectionHeading
                        title="Ma trận phân quyền hạn (Role & Capability Matrix)"
                        subtitle="Quyền truy cập nghiệp vụ tương ứng 6 vai trò trong hệ thống."
                        action={
                            <Link href="/admin/staff" className={wsBtn.primary}>
                                <KeyRound size={14} />
                                <span>Phân quyền nhân sự</span>
                            </Link>
                        }
                    />
                    <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                        <div className="overflow-x-auto">
                            <table className={wsTable.table}>
                                <thead>
                                    <tr className={wsTable.theadRow}>
                                        <th className={wsTable.th}>Chức năng & nghiệp vụ</th>
                                        <th className={wsTable.thCenter}>ADMIN</th>
                                        <th className={wsTable.thCenter}>MANAGER</th>
                                        <th className={wsTable.thCenter}>TEAM_LEAD</th>
                                        <th className={wsTable.thCenter}>AGENT</th>
                                        <th className={wsTable.thCenter}>TECHNICIAN</th>
                                        <th className={wsTable.thCenter}>LEGAL</th>
                                    </tr>
                                </thead>
                                <tbody className={wsTable.tbody}>
                                    {permissionMatrix.map((row, idx) => (
                                        <tr key={idx} className={wsTable.tr}>
                                            <td className={`${wsTable.td} font-medium text-[#111827]`}>{row.feature}</td>
                                            {[row.admin, row.manager, row.lead, row.agent, row.tech, row.legal].map((ok, i) => (
                                                <td key={i} className={wsTable.tdCenter}>
                                                    {ok ? (
                                                        <Check size={15} className="text-[#059669] mx-auto" />
                                                    ) : (
                                                        <span className="text-[#D1D5DB]">—</span>
                                                    )}
                                                </td>
                                            ))}
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    </div>
                </div>
            )}

            {/* TAB 4: SYSTEM POLICIES, SLA RULES & DEPARTMENTS */}
            {activeTab === 'config' && (
                <div className="space-y-6">
                    {/* Chính sách Hoàn tiền, Đổi trả (RMA) & SLA Khiếu nại */}
                    <form onSubmit={handleSavePolicy} className="space-y-3">
                        <SectionHeading
                            title="Chính sách Đổi trả (RMA), Ngưỡng duyệt Hoàn tiền & SLA Khiếu nại"
                            subtitle="Thay thế toàn bộ tham số cứng trong code — áp dụng ngay cho Cổng khách hàng, Backend và luồng n8n L09."
                            action={
                                <button type="submit" disabled={savingPolicy} className={wsBtn.primary}>
                                    <Check size={14} />
                                    <span>{savingPolicy ? 'Đang lưu...' : 'Lưu chính sách'}</span>
                                </button>
                            }
                        />
                        <div className="bg-white border border-[#E5E7EB] rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                                <label htmlFor="pol-return-days" className="block text-[12px] font-medium text-[#374151] mb-1">
                                    Hạn đổi trả sau giao (ngày)
                                </label>
                                <input
                                    id="pol-return-days"
                                    type="number"
                                    min={1}
                                    max={365}
                                    required
                                    value={policyForm.returnWindowDays}
                                    onChange={(e) => setPolicyForm((p) => ({ ...p, returnWindowDays: e.target.value }))}
                                    className={`${wsInputClass} tabular-nums`}
                                />
                            </div>
                            <div>
                                <label htmlFor="pol-auto-max" className="block text-[12px] font-medium text-[#374151] mb-1">
                                    Ngưỡng tự duyệt AUTO (VNĐ)
                                </label>
                                <input
                                    id="pol-auto-max"
                                    type="number"
                                    min={0}
                                    step={50000}
                                    required
                                    value={policyForm.refundAutoMaxAmount}
                                    onChange={(e) => setPolicyForm((p) => ({ ...p, refundAutoMaxAmount: e.target.value }))}
                                    className={`${wsInputClass} tabular-nums`}
                                />
                            </div>
                            <div>
                                <label htmlFor="pol-tl-max" className="block text-[12px] font-medium text-[#374151] mb-1">
                                    Ngưỡng duyệt TEAM_LEAD (VNĐ)
                                </label>
                                <input
                                    id="pol-tl-max"
                                    type="number"
                                    min={0}
                                    step={100000}
                                    required
                                    value={policyForm.refundTeamLeadMaxAmount}
                                    onChange={(e) => setPolicyForm((p) => ({ ...p, refundTeamLeadMaxAmount: e.target.value }))}
                                    className={`${wsInputClass} tabular-nums`}
                                />
                            </div>
                            <div className="flex items-end pb-2">
                                <label className="inline-flex items-center gap-2 text-[12.5px] font-medium text-[#111827] cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={policyForm.rmaEnabled}
                                        onChange={(e) => setPolicyForm((p) => ({ ...p, rmaEnabled: e.target.checked }))}
                                        className="rounded border-slate-300"
                                    />
                                    <span>Bật quy trình trả hàng RMA 4 bước</span>
                                </label>
                            </div>
                            <div>
                                <label htmlFor="pol-cmp-crit" className="block text-[12px] font-medium text-[#374151] mb-1">
                                    Hạn khiếu nại CRITICAL / P1 (giờ)
                                </label>
                                <input
                                    id="pol-cmp-crit"
                                    type="number"
                                    min={1}
                                    max={720}
                                    required
                                    value={policyForm.complaintCriticalHours}
                                    onChange={(e) => setPolicyForm((p) => ({ ...p, complaintCriticalHours: e.target.value }))}
                                    className={`${wsInputClass} tabular-nums`}
                                />
                            </div>
                            <div>
                                <label htmlFor="pol-cmp-major" className="block text-[12px] font-medium text-[#374151] mb-1">
                                    Hạn khiếu nại MAJOR / P2 (giờ)
                                </label>
                                <input
                                    id="pol-cmp-major"
                                    type="number"
                                    min={1}
                                    max={720}
                                    required
                                    value={policyForm.complaintMajorHours}
                                    onChange={(e) => setPolicyForm((p) => ({ ...p, complaintMajorHours: e.target.value }))}
                                    className={`${wsInputClass} tabular-nums`}
                                />
                            </div>
                            <div>
                                <label htmlFor="pol-cmp-minor" className="block text-[12px] font-medium text-[#374151] mb-1">
                                    Hạn khiếu nại MINOR / P3 (giờ)
                                </label>
                                <input
                                    id="pol-cmp-minor"
                                    type="number"
                                    min={1}
                                    max={720}
                                    required
                                    value={policyForm.complaintMinorHours}
                                    onChange={(e) => setPolicyForm((p) => ({ ...p, complaintMinorHours: e.target.value }))}
                                    className={`${wsInputClass} tabular-nums`}
                                />
                            </div>
                            <div className="flex items-end pb-1.5 text-[11.5px] text-[#6B7280]">
                                Lưu sẽ tự động đồng bộ 3 dòng <code className="mx-1 font-mono text-[#111827]">COMPLAINT</code> trong bảng SLA bên dưới.
                            </div>
                        </div>
                    </form>

                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    <div className="lg:col-span-7 space-y-3">
                        <SectionHeading
                            title="Quy tắc cam kết SLA"
                            subtitle="Đọc và cập nhật trực tiếp bảng sla_rules trong MySQL."
                            action={
                                <button
                                    type="button"
                                    onClick={() => {
                                        setEditingRule(null);
                                        setRuleForm({ priority: 'P2', category: 'DEFAULT', firstResponseMinutes: '60', resolutionMinutes: '720' });
                                        setRuleModalOpen(true);
                                    }}
                                    className={wsBtn.primary}
                                >
                                    <Plus size={14} />
                                    <span>Thêm SLA</span>
                                </button>
                            }
                        />
                        <div className="bg-white border border-[#E5E7EB] rounded-xl overflow-hidden">
                            <div className="overflow-x-auto">
                                <table className={wsTable.table}>
                                    <thead>
                                        <tr className={wsTable.theadRow}>
                                            <th className={wsTable.th}>Ưu tiên</th>
                                            <th className={wsTable.th}>Phân loại</th>
                                            <th className={wsTable.thRight}>Phản hồi đầu</th>
                                            <th className={wsTable.thRight}>Giải quyết</th>
                                            <th className={wsTable.thRight}>Thao tác</th>
                                        </tr>
                                    </thead>
                                    <tbody className={wsTable.tbody}>
                                        {slaRules.length === 0 ? (
                                            <tr>
                                                <td colSpan={5} className="py-10 text-center text-[13px] text-[#6B7280]">
                                                    {loading ? 'Đang tải quy tắc SLA...' : 'Chưa có quy tắc SLA nào.'}
                                                </td>
                                            </tr>
                                        ) : (
                                            slaRules.map((rule) => (
                                                <tr key={rule.id} className={wsTable.tr}>
                                                    <td className={wsTable.td}>
                                                        <StatusBadge
                                                            tone={rule.priority === 'P1' ? 'danger' : rule.priority === 'P2' ? 'warning' : 'neutral'}
                                                        >
                                                            {rule.priority}
                                                        </StatusBadge>
                                                    </td>
                                                    <td className={`${wsTable.td} font-mono text-[12.5px] font-medium text-[#111827]`}>
                                                        {rule.category}
                                                    </td>
                                                    <td className={wsTable.tdRight}>{formatMinutes(rule.firstResponseMinutes)}</td>
                                                    <td className={`${wsTable.tdRight} font-semibold text-[#111827]`}>
                                                        {formatMinutes(rule.resolutionMinutes)}
                                                    </td>
                                                    <td className={`${wsTable.tdRight} whitespace-nowrap`}>
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={() => {
                                                                    setEditingRule(rule);
                                                                    setRuleForm({
                                                                        priority: rule.priority,
                                                                        category: rule.category,
                                                                        firstResponseMinutes: String(rule.firstResponseMinutes),
                                                                        resolutionMinutes: String(rule.resolutionMinutes),
                                                                    });
                                                                    setRuleModalOpen(true);
                                                                }}
                                                                className="px-2.5 py-1 rounded-md border border-[#E5E7EB] hover:bg-[#F3F4F6] text-[12px] font-medium text-[#374151] cursor-pointer"
                                                            >
                                                                Sửa
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteRule(rule)}
                                                                className="px-2.5 py-1 rounded-md border border-[#FECACA] hover:bg-[#FEF2F2] text-[12px] font-medium text-[#B91C1C] cursor-pointer"
                                                            >
                                                                Xóa
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            ))
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>

                    <div className="lg:col-span-5 space-y-3">
                        <SectionHeading title="Phòng ban vận hành" subtitle="Các bộ phận nhận điều phối tự động L14." />
                        <div className="bg-white border border-[#E5E7EB] rounded-xl divide-y divide-[#F3F4F6]">
                            {departments.map((dept) => (
                                <div key={dept.code || dept.id} className="px-4 py-3 flex items-center justify-between gap-3">
                                    <div className="min-w-0">
                                        <div className="flex items-center gap-2">
                                            <span className="font-medium text-[13px] text-[#111827] truncate">{dept.name}</span>
                                            <StatusBadge tone="neutral">{dept.code}</StatusBadge>
                                        </div>
                                        <p className="text-[12px] text-[#6B7280] mt-0.5 truncate">
                                            {dept.description || 'Bộ phận chuyên trách theo dõi sự cố'}
                                        </p>
                                    </div>
                                    <span className="text-[11.5px] font-mono text-[#6B7280] shrink-0">#{dept.id}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
                </div>
            )}

            {/* SLA Rule Modal */}
            {ruleModalOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 bg-[#111827]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
                    onClick={() => setRuleModalOpen(false)}
                >
                    <form
                        onSubmit={handleSaveRule}
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white border border-[#E5E7EB] rounded-xl w-full max-w-md shadow-xl overflow-hidden"
                    >
                        <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <Clock size={16} className="text-[#111827]" />
                                <h3 className="text-[15px] font-semibold text-[#111827]">
                                    {editingRule ? `Cập nhật SLA #${editingRule.id}` : 'Thêm quy tắc SLA mới'}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setRuleModalOpen(false)}
                                className="p-1 rounded-md text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>
                        <div className="p-5 space-y-4">
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label htmlFor="sla-priority" className="block text-[12px] font-medium text-[#374151] mb-1">
                                        Mức độ ưu tiên
                                    </label>
                                    <select
                                        id="sla-priority"
                                        disabled={Boolean(editingRule)}
                                        value={ruleForm.priority}
                                        onChange={(e) => setRuleForm((p) => ({ ...p, priority: e.target.value }))}
                                        className={`${wsInputClass} disabled:bg-[#F3F4F6]`}
                                    >
                                        <option value="P1">P1</option>
                                        <option value="P2">P2</option>
                                        <option value="P3">P3</option>
                                        <option value="P4">P4</option>
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="sla-category" className="block text-[12px] font-medium text-[#374151] mb-1">
                                        Phân loại
                                    </label>
                                    <input
                                        id="sla-category"
                                        type="text"
                                        required
                                        disabled={Boolean(editingRule)}
                                        value={ruleForm.category}
                                        onChange={(e) => setRuleForm((p) => ({ ...p, category: e.target.value }))}
                                        className={`${wsInputClass} font-mono uppercase disabled:bg-[#F3F4F6]`}
                                    />
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label htmlFor="sla-first" className="block text-[12px] font-medium text-[#374151] mb-1">
                                        Phản hồi đầu (phút)
                                    </label>
                                    <input
                                        id="sla-first"
                                        type="number"
                                        min={1}
                                        max={43200}
                                        required
                                        value={ruleForm.firstResponseMinutes}
                                        onChange={(e) => setRuleForm((p) => ({ ...p, firstResponseMinutes: e.target.value }))}
                                        className={`${wsInputClass} tabular-nums`}
                                    />
                                </div>
                                <div>
                                    <label htmlFor="sla-res" className="block text-[12px] font-medium text-[#374151] mb-1">
                                        Giải quyết (phút)
                                    </label>
                                    <input
                                        id="sla-res"
                                        type="number"
                                        min={1}
                                        max={43200}
                                        required
                                        value={ruleForm.resolutionMinutes}
                                        onChange={(e) => setRuleForm((p) => ({ ...p, resolutionMinutes: e.target.value }))}
                                        className={`${wsInputClass} tabular-nums`}
                                    />
                                </div>
                            </div>
                        </div>
                        <div className="px-5 py-3.5 bg-[#FCFCFD] border-t border-[#E5E7EB] flex justify-end gap-2">
                            <button type="button" onClick={() => setRuleModalOpen(false)} className={wsBtn.secondary}>
                                Hủy
                            </button>
                            <button type="submit" disabled={savingRule} className={wsBtn.primary}>
                                {savingRule ? 'Đang lưu...' : 'Lưu quy tắc'}
                            </button>
                        </div>
                    </form>
                </div>
            )}
        </div>
    );
}
