'use client';

import { useState, useEffect, useRef } from 'react';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import {
    MessageSquare,
    Send,
    User,
    Bot,
    Headphones,
    RefreshCw,
    Copy,
    Check,
    Search,
} from 'lucide-react';
import { PageHeader, StatusBadge, wsBtn } from '@/components/workspace/ui';

export default function StaffChatPage() {
    const [conversations, setConversations] = useState<any[]>([]);
    const [selectedChat, setSelectedChat] = useState<any>(null);
    const [chatHistory, setChatHistory] = useState<any[]>([]);
    const [replyText, setReplyText] = useState('');
    const [loading, setLoading] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [copiedId, setCopiedId] = useState(false);
    const messagesEndRef = useRef<HTMLDivElement>(null);

    const fetchConversations = async () => {
        try {
            const res = await fetch(`${API_BASE}/api/chat/staff/conversations`, { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setConversations(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Lỗi tải danh sách hội thoại:', err);
        }
    };

    useEffect(() => {
        fetchConversations();
        const interval = setInterval(fetchConversations, 3000);
        return () => clearInterval(interval);
    }, []);

    const fetchHistory = async (convId: string) => {
        try {
            const res = await fetch(`${API_BASE}/api/chat/history/${convId}`, { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setChatHistory(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Lỗi tải lịch sử nhắn tin:', err);
        }
    };

    useEffect(() => {
        if (!selectedChat) return;
        fetchHistory(selectedChat.conversationId);
        const interval = setInterval(() => fetchHistory(selectedChat.conversationId), 3000);
        return () => clearInterval(interval);
    }, [selectedChat]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [chatHistory]);

    const handleSelectChat = (chat: any) => {
        setSelectedChat(chat);
        fetchHistory(chat.conversationId);
    };

    const handleCopyConvId = (id: string) => {
        navigator.clipboard.writeText(id);
        setCopiedId(true);
        setTimeout(() => setCopiedId(false), 1800);
    };

    const handleSendReply = async (e?: React.FormEvent) => {
        if (e) e.preventDefault();
        if (!replyText.trim() || !selectedChat || loading) return;
        const textToSend = replyText.trim();
        setReplyText('');
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/chat/message`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    conversationId: selectedChat.conversationId,
                    senderType: 'STAFF',
                    message: textToSend,
                }),
            });
            if (res.ok) await fetchHistory(selectedChat.conversationId);
            else alert('Không thể gửi tin nhắn. Vui lòng kiểm tra lại kết nối.');
        } catch (err) {
            console.error('Lỗi khi gửi tin nhắn:', err);
        } finally {
            setLoading(false);
        }
    };

    const quickReplies = [
        'Chào bạn, chuyên viên CSKH đã tiếp nhận. Bạn cần hỗ trợ gì ạ?',
        'Dạ bạn vui lòng chờ giây lát, mình đang kiểm tra hệ thống giúp bạn nhé.',
        'Vấn đề của bạn đã được ghi nhận vào Ticket xử lý chi tiết.',
        'Cảm ơn bạn đã liên hệ với trung tâm hỗ trợ CSKH!',
    ];

    const filteredConversations = conversations.filter((c) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            String(c.conversationId || '').toLowerCase().includes(q) ||
            String(c.ticketCode || '').toLowerCase().includes(q) ||
            String(c.customerName || '').toLowerCase().includes(q) ||
            String(c.customerEmail || '').toLowerCase().includes(q)
        );
    });

    return (
        <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 h-[calc(100vh-1rem)] flex flex-col gap-4">
            <PageHeader
                icon={MessageSquare}
                title="Live Chat CSKH"
                meta={<StatusBadge dot tone="success">Thời gian thực</StatusBadge>}
                subtitle="Tiếp nhận và tương tác trực tiếp với khách hàng chuyển tiếp từ AI Bot."
                actions={
                    <button type="button" onClick={fetchConversations} className={wsBtn.secondary}>
                        <RefreshCw size={14} />
                        <span>Làm mới</span>
                    </button>
                }
            />

            <div className="flex-1 min-h-0 flex flex-col md:flex-row bg-white rounded-xl border border-[#E5E7EB] overflow-hidden">
                {/* Left pane: conversation queue */}
                <div className="w-full md:w-80 border-b md:border-b-0 md:border-r border-[#E5E7EB] flex flex-col bg-[#FCFCFD]">
                    <div className="p-3.5 border-b border-[#E5E7EB] space-y-2.5 bg-white">
                        <div className="flex items-center justify-between text-[12px]">
                            <span className="font-medium text-[#6B7280]">Phiên chờ hỗ trợ</span>
                            <span className="font-semibold text-[#111827] tabular-nums">{conversations.length}</span>
                        </div>
                        <div className="relative">
                            <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
                            <input
                                type="text"
                                placeholder="Tìm mã phiên, khách hàng..."
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="w-full bg-[#F9FAFB] border border-[#E5E7EB] rounded-lg pl-8 pr-3 py-1.5 text-[12.5px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2563EB] focus:bg-white"
                            />
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto divide-y divide-[#F0F1F3]">
                        {filteredConversations.length === 0 ? (
                            <div className="py-12 px-4 text-center space-y-1">
                                <MessageSquare size={22} className="mx-auto text-[#D1D5DB]" />
                                <p className="text-[13px] font-medium text-[#111827]">Chưa có phiên chat nào</p>
                                <p className="text-[12px] text-[#6B7280]">Khi khách yêu cầu gặp nhân viên, phiên sẽ hiện ở đây.</p>
                            </div>
                        ) : (
                            filteredConversations.map((chat) => {
                                const isSelected = selectedChat?.conversationId === chat.conversationId;
                                return (
                                    <button
                                        key={chat.conversationId}
                                        type="button"
                                        onClick={() => handleSelectChat(chat)}
                                        className={`w-full text-left px-3.5 py-3 transition-colors cursor-pointer ${
                                            isSelected ? 'bg-[#EFEFF1]' : 'bg-white hover:bg-[#F9FAFB]'
                                        }`}
                                    >
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="font-mono text-[12.5px] font-semibold text-[#111827] truncate">
                                                {chat.conversationId}
                                            </span>
                                            <StatusBadge dot tone="warning">Chờ</StatusBadge>
                                        </div>
                                        <div className="flex items-center justify-between text-[12px] text-[#6B7280] mt-1">
                                            <span className="truncate">{chat.customerName || chat.customerEmail || 'Khách vãng lai'}</span>
                                            <span className="text-[#059669] text-[11px] font-medium shrink-0 ml-2">Live</span>
                                        </div>
                                    </button>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Right pane: chat thread */}
                <div className="flex-1 flex flex-col bg-white min-w-0">
                    {selectedChat ? (
                        <>
                            <div className="px-5 py-3.5 border-b border-[#E5E7EB] flex items-center justify-between gap-3">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                        <h3 className="font-semibold text-[#111827] text-[14px] truncate">
                                            Phiên <span className="font-mono">{selectedChat.conversationId}</span>
                                        </h3>
                                        <button
                                            type="button"
                                            onClick={() => handleCopyConvId(selectedChat.conversationId)}
                                            className="p-1 text-[#9CA3AF] hover:text-[#111827] rounded cursor-pointer"
                                            title="Sao chép ID"
                                        >
                                            {copiedId ? <Check size={13} className="text-[#059669]" /> : <Copy size={13} />}
                                        </button>
                                    </div>
                                    <p className="text-[12px] text-[#6B7280] truncate">
                                        {selectedChat.customerName || 'Khách vãng lai'}
                                        {selectedChat.customerEmail ? ` • ${selectedChat.customerEmail}` : ''}
                                    </p>
                                </div>
                                <StatusBadge dot tone="success">Đang kết nối</StatusBadge>
                            </div>

                            <div className="flex-1 overflow-y-auto p-5 space-y-4 bg-[#FCFCFD]">
                                {chatHistory.length === 0 ? (
                                    <div className="py-16 text-center text-[13px] text-[#6B7280]">
                                        Chưa có tin nhắn nào trong phiên này.
                                    </div>
                                ) : (
                                    chatHistory.map((msg, index) => {
                                        const isAgent = msg.senderType === 'STAFF' || msg.senderType === 'AGENT';
                                        const isAI = msg.senderType === 'AI';
                                        return (
                                            <div
                                                key={msg.id || index}
                                                className={`flex items-start gap-2.5 ${isAgent ? 'flex-row-reverse' : 'flex-row'}`}
                                            >
                                                <div
                                                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 border ${
                                                        isAgent
                                                            ? 'bg-[#111827] border-[#111827] text-white'
                                                            : isAI
                                                                ? 'bg-[#EFF6FF] border-[#DBEAFE] text-[#1D4ED8]'
                                                                : 'bg-white border-[#E5E7EB] text-[#374151]'
                                                    }`}
                                                >
                                                    {isAgent ? <Headphones size={13} /> : isAI ? <Bot size={13} /> : <User size={13} />}
                                                </div>
                                                <div className={`max-w-[75%] flex flex-col ${isAgent ? 'items-end' : 'items-start'}`}>
                                                    <div className="flex items-center gap-2 mb-1 text-[11.5px] text-[#6B7280]">
                                                        <span className="font-medium text-[#374151]">
                                                            {isAgent ? 'Bạn (CSKH)' : isAI ? 'Trợ lý AI' : 'Khách hàng'}
                                                        </span>
                                                        {msg.createdAt && (
                                                            <span className="tabular-nums">
                                                                {new Date(msg.createdAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <div
                                                        className={`px-3.5 py-2.5 rounded-xl text-[13px] leading-relaxed whitespace-pre-wrap break-words ${
                                                            isAgent
                                                                ? 'bg-[#2563EB] text-white rounded-tr-sm'
                                                                : 'bg-white text-[#111827] border border-[#E5E7EB] rounded-tl-sm'
                                                        }`}
                                                    >
                                                        {msg.message}
                                                    </div>
                                                </div>
                                            </div>
                                        );
                                    })
                                )}
                                <div ref={messagesEndRef} />
                            </div>

                            <div className="px-4 py-2 bg-white border-t border-[#F0F1F3] flex items-center gap-1.5 overflow-x-auto no-scrollbar">
                                <span className="text-[11.5px] font-medium text-[#6B7280] shrink-0 mr-1">Mẫu nhanh:</span>
                                {quickReplies.map((reply, i) => (
                                    <button
                                        key={i}
                                        type="button"
                                        onClick={() => setReplyText(reply)}
                                        className="shrink-0 px-2.5 py-1 rounded-md bg-[#F9FAFB] border border-[#E5E7EB] text-[#374151] hover:bg-[#F3F4F6] text-[12px] truncate max-w-[240px] cursor-pointer"
                                    >
                                        {reply}
                                    </button>
                                ))}
                            </div>

                            <form onSubmit={handleSendReply} className="p-3.5 bg-white border-t border-[#E5E7EB] flex gap-2">
                                <input
                                    type="text"
                                    value={replyText}
                                    onChange={(e) => setReplyText(e.target.value)}
                                    placeholder="Nhập nội dung tư vấn gửi cho khách hàng..."
                                    disabled={loading}
                                    className="flex-1 border border-[#E5E7EB] rounded-lg px-3.5 py-2 text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 disabled:opacity-60"
                                />
                                <button type="submit" disabled={loading || !replyText.trim()} className={wsBtn.primary}>
                                    <Send size={14} />
                                    <span>{loading ? 'Đang gửi...' : 'Gửi'}</span>
                                </button>
                            </form>
                        </>
                    ) : (
                        <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#FCFCFD] space-y-2">
                            <div className="w-11 h-11 rounded-xl bg-white border border-[#E5E7EB] text-[#6B7280] flex items-center justify-center">
                                <MessageSquare size={20} />
                            </div>
                            <h3 className="font-semibold text-[#111827] text-[15px]">Chưa chọn phiên hội thoại</h3>
                            <p className="text-[13px] text-[#6B7280] max-w-sm">
                                Chọn một cuộc hội thoại ở danh sách bên trái để bắt đầu hỗ trợ trực tuyến.
                            </p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
