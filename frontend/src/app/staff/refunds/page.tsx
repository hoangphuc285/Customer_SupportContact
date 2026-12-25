'use client';
import { API_BASE } from '@/utils/api';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { 
    RotateCcw, 
    Search, 
    CheckCircle2, 
    Clock, 
    AlertCircle, 
    RefreshCw, 
    Filter,
    Calendar,
    ExternalLink,
    DollarSign,
    Check,
    FileText,
    MessageSquare,
    Send,
    X,
    Bot,
    User,
    XCircle,
    Truck,
    PackageCheck,
} from 'lucide-react';

interface RefundItem {
    id: number;
    refundCode: string;
    orderCode: string;
    ticketId: number | null;
    ticketCode: string | null;
    customerEmail: string;
    amount: number;
    reason: string;
    status: string;
    approvalLevel: string;
    evidenceUrl?: string;
    createdAt: string;
    returnRequired?: boolean;
    returnTrackingCode?: string | null;
    returnCarrier?: string | null;
    returnShippedAt?: string | null;
    returnReceivedAt?: string | null;
    inspectionStatus?: string | null;
    inspectionNote?: string | null;
    inspectedBy?: string | null;
}

export default function StaffRefundsPage() {
    const [refunds, setRefunds] = useState<RefundItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState('ALL');
    const [selectedRefund, setSelectedRefund] = useState<RefundItem | null>(null);
    const [actionMsg, setActionMsg] = useState<string | null>(null);
    const [confirmApprove, setConfirmApprove] = useState<RefundItem | null>(null);
    const [returnTarget, setReturnTarget] = useState<RefundItem | null>(null);
    const [returnAddress, setReturnAddress] = useState('Kho hoàn trả LotusCare — Tầng 1, Khu Công nghệ Cao, TP. Đà Nẵng (SĐT: 1900 6868)');
    const [returnNote, setReturnNote] = useState('Vui lòng đóng gói nguyên kiện kèm phụ kiện và nhập mã vận đơn trả hàng trên cổng khách hàng.');
    const [inspectTarget, setInspectTarget] = useState<RefundItem | null>(null);
    const [inspectPassed, setInspectPassed] = useState(true);
    const [inspectNote, setInspectNote] = useState('');
    const [inspectAutoPayout, setInspectAutoPayout] = useState(false);
    const [rejectTarget, setRejectTarget] = useState<RefundItem | null>(null);
    const [rejectReason, setRejectReason] = useState('');
    const [processingAction, setProcessingAction] = useState(false);

    // Chat modal states
    const [chatModalOpen, setChatModalOpen] = useState(false);
    const [chatMessages, setChatMessages] = useState<any[]>([]);
    const [loadingChat, setLoadingChat] = useState(false);
    const [replyText, setReplyText] = useState('');
    const [sendingReply, setSendingReply] = useState(false);
    const [chatCustomerName, setChatCustomerName] = useState('Khách hàng');

    const getAuthHeaders = (withJson = false): Record<string, string> => {
        const headers: Record<string, string> = {};
        if (withJson) headers['Content-Type'] = 'application/json';
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
            if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    };

    const fetchRefunds = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/refunds`, {
                headers: getAuthHeaders()
            });
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                    // Sắp xếp ID lớn nhất / mới nhất lên đầu
                    const sorted = [...data].sort((a, b) => (b.id || 0) - (a.id || 0));
                    setRefunds(sorted);
                }
            }
        } catch (err) {
            console.error('Lỗi tải danh sách hoàn tiền:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchRefunds();
    }, []);

    const formatCurrency = (amount: number) => {
        return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(amount || 0);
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

    const handleApprove = async (id: number, code: string) => {
        setProcessingAction(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/refunds/${id}/approve`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({})
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                setActionMsg(`Đã phê duyệt yêu cầu #${code} (chờ cổng thanh toán chi trả).`);
                setRefunds(prev => prev.map(r => r.refundCode === code ? { ...r, status: data?.status || 'APPROVED' } : r));
                if (selectedRefund && selectedRefund.id === id) {
                    setSelectedRefund(prev => prev ? { ...prev, status: data?.status || 'APPROVED' } : null);
                }
                setConfirmApprove(null);
            } else {
                setActionMsg(`Không thể duyệt hoàn tiền #${code}: ${data?.error || `HTTP ${res.status}`}`);
            }
            setTimeout(() => setActionMsg(null), 5000);
        } catch (e) {
            console.error(e);
            setActionMsg(`Lỗi kết nối khi duyệt hoàn tiền #${code}`);
        } finally {
            setProcessingAction(false);
        }
    };

    const handleReject = async () => {
        if (!rejectTarget) return;
        setProcessingAction(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/refunds/${rejectTarget.id}/reject`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ reason: rejectReason.trim() || 'Hồ sơ không đáp ứng đủ điều kiện hoàn tiền' })
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                setActionMsg(`Đã từ chối yêu cầu hoàn tiền #${rejectTarget.refundCode}.`);
                setRefunds(prev => prev.map(r => r.id === rejectTarget.id ? { ...r, status: 'REJECTED' } : r));
                setRejectTarget(null);
                setRejectReason('');
            } else {
                setActionMsg(`Không thể từ chối #${rejectTarget.refundCode}: ${data?.error || `HTTP ${res.status}`}`);
            }
            setTimeout(() => setActionMsg(null), 5000);
        } catch {
            setActionMsg(`Lỗi kết nối khi từ chối #${rejectTarget.refundCode}`);
        } finally {
            setProcessingAction(false);
        }
    };

    const handleApproveReturn = async () => {
        if (!returnTarget) return;
        setProcessingAction(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/refunds/${returnTarget.id}/approve-return`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ returnAddress: returnAddress.trim(), note: returnNote.trim() })
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                setActionMsg(data?.message || `Đã duyệt trả hàng (RMA) cho #${returnTarget.refundCode}.`);
                setReturnTarget(null);
                await fetchRefunds();
            } else {
                setActionMsg(`Không thể duyệt trả hàng #${returnTarget.refundCode}: ${data?.error || data?.message || `HTTP ${res.status}`}`);
            }
            setTimeout(() => setActionMsg(null), 5000);
        } catch {
            setActionMsg(`Lỗi kết nối khi duyệt trả hàng #${returnTarget.refundCode}`);
        } finally {
            setProcessingAction(false);
        }
    };

    const handleWarehouseInspect = async () => {
        if (!inspectTarget) return;
        setProcessingAction(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/refunds/${inspectTarget.id}/warehouse-inspect`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    passed: inspectPassed,
                    inspectionNote: inspectNote.trim(),
                    autoApprovePayout: inspectPassed && inspectAutoPayout,
                })
            });
            const data = await res.json().catch(() => null);
            if (res.ok) {
                setActionMsg(data?.message || `Đã ghi nhận kết quả kiểm tra kho cho #${inspectTarget.refundCode}.`);
                setInspectTarget(null);
                setInspectNote('');
                setInspectAutoPayout(false);
                await fetchRefunds();
            } else {
                setActionMsg(`Không thể ghi nhận kiểm tra kho #${inspectTarget.refundCode}: ${data?.error || data?.message || `HTTP ${res.status}`}`);
            }
            setTimeout(() => setActionMsg(null), 5000);
        } catch {
            setActionMsg(`Lỗi kết nối khi kiểm tra kho #${inspectTarget.refundCode}`);
        } finally {
            setProcessingAction(false);
        }
    };

    // Mở khung chat trao đổi với khách hàng theo Ticket của Refund
    const handleOpenChat = async (item: RefundItem) => {
        setSelectedRefund(item);
        setChatModalOpen(true);
        setChatMessages([]);
        setReplyText('');
        setLoadingChat(true);

        const targetTicketId = item.ticketId;
        if (!targetTicketId) {
            setChatMessages([{
                id: 1,
                senderType: 'CUSTOMER',
                senderName: 'Khách hàng',
                content: item.reason || 'Yêu cầu hoàn tiền đơn hàng #' + item.orderCode,
                createdAt: item.createdAt
            }]);
            setChatCustomerName('Khách hàng');
            setLoadingChat(false);
            return;
        }

        try {
            const res = await fetch(`${API_BASE}/api/staff/tickets/${targetTicketId}`, {
                headers: getAuthHeaders()
            });
            if (res.ok) {
                const ticketData = await res.json();
                const custName = ticketData.ticket?.customerName || ticketData.customerName || 'Khách hàng';
                setChatCustomerName(custName);
                const msgs = Array.isArray(ticketData.messages) ? ticketData.messages : [];
                if (msgs.length === 0 && item.reason) {
                    setChatMessages([{
                        id: 0,
                        senderType: 'CUSTOMER',
                        senderName: custName,
                        contentOriginal: item.reason,
                        content: item.reason,
                        createdAt: item.createdAt
                    }]);
                } else {
                    setChatMessages(msgs);
                }
            } else {
                setChatMessages([{
                    id: 1,
                    senderType: 'CUSTOMER',
                    senderName: 'Khách hàng',
                    contentOriginal: item.reason || 'Khách yêu cầu hoàn tiền',
                    content: item.reason || 'Khách yêu cầu hoàn tiền',
                    createdAt: item.createdAt
                }]);
            }
        } catch (err) {
            console.error('Lỗi tải tin nhắn ticket:', err);
        } finally {
            setLoadingChat(false);
        }
    };

    const handleSendReply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!replyText.trim() || sendingReply || !selectedRefund) return;

        const targetTicketId = selectedRefund.ticketId;
        if (!targetTicketId) {
            alert('Yêu cầu này chưa liên kết với Ticket để trao đổi tin nhắn.');
            return;
        }

        setSendingReply(true);
        try {
            const savedInfo = localStorage.getItem('user_account') || localStorage.getItem('user_info');
            let staffName = 'Chuyên viên CSKH';
            let staffId = 4;
            if (savedInfo) {
                try {
                    const u = JSON.parse(savedInfo);
                    if (u.fullName || u.name) staffName = u.fullName || u.name;
                    if (u.id) staffId = u.id;
                } catch (e) {}
            }

            const res = await fetch(`${API_BASE}/api/staff/tickets/${targetTicketId}/reply`, {
                method: 'POST',
                headers: getAuthHeaders(true),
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
                alert('Không thể gửi phản hồi. Mã lỗi HTTP ' + res.status);
            }
        } catch (err: any) {
            alert('Lỗi kết nối khi gửi tin nhắn: ' + (err?.message || 'Unknown error'));
        } finally {
            setSendingReply(false);
        }
    };

    const filteredRefunds = refunds
        .filter(r => {
            const q = searchTerm.toLowerCase();
            const matchesSearch = !searchTerm || 
                String(r.refundCode || '').toLowerCase().includes(q) ||
                String(r.orderCode || '').toLowerCase().includes(q) ||
                String(r.reason || '').toLowerCase().includes(q) ||
                String(r.ticketCode || '').toLowerCase().includes(q);
            const matchesStatus = statusFilter === 'ALL' || r.status === statusFilter;
            return matchesSearch && matchesStatus;
        })
        .sort((a, b) => (b.id || 0) - (a.id || 0));

    return (
        <div className="p-6 sm:p-8 space-y-6 max-w-[1380px] mx-auto">
            {/* HEADER */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
                <div>
                    <div className="flex items-center gap-2 mb-1">
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold tracking-wide uppercase bg-blue-50 text-blue-700 border border-blue-200">
                            Luồng L09 • Hoàn Tiền Đổi Trả
                        </span>
                        <span className="text-xs text-slate-400 font-medium">Chính sách 7 ngày</span>
                    </div>
                    <h1 className="text-[22px] sm:text-[24px] font-semibold text-[#111827] tracking-tight flex items-center gap-2.5">
                        <RotateCcw className="text-blue-600 shrink-0" size={26} />
                        <span>Quản Lý & Phê Duyệt Hoàn Tiền Đổi Trả</span>
                    </h1>
                    <p className="text-xs sm:text-sm text-slate-500 mt-1">
                        Thẩm định yêu cầu hoàn tiền • Trao đổi trực tiếp với khách • Duyệt lệnh chi trả hoặc hướng dẫn khách hàng
                    </p>
                </div>

                <div className="flex items-center gap-2.5">
                    <button
                        onClick={fetchRefunds}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white border border-[#E5E7EB] hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition active:scale-95 cursor-pointer disabled:opacity-60"
                        title="Làm mới dữ liệu"
                    >
                        <RefreshCw size={15} className={loading ? 'animate-spin text-blue-600' : 'text-slate-400'} />
                        <span>Làm mới</span>
                    </button>
                    <span className="text-xs font-bold font-mono px-3.5 py-2 rounded-xl bg-blue-50 text-blue-800 border border-blue-200">
                        {refunds.length} Yêu Cầu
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
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">TỔNG HOÀN TIỀN</span>
                    <span className="text-xl sm:text-2xl font-semibold text-slate-900 mt-1 block">
                        {formatCurrency(refunds.reduce((acc, r) => acc + (r.amount || 0), 0))}
                    </span>
                    <span className="text-[11px] text-blue-600 font-semibold mt-1 block">Toàn bộ yêu cầu</span>
                </div>

                <div className="p-4.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-blue-200 transition">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">ĐÃ CHI TRẢ (PAID)</span>
                    <span className="text-xl sm:text-2xl font-semibold text-emerald-600 mt-1 block">
                        {refunds.filter(r => r.status === 'PAID').length} ca
                    </span>
                    <span className="text-[11px] text-emerald-600 font-semibold mt-1 block">Hoàn tất giao dịch</span>
                </div>

                <div className="p-4.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-blue-200 transition">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">CHỜ DUYỆT (PENDING)</span>
                    <span className="text-xl sm:text-2xl font-semibold text-amber-600 mt-1 block">
                        {refunds.filter(r => r.status === 'PENDING_APPROVAL' || r.status === 'PENDING_INFO').length} ca
                    </span>
                    <span className="text-[11px] text-amber-600 font-semibold mt-1 block">Cần kiểm tra thẩm định</span>
                </div>

                <div className="p-4.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-blue-200 transition">
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">CẤP QUẢN LÝ / LEAD</span>
                    <span className="text-xl sm:text-2xl font-semibold text-blue-600 mt-1 block">
                        {refunds.filter(r => r.approvalLevel === 'TEAM_LEAD' || r.approvalLevel === 'MANAGER').length} ca
                    </span>
                    <span className="text-[11px] text-blue-600 font-semibold mt-1 block">Quy trình thẩm định cao cấp</span>
                </div>
            </div>

            {/* SEARCH & FILTERS */}
            <div className="flex flex-col sm:flex-row gap-3">
                <div className="relative flex-1">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
                    <input
                        type="text"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        placeholder="Tìm kiếm mã refund, mã đơn hàng (#ORD...), lý do hoàn..."
                        className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E5E7EB] rounded-xl text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 font-medium transition"
                    />
                </div>

                <select
                    value={statusFilter}
                    onChange={(e) => setStatusFilter(e.target.value)}
                    className="px-3.5 py-2.5 bg-white border border-[#E5E7EB] rounded-xl text-xs font-semibold text-slate-700 cursor-pointer focus:outline-none focus:border-blue-500"
                >
                    <option value="ALL">Tất cả trạng thái</option>
                    <option value="PENDING_INFO">Chờ bổ sung thông tin</option>
                    <option value="PENDING_APPROVAL">Chờ phê duyệt</option>
                    <option value="RETURN_APPROVED">RMA: Đã duyệt trả hàng</option>
                    <option value="ITEM_SHIPPED">RMA: Khách đã gửi hàng</option>
                    <option value="ITEM_RECEIVED">RMA: Kho đã kiểm tra đạt</option>
                    <option value="APPROVED">Đã duyệt (chờ chi trả)</option>
                    <option value="PAID">Đã chi trả</option>
                    <option value="REJECTED">Đã từ chối</option>
                    <option value="CANCELLED">Khách đã hủy</option>
                    <option value="FAILED">Lỗi chi trả</option>
                </select>
            </div>

            {/* TABLE LIST */}
            <div className="bg-white rounded-xl border border-[#E5E7EB]  overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="bg-[#FCFCFD] border-b border-[#E5E7EB] text-slate-500 uppercase tracking-wider font-bold text-[11px]">
                                <th className="py-3.5 px-4">Mã Refund</th>
                                <th className="py-3.5 px-4">Mã Đơn Hàng</th>
                                <th className="py-3.5 px-4">Số Tiền</th>
                                <th className="py-3.5 px-4">Cấp Duyệt</th>
                                <th className="py-3.5 px-4">Lý Do Hoàn</th>
                                <th className="py-3.5 px-4">Trạng Thái</th>
                                <th className="py-3.5 px-4">Thời Gian</th>
                                <th className="py-3.5 px-4 text-right">Thao Tác</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-[#F3F4F6]">
                            {filteredRefunds.length === 0 ? (
                                <tr>
                                    <td colSpan={8} className="p-10 text-center text-slate-400">
                                        Không tìm thấy yêu cầu hoàn tiền nào phù hợp
                                    </td>
                                </tr>
                            ) : (
                                filteredRefunds.map((item) => (
                                    <tr key={item.id} className="hover:bg-blue-50/40 transition-colors">
                                        <td className="py-3.5 px-4 font-mono font-bold text-blue-700">
                                            <span>{item.refundCode}</span>
                                            {item.ticketCode && (
                                                <div className="text-[11px] text-slate-400 font-normal">
                                                    #{item.ticketCode}
                                                </div>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4 font-mono font-bold text-slate-700">
                                            <span>{item.orderCode}</span>
                                        </td>
                                        <td className="py-3.5 px-4 font-semibold text-slate-900">{formatCurrency(item.amount)}</td>
                                        <td className="py-3.5 px-4">
                                            <span className={`px-2 py-0.5 rounded-md font-bold text-[10px] ${
                                                item.approvalLevel === 'AUTO' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                item.approvalLevel === 'TEAM_LEAD' ? 'bg-blue-50 text-blue-700 border border-blue-200' :
                                                'bg-amber-50 text-amber-700 border border-amber-200'
                                            }`}>
                                                {item.approvalLevel}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-4 text-slate-700 max-w-xs" title={item.reason}>
                                            <div className="truncate">{item.reason}</div>
                                            {item.returnTrackingCode && (
                                                <div className="text-[11px] text-indigo-700 font-medium mt-0.5">
                                                    RMA ({item.returnCarrier || 'Vận chuyển'}): <span className="font-mono font-bold">{item.returnTrackingCode}</span>
                                                </div>
                                            )}
                                            {item.inspectionStatus && (
                                                <div className={`text-[11px] font-semibold mt-0.5 ${item.inspectionStatus === 'PASSED' ? 'text-emerald-700' : 'text-rose-700'}`}>
                                                    Kho: {item.inspectionStatus === 'PASSED' ? 'Đạt' : 'Không đạt'}{item.inspectionNote ? ` — ${item.inspectionNote}` : ''}
                                                </div>
                                            )}
                                            {item.evidenceUrl && (
                                                <a 
                                                    href={item.evidenceUrl} 
                                                    target="_blank" 
                                                    rel="noopener noreferrer" 
                                                    className="inline-flex items-center gap-1 text-[11px] text-blue-600 hover:underline font-semibold mt-0.5"
                                                >
                                                    <ExternalLink size={11} /> Xem ảnh bằng chứng
                                                </a>
                                            )}
                                        </td>
                                        <td className="py-3.5 px-4">
                                            <span className={`px-2.5 py-0.5 rounded-full font-bold text-[10px] border whitespace-nowrap ${
                                                item.status === 'PAID' || item.status === 'ITEM_RECEIVED' ? 'bg-emerald-50 text-emerald-700 border-emerald-200' :
                                                item.status === 'APPROVED' || item.status === 'ITEM_SHIPPED' ? 'bg-blue-50 text-blue-700 border-blue-200' :
                                                item.status === 'RETURN_APPROVED' ? 'bg-indigo-50 text-indigo-700 border-indigo-200' :
                                                item.status === 'REJECTED' || item.status === 'FAILED' || item.status === 'CANCELLED' ? 'bg-rose-50 text-rose-700 border-rose-200' :
                                                'bg-amber-50 text-amber-700 border-amber-200'
                                            }`}>
                                                {item.status === 'PENDING_INFO' ? 'Chờ bổ sung' :
                                                 item.status === 'PENDING_APPROVAL' ? 'Chờ duyệt' :
                                                 item.status === 'RETURN_APPROVED' ? 'RMA: Chờ gửi hàng' :
                                                 item.status === 'ITEM_SHIPPED' ? 'RMA: Đang hoàn về kho' :
                                                 item.status === 'ITEM_RECEIVED' ? 'RMA: Kho đã nhận đạt' :
                                                 item.status === 'APPROVED' ? 'Đã duyệt chi' :
                                                 item.status === 'PAID' ? 'Đã chi trả' :
                                                 item.status === 'REJECTED' ? 'Đã từ chối' :
                                                 item.status === 'CANCELLED' ? 'Khách đã hủy' :
                                                 item.status === 'FAILED' ? 'Lỗi chi trả' : item.status}
                                            </span>
                                        </td>
                                        <td className="py-3.5 px-4 text-slate-500 font-medium whitespace-nowrap text-[11px]">
                                            {formatDate(item.createdAt)}
                                        </td>
                                        <td className="py-3.5 px-4 text-right">
                                            <div className="flex items-center justify-end gap-2">
                                                {/* NÚT CHAT VỚI KHÁCH HÀNG */}
                                                <button
                                                    onClick={() => handleOpenChat(item)}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100/90 text-blue-700 font-bold text-xs border border-blue-200/80 transition cursor-pointer active:scale-95 "
                                                    title="Trò chuyện, tư vấn hoặc trao đổi giải pháp với khách hàng"
                                                >
                                                    <MessageSquare size={13} />
                                                    <span>Chat với khách</span>
                                                </button>

                                                {/* NÚT RMA / DUYỆT / KIỂM TRA KHO / TỪ CHỐI */}
                                                {item.status === 'PENDING_APPROVAL' || item.status === 'PENDING_INFO' ? (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => setReturnTarget(item)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs border border-indigo-200 transition cursor-pointer"
                                                            title="Yêu cầu khách gửi trả hàng về kho trước khi chi tiền (RMA 4 bước)"
                                                        >
                                                            <Truck size={13} /> Duyệt trả (RMA)
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => setConfirmApprove(item)}
                                                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer"
                                                        >
                                                            Duyệt chi
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => { setRejectTarget(item); setRejectReason(''); }}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 transition cursor-pointer"
                                                        >
                                                            <XCircle size={13} /> Từ chối
                                                        </button>
                                                    </>
                                                ) : item.status === 'RETURN_APPROVED' || item.status === 'ITEM_SHIPPED' ? (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => {
                                                                setInspectTarget(item);
                                                                setInspectPassed(true);
                                                                setInspectNote('');
                                                                setInspectAutoPayout(false);
                                                            }}
                                                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition cursor-pointer"
                                                        >
                                                            <PackageCheck size={13} /> Kho nhận &amp; kiểm tra
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => { setRejectTarget(item); setRejectReason(''); }}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 transition cursor-pointer"
                                                        >
                                                            <XCircle size={13} /> Từ chối
                                                        </button>
                                                    </>
                                                ) : item.status === 'ITEM_RECEIVED' ? (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() => setConfirmApprove(item)}
                                                            className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs transition cursor-pointer"
                                                        >
                                                            Duyệt chi tiền hoàn
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => { setRejectTarget(item); setRejectReason(''); }}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 font-bold text-xs border border-rose-200 transition cursor-pointer"
                                                        >
                                                            <XCircle size={13} /> Từ chối
                                                        </button>
                                                    </>
                                                ) : item.status === 'PAID' ? (
                                                    <span className="text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-1 rounded-lg font-bold text-[11px] inline-flex items-center gap-1">
                                                        <CheckCircle2 size={12} className="text-emerald-600" /> Đã chi trả
                                                    </span>
                                                ) : item.status === 'APPROVED' ? (
                                                    <span className="text-blue-700 bg-blue-50 border border-blue-200 px-2.5 py-1 rounded-lg font-bold text-[11px] inline-flex items-center gap-1">
                                                        <Clock size={12} className="text-blue-600" /> Chờ chi trả
                                                    </span>
                                                ) : (
                                                    <span className="text-rose-700 bg-rose-50 border border-rose-200 px-2.5 py-1 rounded-lg font-bold text-[11px] inline-flex items-center gap-1">
                                                        <XCircle size={12} className="text-rose-600" /> {item.status === 'REJECTED' ? 'Đã từ chối' : item.status === 'CANCELLED' ? 'Khách đã hủy' : item.status}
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

            {/* RMA APPROVE RETURN MODAL */}
            {returnTarget && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setReturnTarget(null)}
                >
                    <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <Truck size={18} className="text-indigo-600" />
                            <span>Duyệt trả hàng (RMA) — {returnTarget.refundCode}</span>
                        </h3>
                        <p className="text-xs text-slate-600">
                            Bước 1/4: Yêu cầu khách gửi trả hàng đơn <strong className="font-mono">{returnTarget.orderCode}</strong> về kho trước khi chi tiền hoàn ({formatCurrency(returnTarget.amount)}).
                        </p>
                        <div className="space-y-3">
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Địa chỉ kho nhận hoàn</label>
                                <input
                                    type="text"
                                    value={returnAddress}
                                    onChange={(e) => setReturnAddress(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-slate-700 mb-1">Hướng dẫn đóng gói gửi khách</label>
                                <textarea
                                    rows={2}
                                    value={returnNote}
                                    onChange={(e) => setReturnNote(e.target.value)}
                                    className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-indigo-500"
                                />
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setReturnTarget(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                Hủy
                            </button>
                            <button type="button" disabled={processingAction} onClick={handleApproveReturn} className="px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer">
                                {processingAction ? 'Đang xử lý...' : 'Xác nhận duyệt trả hàng'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* WAREHOUSE INSPECT MODAL */}
            {inspectTarget && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setInspectTarget(null)}
                >
                    <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
                        <h3 className="text-base font-bold text-slate-900 flex items-center gap-2">
                            <PackageCheck size={18} className="text-emerald-600" />
                            <span>Kho nhận &amp; kiểm tra — {inspectTarget.refundCode}</span>
                        </h3>
                        {inspectTarget.returnTrackingCode && (
                            <p className="text-xs bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 text-slate-700">
                                Mã vận đơn hoàn ({inspectTarget.returnCarrier || 'Vận chuyển'}): <strong className="font-mono text-slate-900">{inspectTarget.returnTrackingCode}</strong>
                            </p>
                        )}
                        <div className="flex gap-2">
                            <button
                                type="button"
                                onClick={() => setInspectPassed(true)}
                                className={`flex-1 py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                                    inspectPassed
                                        ? 'bg-emerald-50 border-emerald-500 text-emerald-800'
                                        : 'bg-white border-slate-200 text-slate-600'
                                }`}
                            >
                                Đạt điều kiện hoàn
                            </button>
                            <button
                                type="button"
                                onClick={() => setInspectPassed(false)}
                                className={`flex-1 py-2 px-3 rounded-lg border text-xs font-bold cursor-pointer ${
                                    !inspectPassed
                                        ? 'bg-rose-50 border-rose-500 text-rose-800'
                                        : 'bg-white border-slate-200 text-slate-600'
                                }`}
                            >
                                Không đạt (Từ chối)
                            </button>
                        </div>
                        <div>
                            <label className="block text-xs font-semibold text-slate-700 mb-1">Biên bản kiểm định kho</label>
                            <textarea
                                rows={3}
                                value={inspectNote}
                                onChange={(e) => setInspectNote(e.target.value)}
                                placeholder={inspectPassed ? 'VD: Đủ phụ kiện, đúng lỗi khai báo...' : 'VD: Thiếu phụ kiện / sản phẩm hư hại do rơi vỡ...'}
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-xs focus:outline-none focus:border-emerald-500"
                            />
                        </div>
                        {inspectPassed && (
                            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={inspectAutoPayout}
                                    onChange={(e) => setInspectAutoPayout(e.target.checked)}
                                    className="rounded border-slate-300"
                                />
                                <span>Duyệt chi tiền hoàn ngay (nếu tài khoản có quyền phê duyệt)</span>
                            </label>
                        )}
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setInspectTarget(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                Hủy
                            </button>
                            <button
                                type="button"
                                disabled={processingAction}
                                onClick={handleWarehouseInspect}
                                className={`px-4 py-2 rounded-lg text-white text-xs font-bold disabled:opacity-50 cursor-pointer ${
                                    inspectPassed ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                                }`}
                            >
                                {processingAction ? 'Đang lưu...' : inspectPassed ? 'Xác nhận ĐẠT' : 'Xác nhận KHÔNG ĐẠT'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* CONFIRM APPROVE MODAL */}
            {confirmApprove && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setConfirmApprove(null)}
                >
                    <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
                        <h3 className="text-base font-bold text-slate-900">Xác nhận phê duyệt hoàn tiền</h3>
                        <p className="text-sm text-slate-600">
                            Bạn xác nhận phê duyệt yêu cầu <strong className="font-mono text-slate-900">{confirmApprove.refundCode}</strong> (đơn <strong className="font-mono">{confirmApprove.orderCode}</strong>) số tiền <strong className="text-blue-700">{formatCurrency(confirmApprove.amount)}</strong>?
                        </p>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setConfirmApprove(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                Hủy
                            </button>
                            <button type="button" disabled={processingAction} onClick={() => handleApprove(confirmApprove.id, confirmApprove.refundCode)} className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer">
                                {processingAction ? 'Đang duyệt...' : 'Xác nhận duyệt'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* REJECT REASON MODAL */}
            {rejectTarget && (
                <div
                    role="dialog"
                    aria-modal="true"
                    className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setRejectTarget(null)}
                >
                    <div className="bg-white border border-slate-200 rounded-xl w-full max-w-md p-6 shadow-xl space-y-4" onClick={(e) => e.stopPropagation()}>
                        <h3 className="text-base font-bold text-slate-900">Từ chối hoàn tiền {rejectTarget.refundCode}</h3>
                        <div>
                            <label htmlFor="refund-reject-reason" className="block text-xs font-semibold text-slate-700 mb-1">Lý do từ chối</label>
                            <textarea
                                id="refund-reject-reason"
                                rows={3}
                                value={rejectReason}
                                onChange={(e) => setRejectReason(e.target.value)}
                                placeholder="Nhập lý do gửi cho khách hàng..."
                                className="w-full px-3 py-2 border border-slate-300 rounded-lg text-sm focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
                            />
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer">
                                Hủy
                            </button>
                            <button type="button" disabled={processingAction} onClick={handleReject} className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold disabled:opacity-50 cursor-pointer">
                                {processingAction ? 'Đang gửi...' : 'Xác nhận từ chối'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* MODAL CHAT VỚI KHÁCH HÀNG */}
            {chatModalOpen && selectedRefund && (
                <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-start justify-center pt-10 sm:pt-16 pb-8 px-4 overflow-y-auto animate-in fade-in">
                    <div className="bg-white border border-[#E5E7EB] rounded-xl max-w-2xl w-full flex flex-col max-h-[85vh] shadow-xl overflow-hidden">
                        {/* MODAL HEADER */}
                        <div className="p-4 sm:p-5 flex items-center justify-between bg-white text-[#111827] border-b border-[#E5E7EB]">
                            <div>
                                <div className="flex items-center gap-2">
                                    <span className="px-2 py-0.5 rounded text-[10.5px] font-semibold bg-[#F3F4F6] text-[#374151] border border-[#E5E7EB]">
                                        L09 • Hoàn tiền
                                    </span>
                                    <h3 className="font-semibold text-[#111827] text-[15px]">
                                        Trao đổi yêu cầu #{selectedRefund.refundCode}
                                    </h3>
                                </div>
                                <p className="text-xs text-[#6B7280] mt-1">
                                    Khách hàng: <strong className="text-[#111827]">{chatCustomerName}</strong> &bull; Đơn hàng: <strong className="text-[#111827]">{selectedRefund.orderCode}</strong> &bull; Số tiền: <strong className="text-[#B45309]">{formatCurrency(selectedRefund.amount)}</strong>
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
                                                        <span className="font-semibold text-blue-700">{msg.senderName || 'Chuyên viên CSKH'}</span>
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
                                                {msg.contentOriginal || msg.contentTranslated || msg.content || msg.message || ''}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>

                        {/* QUICK ACTION BAR */}
                        <div className="px-4 py-2.5 bg-slate-50 border-t border-[#E5E7EB] flex items-center justify-between text-xs">
                            <span className="text-slate-500">
                                Trạng thái: <strong className={selectedRefund.status === 'PAID' ? 'text-emerald-700' : 'text-amber-700'}>{selectedRefund.status}</strong>
                            </span>

                            <div className="flex items-center gap-2">
                                {selectedRefund.ticketId && (
                                    <Link
                                        href={`/staff/tickets/${selectedRefund.ticketId}`}
                                        target="_blank"
                                        className="text-blue-600 hover:text-blue-700 inline-flex items-center gap-1 font-semibold text-[11px]"
                                    >
                                        <span>Xem Ticket #{selectedRefund.ticketCode || selectedRefund.ticketId}</span>
                                        <ExternalLink size={12} />
                                    </Link>
                                )}
                                {['PENDING_APPROVAL', 'PENDING_INFO', 'ITEM_RECEIVED'].includes(selectedRefund.status) && (
                                    <button
                                        onClick={() => handleApprove(selectedRefund.id, selectedRefund.refundCode)}
                                        className="px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg text-[11px] transition cursor-pointer "
                                    >
                                        Duyệt Chi Tiền Hoàn
                                    </button>
                                )}
                            </div>
                        </div>

                        {/* REPLY FORM */}
                        <form onSubmit={handleSendReply} className="p-3.5 bg-white border-t border-slate-100 flex items-center gap-2">
                            <input
                                type="text"
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                placeholder={`Nhắn tin phản hồi hoặc hướng dẫn xử lý cho ${chatCustomerName}...`}
                                className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                            />
                            <button
                                type="submit"
                                disabled={sendingReply || !replyText.trim()}
                                className="px-4 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-sm"
                            >
                                <Send size={13} className={sendingReply ? 'animate-spin' : ''} />
                                <span>{sendingReply ? 'Đang gửi...' : 'Gửi'}</span>
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
}
