'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import SupportMascot from '@/components/SupportMascot';
import {
    Send,
    Headphones,
    Copy,
    Check,
    PhoneCall,
    MessageSquare,
    Plus,
    Clock,
    ChevronRight,
    Volume2,
    VolumeX,
    PanelLeftClose,
    PanelLeftOpen,
    RefreshCw,
    ChevronDown,
    Bell,
} from 'lucide-react';

interface ChatSession {
    conversationId: string;
    ticketId?: number;
    ticketCode?: string;
    subject?: string;
    status?: string;
    channel?: string;
    createdAt?: string;
}

const SAMPLE_QUESTIONS = [
    'Chính sách đổi trả và hoàn tiền của cửa hàng như thế nào?',
    'Tôi cần kiểm tra thông tin bảo hành cho sản phẩm đã mua.',
    'Tôi muốn khiếu nại về dịch vụ giao hàng hoặc đóng gói.',
    'Tôi cần gặp trực tiếp chuyên viên chăm sóc khách hàng.',
];

export default function UserPortalChatPage() {
    const router = useRouter();
    const [userAccount, setUserAccount] = useState<any>(null);
    const [sessions, setSessions] = useState<ChatSession[]>([]);
    const [conversationId, setConversationId] = useState<string>('');
    const [messages, setMessages] = useState<any[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [needHumanSupport, setNeedHumanSupport] = useState(false);
    const [copied, setCopied] = useState(false);
    const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(false);
    const [sidebarOpen, setSidebarOpen] = useState(true);
    const [loadingSessions, setLoadingSessions] = useState(false);
    const [showScrollBottom, setShowScrollBottom] = useState(false);

    const messagesEndRef = useRef<HTMLDivElement>(null);
    const chatContainerRef = useRef<HTMLDivElement>(null);
    const isAutoScrollEnabled = useRef<boolean>(true);
    const pollingActiveRef = useRef<boolean>(false);
    const pollingTimerRef = useRef<any>(null);

    const scrollToBottom = (smooth = true) => {
        if (chatContainerRef.current) {
            chatContainerRef.current.scrollTo({
                top: chatContainerRef.current.scrollHeight,
                behavior: smooth ? 'smooth' : 'auto',
            });
        }
        setShowScrollBottom(false);
    };

    const handleScroll = () => {
        if (!chatContainerRef.current) return;
        const { scrollTop, scrollHeight, clientHeight } = chatContainerRef.current;
        const distanceFromBottom = scrollHeight - scrollTop - clientHeight;
        const nearBottom = distanceFromBottom < 100;
        isAutoScrollEnabled.current = nearBottom;
        setShowScrollBottom(!nearBottom && scrollHeight > clientHeight + 50);
    };

    useEffect(() => {
        return () => {
            pollingActiveRef.current = false;
            if (pollingTimerRef.current) clearTimeout(pollingTimerRef.current);
        };
    }, []);

    const fetchChatHistory = useCallback(async (convId: string) => {
        if (!convId) return;
        try {
            const headers = getAuthHeaders(false);
            const chatToken = typeof window !== 'undefined' ? sessionStorage.getItem(`chat_token_${convId}`) : null;
            if (chatToken) headers['X-Chat-Token'] = chatToken;
            const res = await fetch(`${API_BASE}/api/chat/history/${encodeURIComponent(convId)}`, { headers });
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data)) {
                    const sorted = [...data].sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
                    setMessages(sorted);
                }
            }
        } catch (err) {
            console.error('Lỗi tải lịch sử chat:', err);
        }
    }, []);

    const handleStartNewChat = useCallback(async () => {
        const newConvId = `CHAT-${Date.now().toString().slice(-6)}`;
        setConversationId(newConvId);
        setMessages([]);
        setNeedHumanSupport(false);

        try {
            const res = await fetch(`${API_BASE}/api/chat/start`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ conversationId: newConvId }),
            });
            const startData = await res.json().catch(() => null);
            if (startData?.chatToken) {
                sessionStorage.setItem(`chat_token_${newConvId}`, startData.chatToken);
            }
        } catch (err) {
            console.error('Lỗi bắt đầu phiên chat mới:', err);
        }
    }, []);

    const fetchSessions = useCallback(
        async (account: any) => {
            setLoadingSessions(true);
            try {
                const custId = account?.customerId ?? account?.id;
                const email = account?.email;
                let url = `${API_BASE}/api/chat/sessions`;
                if (custId) {
                    url += `?customerId=${custId}`;
                } else if (email) {
                    url += `?email=${encodeURIComponent(email)}`;
                }

                const res = await fetch(url, { headers: getAuthHeaders() });
                if (res.ok) {
                    const data: ChatSession[] = await res.json();
                    setSessions(data);

                    if (data.length > 0) {
                        const latest = data[0].conversationId;
                        setConversationId(latest);
                        fetchChatHistory(latest);
                    } else {
                        handleStartNewChat();
                    }
                } else {
                    handleStartNewChat();
                }
            } catch (err) {
                console.error('Lỗi tải danh sách phiên chat:', err);
                handleStartNewChat();
            } finally {
                setLoadingSessions(false);
            }
        },
        [fetchChatHistory, handleStartNewChat]
    );

    useEffect(() => {
        const savedAccount = localStorage.getItem('user_account') || localStorage.getItem('user_info');
        if (!savedAccount) {
            router.push('/login');
            return;
        }

        const parsedAccount = JSON.parse(savedAccount);
        setUserAccount(parsedAccount);
        fetchSessions(parsedAccount);
    }, [router, fetchSessions]);

    useEffect(() => {
        if (!conversationId) return;

        const interval = setInterval(() => {
            if (!pollingActiveRef.current && !loading) {
                const headers = getAuthHeaders(false);
                const chatToken =
                    typeof window !== 'undefined' ? sessionStorage.getItem(`chat_token_${conversationId}`) : null;
                if (chatToken) headers['X-Chat-Token'] = chatToken;
                fetch(`${API_BASE}/api/chat/history/${encodeURIComponent(conversationId)}`, { headers })
                    .then((res) => (res.ok ? res.json() : null))
                    .then((data) => {
                        if (data && Array.isArray(data)) {
                            const sorted = [...data].sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
                            setMessages((prev) => {
                                if (
                                    sorted.length !== prev.length ||
                                    (sorted.length > 0 &&
                                        prev.length > 0 &&
                                        sorted[sorted.length - 1].id !== prev[prev.length - 1].id)
                                ) {
                                    return sorted;
                                }
                                return prev;
                            });
                        }
                    })
                    .catch(() => {});
            }
        }, 5000);

        return () => clearInterval(interval);
    }, [conversationId, loading]);

    useEffect(() => {
        if (isAutoScrollEnabled.current) {
            scrollToBottom(true);
        }
    }, [messages, loading]);

    const speakReply = (text: string) => {
        if (!voiceReplyEnabled || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'vi-VN';
        utterance.rate = 1;
        window.speechSynthesis.speak(utterance);
    };

    const pollForReply = (convId: string, afterMsgId: number) => {
        pollingActiveRef.current = true;
        setLoading(true);

        let attempts = 0;
        const maxAttempts = 30;

        const checkOnce = async () => {
            if (!pollingActiveRef.current) return;

            try {
                const headers = getAuthHeaders(false);
                const chatToken = typeof window !== 'undefined' ? sessionStorage.getItem(`chat_token_${convId}`) : null;
                if (chatToken) headers['X-Chat-Token'] = chatToken;
                const url = `${API_BASE}/api/chat/history/${encodeURIComponent(convId)}?afterId=${afterMsgId}`;
                const res = await fetch(url, { headers });
                if (res.ok) {
                    const newMsgs: any[] = await res.json();
                    if (Array.isArray(newMsgs) && newMsgs.length > 0) {
                        const reply = newMsgs.find(
                            (m) => m.senderType === 'AI' || m.senderType === 'STAFF' || m.senderType === 'SYSTEM'
                        );
                        if (reply) {
                            pollingActiveRef.current = false;
                            setLoading(false);
                            await fetchChatHistory(convId);
                            if (voiceReplyEnabled && reply.contentOriginal) {
                                speakReply(reply.contentOriginal);
                            }
                            return;
                        }
                    }
                }
            } catch (err) {
                console.warn('Lỗi kiểm tra tin nhắn mới:', err);
            }

            attempts++;
            if (attempts < maxAttempts && pollingActiveRef.current) {
                pollingTimerRef.current = setTimeout(checkOnce, 1500);
            } else {
                pollingActiveRef.current = false;
                setLoading(false);
                await fetchChatHistory(convId);
            }
        };

        pollingTimerRef.current = setTimeout(checkOnce, 1500);
    };

    const handleSendMessage = async (e?: React.FormEvent, customText?: string) => {
        if (e) e.preventDefault();
        const textToSend = (customText ?? input).trim();
        if (!textToSend || loading || !conversationId) return;

        setInput('');
        setLoading(true);

        pollingActiveRef.current = false;
        if (pollingTimerRef.current) clearTimeout(pollingTimerRef.current);

        isAutoScrollEnabled.current = true;
        const tempId = Date.now();
        const optimisticMessage = {
            id: tempId,
            senderType: 'CUSTOMER',
            contentOriginal: textToSend,
            createdAt: new Date().toISOString(),
        };
        setMessages((prev) => [...prev, optimisticMessage]);
        setTimeout(() => scrollToBottom(true), 50);

        try {
            const headers = getAuthHeaders(true);
            const chatToken =
                typeof window !== 'undefined' ? sessionStorage.getItem(`chat_token_${conversationId}`) : null;
            if (chatToken) headers['X-Chat-Token'] = chatToken;
            const res = await fetch(`${API_BASE}/api/chat/send`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    conversationId,
                    message: textToSend,
                }),
            });

            if (res.ok) {
                const data = await res.json();
                if (data.chatToken) {
                    sessionStorage.setItem(`chat_token_${conversationId}`, data.chatToken);
                }
                const shortSubject =
                    textToSend.length > 80 ? `${textToSend.slice(0, 77).trim()}...` : textToSend;
                setSessions((prev) => {
                    const existing = prev.find((s) => s.conversationId === conversationId);
                    const nextSubject =
                        !existing ||
                        !existing.subject ||
                        existing.subject.startsWith('Phiên Live Chat') ||
                        existing.subject === 'Hội thoại hỗ trợ trực tuyến'
                            ? shortSubject
                            : existing.subject;
                    const updated: ChatSession = existing
                        ? { ...existing, subject: nextSubject, status: 'OPEN' }
                        : {
                              conversationId,
                              ticketId: data.ticketId,
                              ticketCode: data.ticketCode || conversationId,
                              subject: nextSubject,
                              status: 'OPEN',
                              channel: 'LIVECHAT',
                              createdAt: new Date().toISOString(),
                          };
                    return [updated, ...prev.filter((s) => s.conversationId !== conversationId)];
                });
                const custMsgId = data.customerMessageId || tempId;
                pollForReply(conversationId, custMsgId);
            } else {
                setLoading(false);
                setMessages((prev) => [
                    ...prev,
                    {
                        id: Date.now() + 1,
                        senderType: 'SYSTEM',
                        contentOriginal:
                            'Hệ thống hỗ trợ đang bận, yêu cầu của bạn đã được chuyển vào hàng đợi xử lý.',
                        createdAt: new Date().toISOString(),
                    },
                ]);
            }
        } catch {
            setLoading(false);
            setMessages((prev) => [
                ...prev,
                {
                    id: Date.now() + 1,
                    senderType: 'SYSTEM',
                    contentOriginal: 'Không thể kết nối máy chủ chat. Vui lòng thử lại sau giây lát.',
                    createdAt: new Date().toISOString(),
                },
            ]);
        }
    };

    const handleEscalateToHuman = async () => {
        if (!conversationId) return;
        setLoading(true);

        try {
            const headers = getAuthHeaders(true);
            const chatToken =
                typeof window !== 'undefined' ? sessionStorage.getItem(`chat_token_${conversationId}`) : null;
            if (chatToken) headers['X-Chat-Token'] = chatToken;
            const res = await fetch(`${API_BASE}/api/chat/escalate`, {
                method: 'POST',
                headers,
                body: JSON.stringify({
                    conversationId,
                    reason: 'Khách hàng chủ động yêu cầu gặp Chuyên viên hỗ trợ qua Livechat',
                }),
            });

            if (res.ok) {
                setNeedHumanSupport(true);
                setSessions((prev) => {
                    if (prev.some((s) => s.conversationId === conversationId)) {
                        return prev.map((s) =>
                            s.conversationId === conversationId ? { ...s, status: 'ESCALATED' } : s
                        );
                    }
                    return [
                        {
                            conversationId,
                            ticketCode: conversationId,
                            subject: 'Yêu cầu gặp chuyên viên trực tiếp',
                            status: 'ESCALATED',
                            channel: 'LIVECHAT',
                            createdAt: new Date().toISOString(),
                        },
                        ...prev,
                    ];
                });
                setMessages((prev) => [
                    ...prev,
                    {
                        id: Date.now(),
                        senderType: 'SYSTEM',
                        contentOriginal:
                            'Đã chuyển tiếp yêu cầu tới Chuyên viên hỗ trợ trực ca. Chuyên viên sẽ phản hồi bạn trong giây lát.',
                        createdAt: new Date().toISOString(),
                    },
                ]);
            }
        } catch (err) {
            console.error('Lỗi khi chuyển chuyên viên:', err);
        } finally {
            setLoading(false);
        }
    };

    const copyChatId = () => {
        navigator.clipboard?.writeText(conversationId);
        setCopied(true);
        setTimeout(() => setCopied(false), 1800);
    };

    if (!userAccount) return null;

    return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10 space-y-6">
            {/* TOP HEADER ROW */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                    <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight">
                        Live Chat 24/7
                    </h1>
                    <p className="text-[14px] text-[#64748B] mt-1">
                        Trò chuyện trực tuyến cùng Trợ lý AI LotusCare và kết nối chuyên viên bất cứ lúc nào.
                    </p>
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                    {conversationId && (
                        <button
                            type="button"
                            onClick={copyChatId}
                            title="Sao chép mã phiên chat"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-[#0B1B34] text-[13px] font-medium transition-colors cursor-pointer"
                        >
                            <span className="font-mono font-semibold text-[#475569]">{conversationId}</span>
                            {copied ? <Check size={13.5} className="text-[#10B981]" /> : <Copy size={13.5} className="text-slate-400" />}
                        </button>
                    )}

                    <a
                        href="tel:19006868"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#0B1C34] hover:bg-[#162B4D] text-white text-[13px] font-semibold transition-colors"
                    >
                        <PhoneCall size={13.5} />
                        <span>1900 6868</span>
                    </a>

                    <button
                        type="button"
                        onClick={() => handleStartNewChat()}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13px] font-semibold shadow-sm transition-colors cursor-pointer"
                    >
                        <Plus size={14} />
                        <span>Hội thoại mới</span>
                    </button>
                </div>
            </div>

            {/* 2-COLUMN CHAT SHELL */}
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_16px_-6px_rgba(15,23,42,0.06)] flex h-[72vh] min-h-[540px] overflow-hidden relative">
                {/* LEFT COLUMN: SESSIONS LIST */}
                <aside
                    className={`${
                        sidebarOpen
                            ? 'flex absolute inset-y-0 left-0 z-20 w-72 shadow-xl md:static md:shadow-none md:w-64 lg:w-72'
                            : 'hidden'
                    } border-r border-slate-200/80 flex-col bg-[#F8FAFC] h-full min-h-0 shrink-0`}
                >
                    <div className="px-4 py-3.5 border-b border-slate-200/80 flex items-center justify-between bg-white shrink-0">
                        <div className="flex items-center gap-2">
                            <Clock size={15} className="text-[#2563EB]" />
                            <span className="text-[13.5px] font-bold text-[#0B1B34]">Lịch sử hội thoại</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => handleStartNewChat()}
                                className="px-2.5 py-1 rounded-lg bg-[#EEF4FE] hover:bg-[#E1ECFE] text-[#2563EB] text-[12px] font-semibold transition flex items-center gap-1 cursor-pointer"
                                title="Tạo cuộc hội thoại mới"
                            >
                                <Plus size={13} />
                                <span>Mới</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setSidebarOpen(false)}
                                className="p-1.5 rounded-lg text-slate-400 hover:text-[#0B1B34] hover:bg-slate-100 transition cursor-pointer"
                                title="Ẩn danh sách"
                            >
                                <PanelLeftClose size={15} />
                            </button>
                        </div>
                    </div>

                    <div className="flex-1 min-h-0 overflow-y-auto p-2.5 space-y-1.5">
                        {loadingSessions ? (
                            <div className="p-4 text-center text-[13px] text-[#64748B]">
                                Đang tải lịch sử hội thoại...
                            </div>
                        ) : sessions.length === 0 ? (
                            <div className="p-4 text-center text-[13px] text-[#64748B]">
                                Chưa có cuộc trò chuyện nào trước đó.
                            </div>
                        ) : (
                            sessions.map((s) => {
                                const isActive = s.conversationId === conversationId;
                                return (
                                    <button
                                        key={s.conversationId}
                                        type="button"
                                        onClick={() => {
                                            pollingActiveRef.current = false;
                                            if (pollingTimerRef.current) clearTimeout(pollingTimerRef.current);
                                            setLoading(false);
                                            setConversationId(s.conversationId);
                                            fetchChatHistory(s.conversationId);
                                            isAutoScrollEnabled.current = true;
                                        }}
                                        className={`w-full p-3 rounded-xl text-left transition flex items-start justify-between gap-2 cursor-pointer border ${
                                            isActive
                                                ? 'bg-[#E3ECFD] border-[#D2E1FC] text-[#0B1B34]'
                                                : 'bg-transparent border-transparent hover:bg-white hover:border-slate-200/80 text-[#334155]'
                                        }`}
                                    >
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <MessageSquare
                                                    size={13}
                                                    className={isActive ? 'text-[#2563EB]' : 'text-slate-400'}
                                                />
                                                <span className="font-mono text-[12.5px] font-bold truncate">
                                                    {s.ticketCode || s.conversationId}
                                                </span>
                                            </div>
                                            <div className="text-[12px] text-[#526077] truncate mt-0.5">
                                                {s.subject || 'Phiên hỗ trợ trực tuyến'}
                                            </div>
                                            {s.createdAt && (
                                                <div className="text-[11px] text-[#64748B] mt-1">
                                                    {new Date(s.createdAt).toLocaleDateString('vi-VN')}{' '}
                                                    {new Date(s.createdAt).toLocaleTimeString('vi-VN', {
                                                        hour: '2-digit',
                                                        minute: '2-digit',
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                        <ChevronRight
                                            size={14}
                                            className={`shrink-0 mt-0.5 ${isActive ? 'text-[#2563EB]' : 'text-slate-300'}`}
                                        />
                                    </button>
                                );
                            })
                        )}
                    </div>
                </aside>

                {/* RIGHT COLUMN: ACTIVE CONVERSATION */}
                <div className="flex-1 flex flex-col h-full min-w-0 min-h-0 bg-white relative">
                    {/* Chat Header */}
                    <div className="px-4 sm:px-5 py-3.5 bg-white border-b border-slate-200/80 flex items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-3 min-w-0">
                            {!sidebarOpen && (
                                <button
                                    type="button"
                                    onClick={() => setSidebarOpen(true)}
                                    className="p-1.5 rounded-lg border border-slate-200 hover:bg-[#F4F7FB] text-[#475569] transition cursor-pointer"
                                    title="Mở danh sách phiên chat"
                                >
                                    <PanelLeftOpen size={16} />
                                </button>
                            )}

                            <div className="relative shrink-0">
                                {needHumanSupport ? (
                                    <div className="w-9 h-9 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-[#059669]">
                                        <Headphones size={18} />
                                    </div>
                                ) : (
                                    <div className="w-9 h-9 rounded-xl bg-[#EEF4FE] border border-[#D2E1FC] flex items-center justify-center p-1">
                                        <SupportMascot size="sm" showHalo={false} />
                                    </div>
                                )}
                                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-[#10B981] ring-2 ring-white" />
                            </div>

                            <div className="min-w-0">
                                <div className="flex items-center gap-2">
                                    <h2 className="font-bold text-[14.5px] text-[#0B1B34] truncate">
                                        {needHumanSupport ? 'Chuyên viên hỗ trợ LotusCare' : 'Trợ lý AI LotusCare'}
                                    </h2>
                                    <span className="hidden lg:inline-flex text-[11px] font-semibold px-2 py-0.5 rounded-md bg-emerald-50 text-[#059669] shrink-0">
                                        {needHumanSupport ? 'Chuyên viên đang hỗ trợ' : 'Trực tuyến'}
                                    </span>
                                </div>
                                <p className="text-[12px] text-[#64748B] truncate">
                                    Mã hội thoại: <span className="font-mono font-semibold text-[#334155]">{conversationId}</span>
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => fetchChatHistory(conversationId)}
                                className="p-2 rounded-lg border border-slate-200 hover:bg-[#F4F7FB] text-[#64748B] hover:text-[#0B1B34] transition cursor-pointer"
                                title="Làm mới lịch sử chat"
                            >
                                <RefreshCw size={14} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                            </button>

                            {!needHumanSupport && (
                                <button
                                    type="button"
                                    onClick={handleEscalateToHuman}
                                    disabled={loading}
                                    title="Chuyển sang gặp chuyên viên hỗ trợ"
                                    className="px-2.5 lg:px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-[#EEF4FE] hover:border-blue-200 text-[#0B1B34] hover:text-[#2563EB] text-[12.5px] font-semibold transition inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                                >
                                    <Headphones size={13.5} />
                                    <span className="hidden lg:inline">Gặp chuyên viên</span>
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => setVoiceReplyEnabled(!voiceReplyEnabled)}
                                className={`p-2 rounded-lg transition cursor-pointer ${
                                    voiceReplyEnabled
                                        ? 'bg-[#EEF4FE] text-[#2563EB]'
                                        : 'bg-[#F4F7FB] text-slate-400 hover:text-[#475569]'
                                }`}
                                title={voiceReplyEnabled ? 'Tắt đọc phản hồi bằng giọng nói' : 'Bật đọc phản hồi bằng giọng nói'}
                            >
                                {voiceReplyEnabled ? <Volume2 size={15} /> : <VolumeX size={15} />}
                            </button>
                        </div>
                    </div>

                    {/* Messages Area */}
                    <div
                        ref={chatContainerRef}
                        onScroll={handleScroll}
                        className="flex-1 min-h-0 p-4 sm:p-6 overflow-y-auto space-y-4 bg-[#F4F7FB]/70 relative"
                    >
                        {showScrollBottom && (
                            <button
                                type="button"
                                onClick={() => scrollToBottom(true)}
                                className="sticky top-2 float-right px-3.5 py-1.5 rounded-full bg-[#0B1C34] hover:bg-[#172C4D] text-white shadow-md transition inline-flex items-center gap-1 text-[12px] font-semibold z-20 cursor-pointer"
                            >
                                <ChevronDown size={14} />
                                <span>Mới nhất</span>
                            </button>
                        )}

                        {messages.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-5 max-w-lg mx-auto">
                                <div className="w-14 h-14 rounded-2xl bg-[#EEF4FE] border border-[#D2E1FC] flex items-center justify-center">
                                    <SupportMascot size="lg" />
                                </div>
                                <div>
                                    <h3 className="text-[17px] font-bold text-[#0B1B34]">
                                        Xin chào! LotusCare có thể giúp gì cho bạn?
                                    </h3>
                                    <p className="text-[13.5px] text-[#526077] mt-1.5 leading-relaxed">
                                        Gửi câu hỏi, mã đơn hàng (DH-...) hoặc số Serial thiết bị để được tra cứu và hỗ trợ ngay lập tức.
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full pt-1">
                                    {SAMPLE_QUESTIONS.map((q) => (
                                        <button
                                            key={q}
                                            type="button"
                                            onClick={() => handleSendMessage(undefined, q)}
                                            className="p-3.5 rounded-xl bg-white border border-slate-200/80 hover:border-blue-300 hover:bg-[#EEF4FE]/60 text-left text-[13px] font-medium text-[#334155] hover:text-[#0B1B34] transition cursor-pointer"
                                        >
                                            {q}
                                        </button>
                                    ))}
                                </div>
                            </div>
                        ) : (
                            messages.map((m, idx) => {
                                const isUser = m.senderType === 'CUSTOMER';
                                const isSystem = m.senderType === 'SYSTEM';
                                const isStaff = m.senderType === 'STAFF';

                                if (isSystem) {
                                    return (
                                        <div key={m.id || idx} className="flex justify-center">
                                            <div className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#E3ECFD] border border-[#D2E1FC] text-[#0B1B34] text-[12.5px] font-medium max-w-lg">
                                                <Bell size={13.5} className="text-[#2563EB] shrink-0" />
                                                <span>{m.contentOriginal || m.content || m.message}</span>
                                            </div>
                                        </div>
                                    );
                                }

                                return (
                                    <div
                                        key={m.id || idx}
                                        className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
                                    >
                                        {!isUser && (
                                            <div className="w-8 h-8 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center shrink-0">
                                                {isStaff ? (
                                                    <Headphones size={15} className="text-[#059669]" />
                                                ) : (
                                                    <SupportMascot size="sm" showHalo={false} />
                                                )}
                                            </div>
                                        )}
                                        <div
                                            className={`max-w-[80%] rounded-2xl px-4 py-3 text-[13.5px] sm:text-[14px] leading-relaxed ${
                                                isUser
                                                    ? 'bg-[#2563EB] text-white rounded-tr-md shadow-xs'
                                                    : 'bg-white border border-slate-200/80 text-[#0B1B34] rounded-tl-md shadow-[0_1px_3px_rgba(15,23,42,0.03)]'
                                            }`}
                                        >
                                            <p className="whitespace-pre-line">
                                                {m.contentOriginal || m.content || m.message}
                                            </p>
                                            <span
                                                className={`block text-[10.5px] mt-1.5 ${
                                                    isUser ? 'text-blue-100 text-right' : 'text-[#64748B]'
                                                }`}
                                            >
                                                {m.createdAt
                                                    ? new Date(m.createdAt).toLocaleTimeString('vi-VN', {
                                                          hour: '2-digit',
                                                          minute: '2-digit',
                                                      })
                                                    : ''}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })
                        )}

                        {loading && (
                            <div className="flex items-start gap-2.5">
                                <div className="w-8 h-8 rounded-xl bg-white border border-slate-200/80 flex items-center justify-center shrink-0">
                                    <SupportMascot size="sm" showHalo={false} />
                                </div>
                                <div className="bg-white border border-slate-200/80 text-[#334155] rounded-2xl rounded-tl-md px-4 py-3 flex items-center gap-3">
                                    <div className="flex items-center gap-1.5">
                                        <span className="w-2 h-2 rounded-full bg-[#2563EB] animate-bounce [animation-delay:-0.3s]" />
                                        <span className="w-2 h-2 rounded-full bg-[#2563EB] animate-bounce [animation-delay:-0.15s]" />
                                        <span className="w-2 h-2 rounded-full bg-[#2563EB] animate-bounce" />
                                    </div>
                                    <span className="text-[13px] text-[#64748B] font-medium">
                                        Trợ lý AI đang chuẩn bị phản hồi...
                                    </span>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* Input Bar */}
                    <form
                        onSubmit={handleSendMessage}
                        className="p-3.5 bg-white border-t border-slate-200/80 flex items-center gap-2.5 shrink-0"
                    >
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            aria-label="Nhập tin nhắn hỗ trợ"
                            placeholder="Nhập câu hỏi, mã đơn hàng (DH-...) hoặc số Serial thiết bị..."
                            className="flex-1 px-4 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
                        />
                        <button
                            type="submit"
                            disabled={loading || !input.trim()}
                            className="px-5 py-2.5 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[14px] transition-colors inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-40"
                        >
                            <span>Gửi</span>
                            <Send size={14} />
                        </button>
                    </form>
                </div>
            </div>
        </div>
    );
}
