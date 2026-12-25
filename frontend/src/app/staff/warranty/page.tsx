'use client';
import { API_BASE } from '@/utils/api';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
    Shield, 
    Search, 
    CheckCircle2, 
    Clock, 
    AlertCircle, 
    Wrench, 
    Cpu, 
    RefreshCw, 
    Filter,
    Calendar,
    ExternalLink,
    Check,
    FileText,
    User,
    Mail,
    Phone,
    MapPin,
    DollarSign,
    MessageSquare,
    Send,
    X,
    Bot,
    Sparkles,
} from 'lucide-react';

interface WarrantyItem {
    id: number;
    serialNumber: string;
    productName: string;
    status: string;
    startDate: string;
    endDate: string;
    customerName: string;
}

interface WarrantyCaseItem {
    id: number;
    caseCode: string;
    serialNumber: string;
    productName: string;
    customerName: string;
    customerEmail: string;
    customerPhone: string;
    ticketId: number | null;
    ticketCode: string | null;
    issueDescription: string;
    faultType: string;
    resolutionType: string;
    status: string;
    serviceCenter: string;
    repairFee: number | null;
    createdAt: string;
    staffId?: number | null;
    staffName?: string | null;
    staffEmail?: string | null;
}

export default function StaffWarrantyPage() {
    const [warranties, setWarranties] = useState<WarrantyItem[]>([]);
    const [warrantyCases, setWarrantyCases] = useState<WarrantyCaseItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [activeTab, setActiveTab] = useState<'cases' | 'devices'>('cases');
    const [actionMsg, setActionMsg] = useState<string | null>(null);

    // Update progress modal states (POST /api/staff/warranties/{caseCode}/status)
    const [statusModalCase, setStatusModalCase] = useState<WarrantyCaseItem | null>(null);
    const [statusForm, setStatusForm] = useState({
        status: 'REPAIRING',
        serviceCenter: 'TTBH Hà Nội (LotusCare Center)',
        repairFee: '0',
        note: '',
    });
    const [updatingStatus, setUpdatingStatus] = useState(false);
    const [statusError, setStatusError] = useState<string | null>(null);

    // Chat modal states
    const [chatModalOpen, setChatModalOpen] = useState(false);
    const [selectedCase, setSelectedCase] = useState<WarrantyCaseItem | null>(null);
    const [chatMessages, setChatMessages] = useState<any[]>([]);
    const [loadingChat, setLoadingChat] = useState(false);
    const [replyText, setReplyText] = useState('');
    const [sendingReply, setSendingReply] = useState(false);
    const [chatCustomerName, setChatCustomerName] = useState('Khách hàng');
    const [chatAiSummary, setChatAiSummary] = useState<string | null>(null);
    const [chatNextActions, setChatNextActions] = useState<string[]>([]);

    const fetchData = async () => {
        setLoading(true);
        const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        try {
            const [resCases, resWarranties] = await Promise.all([
                fetch(`${API_BASE}/api/staff/warranty-cases`, { headers }),
                fetch(`${API_BASE}/api/portal/warranties`, { headers })
            ]);

            if (resCases.ok) {
                const casesData = await resCases.json();
                if (Array.isArray(casesData)) {
                    const sorted = [...casesData].sort((a, b) => (b.id || 0) - (a.id || 0));
                    setWarrantyCases(sorted);
                }
            }
            if (resWarranties.ok) {
                const wData = await resWarranties.json();
                if (Array.isArray(wData)) setWarranties(wData);
            }
        } catch (err) {
            console.error('Lỗi khi tải dữ liệu bảo hành:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, []);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setStatusModalCase(null);
                setChatModalOpen(false);
            }
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const WARRANTY_CASE_STATUS_META: Record<string, { label: string; className: string }> = {
        CREATED: { label: 'Mới tạo', className: 'bg-amber-50 text-amber-800 border border-amber-200' },
        RECEIVED: { label: 'Đã tiếp nhận', className: 'bg-sky-50 text-sky-800 border border-sky-200' },
        REPAIRING: { label: 'Đang sửa chữa', className: 'bg-blue-50 text-blue-800 border border-blue-200' },
        COMPLETED: { label: 'Hoàn tất sửa', className: 'bg-emerald-50 text-emerald-800 border border-emerald-200' },
        CLOSED: { label: 'Đã đóng', className: 'bg-slate-100 text-slate-700 border border-slate-200' },
        REJECTED: { label: 'Từ chối', className: 'bg-rose-50 text-rose-800 border border-rose-200' },
    };

    const FAULT_TYPE_META: Record<string, { label: string; className: string }> = {
        MANUFACTURER: { label: 'Lỗi NSX', className: 'bg-indigo-50 text-indigo-700 border border-indigo-200' },
        USER_DAMAGE: { label: 'Lỗi người dùng', className: 'bg-rose-50 text-rose-700 border border-rose-200' },
        UNKNOWN: { label: 'Cần thẩm định', className: 'bg-slate-100 text-slate-600 border border-slate-200' },
    };

    const RESOLUTION_TYPE_META: Record<string, string> = {
        SERVICE_CENTER: 'Tại trung tâm',
        SHIP_IN: 'Gửi bưu điện',
        ONSITE: 'Sửa tại nhà',
        ON_SITE: 'Sửa tại nhà',
        PAID_REPAIR: 'Sửa có phí',
        REPLACEMENT: 'Đổi mới',
    };

    const formatCurrency = (amount: number | null) => {
        if (!amount && amount !== 0) return 'Miễn phí';
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount);
    };

    const formatDate = (iso: string) => {
        if (!iso) return 'N/A';
        try {
            const d = new Date(iso);
            if (isNaN(d.getTime())) return iso;
            const pad = (n: number) => n.toString().padStart(2, '0');
            const hours = pad(d.getHours());
            const minutes = pad(d.getMinutes());
            const day = pad(d.getDate());
            const month = pad(d.getMonth() + 1);
            const year = d.getFullYear();
            return `${hours}:${minutes} ${day}/${month}/${year}`;
        } catch {
            return iso || 'N/A';
        }
    };

    const handleAssignTech = async (serial: string) => {
        const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
        try {
            const res = await fetch(`${API_BASE}/api/portal/warranties/claims`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify({
                    serialNumber: serial,
                    issueDescription: 'Kỹ thuật viên tiếp nhận bảo dưỡng tại trung tâm',
                    faultType: 'HARDWARE',
                    serviceCenter: 'TTBH Hà Nội (LotusCare Center)'
                })
            });

            if (res.ok) {
                setActionMsg(`Đã tạo phiếu bảo hành cho thiết bị [${serial}] thành công!`);
                await fetchData();
                setActiveTab('cases');
                setTimeout(() => setActionMsg(null), 5000);
            }
        } catch (err) {
            console.error(err);
        }
    };

    const openStatusModal = (item: WarrantyCaseItem, defaultStatus?: string) => {
        setStatusModalCase(item);
        setStatusError(null);
        setStatusForm({
            status: defaultStatus || (item.status === 'CREATED' ? 'RECEIVED' : item.status === 'RECEIVED' ? 'REPAIRING' : 'COMPLETED'),
            serviceCenter: item.serviceCenter || 'TTBH Hà Nội (LotusCare Center)',
            repairFee: item.repairFee != null ? String(item.repairFee) : '0',
            note: '',
        });
    };

    const handleUpdateCaseStatus = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!statusModalCase || updatingStatus) return;

        const trimmedFee = statusForm.repairFee.trim();
        const feeVal = trimmedFee === '' ? 0 : Number(trimmedFee);
        if (!Number.isFinite(feeVal) || feeVal < 0) {
            setStatusError('Phí sửa chữa phải là số không âm.');
            return;
        }

        setUpdatingStatus(true);
        setStatusError(null);
        const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
        try {
            const res = await fetch(`${API_BASE}/api/staff/warranties/${encodeURIComponent(statusModalCase.caseCode)}/status`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify({
                    status: statusForm.status,
                    serviceCenter: statusForm.serviceCenter.trim(),
                    repairFee: feeVal,
                    note: statusForm.note.trim(),
                })
            });

            if (res.ok) {
                const updatedCode = statusModalCase.caseCode;
                const updatedStatus = statusForm.status;
                const updatedCenter = statusForm.serviceCenter.trim();
                setWarrantyCases(prev => prev.map(c => c.id === statusModalCase.id
                    ? { ...c, status: updatedStatus, serviceCenter: updatedCenter, repairFee: feeVal }
                    : c));
                if (selectedCase && selectedCase.id === statusModalCase.id) {
                    setSelectedCase(prev => prev ? { ...prev, status: updatedStatus, serviceCenter: updatedCenter, repairFee: feeVal } : null);
                }
                setStatusModalCase(null);
                setActionMsg(`Đã cập nhật phiếu #${updatedCode} sang trạng thái ${WARRANTY_CASE_STATUS_META[updatedStatus]?.label || updatedStatus}.`);
                setTimeout(() => setActionMsg(null), 5000);
            } else {
                const err = await res.json().catch(() => null);
                setStatusError(err?.error || err?.message || `Không thể cập nhật phiếu (HTTP ${res.status}).`);
            }
        } catch (err) {
            console.error(err);
            setStatusError('Lỗi kết nối khi cập nhật trạng thái phiếu bảo hành.');
        } finally {
            setUpdatingStatus(false);
        }
    };

    // Mở khung chat trao đổi với khách hàng theo Ticket của Warranty Case
    const handleOpenChat = async (item: WarrantyCaseItem) => {
        setSelectedCase(item);
        setChatModalOpen(true);
        setChatMessages([]);
        setChatAiSummary(null);
        setChatNextActions([]);
        setReplyText('');
        setLoadingChat(true);

        const targetTicketId = item.ticketId;
        if (!targetTicketId) {
            setChatMessages([{
                id: 1,
                senderType: 'CUSTOMER',
                senderName: item.customerName || 'Khách hàng',
                content: item.issueDescription || `Yêu cầu bảo hành thiết bị ${item.productName} (${item.serialNumber})`,
                createdAt: item.createdAt
            }]);
            setChatCustomerName(item.customerName || 'Khách hàng');
            setLoadingChat(false);
            return;
        }

        const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
        const headers: Record<string, string> = {};
        if (token) headers['Authorization'] = `Bearer ${token}`;

        try {
            const res = await fetch(`${API_BASE}/api/staff/tickets/${targetTicketId}`, { headers });
            if (res.ok) {
                const ticketData = await res.json();
                const custName = ticketData.ticket?.customerName || ticketData.customerName || item.customerName || 'Khách hàng';
                setChatCustomerName(custName);
                const summary = ticketData.aiNote?.summary || ticketData.ticket?.aiSummary || null;
                setChatAiSummary(summary);
                const actions = Array.isArray(ticketData.aiNote?.nextActions)
                    ? ticketData.aiNote.nextActions.map((a: any) => String(a)).filter(Boolean)
                    : [];
                setChatNextActions(actions);
                const msgs = Array.isArray(ticketData.messages) ? ticketData.messages : [];
                if (msgs.length === 0 && item.issueDescription) {
                    setChatMessages([{
                        id: 0,
                        senderType: 'CUSTOMER',
                        senderName: custName,
                        contentOriginal: item.issueDescription,
                        content: item.issueDescription,
                        createdAt: item.createdAt
                    }]);
                } else {
                    setChatMessages(msgs);
                }
            } else {
                setChatMessages([{
                    id: 1,
                    senderType: 'CUSTOMER',
                    senderName: item.customerName || 'Khách hàng',
                    contentOriginal: item.issueDescription || 'Yêu cầu bảo hành',
                    content: item.issueDescription || 'Yêu cầu bảo hành',
                    createdAt: item.createdAt
                }]);
            }
        } catch (err) {
            console.error('Lỗi tải tin nhắn ticket:', err);
        } finally {
            setLoadingChat(false);
        }
    };

    // Gửi phản hồi trong khung chat cho khách hàng
    const handleSendReply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!replyText.trim() || sendingReply || !selectedCase) return;

        const targetTicketId = selectedCase.ticketId;
        if (!targetTicketId) {
            alert('Phiếu bảo hành này chưa liên kết với Ticket để trao đổi tin nhắn.');
            return;
        }

        setSendingReply(true);
        const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
        try {
            const savedInfo = localStorage.getItem('user_account') || localStorage.getItem('user_info');
            let staffName = 'Kỹ thuật viên CSKH';
            let staffId: number | null = null;
            if (savedInfo) {
                try {
                    const u = JSON.parse(savedInfo);
                    if (u.fullName || u.name) staffName = u.fullName || u.name;
                    if (u.staffId) staffId = u.staffId;
                } catch (e) {}
            }

            const res = await fetch(`${API_BASE}/api/staff/tickets/${targetTicketId}/reply`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...(token ? { 'Authorization': `Bearer ${token}` } : {})
                },
                body: JSON.stringify({
                    message: replyText.trim(),
                    staffId: staffId,
                    staffName: staffName
                })
            });

            if (res.ok) {
                const newMsg = {
                    id: Date.now(),
                    senderType: 'STAFF',
                    senderName: staffName,
                    contentOriginal: replyText.trim(),
                    content: replyText.trim(),
                    createdAt: new Date().toISOString()
                };
                setChatMessages(prev => [...prev, newMsg]);
                setReplyText('');
            } else {
                alert('Không thể gửi phản hồi tới khách hàng. Mã lỗi HTTP ' + res.status);
            }
        } catch (err: any) {
            alert('Lỗi kết nối khi gửi tin nhắn: ' + (err?.message || 'Unknown error'));
        } finally {
            setSendingReply(false);
        }
    };

    const filteredCases = warrantyCases
        .filter(c => {
            const matchesSearch = !searchTerm || 
                c.caseCode.toLowerCase().includes(searchTerm.toLowerCase()) ||
                c.serialNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
                c.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                c.customerName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                (c.ticketCode && c.ticketCode.toLowerCase().includes(searchTerm.toLowerCase()));
            const matchesStatus = statusFilter === 'ALL' || c.status === statusFilter;
            return matchesSearch && matchesStatus;
        })
        .sort((a, b) => (b.id || 0) - (a.id || 0));

    const filteredWarranties = warranties.filter(w => {
        const matchesSearch = !searchTerm || 
            w.serialNumber.toLowerCase().includes(searchTerm.toLowerCase()) ||
            w.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
            w.customerName.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'ALL' || w.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

    return (
        <div className="p-6 sm:p-8 space-y-6 max-w-[1380px] mx-auto">
            {/* HEADER */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
                <div>
                    <div className="flex items-center gap-2 mb-1">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-blue-50 text-blue-700 border border-blue-200">
                            Luồng L10 • Kỹ Thuật & Bảo Hành
                        </span>
                        <span className="text-xs text-slate-400 font-medium">Trung tâm dịch vụ</span>
                    </div>
                    <h1 className="text-[22px] sm:text-[24px] font-semibold text-[#111827] tracking-tight flex items-center gap-2.5">
                        <Shield className="text-blue-600 shrink-0" size={26} />
                        <span>Tiếp Nhận & Xử Lý Bảo Hành Kỹ Thuật</span>
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                        Quản lý phiếu bảo hành • Tra cứu thiết bị CSDL • Phân công kỹ thuật viên & cập nhật tiến độ sửa chữa
                    </p>
                </div>

                <div className="flex items-center gap-2.5">
                    <button
                        onClick={fetchData}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer disabled:opacity-60"
                        title="Làm mới dữ liệu"
                    >
                        <RefreshCw size={15} className={loading ? 'animate-spin text-blue-600' : 'text-slate-400'} />
                        <span>Làm mới</span>
                    </button>
                    <span className="text-xs font-bold font-mono px-3.5 py-2 rounded-xl bg-blue-50 text-blue-800 border border-blue-200">
                        {warrantyCases.length} Phiếu Yêu Cầu
                    </span>
                </div>
            </div>

            {/* ACTION ALERT */}
            {actionMsg && (
                <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold flex items-center gap-2 shadow-xs animate-in fade-in">
                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0" />
                    <span>{actionMsg}</span>
                </div>
            )}

            {/* STATS OVERVIEW */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                <div className="p-4.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-blue-200 transition">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">PHIẾU BẢO HÀNH</span>
                    <span className="text-xl sm:text-2xl font-semibold text-slate-900 mt-1 block">{warrantyCases.length} phiếu</span>
                    <span className="text-[11px] text-blue-600 font-semibold mt-1 block">Toàn bộ tiếp nhận</span>
                </div>

                <div className="p-4.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-blue-200 transition">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">CHỜ TIẾP NHẬN</span>
                    <span className="text-xl sm:text-2xl font-semibold text-amber-600 mt-1 block">
                        {warrantyCases.filter(c => c.status === 'CREATED').length} phiếu
                    </span>
                    <span className="text-[11px] text-amber-600 font-semibold mt-1 block">Cần kỹ thuật kiểm tra</span>
                </div>

                <div className="p-4.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-blue-200 transition">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">THIẾT BỊ CSDL</span>
                    <span className="text-xl sm:text-2xl font-semibold text-blue-700 mt-1 block">
                        {warranties.length} máy
                    </span>
                    <span className="text-[11px] text-blue-600 font-semibold mt-1 block">Serial đã đăng ký</span>
                </div>

                <div className="p-4.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-blue-200 transition">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">CÒN BẢO HÀNH (ACTIVE)</span>
                    <span className="text-xl sm:text-2xl font-semibold text-emerald-600 mt-1 block">
                        {warranties.filter(w => w.status === 'ACTIVE').length} máy
                    </span>
                    <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">Chính hãng LotusCare</span>
                </div>
            </div>

            {/* NAVIGATION TABS & SEARCH */}
            <div className="flex flex-col sm:flex-row gap-4 items-stretch sm:items-center justify-between">
                {/* TABS */}
                <div className="flex bg-slate-100 p-1 rounded-xl gap-1">
                    <button
                        onClick={() => setActiveTab('cases')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                            activeTab === 'cases' 
                                ? 'bg-blue-600 text-white shadow-sm' 
                                : 'text-slate-600 hover:text-blue-700'
                        }`}
                    >
                        <FileText size={15} />
                        <span>Phiếu Yêu Cầu Bảo Hành</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${activeTab === 'cases' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                            {warrantyCases.length}
                        </span>
                    </button>

                    <button
                        onClick={() => setActiveTab('devices')}
                        className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer ${
                            activeTab === 'devices' 
                                ? 'bg-blue-600 text-white shadow-sm' 
                                : 'text-slate-600 hover:text-blue-700'
                        }`}
                    >
                        <Cpu size={15} />
                        <span>Kho Dữ Liệu Thiết Bị</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${activeTab === 'devices' ? 'bg-white/20 text-white' : 'bg-slate-200 text-slate-700'}`}>
                            {warranties.length}
                        </span>
                    </button>
                </div>

                {/* SEARCH & FILTERS */}
                <div className="flex flex-1 sm:max-w-md gap-2">
                    <div className="relative flex-1">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                        <input
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            placeholder={activeTab === 'cases' ? "Tìm theo mã phiếu, serial, tên khách, ticket..." : "Tìm theo serial, sản phẩm, khách hàng..."}
                            className="w-full pl-10 pr-4 py-2 bg-white border border-[#E5E7EB] rounded-xl text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 font-medium transition"
                        />
                    </div>

                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value)}
                        className="px-3.5 py-2 bg-white border border-[#E5E7EB] rounded-xl text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:border-blue-500"
                    >
                        <option value="ALL">Tất cả</option>
                        {activeTab === 'cases' ? (
                            <>
                                <option value="CREATED">Mới tạo (CREATED)</option>
                                <option value="RECEIVED">Đã tiếp nhận (RECEIVED)</option>
                                <option value="REPAIRING">Đang sửa chữa (REPAIRING)</option>
                                <option value="COMPLETED">Hoàn tất sửa (COMPLETED)</option>
                                <option value="CLOSED">Đã đóng (CLOSED)</option>
                                <option value="REJECTED">Từ chối (REJECTED)</option>
                            </>
                        ) : (
                            <>
                                <option value="ACTIVE">Còn bảo hành (ACTIVE)</option>
                                <option value="CLAIMED">Đã yêu cầu BH (CLAIMED)</option>
                                <option value="EXPIRED">Hết hạn (EXPIRED)</option>
                                <option value="VOID">Hủy hiệu lực (VOID)</option>
                            </>
                        )}
                    </select>
                </div>
            </div>

            {/* TAB CONTENT: WARRANTY CASES (LUỒNG L10) */}
            {activeTab === 'cases' && (
                <div className="bg-white rounded-xl border border-[#E5E7EB]  overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="bg-[#FCFCFD] border-b border-[#E5E7EB] text-slate-500 uppercase tracking-wider font-bold text-[11px]">
                                    <th className="py-3.5 px-4">Mã Phiếu & Ticket</th>
                                    <th className="py-3.5 px-4">Sản Phẩm & Serial</th>
                                    <th className="py-3.5 px-4">Khách Hàng</th>
                                    <th className="py-3.5 px-4">Mô Tả Sự Cố</th>
                                    <th className="py-3.5 px-4">Địa Điểm Sửa</th>
                                    <th className="py-3.5 px-4">Phí Sửa Chữa</th>
                                    <th className="py-3.5 px-4">Trạng Thái</th>
                                    <th className="py-3.5 px-4 text-right">Thao Tác</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F3F4F6]">
                                {filteredCases.length === 0 ? (
                                    <tr>
                                        <td colSpan={8} className="p-10 text-center text-slate-400">
                                            Chưa có phiếu bảo hành nào phù hợp
                                        </td>
                                    </tr>
                                ) : (
                                    filteredCases.map((item) => (
                                        <tr key={item.id} className="hover:bg-blue-50/40 transition-colors">
                                            <td className="py-3.5 px-4 font-mono">
                                                <div className="font-bold text-blue-700">#{item.caseCode}</div>
                                                {item.ticketCode && (
                                                    item.ticketId ? (
                                                        <Link
                                                            href={`/staff/tickets/${item.ticketId}`}
                                                            className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-blue-600 hover:underline transition-colors mt-0.5"
                                                            title="Mở trang chi tiết Ticket & Tóm tắt AI"
                                                        >
                                                            <span>Ticket: #{item.ticketCode}</span>
                                                            <ExternalLink size={10} />
                                                        </Link>
                                                    ) : (
                                                        <div className="text-[11px] text-slate-400">
                                                            Ticket: #{item.ticketCode}
                                                        </div>
                                                    )
                                                )}
                                            </td>

                                            <td className="py-3.5 px-4">
                                                <div className="font-bold text-slate-800">{item.productName}</div>
                                                <div className="font-mono text-[11px] text-slate-500">SN: {item.serialNumber}</div>
                                            </td>

                                            <td className="py-3.5 px-4">
                                                <div className="font-bold text-slate-800">{item.customerName}</div>
                                                <div className="text-[11px] text-slate-400">{item.customerPhone || item.customerEmail || '—'}</div>
                                            </td>

                                            <td className="py-3.5 px-4 max-w-xs">
                                                <button
                                                    type="button"
                                                    onClick={() => handleOpenChat(item)}
                                                    className="text-left group cursor-pointer space-y-1.5 w-full"
                                                    title="Nhấn để xem toàn bộ hội thoại & tóm tắt AI"
                                                >
                                                    <div className="text-slate-800 text-xs font-medium line-clamp-2 group-hover:text-blue-700 transition-colors">
                                                        {item.issueDescription}
                                                    </div>
                                                    <div className="flex flex-wrap items-center gap-1.5">
                                                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                                            FAULT_TYPE_META[item.faultType]?.className || FAULT_TYPE_META.UNKNOWN.className
                                                        }`}>
                                                            {FAULT_TYPE_META[item.faultType]?.label || item.faultType}
                                                        </span>
                                                        {item.resolutionType && (
                                                            <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
                                                                {RESOLUTION_TYPE_META[item.resolutionType] || item.resolutionType}
                                                            </span>
                                                        )}
                                                        <span className="text-[10.5px] text-blue-600 font-semibold opacity-0 group-hover:opacity-100 transition-opacity">
                                                            Xem hội thoại &rarr;
                                                        </span>
                                                    </div>
                                                </button>
                                            </td>

                                            <td className="py-3.5 px-4 text-slate-600 text-xs">
                                                {item.serviceCenter || 'Trung tâm LotusCare'}
                                            </td>

                                            <td className="py-3.5 px-4 font-bold text-slate-900">
                                                {formatCurrency(item.repairFee)}
                                            </td>

                                            <td className="py-3.5 px-4">
                                                <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] whitespace-nowrap ${
                                                    WARRANTY_CASE_STATUS_META[item.status]?.className || 'bg-slate-100 text-slate-700 border border-slate-200'
                                                }`}>
                                                    {WARRANTY_CASE_STATUS_META[item.status]?.label || item.status}
                                                </span>
                                            </td>

                                            <td className="py-3.5 px-4 text-right">
                                                <div className="flex items-center justify-end gap-2">
                                                    {/* NÚT CHAT VỚI KHÁCH HÀNG */}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenChat(item)}
                                                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100/90 text-blue-700 font-bold text-xs border border-blue-200/80 transition-colors cursor-pointer"
                                                        title="Trao đổi kỹ thuật với khách hàng"
                                                    >
                                                        <MessageSquare size={13} />
                                                        <span>Chat</span>
                                                    </button>

                                                    {/* NÚT CẬP NHẬT TIẾN ĐỘ BẢO HÀNH */}
                                                    {item.status !== 'CLOSED' && item.status !== 'REJECTED' ? (
                                                        <button
                                                            type="button"
                                                            onClick={() => openStatusModal(item)}
                                                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition-colors cursor-pointer"
                                                        >
                                                            <Wrench size={13} />
                                                            <span>Cập nhật tiến độ</span>
                                                        </button>
                                                    ) : (
                                                        <span className="text-slate-600 bg-slate-100 border border-slate-200 px-2.5 py-1 rounded-lg font-bold text-[11px] inline-flex items-center gap-1">
                                                            <CheckCircle2 size={12} className="text-slate-500" />
                                                            {WARRANTY_CASE_STATUS_META[item.status]?.label || item.status}
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* TAB CONTENT: WARRANTY DEVICES DATABASE */}
            {activeTab === 'devices' && (
                <div className="bg-white rounded-xl border border-[#E5E7EB]  overflow-hidden">
                    <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse text-xs">
                            <thead>
                                <tr className="bg-[#FCFCFD] border-b border-[#E5E7EB] text-slate-500 uppercase tracking-wider font-bold text-[11px]">
                                    <th className="py-3.5 px-4">Số Serial</th>
                                    <th className="py-3.5 px-4">Tên Thiết Bị</th>
                                    <th className="py-3.5 px-4">Khách Hàng</th>
                                    <th className="py-3.5 px-4">Ngày Kích Hoạt</th>
                                    <th className="py-3.5 px-4">Hạn Bảo Hành</th>
                                    <th className="py-3.5 px-4">Tình Trạng</th>
                                    <th className="py-3.5 px-4 text-right">Hành Động</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-[#F3F4F6]">
                                {filteredWarranties.length === 0 ? (
                                    <tr>
                                        <td colSpan={7} className="p-10 text-center text-slate-400">
                                            Không tìm thấy thiết bị bảo hành phù hợp
                                        </td>
                                    </tr>
                                ) : (
                                    filteredWarranties.map((item) => (
                                        <tr key={item.id} className="hover:bg-blue-50/40 transition-colors">
                                            <td className="py-3.5 px-4 font-mono font-bold text-blue-700">{item.serialNumber}</td>
                                            <td className="py-3.5 px-4 font-bold text-slate-800">{item.productName}</td>
                                            <td className="py-3.5 px-4 text-slate-600">{item.customerName}</td>
                                            <td className="py-3.5 px-4 text-slate-500 text-[11px]">{formatDate(item.startDate)}</td>
                                            <td className="py-3.5 px-4 font-bold text-slate-900 text-[11px]">{formatDate(item.endDate)}</td>
                                            <td className="py-3.5 px-4">
                                                <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] ${
                                                    item.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                    'bg-slate-100 text-slate-600 border border-slate-200'
                                                }`}>
                                                    {item.status}
                                                </span>
                                            </td>
                                            <td className="py-3.5 px-4 text-right">
                                                <button
                                                    onClick={() => handleAssignTech(item.serialNumber)}
                                                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer flex items-center gap-1.5 ml-auto "
                                                >
                                                    <Wrench size={13} />
                                                    <span>Tạo Phiếu Xử Lý</span>
                                                </button>
                                            </td>
                                        </tr>
                                    ))
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}

            {/* MODAL CHAT VỚI KHÁCH HÀNG (LUỒNG L10) */}
            {chatModalOpen && selectedCase && (
                <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-start justify-center pt-10 sm:pt-16 pb-8 px-4 overflow-y-auto animate-in fade-in">
                    <div className="bg-white border border-[#E5E7EB] rounded-xl max-w-2xl w-full flex flex-col max-h-[85vh] shadow-xl overflow-hidden">
                        {/* MODAL HEADER */}
                        <div className="p-4 sm:p-5 flex items-center justify-between bg-white text-[#111827] border-b border-[#E5E7EB]">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">
                                        L10 • Bảo hành
                                    </span>
                                    <h3 className="font-semibold text-[#111827] text-[15px]">
                                        Trao đổi phiếu #{selectedCase.caseCode}
                                    </h3>
                                </div>
                                <p className="text-xs text-[#6B7280] mt-1">
                                    Khách hàng: <strong className="text-[#111827]">{chatCustomerName}</strong> &bull; Thiết bị: <strong className="text-[#111827]">{selectedCase.productName}</strong> <span className="font-mono text-[#4B5563]">({selectedCase.serialNumber})</span>
                                </p>
                            </div>

                            <button
                                onClick={() => setChatModalOpen(false)}
                                className="p-1.5 text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] rounded-lg transition cursor-pointer"
                                aria-label="Đóng"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* AI L19 SUMMARY CALLOUT */}
                        {chatAiSummary && (
                            <div className="px-4 sm:px-5 py-3 bg-[#F5F3FF] border-b border-[#DDD6FE] space-y-1.5">
                                <div className="flex items-center gap-1.5 text-[11px] font-bold text-[#5B21B6] uppercase tracking-wide">
                                    <Sparkles size={13} className="text-[#7C3AED] shrink-0" />
                                    <span>Tóm tắt hội thoại (AI L19)</span>
                                </div>
                                <p className="text-xs text-[#3B0764] leading-relaxed">{chatAiSummary}</p>
                                {chatNextActions.length > 0 && (
                                    <div className="flex flex-wrap gap-1.5 pt-0.5">
                                        {chatNextActions.slice(0, 3).map((act, i) => (
                                            <span key={i} className="px-2 py-0.5 rounded-md bg-white/80 border border-[#DDD6FE] text-[11px] text-[#5B21B6] font-medium">
                                                • {act}
                                            </span>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}

                        {/* MESSAGES BODY */}
                        <div className="p-4 sm:p-5 flex-1 overflow-y-auto space-y-3 bg-slate-50/70 min-h-[260px] max-h-[400px]">
                            {loadingChat ? (
                                <div className="text-center py-12 text-slate-400">
                                    <RefreshCw className="animate-spin inline-block mb-2 text-blue-600" size={24} />
                                    <p className="text-xs font-semibold">Đang tải lịch sử trao đổi với khách hàng...</p>
                                </div>
                            ) : chatMessages.length === 0 ? (
                                <div className="text-center py-10 text-slate-400 text-xs font-medium">
                                    Chưa có tin nhắn trao đổi nào trước đó.
                                </div>
                            ) : (
                                chatMessages.map((msg: any, idx: number) => {
                                    const isCustomer = msg.senderType === 'CUSTOMER';
                                    const isAi = msg.senderType === 'AI' || msg.senderType === 'SYSTEM';

                                    return (
                                        <div
                                            key={msg.id || idx}
                                            className={`flex flex-col ${isCustomer ? 'items-start' : isAi ? 'items-center' : 'items-end'}`}
                                        >
                                            <div className="flex items-center gap-1.5 mb-1 text-[11px] text-slate-400 font-medium">
                                                {isCustomer ? (
                                                    <>
                                                        <User size={12} className="text-blue-600" />
                                                        <span className="font-semibold text-slate-700">{msg.senderName || chatCustomerName}</span>
                                                    </>
                                                ) : isAi ? (
                                                    <>
                                                        <Bot size={12} className="text-amber-600" />
                                                        <span className="font-semibold text-amber-700">Trợ lý AI CSKH</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span className="font-semibold text-blue-700">{msg.senderName || 'Kỹ thuật viên CSKH'}</span>
                                                        <User size={12} className="text-blue-600" />
                                                    </>
                                                )}
                                                <span>&bull; {formatDate(msg.createdAt)}</span>
                                            </div>

                                            <div
                                                className={`p-3 rounded-xl text-xs max-w-[85%] leading-relaxed ${
                                                    isCustomer
                                                        ? 'bg-white text-slate-800 rounded-tl-xs border border-slate-200 '
                                                        : isAi
                                                        ? 'bg-sky-50 text-sky-900 border border-sky-200 text-center font-medium'
                                                        : 'bg-blue-600 text-white rounded-tr-xs shadow-xs font-medium'
                                                }`}
                                            >
                                                <div>{msg.contentOriginal || msg.contentTranslated || msg.content || msg.message || ''}</div>
                                                {isCustomer && msg.contentTranslated && msg.contentOriginal && msg.contentTranslated.trim() !== msg.contentOriginal.trim() && (
                                                    <div className="mt-1.5 pt-1.5 border-t border-slate-100 text-[11px] text-slate-500 italic">
                                                        Bản dịch: {msg.contentTranslated}
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* QUICK ACTION BAR */}
                        <div className="px-4 py-2.5 bg-slate-50 border-t border-[#E5E7EB] flex items-center justify-between text-xs">
                            <span className="text-slate-500">
                                Trạng thái: <strong className={selectedCase.status === 'COMPLETED' || selectedCase.status === 'CLOSED' ? 'text-emerald-700' : 'text-amber-700'}>{selectedCase.status}</strong>
                            </span>

                            <div className="flex items-center gap-2">
                                {selectedCase.ticketId && (
                                    <Link
                                        href={`/staff/tickets/${selectedCase.ticketId}`}
                                        target="_blank"
                                        className="text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 font-semibold text-[11px]"
                                    >
                                        <span>Xem Ticket #{selectedCase.ticketCode || selectedCase.ticketId}</span>
                                        <ExternalLink size={12} />
                                    </Link>
                                )}
                                {selectedCase.status !== 'CLOSED' && selectedCase.status !== 'REJECTED' && (
                                    <button
                                        type="button"
                                        onClick={() => openStatusModal(selectedCase, 'COMPLETED')}
                                        className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-[11px] transition-colors cursor-pointer"
                                    >
                                        Cập nhật tiến độ
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* INPUT FORM */}
                        <form onSubmit={handleSendReply} className="p-3.5 bg-white border-t border-slate-100 flex gap-2">
                            <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder="Nhắn tin hướng dẫn kỹ thuật hoặc thông báo tình trạng cho khách hàng..."
                                disabled={sendingReply}
                                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                            />
                            <button
                                type="submit"
                                disabled={sendingReply || !replyText.trim()}
                                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-40 text-white rounded-xl font-bold text-xs flex items-center gap-1.5 transition cursor-pointer shadow-sm"
                            >
                                <Send size={13} className={sendingReply ? 'animate-spin' : ''} />
                                <span>{sendingReply ? 'Đang gửi...' : 'Gửi'}</span>
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* MODAL CẬP NHẬT TIẾN ĐỘ BẢO HÀNH (LUỒNG L10) */}
            {statusModalCase && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="warranty-status-modal-title"
                    className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setStatusModalCase(null)}
                >
                    <div
                        className="bg-white border border-slate-200 rounded-xl max-w-md w-full shadow-xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-5 py-4 border-b border-[#F0F1F3] flex items-center justify-between bg-slate-50">
                            <div>
                                <h3 id="warranty-status-modal-title" className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                    <Wrench size={16} className="text-blue-600" />
                                    <span>Cập nhật tiến độ #{statusModalCase.caseCode}</span>
                                </h3>
                                <p className="text-[11px] text-slate-500 mt-0.5">
                                    {statusModalCase.productName} • SN: {statusModalCase.serialNumber}
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setStatusModalCase(null)}
                                aria-label="Đóng"
                                className="p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-200/70 rounded-lg transition-colors cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        <form onSubmit={handleUpdateCaseStatus} className="p-5 space-y-4 text-xs">
                            {statusError && (
                                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 flex items-center gap-2">
                                    <AlertCircle size={15} className="shrink-0 text-rose-600" />
                                    <span>{statusError}</span>
                                </div>
                            )}

                            <div>
                                <label htmlFor="wc-status" className="block font-bold text-slate-700 mb-1">
                                    Trạng thái mới
                                </label>
                                <select
                                    id="wc-status"
                                    value={statusForm.status}
                                    onChange={(e) => setStatusForm({ ...statusForm, status: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                >
                                    <option value="CREATED">Mới tạo (CREATED)</option>
                                    <option value="RECEIVED">Đã tiếp nhận thiết bị (RECEIVED)</option>
                                    <option value="REPAIRING">Đang kiểm tra / sửa chữa (REPAIRING)</option>
                                    <option value="COMPLETED">Hoàn tất sửa chữa (COMPLETED)</option>
                                    <option value="CLOSED">Đã bàn giao & đóng phiếu (CLOSED)</option>
                                    <option value="REJECTED">Từ chối bảo hành (REJECTED)</option>
                                </select>
                            </div>

                            <div>
                                <label htmlFor="wc-center" className="block font-bold text-slate-700 mb-1">
                                    Trung tâm tiếp nhận
                                </label>
                                <input
                                    id="wc-center"
                                    type="text"
                                    value={statusForm.serviceCenter}
                                    onChange={(e) => setStatusForm({ ...statusForm, serviceCenter: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                />
                            </div>

                            <div>
                                <label htmlFor="wc-fee" className="block font-bold text-slate-700 mb-1">
                                    Phí sửa chữa (VNĐ)
                                </label>
                                <input
                                    id="wc-fee"
                                    type="number"
                                    min={0}
                                    step={1000}
                                    value={statusForm.repairFee}
                                    onChange={(e) => setStatusForm({ ...statusForm, repairFee: e.target.value })}
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 font-mono focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                />
                            </div>

                            <div>
                                <label htmlFor="wc-note" className="block font-bold text-slate-700 mb-1">
                                    Ghi chú kỹ thuật
                                </label>
                                <textarea
                                    id="wc-note"
                                    rows={3}
                                    value={statusForm.note}
                                    onChange={(e) => setStatusForm({ ...statusForm, note: e.target.value })}
                                    placeholder="Ví dụ: Đã thay màn hình mới, kiểm tra đạt chuẩn..."
                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-slate-800 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100"
                                />
                            </div>

                            {(statusForm.status === 'CLOSED' || statusForm.status === 'REJECTED') && (
                                <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-[11px]">
                                    Trạng thái <strong>{statusForm.status}</strong> là trạng thái kết thúc, sau khi lưu sẽ không thể chuyển ngược lại.
                                </div>
                            )}

                            <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
                                <button
                                    type="button"
                                    onClick={() => setStatusModalCase(null)}
                                    className="px-4 py-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 font-semibold transition-colors cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="submit"
                                    disabled={updatingStatus}
                                    className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white font-bold transition-colors cursor-pointer inline-flex items-center gap-1.5"
                                >
                                    {updatingStatus && <RefreshCw size={13} className="animate-spin" />}
                                    <span>{updatingStatus ? 'Đang lưu...' : 'Lưu cập nhật'}</span>
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
