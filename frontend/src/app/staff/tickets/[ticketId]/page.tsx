'use client';
import { API_BASE } from '@/utils/api';

import { useState, useEffect } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import { 
    ArrowLeft, 
    Send, 
    Bot, 
    User, 
    Languages, 
    ShieldAlert, 
    Flame, 
    Lock, 
    Unlock, 
    RotateCcw,
    CheckCircle2,
    Clock,
    Sparkles,
    AlertTriangle,
    X,
    Zap,
    Building2,
    History,
    UserPlus,
    RefreshCw,
    FileText,
    ClipboardCopy
} from 'lucide-react';

export default function ProcessTicketDetailPage() {
    const params = useParams();
    const ticketId = params.ticketId as string;

    const [data, setData] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [replyText, setReplyText] = useState('');
    const [sendingReply, setSendingReply] = useState(false);
    const [showTranslated, setShowTranslated] = useState(true);
    const [togglingAi, setTogglingAi] = useState(false);
    const [closingTicket, setClosingTicket] = useState(false);

    // Luồng L13: Modal phản hồi & giải quyết ticket qua AI
    const [showL13Modal, setShowL13Modal] = useState(false);
    const [l13CaseType, setL13CaseType] = useState('GENERAL');
    const [l13Status, setL13Status] = useState('RESOLVED');
    const [l13Note, setL13Note] = useState('');
    const [l13Compensation, setL13Compensation] = useState('');
    const [l13Submitting, setL13Submitting] = useState(false);
    const [l13Notice, setL13Notice] = useState<string | null>(null);

    // Luồng L14: Tự động phân chia phòng ban & điều phối nhân sự
    const [routingL14, setRoutingL14] = useState(false);

    // P1: L19 AI Assist, Phân công thủ công & Audit Log Timeline
    const [aiNote, setAiNote] = useState<any>(null);
    const [loadingAiNote, setLoadingAiNote] = useState(false);
    const [generatingAiNote, setGeneratingAiNote] = useState(false);
    const [aiNoteNotice, setAiNoteNotice] = useState<string | null>(null);

    const [staffList, setStaffList] = useState<any[]>([]);
    const [selectedStaffId, setSelectedStaffId] = useState('');
    const [assigning, setAssigning] = useState(false);
    const [assignNotice, setAssignNotice] = useState<string | null>(null);

    const [auditLogs, setAuditLogs] = useState<any[]>([]);
    const [loadingLogs, setLoadingLogs] = useState(false);

    const getAuthHeaders = (withJson = false): Record<string, string> => {
        const headers: Record<string, string> = {};
        if (withJson) headers['Content-Type'] = 'application/json';
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
            if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    };

    useEffect(() => {
        if (!ticketId) return;
        fetchDetail();
        fetchAiNote();
        fetchAuditLogs();
        fetchStaffList();
    }, [ticketId]);

    const fetchAiNote = async () => {
        setLoadingAiNote(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/tickets/${ticketId}/ai-notes`, { headers: getAuthHeaders() });
            if (res.ok) setAiNote(await res.json());
        } catch (err) {
            console.error('Lỗi tải L19 AI note:', err);
        } finally {
            setLoadingAiNote(false);
        }
    };

    const handleGenerateAiNote = async () => {
        setGeneratingAiNote(true);
        setAiNoteNotice(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/tickets/${ticketId}/ai-notes/generate`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ reason: 'MANUAL_ASSIST', forceRefresh: true }),
            });
            const json = await res.json().catch(() => null);
            if (res.ok) {
                setAiNoteNotice('Đã kích hoạt tóm tắt AI (L19). Đang cập nhật kết quả...');
                setTimeout(() => fetchAiNote(), 2000);
            } else {
                setAiNoteNotice(json?.error || `Không thể tạo tóm tắt AI (HTTP ${res.status})`);
            }
        } catch {
            setAiNoteNotice('Không thể kết nối máy chủ khi gọi tóm tắt AI.');
        } finally {
            setGeneratingAiNote(false);
        }
    };

    const fetchAuditLogs = async () => {
        setLoadingLogs(true);
        try {
            const res = await fetch(`${API_BASE}/api/tickets/${ticketId}/logs`, { headers: getAuthHeaders() });
            if (res.ok) {
                const json = await res.json();
                setAuditLogs(Array.isArray(json) ? json : []);
            }
        } catch (err) {
            console.error('Lỗi tải audit logs:', err);
        } finally {
            setLoadingLogs(false);
        }
    };

    const fetchStaffList = async () => {
        try {
            const res = await fetch(`${API_BASE}/api/staff/list`, { headers: getAuthHeaders() });
            if (res.ok) {
                const json = await res.json();
                setStaffList(Array.isArray(json) ? json : []);
            }
        } catch {
            // optional helper
        }
    };

    const handleManualAssign = async () => {
        if (!selectedStaffId) return;
        setAssigning(true);
        setAssignNotice(null);
        try {
            const res = await fetch(`${API_BASE}/api/agent/tickets/${ticketId}/assign`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ staffId: Number(selectedStaffId) }),
            });
            const json = await res.json().catch(() => null);
            if (res.ok) {
                setAssignNotice(json?.message || 'Đã chuyển giao ticket thành công.');
                setSelectedStaffId('');
                await Promise.all([fetchDetail(), fetchAuditLogs()]);
            } else {
                setAssignNotice(json?.error || `Không thể phân công (HTTP ${res.status})`);
            }
        } catch {
            setAssignNotice('Lỗi kết nối khi phân công ticket.');
        } finally {
            setAssigning(false);
        }
    };

    const fetchDetail = async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/tickets/${ticketId}`, {
                headers: getAuthHeaders()
            });
            if (res.ok) {
                const json = await res.json();
                setData(json);
            } else {
                const err = await res.json().catch(() => null);
                setErrorMsg(err?.error || err?.message || `Không tải được ticket #${ticketId} (HTTP ${res.status})`);
            }
        } catch (err) {
            console.error('Lỗi khi tải chi tiết ticket:', err);
            setErrorMsg('Không thể kết nối máy chủ Backend.');
        } finally {
            setLoading(false);
        }
    };

    const handleToggleAi = async () => {
        if (!ticketId) return;
        setTogglingAi(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/tickets/${ticketId}/toggle-ai`, {
                method: 'PATCH',
                headers: getAuthHeaders()
            });
            if (res.ok) {
                const updatedTicket = await res.json();
                setData((prev: any) => ({
                    ...prev,
                    ticket: updatedTicket
                }));
            }
        } catch (err) {
            console.error('Lỗi khi toggle AI:', err);
        } finally {
            setTogglingAi(false);
        }
    };

    const handleSendReply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!replyText.trim() || sendingReply) return;

        setSendingReply(true);
        try {
            const savedInfo = localStorage.getItem('user_account') || localStorage.getItem('user_info');
            let staffName = 'Chuyên viên CSKH';
            let staffId: number | null = null;
            if (savedInfo) {
                try {
                    const u = JSON.parse(savedInfo);
                    if (u.fullName || u.name) staffName = u.fullName || u.name;
                    if (u.staffId) staffId = u.staffId;
                } catch (e) {}
            }

            const res = await fetch(`${API_BASE}/api/staff/tickets/${ticketId}/reply`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    message: replyText.trim(),
                    staffId: staffId,
                    staffName: staffName
                })
            });

            if (res.ok) {
                const newMsg = await res.json();
                setData((prev: any) => ({
                    ...prev,
                    messages: [...(prev?.messages || []), newMsg]
                }));
                setReplyText('');
            } else {
                alert('Không thể gửi tin nhắn.');
            }
        } catch (err) {
            console.error('Lỗi gửi reply:', err);
            alert('Lỗi kết nối khi gửi phản hồi.');
        } finally {
            setSendingReply(false);
        }
    };

    const handleAutoRouteL14 = async () => {
        if (!ticketId) return;
        setRoutingL14(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/tickets/${ticketId}/auto-route`, {
                method: 'POST',
                headers: getAuthHeaders(true)
            });
            const result = await res.json().catch(() => null);
            if (res.ok && result?.success) {
                alert(`${result?.message || 'Đã kích hoạt luồng L14 phân chia phòng ban và gán nhân viên qua n8n thành công!'}`);
                // Chờ n8n cập nhật MySQL rồi tải lại chi tiết
                setTimeout(async () => {
                    await fetchDetail();
                }, 1200);
            } else {
                alert(`Phân ban thất bại: ${result?.message || 'Lỗi không xác định'}`);
            }
        } catch (err: any) {
            alert(`Lỗi kết nối phân ban L14: ${err?.message || 'Không thể gọi API'}`);
        } finally {
            setRoutingL14(false);
        }
    };

    const handleCloseTicket = async () => {
        if (!ticketId || closingTicket) return;
        if (typeof window !== 'undefined' && !window.confirm(`Xác nhận đóng hoàn tất Ticket #${data?.ticket?.ticketCode || ticketId}?`)) {
            return;
        }
        setClosingTicket(true);
        setErrorMsg(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/tickets/${ticketId}/close`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({}),
            });
            const resData = await res.json().catch(() => null);
            if (res.ok) {
                await fetchDetail();
            } else {
                setErrorMsg(resData?.message || resData?.error || 'Không thể đóng ticket lúc này.');
            }
        } catch {
            setErrorMsg('Không thể kết nối máy chủ để đóng ticket.');
        } finally {
            setClosingTicket(false);
        }
    };

    const handleL13Submit = async (e: React.FormEvent) => {
        e.preventDefault();
        setL13Submitting(true);
        setL13Notice(null);

        try {
            const savedInfo = localStorage.getItem('user_account') || localStorage.getItem('user_info');
            let staffName = 'Chuyên viên CSKH';
            let staffId: number | null = null;
            if (savedInfo) {
                try {
                    const u = JSON.parse(savedInfo);
                    if (u.fullName || u.name) staffName = u.fullName || u.name;
                    if (u.staffId) staffId = u.staffId;
                } catch (e) {}
            }

            const payload = {
                ticket_id: Number(ticketId),
                case_type: l13CaseType,
                status: l13Status,
                resolution_status: l13Status,
                response_note: l13Note || 'Đã kiểm tra và xử lý xong yêu cầu của quý khách.',
                internal_note: l13Note || 'Đã kiểm tra và xử lý xong yêu cầu của quý khách.',
                compensation: l13Compensation || '',
                compensation_note: l13Compensation || '',
                staff_id: staffId,
                staff_name: staffName,
                channel: ticket.channel || 'WEB'
            };

            const res = await fetch(`${API_BASE}/api/staff/response`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify(payload)
            });

            const resData = await res.json().catch(() => null);

            if (res.ok) {
                setL13Notice(`${resData?.message || 'Đã kích hoạt Luồng 13 (AI Soạn thư & Đóng Ticket) thành công!'}`);
                setTimeout(() => {
                    setShowL13Modal(false);
                    setL13Notice(null);
                    fetchDetail();
                }, 2000);
            } else {
                setL13Notice(`Thất bại: ${resData?.message || 'Không thể kích hoạt Luồng 13'}`);
            }
        } catch (err: any) {
            console.error('Lỗi Luồng 13:', err);
            setL13Notice(`Lỗi kết nối máy chủ: ${err?.message || 'Không thể gửi yêu cầu'}`);
        } finally {
            setL13Submitting(false);
        }
    };

    if (loading) {
        return (
            <ProtectedRoute>
                <div className="p-16 text-center text-slate-500">
                    <RotateCcw className="animate-spin inline-block mb-3 text-blue-600" size={28} />
                    <p className="text-xs font-semibold">Đang tải chi tiết Ticket #{ticketId}...</p>
                </div>
            </ProtectedRoute>
        );
    }

    if (errorMsg || !data?.ticket) {
        return (
            <ProtectedRoute>
                <div className="p-8 max-w-2xl mx-auto text-center space-y-4">
                    <AlertTriangle className="mx-auto text-rose-500" size={32} />
                    <p className="font-bold text-slate-800 text-sm">{errorMsg || `Không tìm thấy ticket #${ticketId}`}</p>
                    <Link href="/staff/tickets" className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold ">
                        <ArrowLeft size={14} /> Quay lại danh sách Ticket
                    </Link>
                </div>
            </ProtectedRoute>
        );
    }

    const ticket = data?.ticket || {};
    const messages = data?.messages || [];

    const getSentimentBadge = (sentiment?: string) => {
        switch (sentiment) {
            case 'VERY_NEGATIVE':
                return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-rose-50 text-rose-700 border border-rose-200">😡 Rất tiêu cực</span>;
            case 'NEGATIVE':
                return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-700 border border-amber-200">🙁 Tiêu cực</span>;
            case 'POSITIVE':
                return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">😊 Tích cực</span>;
            default:
                return <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">😐 Trung tính</span>;
        }
    };

    return (
        <ProtectedRoute>
            <div className="p-6 md:p-8 space-y-6 max-w-[1380px] mx-auto">
                {/* TOP BAR */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#E5E7EB]">
                    <div className="flex items-center gap-3">
                        <Link
                            href="/staff/tickets"
                            className="p-2.5 bg-white hover:bg-slate-50 border border-[#E5E7EB] rounded-xl text-slate-600 hover:text-blue-700 transition "
                        >
                            <ArrowLeft size={18} />
                        </Link>
                        <div>
                            <div className="flex items-center gap-2">
                                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold uppercase tracking-wide bg-blue-50 text-blue-700 border border-blue-200">
                                    L02 • L03 • L06 • L13 • L14
                                </span>
                                <h1 className="text-[20px] sm:text-[22px] font-semibold text-[#111827] tracking-tight">
                                    Ticket #{ticket.ticketCode || ticketId}
                                </h1>
                            </div>
                            <p className="text-xs text-slate-500 mt-1">
                                Kênh: <strong className="text-slate-800">{ticket.channel}</strong> | Khách: <strong className="text-slate-800">{ticket.customerName || 'Vãng lai'}</strong> | Phụ trách: <strong className="text-blue-700">{ticket.assignee || 'Chưa phân công'}</strong> | Phòng ban: <strong className="text-blue-700">{ticket.departmentName || ticket.departmentCode || 'Chưa phân'}</strong> | SLA: <strong className={ticket.slaBreached ? 'text-rose-600' : 'text-emerald-600'}>{ticket.slaBreached ? 'Vi phạm SLA' : 'Đang theo dõi'}</strong>
                            </p>
                        </div>
                    </div>

                    {/* AI LOCK BUTTON & TRANSLATE TOGGLE & ACTIONS */}
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            onClick={handleAutoRouteL14}
                            disabled={routingL14}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-blue-50 border border-blue-200 text-blue-700 hover:bg-blue-100 transition cursor-pointer disabled:opacity-50 "
                            title="Tự động phân tích nội dung để định tuyến phòng ban & gán nhân viên (L14)"
                        >
                            <Building2 size={14} className={routingL14 ? 'animate-spin text-blue-600' : ''} />
                            <span>{routingL14 ? 'Đang phân ban...' : 'Phân Ban (L14)'}</span>
                        </button>

                        <button
                            onClick={() => setShowTranslated(!showTranslated)}
                            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                showTranslated 
                                    ? 'bg-blue-600 border-blue-600 text-white' 
                                    : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                            }`}
                        >
                            <Languages size={14} />
                            <span>{showTranslated ? 'Bản dịch (L03)' : 'Bản gốc'}</span>
                        </button>

                        <button
                            onClick={handleToggleAi}
                            disabled={togglingAi}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold border transition cursor-pointer ${
                                ticket.aiLocked
                                    ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                                    : 'bg-emerald-50 border-emerald-200 text-emerald-700 hover:bg-emerald-100'
                            }`}
                        >
                            {ticket.aiLocked ? (
                                <>
                                    <Lock size={14} />
                                    <span>AI Đã Khóa (Trả lời tay)</span>
                                </>
                            ) : (
                                <>
                                    <Unlock size={14} />
                                    <span>AI Đang Mở (Tự động L05)</span>
                                </>
                            )}
                        </button>

                        <button
                            onClick={() => {
                                setL13CaseType(ticket.category || ticket.intent || 'GENERAL');
                                setShowL13Modal(true);
                            }}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 hover:bg-blue-700 text-white transition active:scale-95 cursor-pointer"
                            title="Soạn giải pháp thô, AI Gemini trau chuốt thành lời phản hồi ân cần và gửi đa kênh"
                        >
                            <Zap size={14} />
                            <span>Phản hồi & Đổi trạng thái</span>
                        </button>

                        {ticket.status === 'CLOSED' ? (
                            <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                <CheckCircle2 size={14} />
                                <span>Đã đóng (CLOSED)</span>
                            </span>
                        ) : (
                            <button
                                onClick={handleCloseTicket}
                                disabled={closingTicket}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold bg-slate-900 hover:bg-slate-800 disabled:opacity-50 text-white transition active:scale-95 cursor-pointer"
                                title="Đóng hoàn tất ticket và toàn bộ khiếu nại liên kết"
                            >
                                <CheckCircle2 size={14} />
                                <span>{closingTicket ? 'Đang đóng...' : 'Đóng Ticket'}</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* METRICS STRIP: Sentiment, Risk Score, Intent, SLA */}
                <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
                    <div className="p-4 bg-white border border-[#E5E7EB] rounded-xl ">
                        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                            Cảm xúc khách (Sentiment)
                        </div>
                        {getSentimentBadge(ticket.sentiment)}
                    </div>

                    <div className="p-4 bg-white border border-[#E5E7EB] rounded-xl ">
                        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                            Điểm rủi ro (L06 Leo thang)
                        </div>
                        <div className="flex items-center gap-2">
                            <span className={`text-xl font-semibold ${
                                (ticket.riskScore || 0) >= 70 ? 'text-rose-600' : (ticket.riskScore || 0) >= 40 ? 'text-amber-600' : 'text-emerald-600'
                            }`}>
                                {ticket.riskScore ?? 0}/100
                            </span>
                            {(ticket.riskScore || 0) >= 70 && (
                                <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-50 text-rose-700 border border-rose-200">
                                    <Flame size={10} /> Nguy cơ cao
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="p-4 bg-white border border-[#E5E7EB] rounded-xl ">
                        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                            Ý định trích xuất (L02)
                        </div>
                        <span className="font-mono text-xs font-bold text-blue-700">
                            {ticket.intent || 'CHỜ PHÂN LOẠI'}
                        </span>
                    </div>

                    <div className="p-4 bg-white border border-[#E5E7EB] rounded-xl ">
                        <div className="text-[11px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                            Cờ kiểm duyệt (L05/L03)
                        </div>
                        {ticket.needHumanReview ? (
                            <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-700">
                                <ShieldAlert size={13} className="text-amber-600" /> Cần nhân viên duyệt
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1 text-xs text-emerald-700 font-semibold">
                                <CheckCircle2 size={13} className="text-emerald-600" /> Tự động đạt chuẩn
                            </span>
                        )}
                    </div>
                </div>

                {/* CONVERSATION HISTORY */}
                <div className="bg-white border border-[#E5E7EB] rounded-xl flex flex-col h-[540px]  overflow-hidden">
                    {/* Message scroll area */}
                    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4 bg-slate-50/50">
                        {messages.length === 0 ? (
                            <div className="h-full flex items-center justify-center text-slate-400 text-xs font-medium">
                                Chưa có tin nhắn nào trong hội thoại này
                            </div>
                        ) : (
                            messages.map((m: any) => {
                                const isCustomer = m.senderType === 'CUSTOMER';
                                const isAi = m.senderType === 'AI';
                                const isStaff = m.senderType === 'STAFF';

                                return (
                                    <div
                                        key={m.id}
                                        className={`flex flex-col ${
                                            isCustomer ? 'items-start' : 'items-end'
                                        }`}
                                    >
                                        <div className="flex items-center gap-1.5 mb-1 px-1 text-[11px] text-slate-400 font-medium">
                                            {isCustomer && <><User size={12} className="text-blue-600" /> <span className="font-semibold text-slate-700">Khách hàng</span></>}
                                            {isAi && <><Bot size={12} className="text-amber-600" /> <span className="text-amber-700 font-bold">AI Assistant</span></>}
                                            {isStaff && <><Sparkles size={12} className="text-blue-600" /> <span className="text-blue-700 font-bold">Chuyên viên CSKH</span></>}
                                            <span>•</span>
                                            <span className="text-[10px] text-slate-400">
                                                {m.createdAt ? new Date(m.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : ''}
                                            </span>
                                        </div>

                                        <div
                                            className={`max-w-xl p-3.5 rounded-xl text-xs leading-relaxed  ${
                                                isCustomer
                                                    ? 'bg-white border border-slate-200 text-slate-800 rounded-tl-xs'
                                                    : isAi
                                                    ? 'bg-blue-50 border border-blue-100 text-blue-900 rounded-tr-xs font-medium'
                                                    : 'bg-blue-600 text-white rounded-tr-xs font-medium'
                                            }`}
                                        >
                                            {/* Original vs Translated */}
                                            {showTranslated && m.contentTranslated && m.contentTranslated !== m.contentOriginal ? (
                                                <div className="space-y-1.5">
                                                    <div>{m.contentTranslated}</div>
                                                    <div className="pt-1.5 border-t border-slate-200/60 text-[11px] text-slate-500 italic">
                                                        <span className="font-semibold text-slate-600">Bản gốc ({m.language || 'auto'}):</span> {m.contentOriginal}
                                                    </div>
                                                </div>
                                            ) : (
                                                <div>{m.contentOriginal || m.content || m.message}</div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })
                        )}
                    </div>

                    {/* MANUAL REPLY BOX */}
                    <div className="p-3.5 bg-white border-t border-[#E5E7EB]">
                        {ticket.aiLocked && (
                            <div className="mb-2 text-[11px] font-semibold text-rose-600 flex items-center gap-1.5">
                                <Lock size={12} /> Chế độ thủ công: AI đã bị khóa cho ticket này. Mọi tin nhắn sẽ do bạn gửi trực tiếp.
                            </div>
                        )}
                        <form onSubmit={handleSendReply} className="flex gap-2">
                            <input
                                type="text"
                                placeholder={ticket.aiLocked ? "Nhập câu trả lời tay gửi khách hàng..." : "Nhập câu trả lời thủ công (sẽ ghi nhận dưới danh nghĩa Chuyên viên)..."}
                                value={replyText}
                                onChange={(e) => setReplyText(e.target.value)}
                                className="flex-1 px-4 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 placeholder:text-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                            />
                            <button
                                type="submit"
                                disabled={!replyText.trim() || sendingReply}
                                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl font-bold text-xs flex items-center gap-2 transition-all cursor-pointer"
                            >
                                <Send size={14} />
                                <span>Gửi</span>
                            </button>
                        </form>
                    </div>
                </div>

                {/* P1: L19 AI ASSIST + MANUAL ASSIGN + AUDIT LOG TIMELINE */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
                    {/* L19 AI Assist (7 cols) */}
                    <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-[#F0F1F3]">
                            <div>
                                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                    <Sparkles className="w-4 h-4 text-blue-700" />
                                    <span>Trợ lý tóm tắt & gợi ý phản hồi (L19)</span>
                                </h2>
                                <p className="text-xs text-slate-500 mt-0.5">
                                    Tự động tóm tắt hội thoại, bước tiếp theo và bản nháp trả lời nhanh.
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={handleGenerateAiNote}
                                disabled={generatingAiNote}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
                            >
                                <RefreshCw className={`w-3.5 h-3.5 ${generatingAiNote ? 'animate-spin' : ''}`} />
                                <span>{generatingAiNote ? 'Đang tạo...' : 'Tạo tóm tắt AI'}</span>
                            </button>
                        </div>

                        {aiNoteNotice && (
                            <p className="text-xs font-medium text-blue-800 bg-blue-50 border border-blue-200 rounded-lg px-3 py-2">
                                {aiNoteNotice}
                            </p>
                        )}

                        {loadingAiNote ? (
                            <div className="h-24 rounded-xl bg-slate-100 animate-pulse" />
                        ) : aiNote?.exists ? (
                            <div className="space-y-3 text-xs">
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-1">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-bold text-slate-800 flex items-center gap-1.5">
                                            <FileText className="w-3.5 h-3.5 text-blue-700" /> Tóm tắt hội thoại
                                        </span>
                                        {aiNote.sentimentTrend && (
                                            <span className="px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 font-semibold text-[11px]">
                                                {aiNote.sentimentTrend}
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-slate-700 whitespace-pre-line leading-relaxed">{aiNote.summary}</p>
                                </div>

                                {Array.isArray(aiNote.nextActions) && aiNote.nextActions.length > 0 && (
                                    <div>
                                        <h3 className="font-bold text-slate-800 mb-1.5">Hành động tiếp theo đề xuất</h3>
                                        <ul className="space-y-1 list-disc list-inside text-slate-700">
                                            {aiNote.nextActions.map((act: any, idx: number) => (
                                                <li key={idx}>
                                                    {typeof act === 'string' ? act : (act?.action || act?.title || act?.description || JSON.stringify(act))}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                {Array.isArray(aiNote.risks) && aiNote.risks.length > 0 && (
                                    <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 space-y-1">
                                        <h3 className="font-bold text-rose-800 flex items-center gap-1.5">
                                            <AlertTriangle className="w-3.5 h-3.5" /> Rủi ro cần lưu ý
                                        </h3>
                                        <ul className="list-disc list-inside text-rose-700 space-y-0.5">
                                            {aiNote.risks.map((rk: any, idx: number) => (
                                                <li key={idx}>{typeof rk === 'string' ? rk : (rk?.detail || rk?.risk || JSON.stringify(rk))}</li>
                                            ))}
                                        </ul>
                                    </div>
                                )}

                                {Array.isArray(aiNote.drafts) && aiNote.drafts.length > 0 && (
                                    <div className="space-y-2">
                                        <h3 className="font-bold text-slate-800">Bản nháp trả lời gợi ý</h3>
                                        {aiNote.drafts.map((draft: any, idx: number) => {
                                            const text = typeof draft === 'string'
                                                ? draft
                                                : (draft?.body || draft?.content || draft?.reply || draft?.text || draft?.message || '');
                                            const label = typeof draft === 'object' && draft?.tone ? draft.tone : `Bản nháp ${idx + 1}`;
                                            if (!text) return null;
                                            return (
                                                <div key={idx} className="p-3 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="font-bold text-blue-800">{label}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setReplyText(text)}
                                                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-blue-200 text-blue-700 font-semibold hover:bg-blue-100 cursor-pointer"
                                                        >
                                                            <ClipboardCopy className="w-3 h-3" />
                                                            <span>Chèn vào ô trả lời</span>
                                                        </button>
                                                    </div>
                                                    <p className="text-slate-700 whitespace-pre-line leading-relaxed">{text}</p>
                                                </div>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        ) : (
                            <p className="text-xs text-slate-500 py-4 text-center">
                                Chưa có bản tóm tắt AI cho ticket này. Nhấn &ldquo;Tạo tóm tắt AI&rdquo; để kích hoạt L19.
                            </p>
                        )}
                    </section>

                    {/* Manual Assign + Audit Timeline (5 cols) */}
                    <div className="lg:col-span-5 space-y-5">
                        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
                            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <UserPlus className="w-4 h-4 text-blue-700" />
                                <span>Chuyển giao / Phân công thủ công</span>
                            </h2>
                            <div className="flex gap-2">
                                <label htmlFor="manual-assign-staff" className="sr-only">Chọn nhân viên phụ trách</label>
                                <select
                                    id="manual-assign-staff"
                                    value={selectedStaffId}
                                    onChange={(e) => setSelectedStaffId(e.target.value)}
                                    className="flex-1 px-3 py-2 bg-white border border-slate-300 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-600 cursor-pointer"
                                >
                                    <option value="">-- Chọn nhân viên --</option>
                                    {staffList.map((st: any) => (
                                        <option key={st.id} value={st.id}>
                                            {st.fullName || st.name} ({st.departmentCode || st.role || 'STAFF'})
                                        </option>
                                    ))}
                                </select>
                                <button
                                    type="button"
                                    disabled={!selectedStaffId || assigning}
                                    onClick={handleManualAssign}
                                    className="px-3.5 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                    {assigning ? 'Đang gán...' : 'Giao việc'}
                                </button>
                            </div>
                            {assignNotice && (
                                <p className="text-xs font-medium text-slate-700 bg-slate-50 border border-slate-200 rounded-lg px-3 py-2">
                                    {assignNotice}
                                </p>
                            )}
                        </section>

                        <section className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
                            <div className="flex items-center justify-between">
                                <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                    <History className="w-4 h-4 text-blue-700" />
                                    <span>Nhật ký xử lý (Audit Log)</span>
                                </h2>
                                <button
                                    type="button"
                                    onClick={fetchAuditLogs}
                                    className="text-xs font-semibold text-blue-700 hover:underline cursor-pointer"
                                >
                                    Tải lại
                                </button>
                            </div>
                            {loadingLogs ? (
                                <div className="h-20 rounded-lg bg-slate-100 animate-pulse" />
                            ) : auditLogs.length === 0 ? (
                                <p className="text-xs text-slate-500 py-3 text-center">Chưa có bản ghi nhật ký nào.</p>
                            ) : (
                                <ol className="space-y-2.5 max-h-64 overflow-y-auto pr-1 text-xs">
                                    {auditLogs.map((log: any) => (
                                        <li key={log.id} className="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-0.5">
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-bold text-slate-900">{log.action}</span>
                                                <span className="text-[11px] text-slate-500 font-mono">{log.workflow || 'SYSTEM'}</span>
                                            </div>
                                            <p className="text-[11px] text-slate-600">
                                                Bởi {log.actor || 'Hệ thống'} • {log.timestamp ? new Date(log.timestamp).toLocaleString('vi-VN') : ''}
                                            </p>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </section>
                    </div>
                </div>

                {/* MODAL PHẢN HỒI NGHIỆP VỤ L13 */}
                {showL13Modal && (
                    <div className="fixed inset-0 z-50 bg-slate-900/40 backdrop-blur-xs flex items-start justify-center pt-10 sm:pt-16 pb-8 px-4 overflow-y-auto animate-in fade-in">
                        <div className="bg-white border border-slate-200 rounded-xl w-full max-w-lg overflow-hidden shadow-xl space-y-4 p-6">
                            <div className="flex items-center justify-between pb-3 border-b border-[#F0F1F3]">
                                <div className="flex items-center gap-2.5">
                                    <div className="p-2 rounded-xl bg-blue-50 text-blue-700 border border-blue-200">
                                        <Zap size={18} />
                                    </div>
                                    <div>
                                        <h3 className="text-base font-semibold text-slate-900">
                                            Phản Hồi Nghiệp Vụ & Đóng Ticket (L13)
                                        </h3>
                                        <p className="text-xs text-slate-500">
                                            AI Gemini sẽ trau chuốt giải pháp thô thành câu trả lời ân cần gửi khách hàng
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setShowL13Modal(false)}
                                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition"
                                >
                                    <X size={18} />
                                </button>
                            </div>

                            {l13Notice && (
                                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold flex items-center gap-2">
                                    <Zap size={15} className="shrink-0 text-blue-600" />
                                    <span>{l13Notice}</span>
                                </div>
                            )}

                            <form onSubmit={handleL13Submit} className="space-y-4">
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">
                                            Loại vụ việc (Case Type)
                                        </label>
                                        <select
                                            value={l13CaseType}
                                            onChange={(e) => setL13CaseType(e.target.value)}
                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                                        >
                                            <option value="GENERAL">Hỗ trợ chung</option>
                                            <option value="COMPLAINT">Khiếu nại dịch vụ (L08)</option>
                                            <option value="REFUND">Hoàn tiền đổi trả (L09)</option>
                                            <option value="WARRANTY">Bảo hành kỹ thuật (L10)</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 mb-1">
                                            Trạng thái đóng Ticket
                                        </label>
                                        <select
                                            value={l13Status}
                                            onChange={(e) => setL13Status(e.target.value)}
                                            className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                                        >
                                            <option value="RESOLVED">Đã giải quyết (RESOLVED)</option>
                                            <option value="CLOSED">Đóng Ticket hoàn tất (CLOSED)</option>
                                            <option value="IN_PROGRESS">Cần bổ sung thêm (IN_PROGRESS)</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                        Ghi chú / Giải pháp xử lý từ nhân viên:
                                    </label>
                                    <textarea
                                        rows={3}
                                        value={l13Note}
                                        onChange={(e) => setL13Note(e.target.value)}
                                        placeholder="Ví dụ: Đã kiểm tra serial máy hợp lệ, đã thay pin mới và tặng phiếu bảo dưỡng..."
                                        className="w-full p-3 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>

                                <div>
                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                        Bồi thường / Đền bù bổ sung (nếu có):
                                    </label>
                                    <input
                                        type="text"
                                        value={l13Compensation}
                                        onChange={(e) => setL13Compensation(e.target.value)}
                                        placeholder="Ví dụ: Tặng voucher giảm giá 50.000đ mã VC50K..."
                                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:outline-none focus:border-blue-500 focus:bg-white focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>

                                <div className="flex justify-end gap-2.5 pt-2">
                                    <button
                                        type="button"
                                        onClick={() => setShowL13Modal(false)}
                                        className="px-4 py-2 bg-white border border-slate-200 text-slate-600 rounded-xl text-xs font-semibold hover:bg-slate-50 transition"
                                    >
                                        Hủy
                                    </button>
                                    <button
                                        type="submit"
                                        disabled={l13Submitting}
                                        className="px-5 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 "
                                    >
                                        <Zap size={14} className={l13Submitting ? 'animate-spin' : ''} />
                                        <span>{l13Submitting ? 'Đang kích hoạt...' : 'Kích hoạt Luồng 13 & Gửi'}</span>
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
