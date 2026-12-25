'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import {
    Check,
    ChevronRight,
    Copy,
    LogIn,
    Plus,
    RefreshCw,
    AlertCircle,
    FileText,
    Star,
    X,
} from 'lucide-react';

interface TicketItem {
    id: number;
    ticketCode: string;
    subject: string;
    customerName?: string;
    customerEmail?: string;
    status: string;
    priority: string;
    channel: string;
    intent?: string | null;
    assignee?: string | null;
    assigneeName?: string | null;
    departmentCode?: string | null;
    departmentName?: string | null;
    previewMessage?: string | null;
    slaBreached?: boolean;
    createdAt: string;
    updatedAt?: string;
    dueAt?: string | null;
}

interface TicketMessage {
    id: number;
    sender: string;
    content: string;
    createdAt: string;
}

type StatusFilterKey = 'ALL' | 'IN_PROGRESS' | 'PENDING_CUSTOMER' | 'PENDING_APPROVAL' | 'RESOLVED';

function formatVnParts(isoStr?: string | null) {
    if (!isoStr) return null;
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return null;
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    }).formatToParts(d);
    const day = parts.find((p) => p.type === 'day')?.value || '';
    const month = parts.find((p) => p.type === 'month')?.value || '';
    const hour = parts.find((p) => p.type === 'hour')?.value || '';
    const minute = parts.find((p) => p.type === 'minute')?.value || '';
    return { day, month, hour, minute };
}

function formatDateDotTime(isoStr?: string | null): string {
    const p = formatVnParts(isoStr);
    if (!p) return '';
    return `${p.day}/${p.month} · ${p.hour}:${p.minute}`;
}

function formatDateSpaceTime(isoStr?: string | null): string {
    const p = formatVnParts(isoStr);
    if (!p) return '';
    return `${p.day}/${p.month} ${p.hour}:${p.minute}`;
}

function formatDayMonth(isoStr?: string | null): string {
    const p = formatVnParts(isoStr);
    if (!p) return '';
    return `${p.day}/${p.month}`;
}

function getStatusMeta(status: string) {
    switch (status) {
        case 'NEW':
            return { label: 'Đã tiếp nhận', pillClass: 'bg-[#EEF4FE] text-[#2563EB]' };
        case 'OPEN':
            return { label: 'Đang xử lý', pillClass: 'bg-[#EEF4FE] text-[#2563EB]' };
        case 'PENDING_CUSTOMER':
            return { label: 'Chờ phản hồi', pillClass: 'bg-amber-50 text-amber-700' };
        case 'PENDING_APPROVAL':
            return { label: 'Chờ phê duyệt', pillClass: 'bg-orange-50 text-orange-700' };
        case 'ESCALATED':
            return { label: 'Đang ưu tiên', pillClass: 'bg-rose-50 text-rose-700' };
        case 'RESOLVED':
            return { label: 'Đã giải quyết', pillClass: 'bg-emerald-50 text-emerald-700' };
        case 'CLOSED':
            return { label: 'Đã đóng', pillClass: 'bg-slate-100 text-slate-600' };
        default:
            return { label: status, pillClass: 'bg-slate-100 text-slate-600' };
    }
}

function getPriorityLabel(priority?: string | null): string {
    switch ((priority || '').toUpperCase()) {
        case 'P1':
            return 'Khẩn cấp';
        case 'P2':
            return 'Cao';
        case 'P3':
            return 'Trung bình';
        case 'P4':
            return 'Thấp';
        default:
            return priority || 'Trung bình';
    }
}

function getCategoryLabel(ticket: TicketItem): string {
    if (ticket.departmentName) return ticket.departmentName;
    switch ((ticket.intent || '').toUpperCase()) {
        case 'ORDER_STATUS':
            return 'Đơn hàng & Giao vận';
        case 'REFUND':
            return 'Đổi trả & Hoàn tiền';
        case 'WARRANTY':
            return 'Bảo hành kỹ thuật';
        case 'COMPLAINT':
            return 'Khiếu nại dịch vụ';
        case 'PRODUCT_INFO':
            return 'Tư vấn sản phẩm';
        case 'FAQ':
            return 'Hỏi đáp chung';
        default:
            return 'Chăm sóc khách hàng';
    }
}

function getShortTag(ticket: TicketItem): string {
    switch ((ticket.intent || '').toUpperCase()) {
        case 'ORDER_STATUS':
            return 'ĐƠN HÀNG';
        case 'REFUND':
            return 'HOÀN TIỀN';
        case 'WARRANTY':
            return 'BẢO HÀNH';
        case 'COMPLAINT':
            return 'KHIẾU NẠI';
        case 'PRODUCT_INFO':
            return 'SẢN PHẨM';
        default:
            return 'PHIẾU';
    }
}

interface ProgressStep {
    key: string;
    label: string;
    subtext: string;
    state: 'completed' | 'current' | 'upcoming';
}

function buildTicketProgressSteps(ticket: TicketItem, messages: TicketMessage[]): ProgressStep[] {
    const status = (ticket.status || 'NEW').toUpperCase();
    const assignee = ticket.assignee || ticket.assigneeName || null;

    const nonCustomerMessages = messages.filter((m) => m.sender !== 'CUSTOMER');
    const firstResponseTime = nonCustomerMessages[0]?.createdAt || null;
    const latestMessageTime = messages[messages.length - 1]?.createdAt || null;

    let activeIndex = 0; // 0: Đã tiếp nhận, 1: Đã phân công, 2: Đang xử lý, 3: Đã giải quyết, 4: Đóng phiếu
    let allCompleted = false;

    if (status === 'CLOSED') {
        activeIndex = 4;
        allCompleted = true;
    } else if (status === 'RESOLVED') {
        activeIndex = 3;
    } else if (
        status === 'OPEN' ||
        status === 'PENDING_CUSTOMER' ||
        status === 'PENDING_APPROVAL' ||
        status === 'ESCALATED'
    ) {
        activeIndex = 2;
    } else if (status === 'NEW' && assignee) {
        activeIndex = 1;
    } else {
        activeIndex = 0;
    }

    const getState = (idx: number): 'completed' | 'current' | 'upcoming' => {
        if (allCompleted) return 'completed';
        if (idx < activeIndex) return 'completed';
        if (idx === activeIndex) return 'current';
        return 'upcoming';
    };

    const step3Subtext = (() => {
        if (status === 'PENDING_CUSTOMER') return 'Chờ bạn phản hồi';
        if (status === 'PENDING_APPROVAL') return 'Đang chờ phê duyệt';
        if (latestMessageTime && activeIndex >= 2) return formatDateDotTime(latestMessageTime);
        if (activeIndex >= 2) return formatDateDotTime(ticket.updatedAt || ticket.createdAt) || 'Đang xử lý';
        return 'Chờ xử lý';
    })();

    const step4Subtext = (() => {
        if (status === 'RESOLVED' || status === 'CLOSED') {
            return formatDateDotTime(latestMessageTime || ticket.updatedAt) || 'Hoàn tất xử lý';
        }
        if (ticket.dueAt) {
            return `Dự kiến ${formatDayMonth(ticket.dueAt)}`;
        }
        return 'Đang cập nhật';
    })();

    const step5Subtext = status === 'CLOSED' ? 'Đã hoàn tất' : 'Sau khi bạn xác nhận';

    return [
        {
            key: 'received',
            label: 'Đã tiếp nhận',
            subtext: formatDateDotTime(ticket.createdAt) || 'Đã ghi nhận',
            state: getState(0),
        },
        {
            key: 'assigned',
            label: 'Đã phân công',
            subtext: assignee
                ? formatDateDotTime(firstResponseTime || ticket.createdAt) || assignee
                : 'Đang phân công',
            state: getState(1),
        },
        {
            key: 'processing',
            label: 'Đang xử lý',
            subtext: step3Subtext,
            state: getState(2),
        },
        {
            key: 'resolved',
            label: 'Đã giải quyết',
            subtext: step4Subtext,
            state: getState(3),
        },
        {
            key: 'closed',
            label: 'Đóng phiếu',
            subtext: step5Subtext,
            state: getState(4),
        },
    ];
}

function UserTicketsContent() {
    const searchParams = useSearchParams();
    const [user, setUser] = useState<any>(null);
    const [needsLogin, setNeedsLogin] = useState(false);

    const [tickets, setTickets] = useState<TicketItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const [searchCode, setSearchCode] = useState(searchParams.get('q') || '');
    const [filterStatus, setFilterStatus] = useState<StatusFilterKey>('ALL');

    const [selectedTicket, setSelectedTicket] = useState<TicketItem | null>(null);
    const [ticketMessages, setTicketMessages] = useState<TicketMessage[]>([]);
    const [loadingMessages, setLoadingMessages] = useState(false);

    const [replyText, setReplyText] = useState('');
    const [sendingReply, setSendingReply] = useState(false);
    const [replyError, setReplyError] = useState<string | null>(null);
    const [copiedCode, setCopiedCode] = useState<string | null>(null);

    const fetchMessages = useCallback(async (ticketId: number) => {
        setLoadingMessages(true);
        try {
            const res = await fetch(`${API_BASE}/api/portal/tickets/${ticketId}/messages`, {
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                    setTicketMessages(
                        data.map((m: any) => ({
                            id: m.id,
                            sender: m.sender || m.senderType || 'STAFF',
                            content: m.content || m.contentOriginal || '',
                            createdAt: m.createdAt,
                        }))
                    );
                } else {
                    setTicketMessages([]);
                }
            }
        } catch {
            // Keep existing messages on transient error
        } finally {
            setLoadingMessages(false);
        }
    }, []);

    const fetchTickets = useCallback(
        async (queryOverride?: string, autoSelectMatch = false) => {
            setErrorMsg(null);
            const saved = localStorage.getItem('user_account') || localStorage.getItem('user_info');
            let parsedUser: any = null;
            if (saved) {
                try {
                    parsedUser = JSON.parse(saved);
                    setUser(parsedUser);
                } catch {
                    parsedUser = null;
                }
            }

            const token = getAuthToken();
            if (!token) {
                setNeedsLogin(true);
                setTickets([]);
                setLoading(false);
                return;
            }

            setLoading(true);
            try {
                const params = new URLSearchParams();
                if (parsedUser?.email) params.set('email', parsedUser.email);
                const cId = parsedUser?.customerId || parsedUser?.id;
                if (cId) params.set('customerId', String(cId));

                const effectiveQ = (queryOverride !== undefined ? queryOverride : searchParams.get('q') || '').trim();
                if (effectiveQ) params.set('q', effectiveQ);

                const url = `${API_BASE}/api/portal/tickets${params.toString() ? `?${params.toString()}` : ''}`;
                const res = await fetch(url, { headers: getAuthHeaders() });

                if (res.status === 401) {
                    setNeedsLogin(true);
                    setTickets([]);
                    return;
                }
                if (!res.ok) {
                    const err = await res.json().catch(() => null);
                    throw new Error(err?.message || err?.error || `Máy chủ phản hồi mã lỗi ${res.status}`);
                }

                const data = await res.json();
                const list: TicketItem[] = Array.isArray(data) ? data : [];
                setNeedsLogin(false);
                setTickets(list);

                // Refresh currently selected ticket metadata if still viewing one
                setSelectedTicket((curr) => {
                    if (curr) {
                        const updated = list.find((t) => t.id === curr.id);
                        if (updated) return updated;
                    }
                    return curr;
                });

                if ((effectiveQ || autoSelectMatch) && list.length > 0) {
                    const cleanQ = effectiveQ.toLowerCase();
                    const found = cleanQ
                        ? list.find(
                              (t) =>
                                  t.ticketCode?.toLowerCase() === cleanQ ||
                                  t.ticketCode?.toLowerCase().includes(cleanQ) ||
                                  t.subject?.toLowerCase().includes(cleanQ)
                          ) || list[0]
                        : null;
                    if (found) {
                        setSelectedTicket(found);
                        fetchMessages(found.id);
                    }
                }
            } catch (err: any) {
                setErrorMsg(err?.message || 'Không thể tải danh sách phiếu hỗ trợ từ máy chủ.');
            } finally {
                setLoading(false);
            }
        },
        [fetchMessages, searchParams]
    );

    useEffect(() => {
        const qFromUrl = searchParams.get('q');
        if (qFromUrl !== null) {
            setSearchCode(qFromUrl);
        }
        fetchTickets(qFromUrl ?? '', Boolean(qFromUrl));
    }, [searchParams, fetchTickets]);

    const handleSelectTicket = (ticket: TicketItem) => {
        setSelectedTicket(ticket);
        setReplyText('');
        setReplyError(null);
        fetchMessages(ticket.id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    };

    const handleBackToList = () => {
        setSelectedTicket(null);
        setReplyText('');
        setReplyError(null);
        if (searchParams.get('q')) {
            setSearchCode('');
            window.history.replaceState(null, '', '/user/tickets');
            fetchTickets('', false);
        }
    };

    const handleSearchSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const clean = searchCode.trim();
        if (!clean) {
            window.history.replaceState(null, '', '/user/tickets');
            setSelectedTicket(null);
            await fetchTickets('', false);
            return;
        }

        window.history.replaceState(null, '', `/user/tickets?q=${encodeURIComponent(clean)}`);

        const lower = clean.toLowerCase();
        const localMatch = tickets.find(
            (t) =>
                t.ticketCode?.toLowerCase() === lower ||
                t.ticketCode?.toLowerCase().includes(lower) ||
                t.subject?.toLowerCase().includes(lower)
        );
        if (localMatch) {
            handleSelectTicket(localMatch);
        } else {
            await fetchTickets(clean, true);
        }
    };

    const handleSendReply = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!selectedTicket || !replyText.trim() || sendingReply) return;

        setSendingReply(true);
        setReplyError(null);
        try {
            const res = await fetch(`${API_BASE}/api/portal/tickets/${selectedTicket.id}/reply`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ message: replyText.trim() }),
            });

            if (res.status === 401) {
                setNeedsLogin(true);
                return;
            }
            if (!res.ok) {
                const err = await res.json().catch(() => null);
                throw new Error(err?.message || err?.error || 'Không thể gửi phản hồi lúc này.');
            }

            setReplyText('');
            await fetchMessages(selectedTicket.id);
            await fetchTickets(searchCode.trim() ? searchCode.trim() : '', false);
        } catch (err: any) {
            setReplyError(err?.message || 'Lỗi kết nối máy chủ khi gửi phản hồi.');
        } finally {
            setSendingReply(false);
        }
    };

    const handleCopy = (code: string) => {
        navigator.clipboard?.writeText(code);
        setCopiedCode(code);
        setTimeout(() => setCopiedCode(null), 1800);
    };

    const filteredTickets = tickets.filter((t) => {
        const q = searchCode.trim().toLowerCase();
        const matchSearch =
            !q ||
            t.ticketCode?.toLowerCase().includes(q) ||
            t.subject?.toLowerCase().includes(q) ||
            (t.assignee || t.assigneeName || '').toLowerCase().includes(q) ||
            (t.departmentName || '').toLowerCase().includes(q);

        const matchStatus = (() => {
            switch (filterStatus) {
                case 'IN_PROGRESS':
                    return t.status === 'NEW' || t.status === 'OPEN' || t.status === 'ESCALATED';
                case 'PENDING_CUSTOMER':
                    return t.status === 'PENDING_CUSTOMER';
                case 'PENDING_APPROVAL':
                    return t.status === 'PENDING_APPROVAL';
                case 'RESOLVED':
                    return t.status === 'RESOLVED' || t.status === 'CLOSED';
                default:
                    return true;
            }
        })();

        return matchSearch && matchStatus;
    });

    const renderSearchBox = () => (
        <form
            onSubmit={handleSearchSubmit}
            className="w-full sm:w-[340px] bg-white rounded-xl p-1.5 pl-4 border border-slate-200/90 shadow-[0_1px_3px_rgba(15,23,42,0.04)] flex items-center gap-2 shrink-0"
        >
            <input
                type="text"
                value={searchCode}
                onChange={(e) => setSearchCode(e.target.value)}
                aria-label="Nhập mã phiếu cần tra cứu"
                placeholder="Nhập mã phiếu..."
                className="flex-1 min-w-0 bg-transparent text-[13.5px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none py-1.5"
            />
            {searchCode && (
                <button
                    type="button"
                    onClick={() => {
                        setSearchCode('');
                        window.history.replaceState(null, '', '/user/tickets');
                        if (!selectedTicket) fetchTickets('', false);
                    }}
                    aria-label="Xóa mã tìm kiếm"
                    className="p-1 text-slate-400 hover:text-slate-700 cursor-pointer"
                >
                    <X size={14} />
                </button>
            )}
            <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#0B1C34] hover:bg-[#172C4D] text-white text-[13.5px] font-semibold transition-colors shrink-0 cursor-pointer"
            >
                Tra cứu
            </button>
        </form>
    );

    // =========================================================================
    // VIEW 1: DETAIL PROGRESS VIEW FOR SELECTED TICKET (EXACT REFERENCE DESIGN)
    // =========================================================================
    if (selectedTicket && !needsLogin) {
        const assigneeName = selectedTicket.assignee || selectedTicket.assigneeName || null;
        const statusMeta = getStatusMeta(selectedTicket.status);
        const progressSteps = buildTicketProgressSteps(selectedTicket, ticketMessages);

        // Build chronological timeline entries from backend messages (newest first like mockup)
        const timelineEntries: { id: string; header: string; body: string }[] = [];
        const sortedAsc = [...ticketMessages].sort(
            (a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime()
        );

        sortedAsc.forEach((m) => {
            const senderUpper = (m.sender || '').toUpperCase();
            const timeText = formatDateSpaceTime(m.createdAt);
            let author = 'Chuyên viên hỗ trợ';
            if (senderUpper === 'CUSTOMER') {
                author = 'Bạn';
            } else if (senderUpper === 'AI' || senderUpper === 'BOT') {
                author = 'Trợ lý AI LotusCare';
            } else if (senderUpper === 'STAFF' || senderUpper === 'AGENT') {
                author = assigneeName ? `${assigneeName} · Chuyên viên hỗ trợ` : 'Chuyên viên hỗ trợ';
            } else if (senderUpper === 'SYSTEM') {
                author = 'Hệ thống';
            }
            timelineEntries.push({
                id: `msg-${m.id}`,
                header: timeText ? `${author} · ${timeText}` : author,
                body: m.content,
            });
        });

        // If backend ticket has an assigned staff member, insert assignment milestone after the first message
        if (assigneeName) {
            const assignTime = formatDateSpaceTime(sortedAsc[0]?.createdAt || selectedTicket.createdAt);
            const deptSuffix = selectedTicket.departmentName ? `, ${selectedTicket.departmentName}` : '';
            const assignEntry = {
                id: `sys-assign-${selectedTicket.id}`,
                header: assignTime ? `Hệ thống · ${assignTime}` : 'Hệ thống',
                body: `Phiếu được phân công cho ${assigneeName}${deptSuffix}.`,
            };
            if (timelineEntries.length >= 1) {
                timelineEntries.splice(1, 0, assignEntry);
            } else {
                timelineEntries.push(assignEntry);
            }
        }

        // Reverse so newest update appears at the top (matching reference image)
        const displayTimeline = timelineEntries.reverse();

        const isClosed = selectedTicket.status === 'CLOSED';
        const isResolved = selectedTicket.status === 'RESOLVED' || isClosed;

        return (
            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-9 sm:py-11 space-y-6">
                {/* TOP HEADER ROW: BREADCRUMB + TICKET SUBJECT | SEARCH BOX */}
                <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 text-[13.5px] font-medium text-[#64748B]">
                            <button
                                type="button"
                                onClick={handleBackToList}
                                className="hover:text-[#2563EB] transition-colors cursor-pointer"
                            >
                                Phiếu của tôi
                            </button>
                            <span className="text-slate-400">/</span>
                            <button
                                type="button"
                                onClick={() => handleCopy(selectedTicket.ticketCode)}
                                title="Nhấn để sao chép mã phiếu"
                                className="inline-flex items-center gap-1 font-semibold text-[#475569] hover:text-[#2563EB] transition-colors cursor-pointer"
                            >
                                <span>#{selectedTicket.ticketCode}</span>
                                {copiedCode === selectedTicket.ticketCode ? (
                                    <Check size={13} className="text-[#10B981]" />
                                ) : (
                                    <Copy size={12.5} className="text-slate-400" />
                                )}
                            </button>
                        </div>

                        <h1 className="text-[26px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight mt-1">
                            {selectedTicket.subject || 'Phiếu hỗ trợ khách hàng'}
                        </h1>
                    </div>

                    {renderSearchBox()}
                </div>

                {/* 5-STEP HORIZONTAL PROGRESS TRACKER CARD */}
                <div className="bg-white rounded-2xl border border-slate-200/80 px-5 sm:px-7 py-5 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 sm:gap-5">
                        {progressSteps.map((step) => {
                            const barClass =
                                step.state === 'completed'
                                    ? 'bg-[#10B981]'
                                    : step.state === 'current'
                                        ? 'bg-[#2563EB]'
                                        : 'bg-slate-200';

                            const titleClass =
                                step.state === 'upcoming'
                                    ? 'text-[#64748B] font-medium'
                                    : 'text-[#0B1B34] font-bold';

                            return (
                                <div key={step.key} className="min-w-0">
                                    <div className={`h-1 rounded-full mb-3 ${barClass}`} />
                                    <div className={`flex items-center gap-1.5 text-[13.5px] leading-snug ${titleClass}`}>
                                        {step.state === 'completed' && (
                                            <Check size={14} strokeWidth={2.5} className="text-[#0B1B34] shrink-0" />
                                        )}
                                        {step.state === 'current' && (
                                            <span className="w-2.5 h-2.5 rounded-full bg-[#0B1B34] shrink-0" />
                                        )}
                                        {step.state === 'upcoming' && (
                                            <span className="w-2.5 h-2.5 rounded-full border-[1.5px] border-slate-400 shrink-0" />
                                        )}
                                        <span className="truncate">{step.label}</span>
                                    </div>
                                    <p className="text-[12px] text-[#64748B] mt-1 truncate">{step.subtext}</p>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* 2-COLUMN DETAIL LAYOUT */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* LEFT COLUMN: LỊCH SỬ XỬ LÝ + REPLY BOX */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-7 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                        <div className="flex items-center justify-between gap-3 mb-5">
                            <h2 className="text-[18px] font-bold text-[#0B1B34]">Lịch sử xử lý</h2>
                            <button
                                type="button"
                                onClick={() => fetchMessages(selectedTicket.id)}
                                disabled={loadingMessages}
                                className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer disabled:opacity-50"
                            >
                                <RefreshCw size={13.5} className={loadingMessages ? 'animate-spin' : ''} />
                                <span>Làm mới</span>
                            </button>
                        </div>

                        {/* Timeline Messages */}
                        {loadingMessages && displayTimeline.length === 0 ? (
                            <div className="space-y-3">
                                {[1, 2].map((n) => (
                                    <div key={n} className="bg-[#F4F7FB] rounded-xl p-4 animate-pulse space-y-2">
                                        <div className="h-3.5 w-44 bg-slate-200 rounded" />
                                        <div className="h-4 w-5/6 bg-slate-200/70 rounded" />
                                    </div>
                                ))}
                            </div>
                        ) : displayTimeline.length === 0 ? (
                            <div className="bg-[#F4F7FB] rounded-xl px-5 py-5 text-[13.5px] text-[#526077]">
                                {selectedTicket.previewMessage
                                    ? selectedTicket.previewMessage
                                    : 'Yêu cầu của bạn đã được hệ thống tiếp nhận và đang tiến hành xử lý.'}
                            </div>
                        ) : (
                            <div className="space-y-3.5">
                                {displayTimeline.map((entry) => (
                                    <div
                                        key={entry.id}
                                        className="bg-[#F4F7FB] rounded-xl px-5 py-4 border border-slate-200/50"
                                    >
                                        <div className="text-[12.5px] font-semibold text-[#2563EB]">
                                            {entry.header}
                                        </div>
                                        <p className="text-[14px] text-[#0B1B34] leading-relaxed mt-1.5 whitespace-pre-line">
                                            {entry.body}
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}

                        {/* Reply Form */}
                        <div className="mt-5">
                            {selectedTicket.status === 'PENDING_CUSTOMER' && (
                                <div className="mb-3 px-4 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-[13px] font-medium flex items-center gap-2">
                                    <AlertCircle size={15} className="shrink-0" />
                                    <span>Chuyên viên đang chờ bạn phản hồi hoặc bổ sung thông tin.</span>
                                </div>
                            )}

                            {replyError && (
                                <div className="mb-3 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[13px] flex items-center gap-2">
                                    <AlertCircle size={15} className="shrink-0" />
                                    <span>{replyError}</span>
                                </div>
                            )}

                            {isClosed ? (
                                <div className="rounded-xl bg-[#F4F7FB] border border-slate-200/80 px-4 py-3.5 text-[13.5px] text-[#64748B] flex flex-wrap items-center justify-between gap-3">
                                    <span>Phiếu hỗ trợ này đã đóng. Bạn cần trợ giúp thêm?</span>
                                    <Link
                                        href="/user/new"
                                        className="text-[#2563EB] hover:text-[#1D4ED8] font-semibold"
                                    >
                                        Tạo phiếu mới →
                                    </Link>
                                </div>
                            ) : (
                                <form onSubmit={handleSendReply} className="space-y-3">
                                    <input
                                        type="text"
                                        value={replyText}
                                        onChange={(e) => setReplyText(e.target.value)}
                                        aria-label="Viết phản hồi hoặc bổ sung thông tin"
                                        placeholder="Viết phản hồi hoặc bổ sung thông tin (mã đơn, số Serial...)..."
                                        className="w-full h-12 px-4 rounded-xl border border-slate-200/90 bg-white text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
                                    />
                                    <button
                                        type="submit"
                                        disabled={sendingReply || !replyText.trim()}
                                        className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold shadow-sm transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {sendingReply ? 'Đang gửi...' : 'Gửi phản hồi'}
                                    </button>
                                </form>
                            )}
                        </div>
                    </div>

                    {/* RIGHT COLUMN: THÔNG TIN PHIẾU + CẦN HỖ TRỢ GẤP? */}
                    <aside className="lg:col-span-4 space-y-5">
                        {/* Thông tin phiếu Card */}
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                            <h2 className="text-[17.5px] font-bold text-[#0B1B34] mb-5">
                                Thông tin phiếu
                            </h2>

                            <dl className="space-y-3.5 text-[14px]">
                                <div className="flex items-center justify-between gap-4">
                                    <dt className="text-[#64748B]">Mã phiếu</dt>
                                    <dd className="font-bold text-[#0B1B34] text-right font-mono text-[13.5px]">
                                        #{selectedTicket.ticketCode}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                    <dt className="text-[#64748B]">Trạng thái</dt>
                                    <dd className="font-bold text-[#0B1B34] text-right">
                                        {statusMeta.label}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                    <dt className="text-[#64748B]">Mức ưu tiên</dt>
                                    <dd className="font-bold text-[#0B1B34] text-right">
                                        {getPriorityLabel(selectedTicket.priority)}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                    <dt className="text-[#64748B]">Danh mục</dt>
                                    <dd className="font-bold text-[#0B1B34] text-right">
                                        {getCategoryLabel(selectedTicket)}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                    <dt className="text-[#64748B]">Người phụ trách</dt>
                                    <dd className="font-bold text-[#0B1B34] text-right">
                                        {assigneeName || 'Đang phân công'}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-4">
                                    <dt className="text-[#64748B]">Hạn xử lý dự kiến</dt>
                                    <dd
                                        className={`font-bold text-right ${
                                            selectedTicket.slaBreached ? 'text-rose-600' : 'text-[#0B1B34]'
                                        }`}
                                    >
                                        {selectedTicket.dueAt
                                            ? formatDateDotTime(selectedTicket.dueAt)
                                            : 'Đang cập nhật'}
                                    </dd>
                                </div>
                            </dl>

                            {isResolved && (
                                <div className="mt-5 pt-4 border-t border-slate-100">
                                    <Link
                                        href={`/user/feedback?ticketId=${encodeURIComponent(selectedTicket.ticketCode)}`}
                                        className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-[#EEF4FE] hover:bg-[#E1ECFE] text-[#2563EB] text-[13.5px] font-semibold transition-colors"
                                    >
                                        <Star size={14} />
                                        <span>Đánh giá chất lượng hỗ trợ</span>
                                    </Link>
                                </div>
                            )}
                        </div>

                        {/* Cần hỗ trợ gấp? Card */}
                        <div className="bg-[#E3ECFD] border border-[#D2E1FC] rounded-2xl p-6">
                            <h3 className="text-[16.5px] font-bold text-[#0B1B34]">
                                Cần hỗ trợ gấp?
                            </h3>
                            <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                                Trò chuyện trực tiếp hoặc gọi tổng đài 1900 6868 để được ưu tiên.
                            </p>
                            <div className="mt-4">
                                <Link
                                    href="/user/chat"
                                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white hover:bg-slate-50 text-[#2563EB] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors"
                                >
                                    Chat ngay
                                </Link>
                            </div>
                        </div>
                    </aside>
                </div>
            </div>
        );
    }

    // =========================================================================
    // VIEW 2: MY TICKETS LIST OVERVIEW (MATCHING CLEAN DESIGN SYSTEM)
    // =========================================================================
    const filterTabs: { key: StatusFilterKey; label: string }[] = [
        { key: 'ALL', label: `Tất cả (${tickets.length})` },
        { key: 'IN_PROGRESS', label: 'Đang xử lý' },
        { key: 'PENDING_CUSTOMER', label: 'Chờ phản hồi' },
        { key: 'PENDING_APPROVAL', label: 'Chờ phê duyệt' },
        { key: 'RESOLVED', label: 'Đã giải quyết' },
    ];

    return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
            {/* TOP ROW: TITLE + SEARCH & NEW TICKET */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div>
                    <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight">
                        Phiếu của tôi
                    </h1>
                    <p className="text-[14px] text-[#64748B] mt-1">
                        {needsLogin
                            ? 'Đăng nhập để theo dõi tiến trình xử lý và trao đổi với chuyên viên LotusCare'
                            : `Theo dõi tiến trình xử lý và trao đổi trực tiếp cho ${tickets.length} phiếu hỗ trợ của bạn`}
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                    {renderSearchBox()}
                    <Link
                        href="/user/new"
                        className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13.5px] font-semibold shadow-sm transition-colors whitespace-nowrap"
                    >
                        <Plus size={15} />
                        <span>Tạo phiếu mới</span>
                    </Link>
                </div>
            </div>

            {/* FILTER PILLS ROW */}
            {!needsLogin && (
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-2">
                        {filterTabs.map((tab) => {
                            const active = filterStatus === tab.key;
                            return (
                                <button
                                    key={tab.key}
                                    type="button"
                                    onClick={() => setFilterStatus(tab.key)}
                                    className={`px-4 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${
                                        active
                                            ? 'bg-[#0B1C34] text-white font-semibold shadow-xs'
                                            : 'bg-white text-[#475569] hover:text-[#0B1B34] border border-slate-200/80 hover:border-slate-300 font-medium'
                                    }`}
                                >
                                    {tab.label}
                                </button>
                            );
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={() => fetchTickets(searchCode.trim(), false)}
                        disabled={loading}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/80 text-[13px] font-semibold text-[#475569] hover:text-[#0B1B34] transition-colors cursor-pointer disabled:opacity-50"
                    >
                        <RefreshCw size={13.5} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                        <span>Làm mới</span>
                    </button>
                </div>
            )}

            {/* CONTENT */}
            <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                <div className="lg:col-span-8 space-y-3">
                    {loading ? (
                        [1, 2, 3].map((idx) => (
                            <div
                                key={idx}
                                className="bg-white rounded-2xl border border-slate-200/80 p-5 animate-pulse flex items-center gap-4"
                            >
                                <div className="w-[84px] h-8 rounded-lg bg-slate-200/80 shrink-0" />
                                <div className="flex-1 space-y-2">
                                    <div className="h-4 w-2/3 bg-slate-200/80 rounded" />
                                    <div className="h-3.5 w-1/2 bg-slate-100 rounded" />
                                </div>
                            </div>
                        ))
                    ) : needsLogin ? (
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                            <div className="w-12 h-12 rounded-xl bg-[#EEF4FE] text-[#2563EB] flex items-center justify-center mx-auto">
                                <LogIn size={22} />
                            </div>
                            <div className="space-y-1">
                                <h2 className="text-[17px] font-bold text-[#0B1B34]">
                                    Đăng nhập để xem phiếu hỗ trợ của bạn
                                </h2>
                                <p className="text-[13.5px] text-[#64748B] max-w-md mx-auto">
                                    Theo dõi tiến trình xử lý 5 bước, thời hạn dự kiến và trao đổi trực tiếp với chuyên viên phụ trách sau khi đăng nhập.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
                                <Link
                                    href="/login"
                                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold transition-colors shadow-sm"
                                >
                                    <LogIn size={15} />
                                    <span>Đăng nhập ngay</span>
                                </Link>
                                <Link
                                    href="/register"
                                    className="px-5 py-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200 text-[#0B1B34] text-[14px] font-semibold transition-colors"
                                >
                                    Tạo tài khoản
                                </Link>
                            </div>
                        </div>
                    ) : errorMsg ? (
                        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3">
                            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                                <AlertCircle size={22} />
                            </div>
                            <h2 className="text-[16px] font-bold text-[#0B1B34]">
                                Không thể tải danh sách phiếu
                            </h2>
                            <p className="text-[13.5px] text-[#64748B] max-w-md mx-auto">{errorMsg}</p>
                            <button
                                type="button"
                                onClick={() => fetchTickets(searchCode.trim(), false)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13.5px] font-semibold cursor-pointer"
                            >
                                <RefreshCw size={14} />
                                <span>Thử lại</span>
                            </button>
                        </div>
                    ) : filteredTickets.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-3 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                            <div className="w-12 h-12 rounded-xl bg-[#F4F7FB] text-[#64748B] flex items-center justify-center mx-auto">
                                <FileText size={22} />
                            </div>
                            <h2 className="text-[16px] font-bold text-[#0B1B34]">
                                {searchCode ? 'Không tìm thấy phiếu phù hợp' : 'Bạn chưa có phiếu hỗ trợ nào'}
                            </h2>
                            <p className="text-[13.5px] text-[#64748B] max-w-sm mx-auto">
                                {searchCode
                                    ? 'Thử nhập lại mã phiếu khác hoặc xem toàn bộ danh sách phiếu của bạn.'
                                    : 'Tạo phiếu yêu cầu mới để đội ngũ LotusCare tiếp nhận và theo dõi tiến trình xử lý.'}
                            </p>
                            <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                                {(searchCode || filterStatus !== 'ALL') && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearchCode('');
                                            setFilterStatus('ALL');
                                            window.history.replaceState(null, '', '/user/tickets');
                                            fetchTickets('', false);
                                        }}
                                        className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0B1B34] cursor-pointer"
                                    >
                                        Xem tất cả phiếu
                                    </button>
                                )}
                                <Link
                                    href="/user/new"
                                    className="px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold"
                                >
                                    Tạo phiếu mới
                                </Link>
                            </div>
                        </div>
                    ) : (
                        filteredTickets.map((ticket) => {
                            const statusMeta = getStatusMeta(ticket.status);
                            const assignee = ticket.assignee || ticket.assigneeName || 'Đang phân công';
                            const isPendingCustomer = ticket.status === 'PENDING_CUSTOMER';

                            return (
                                <div
                                    key={ticket.id}
                                    onClick={() => handleSelectTicket(ticket)}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter' || e.key === ' ') {
                                            e.preventDefault();
                                            handleSelectTicket(ticket);
                                        }
                                    }}
                                    className={`group rounded-2xl px-5 py-4 border transition-colors cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 ${
                                        isPendingCustomer
                                            ? 'bg-[#E3ECFD] border-[#D2E1FC] hover:border-[#B5CEFA]'
                                            : 'bg-white border-slate-200/80 hover:border-blue-300'
                                    }`}
                                >
                                    <div className="flex items-start sm:items-center gap-4 min-w-0 flex-1">
                                        <span
                                            className={`w-[86px] shrink-0 text-center py-2 px-2 rounded-lg text-[11px] font-bold uppercase tracking-[0.04em] ${
                                                isPendingCustomer
                                                    ? 'bg-white text-[#2563EB]'
                                                    : 'bg-[#EEF4FE] text-[#2563EB]'
                                            }`}
                                        >
                                            {getShortTag(ticket)}
                                        </span>

                                        <div className="min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-[12.5px] font-bold text-[#2563EB]">
                                                    #{ticket.ticketCode}
                                                </span>
                                                <span
                                                    className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${statusMeta.pillClass}`}
                                                >
                                                    {statusMeta.label}
                                                </span>
                                                <span className="text-[12px] text-[#64748B]">
                                                    · {getPriorityLabel(ticket.priority)}
                                                </span>
                                            </div>
                                            <h3 className="text-[15px] font-bold text-[#0B1B34] group-hover:text-[#2563EB] transition-colors mt-1 truncate">
                                                {ticket.subject || 'Phiếu hỗ trợ khách hàng'}
                                            </h3>
                                            <p className="text-[13px] text-[#64748B] mt-0.5 truncate">
                                                Phụ trách: <span className="font-medium text-[#334155]">{assignee}</span>
                                                {ticket.dueAt && (
                                                    <span> · Hạn xử lý: {formatDateDotTime(ticket.dueAt)}</span>
                                                )}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="flex items-center justify-between sm:justify-end gap-3 shrink-0 pl-[102px] sm:pl-0">
                                        <span className="text-[12.5px] font-medium text-[#64748B] whitespace-nowrap">
                                            {formatDayMonth(ticket.createdAt)}
                                        </span>
                                        <span className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB]">
                                            <span>Chi tiết</span>
                                            <ChevronRight
                                                size={14}
                                                className="transition-transform group-hover:translate-x-0.5"
                                            />
                                        </span>
                                    </div>
                                </div>
                            );
                        })
                    )}
                </div>

                {/* RIGHT SIDEBAR */}
                <aside className="lg:col-span-4 space-y-5">
                    {!needsLogin && user && (
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                            <h2 className="text-[17px] font-bold text-[#0B1B34] mb-4">
                                Tổng quan phiếu
                            </h2>
                            <dl className="space-y-3 text-[14px]">
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-[#64748B]">Tài khoản</dt>
                                    <dd className="font-semibold text-[#0B1B34] truncate max-w-[190px]">
                                        {user.email}
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-[#64748B]">Tổng số phiếu</dt>
                                    <dd className="font-bold text-[#0B1B34]">{tickets.length}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-[#64748B]">Đang xử lý</dt>
                                    <dd className="font-bold text-[#2563EB]">
                                        {
                                            tickets.filter(
                                                (t) =>
                                                    t.status === 'NEW' ||
                                                    t.status === 'OPEN' ||
                                                    t.status === 'ESCALATED' ||
                                                    t.status === 'PENDING_APPROVAL'
                                            ).length
                                        }
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-3">
                                    <dt className="text-[#64748B]">Đã giải quyết</dt>
                                    <dd className="font-bold text-[#10B981]">
                                        {tickets.filter((t) => t.status === 'RESOLVED' || t.status === 'CLOSED').length}
                                    </dd>
                                </div>
                            </dl>
                        </div>
                    )}

                    <div className="bg-[#E3ECFD] border border-[#D2E1FC] rounded-2xl p-6">
                        <h3 className="text-[16.5px] font-bold text-[#0B1B34]">
                            Cần hỗ trợ gấp?
                        </h3>
                        <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                            Trò chuyện trực tiếp hoặc gọi tổng đài 1900 6868 để được ưu tiên.
                        </p>
                        <div className="mt-4">
                            <Link
                                href="/user/chat"
                                className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white hover:bg-slate-50 text-[#2563EB] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors"
                            >
                                Chat ngay
                            </Link>
                        </div>
                    </div>
                </aside>
            </div>
        </div>
    );
}

export default function UserTicketsPage() {
    return (
        <Suspense
            fallback={
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center text-[14px] text-[#64748B]">
                    Đang tải danh sách phiếu hỗ trợ...
                </div>
            }
        >
            <UserTicketsContent />
        </Suspense>
    );
}
