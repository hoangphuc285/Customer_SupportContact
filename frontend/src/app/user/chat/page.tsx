'use client';
import { API_BASE, getAuthHeaders } from '@/utils/api';

import GeminiLiveVoice from "@/components/GeminiLiveVoice";
import SupportMascot from "@/components/SupportMascot";
import { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { EditorialPageHeader } from '@/components/user/EditorialHeader';
import { useRouter } from 'next/navigation';
import {
    Send,
    Bot,
    User,
    Headphones,
    Sparkles,
    Copy,
    Check,
    ShieldAlert,
    ArrowLeft,
    PhoneCall,
    CheckCircle2,
    MessageSquare,
    Plus,
    Clock,
    ChevronRight,
    Volume2,
    VolumeX,
    PanelLeftClose,
    PanelLeftOpen,
    RefreshCw,
    ChevronDown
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
    const [voiceReplyEnabled, setVoiceReplyEnabled] = useState(true);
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
                behavior: smooth ? 'smooth' : 'auto'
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

    // Dọn dẹp polling khi component unmount
    useEffect(() => {
        return () => {
            pollingActiveRef.current = false;
            if (pollingTimerRef.current) clearTimeout(pollingTimerRef.current);
        };
    }, []);

    // Khởi tạo tài khoản
    useEffect(() => {
        const savedAccount = localStorage.getItem('user_account') || localStorage.getItem('user_info');
        if (!savedAccount) {
            router.push('/login');
            return;
        }

        const parsedAccount = JSON.parse(savedAccount);
        setUserAccount(parsedAccount);

        // Tải danh sách các phiên chat trước đó của người dùng
        fetchSessions(parsedAccount);
    }, [router]);

    // Tải danh sách phiên chat từ Backend
    const fetchSessions = async (account: any) => {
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

                // Nếu có session cũ thì chọn session mới nhất, nếu không tạo mới
                if (data.length > 0) {
                    const latest = data[0].conversationId;
                    setConversationId(latest);
                    fetchChatHistory(latest);
                } else {
                    handleStartNewChat(account);
                }
            } else {
                handleStartNewChat(account);
            }
        } catch (err) {
            console.error('Lỗi tải danh sách phiên chat:', err);
            handleStartNewChat(account);
        } finally {
            setLoadingSessions(false);
        }
    };

    // Tạo phiên chat mới
    const handleStartNewChat = async (accountOverride?: any) => {
        const acc = accountOverride || userAccount;
        const newConvId = `CHAT-${Date.now().toString().slice(-6)}`;
        setConversationId(newConvId);
        setMessages([]);
        setNeedHumanSupport(false);

        try {
            const res = await fetch(`${API_BASE}/api/chat/start`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    conversationId: newConvId,
                }),
            });
            const startData = await res.json().catch(() => null);
            if (startData?.chatToken) {
                sessionStorage.setItem(`chat_token_${newConvId}`, startData.chatToken);
            }

            // Cập nhật lại danh sách session
            setSessions(prev => [
                {
                    conversationId: newConvId,
                    ticketCode: newConvId,
                    subject: `Phiên Live Chat: ${newConvId}`,
                    status: 'OPEN',
                    channel: 'LIVECHAT',
                    createdAt: new Date().toISOString(),
                },
                ...prev.filter(s => s.conversationId !== newConvId),
            ]);
        } catch (err) {
            console.error('Lỗi bắt đầu phiên chat mới:', err);
        }
    };

    // Tải lịch sử tin nhắn của một phiên chat (luôn sắp xếp đúng thứ tự ID tăng dần)
    const fetchChatHistory = async (convId: string) => {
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
    };

    // Định kỳ đồng bộ tin nhắn ngầm (5 giây/lần) khi không trong trạng thái chờ tin nhắn
    useEffect(() => {
        if (!conversationId) return;

        const interval = setInterval(() => {
            if (!pollingActiveRef.current && !loading) {
                const headers = getAuthHeaders(false);
                const chatToken = typeof window !== 'undefined' ? sessionStorage.getItem(`chat_token_${conversationId}`) : null;
                if (chatToken) headers['X-Chat-Token'] = chatToken;
                fetch(`${API_BASE}/api/chat/history/${encodeURIComponent(conversationId)}`, { headers })
                    .then(res => res.ok ? res.json() : null)
                    .then(data => {
                        if (data && Array.isArray(data)) {
                            const sorted = [...data].sort((a, b) => (Number(a.id) || 0) - (Number(b.id) || 0));
                            setMessages(prev => {
                                if (sorted.length !== prev.length || (sorted.length > 0 && prev.length > 0 && sorted[sorted.length - 1].id !== prev[prev.length - 1].id)) {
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

    // Cuộn xuống tin nhắn mới nhất nếu người dùng đang ở cuối khung chat
    useEffect(() => {
        if (isAutoScrollEnabled.current) {
            scrollToBottom(true);
        }
    }, [messages, loading]);

    // Hàm Polling đợi câu trả lời từ Backend sau khi n8n xử lý xong
    const pollForReply = (convId: string, afterMsgId: number) => {
        pollingActiveRef.current = true;
        setLoading(true);

        let attempts = 0;
        const maxAttempts = 30; // 30 lần * 1.5s = 45s (đủ thời gian cho AI & RAG xử lý)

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
                        const reply = newMsgs.find(m => m.senderType === 'AI' || m.senderType === 'STAFF' || m.senderType === 'SYSTEM');
                        if (reply) {
                            // n8n đã hoàn tất và ghi vào DB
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
                console.warn('Lỗi kiểm tra tin nhắn mới từ n8n:', err);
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

        // Lần kiểm tra đầu tiên sau 1.5 giây
        pollingTimerRef.current = setTimeout(checkOnce, 1500);
    };

    // Gửi tin nhắn
    const handleSendMessage = async (e?: React.FormEvent, customText?: string) => {
        if (e) e.preventDefault();
        const textToSend = (customText ?? input).trim();
        if (!textToSend || loading || !conversationId) return;

        setInput('');
        setLoading(true);

        // Hủy polling cũ nếu có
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
            // Gửi lên Backend Spring Boot với JWT / X-Chat-Token
            const headers = getAuthHeaders(true);
            const chatToken = typeof window !== 'undefined' ? sessionStorage.getItem(`chat_token_${conversationId}`) : null;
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
                const custMsgId = data.customerMessageId || tempId;
                pollForReply(conversationId, custMsgId);
            } else {
                setLoading(false);
                setMessages((prev) => [
                    ...prev,
                    {
                        id: Date.now() + 1,
                        senderType: 'SYSTEM',
                        contentOriginal: 'Hệ thống hỗ trợ đang bận, yêu cầu của bạn đã được chuyển vào hàng đợi xử lý.',
                        createdAt: new Date().toISOString(),
                    },
                ]);
            }
        } catch (err) {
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

    // Yêu cầu gặp nhân viên (Luồng L06 Escalation)
    const handleEscalateToHuman = async () => {
        if (!conversationId) return;
        setLoading(true);

        try {
            const headers = getAuthHeaders(true);
            const chatToken = typeof window !== 'undefined' ? sessionStorage.getItem(`chat_token_${conversationId}`) : null;
            if (chatToken) headers['X-Chat-Token'] = chatToken;
            const res = await fetch(`${API_BASE}/api/chat/escalate`, {
                method: 'POST',
                headers,
                body: JSON.stringify({ 
                    conversationId, 
                    reason: 'Khách hàng chủ động yêu cầu gặp Chuyên viên hỗ trợ qua Livechat' 
                }),
            });

            if (res.ok) {
                setNeedHumanSupport(true);
                setMessages((prev) => [
                    ...prev,
                    {
                        id: Date.now(),
                        senderType: 'SYSTEM',
                        contentOriginal: 'Đã kích hoạt chuyển tiếp tới Chuyên viên CSKH trực ca. Chuyên viên sẽ phản hồi bạn trong giây lát.',
                        createdAt: new Date().toISOString(),
                    },
                ]);
            }
        } catch (err) {
            console.error('Lỗi khi leo thang cuộc gọi:', err);
        } finally {
            setLoading(false);
        }
    };

    const speakReply = (text: string) => {
        if (!voiceReplyEnabled || !text || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
        window.speechSynthesis.cancel();
        const utterance = new SpeechSynthesisUtterance(text);
        utterance.lang = 'vi-VN';
        utterance.rate = 1;
        window.speechSynthesis.speak(utterance);
    };

    const copyChatId = () => {
        navigator.clipboard.writeText(conversationId);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    // Gợi ý câu hỏi chung chuẩn (không chứa mã đơn hàng mẫu cố định)
    const sampleQuestions = [
        'Chính sách đổi trả và hoàn tiền của cửa hàng như thế nào?',
        'Tôi cần kiểm tra thông tin bảo hành cho sản phẩm đã mua.',
        'Tôi muốn khiếu nại về dịch vụ giao hàng hoặc đóng gói.',
        'Tôi cần gặp trực tiếp chuyên viên chăm sóc khách hàng.',
    ];

    if (!userAccount) return null;

    return (
        <div className="pb-12 page-enter">
            <EditorialPageHeader
                crumb="Live Chat"
                badge="Hỗ trợ trực tuyến 24/7"
                badgeIcon={MessageSquare}
                title="Live Support &"
                accentTitle="Trợ lý AI 24/7."
                description="Tự động phân tích yêu cầu, tra cứu đơn hàng tức thì và kết nối chuyên viên CSKH khi cần."
                actions={
                    <>
                        <button
                            onClick={copyChatId}
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white border border-[#E5E7EB] hover:bg-[#F6F7F9] text-[#0F1115] text-[12.5px] font-medium transition-colors cursor-pointer"
                            title="Sao chép mã phiên chat"
                        >
                            <span className="font-mono text-[11.5px] text-[#5C606C]">{conversationId}</span>
                            {copied ? <Check size={13} className="text-[#059669]" /> : <Copy size={13} className="text-[#6B707B]" />}
                        </button>
                        <a
                            href="tel:19006868"
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F1115] hover:bg-[#23262F] text-white text-[12.5px] font-semibold transition-colors"
                        >
                            <PhoneCall size={13} />
                            <span>1900 6868</span>
                        </a>
                    </>
                }
            />

            <div className="px-6 sm:px-10 lg:px-14 pt-6">
            {/* KHUNG CHAT HAI CỘT: DANH SÁCH PHIÊN CHAT + KHUNG HỘI THOẠI HIỆN TẠI */}
            <div className="bg-white rounded-[18px] border border-[#EAECEF] shadow-[0_20px_50px_-24px_rgba(15,17,21,0.12)] flex flex-row h-[74vh] min-h-[540px] overflow-hidden relative">
                
                {/* CỘT BÊN TRÁI: LỊCH SỬ CÁC PHIÊN CHAT */}
                <div className={`${sidebarOpen ? 'w-72 sm:w-80 flex' : 'hidden'} border-r border-[#EAECEF] flex-col bg-[#FCFCFD] h-full min-h-0 shrink-0 transition-all duration-200`}>
                    {/* Header cột lịch sử */}
                    <div className="p-3.5 border-b border-[#EAECEF] flex items-center justify-between bg-white shrink-0">
                        <div className="flex items-center gap-2">
                            <Clock size={16} className="text-[#5B3DF5]" />
                            <span className="text-xs font-bold text-slate-800">Lịch Sử Hội Thoại</span>
                        </div>
                        <div className="flex items-center gap-1">
                            <button
                                type="button"
                                onClick={() => handleStartNewChat()}
                                className="px-2.5 py-1 rounded-lg bg-[#5B3DF5] hover:bg-[#4C30DC] text-white text-[11px] font-bold transition flex items-center gap-1 shadow-xs cursor-pointer"
                                title="Tạo cuộc hội thoại mới"
                            >
                                <Plus size={13} />
                                <span>Mới</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setSidebarOpen(false)}
                                className="p-1 rounded-lg text-slate-400 hover:text-[#5C606C] hover:bg-slate-100 transition"
                                title="Ẩn danh sách"
                            >
                                <PanelLeftClose size={15} />
                            </button>
                        </div>
                    </div>

                    {/* Danh sách các phiên trò chuyện */}
                    <div className="flex-1 min-h-0 overflow-y-auto p-2 space-y-1.5">
                        {loadingSessions ? (
                            <div className="p-4 text-center text-xs text-slate-400">
                                Đang tải danh sách...
                            </div>
                        ) : sessions.length === 0 ? (
                            <div className="p-4 text-center text-xs text-slate-400">
                                Chưa có phiên trò chuyện nào trước đó.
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
                                        className={`w-full p-2.5 rounded-xl text-left transition flex items-start justify-between gap-2 cursor-pointer ${
                                            isActive
                                                ? 'bg-[#F4F3FF] border border-[#DDD6FE] text-indigo-950 font-bold shadow-xs'
                                                : 'hover:bg-white border border-transparent hover:border-[#EAECEF] text-slate-700'
                                        }`}
                                    >
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-1.5">
                                                <MessageSquare size={13} className={isActive ? 'text-[#5B3DF5]' : 'text-slate-400'} />
                                                <span className="font-mono text-xs truncate">
                                                    {s.ticketCode || s.conversationId}
                                                </span>
                                            </div>
                                            <div className="text-[10px] text-slate-500 truncate mt-0.5">
                                                {s.subject || 'Phiên hỗ trợ trực tuyến'}
                                            </div>
                                            {s.createdAt && (
                                                <div className="text-[9px] text-slate-400 mt-1">
                                                    {new Date(s.createdAt).toLocaleDateString('vi-VN')} {new Date(s.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                                </div>
                                            )}
                                        </div>
                                        <ChevronRight size={14} className={isActive ? 'text-[#5B3DF5]' : 'text-slate-300'} />
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* CỘT BÊN PHẢI: GIAO DIỆN CHAT HIỆN TẠI */}
                <div className="flex-1 flex flex-col h-full min-w-0 min-h-0 bg-white relative">
                    {/* Thanh tiêu đề phiên chat */}
                    <div className="px-4 py-3 bg-[#FCFCFD]/80 border-b border-[#EAECEF] flex items-center justify-between gap-3 shrink-0">
                        <div className="flex items-center gap-3">
                            {!sidebarOpen && (
                                <button
                                    type="button"
                                    onClick={() => setSidebarOpen(true)}
                                    className="p-1.5 rounded-lg border border-[#EAECEF] hover:bg-white text-[#5C606C] transition"
                                    title="Mở danh sách phiên chat"
                                >
                                    <PanelLeftOpen size={16} />
                                </button>
                            )}

                            <div className="relative">
                                {needHumanSupport ? (
                                    <div className="w-9 h-9 rounded-full bg-emerald-100 border border-emerald-300 flex items-center justify-center text-emerald-700 font-bold text-xs">
                                        CSKH
                                    </div>
                                ) : (
                                    <div className="w-9 h-9 rounded-2xl bg-sky-100 border border-sky-200 flex items-center justify-center p-1 shadow-xs">
                                        <SupportMascot size="sm" showHalo={false} />
                                    </div>
                                )}
                                <span className="absolute -bottom-0.5 -right-0.5 w-2.5 h-2.5 rounded-full bg-emerald-500 ring-2 ring-white" />
                            </div>

                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="font-semibold text-xs sm:text-sm text-[#0F1115] leading-none">
                                        {needHumanSupport ? 'Chuyên Viên CSKH Lotus' : 'Trợ Lý Hỗ Trợ Trực Tuyến'}
                                    </h3>
                                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                                        {needHumanSupport ? 'Tiếp quản' : 'Trực tuyến 24/7'}
                                    </span>
                                </div>
                                <p className="text-[10px] text-slate-500 mt-0.5">
                                    Phiên: <strong className="font-mono text-slate-700">{conversationId}</strong>
                                </p>
                            </div>
                        </div>

                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                onClick={() => fetchChatHistory(conversationId)}
                                className="p-1.5 rounded-xl border border-[#EAECEF] hover:bg-white text-[#5C606C] transition"
                                title="Làm mới lịch sử chat"
                            >
                                <RefreshCw size={14} className={loading ? 'animate-spin text-[#5B3DF5]' : ''} />
                            </button>
                            {!needHumanSupport && (
                                <button
                                    type="button"
                                    onClick={handleEscalateToHuman}
                                    disabled={loading}
                                    className="px-2.5 py-1.5 rounded-xl border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                                >
                                    <Headphones size={13} />
                                    <span className="hidden sm:inline">Gặp nhân viên</span>
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setVoiceReplyEnabled(!voiceReplyEnabled)}
                                className={`p-1.5 rounded-xl transition ${
                                    voiceReplyEnabled ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-400'
                                }`}
                                title={voiceReplyEnabled ? 'Tắt đọc âm thanh' : 'Bật đọc âm thanh'}
                            >
                                {voiceReplyEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
                            </button>
                        </div>
                    </div>

                    {/* VÙNG HIỂN THỊ TIN NHẮN */}
                    <div
                        ref={chatContainerRef}
                        onScroll={handleScroll}
                        className="flex-1 min-h-0 p-4 sm:p-5 overflow-y-auto space-y-4 bg-[#FCFCFD]/40 relative"
                    >
                        {showScrollBottom && (
                            <button
                                type="button"
                                onClick={() => scrollToBottom(true)}
                                className="sticky top-2 float-right px-3 py-1.5 rounded-full bg-[#5B3DF5] hover:bg-[#4C30DC] text-white shadow-md transition flex items-center gap-1 text-xs font-semibold z-20 cursor-pointer"
                            >
                                <ChevronDown size={14} />
                                <span>Cuộn xuống mới nhất</span>
                            </button>
                        )}
                        {messages.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-center p-6 space-y-4 max-w-md mx-auto">
                                <div className="w-14 h-14 rounded-[18px] bg-sky-100/80 border border-sky-200 flex items-center justify-center shadow-xs">
                                    <SupportMascot size="lg" />
                                </div>
                                <div>
                                    <h4 className="text-sm font-semibold text-[#0F1115]">Xin chào! Bạn cần hỗ trợ vấn đề gì hôm nay?</h4>
                                    <p className="text-xs text-[#5C606C] mt-1.5 leading-relaxed">
                                        Hãy gửi câu hỏi, mã đơn hàng hoặc số serial thiết bị cần kiểm tra. Yêu cầu của bạn sẽ được tiếp nhận và phân loại hỗ trợ tự động.
                                    </p>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 w-full pt-2">
                                    {sampleQuestions.map((q, idx) => (
                                        <button
                                            key={idx}
                                            type="button"
                                            onClick={() => handleSendMessage(undefined, q)}
                                            className="p-2.5 rounded-xl bg-white border border-[#EAECEF] hover:border-indigo-400 hover:bg-[#F4F3FF]/50 text-left text-xs font-medium text-slate-700 transition"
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
                                const isAI = m.senderType === 'AI' || m.senderType === 'BOT';
                                return (
                                    <div
                                        key={m.id || idx}
                                        className={`flex items-start gap-2.5 ${isUser ? 'flex-row-reverse' : ''}`}
                                    >
                                        {!isUser && (
                                            <div className="w-7 h-7 rounded-xl bg-sky-50 border border-sky-200 p-0.5 flex items-center justify-center shrink-0 text-xs font-bold shadow-xs">
                                                {isSystem ? '🔔' : m.senderType === 'STAFF' ? '🎧' : <SupportMascot size="sm" showHalo={false} />}
                                            </div>
                                        )}
                                        <div className={`max-w-[80%] rounded-2xl p-3 text-xs sm:text-sm leading-relaxed shadow-xs ${
                                            isUser 
                                                ? 'bg-slate-900 text-white font-medium rounded-tr-none' 
                                                : isSystem 
                                                    ? 'bg-amber-50 border border-amber-200 text-amber-900 font-medium' 
                                                    : 'bg-white border border-[#EAECEF] text-slate-800 rounded-tl-none'
                                        }`}>
                                            <p className="whitespace-pre-line">{m.contentOriginal || m.content || m.message}</p>
                                            
                                            <span className={`block text-[10px] mt-1 ${isUser ? 'text-slate-400 text-right' : 'text-slate-400'}`}>
                                                {m.createdAt ? new Date(m.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' }) : ''}
                                            </span>
                                        </div>
                                    </div>
                                );
                            })
                        )}
                        {loading && (
                            <div className="flex items-start gap-2.5">
                                <div className="w-7 h-7 rounded-xl bg-sky-50 border border-sky-200 p-0.5 flex items-center justify-center shrink-0 text-xs font-bold shadow-xs">
                                    <SupportMascot size="sm" showHalo={false} />
                                </div>
                                <div className="bg-white border border-[#EAECEF] text-slate-700 rounded-2xl rounded-tl-none p-3 shadow-xs flex items-center gap-3">
                                    <div className="flex items-center gap-1.5 py-1">
                                        <span className="w-2 h-2 rounded-full bg-[#5B3DF5] animate-bounce [animation-delay:-0.3s]" />
                                        <span className="w-2 h-2 rounded-full bg-[#5B3DF5] animate-bounce [animation-delay:-0.15s]" />
                                        <span className="w-2 h-2 rounded-full bg-[#5B3DF5] animate-bounce" />
                                    </div>
                                    <span className="text-xs text-slate-500 font-medium">
                                        Trợ lý AI đang chuẩn bị phản hồi...
                                    </span>
                                </div>
                            </div>
                        )}
                        <div ref={messagesEndRef} />
                    </div>

                    {/* GEMINI LIVE VOICE */}
                    <div className="px-4 py-2 bg-slate-100/60 border-t border-[#EAECEF]">
                        <GeminiLiveVoice conversationId={conversationId} customerId={userAccount?.customerId} />
                    </div>

                    {/* KHUNG NHẬP TIN NHẮN */}
                    <form onSubmit={handleSendMessage} className="p-3 bg-white border-t border-[#EAECEF] flex items-center gap-2">
                        <input
                            type="text"
                            value={input}
                            onChange={(e) => setInput(e.target.value)}
                            placeholder="Nhập nội dung cần hỗ trợ (câu hỏi, mã đơn, số serial máy)..."
                            className="flex-1 px-4 py-2.5 bg-[#FCFCFD] border border-[#EAECEF] rounded-xl text-xs sm:text-sm text-[#0F1115] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-[#5B3DF5] transition font-medium"
                        />
                        <button
                            type="submit"
                            disabled={loading || !input.trim()}
                            className="px-4 py-2.5 rounded-xl bg-[#5B3DF5] hover:bg-[#4C30DC] active:bg-indigo-800 text-white font-bold text-xs sm:text-sm transition flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-40"
                        >
                            <span>Gửi</span>
                            <Send size={14} />
                        </button>
                    </form>
                </div>
            </div>
            </div>
        </div>
    );
}
