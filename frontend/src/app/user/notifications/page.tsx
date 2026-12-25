'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { API_BASE, getAuthHeaders, getAuthToken } from '@/utils/api';
import {
    Bell,
    Check,
    RefreshCw,
    AlertCircle,
    LogIn,
    ArrowRight,
    CheckCircle2,
} from 'lucide-react';

interface NotificationItem {
    id: number;
    customerId: number;
    customerName: string;
    customerEmail: string;
    ticketId: number | null;
    ticketCode: string | null;
    eventType: 'ORDER_DELIVERED' | 'ORDER_LATE' | 'WARRANTY_STATUS' | 'REFUND_RESULT' | string;
    refId: string;
    channel: string;
    status: string;
    dedupeKey: string;
    title: string;
    content: string;
    metadata: Record<string, any> | null;
    sentAt: string | null;
    isRead: boolean;
    createdAt: string;
}

type FilterKey = 'ALL' | 'UNREAD' | 'ORDERS' | 'WARRANTY' | 'REFUND';

interface ChannelPrefs {
    email: boolean;
    zalo: boolean;
    sms: boolean;
}

const DEFAULT_CHANNEL_PREFS: ChannelPrefs = {
    email: true,
    zalo: false,
    sms: false,
};

function getDateKeyInVn(date: Date): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}

function getRelativeGroup(isoStr: string | null | undefined): 'TODAY' | 'EARLIER' {
    if (!isoStr) return 'EARLIER';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return 'EARLIER';
    const todayKey = getDateKeyInVn(new Date());
    const itemKey = getDateKeyInVn(d);
    return itemKey === todayKey ? 'TODAY' : 'EARLIER';
}

function formatCompactTime(isoStr: string | null | undefined): string {
    if (!isoStr) return '';
    const d = new Date(isoStr);
    if (Number.isNaN(d.getTime())) return '';

    const now = new Date();
    const todayKey = getDateKeyInVn(now);
    const yesterdayKey = getDateKeyInVn(new Date(now.getTime() - 24 * 60 * 60 * 1000));
    const itemKey = getDateKeyInVn(d);

    if (itemKey === todayKey) {
        return new Intl.DateTimeFormat('vi-VN', {
            timeZone: 'Asia/Ho_Chi_Minh',
            hour: '2-digit',
            minute: '2-digit',
            hour12: false,
        }).format(d);
    }
    if (itemKey === yesterdayKey) {
        return 'Hôm qua';
    }
    const parts = new Intl.DateTimeFormat('en-GB', {
        timeZone: 'Asia/Ho_Chi_Minh',
        day: '2-digit',
        month: '2-digit',
    }).formatToParts(d);
    const day = parts.find((p) => p.type === 'day')?.value || '';
    const month = parts.find((p) => p.type === 'month')?.value || '';
    return day && month ? `${day}/${month}` : '';
}

function getEventTag(eventType: string): string {
    switch (eventType) {
        case 'ORDER_DELIVERED':
            return 'ĐƠN HÀNG';
        case 'ORDER_LATE':
            return 'GIAO CHẬM';
        case 'WARRANTY_STATUS':
            return 'BẢO HÀNH';
        case 'REFUND_RESULT':
            return 'HOÀN TIỀN';
        default:
            return 'HỆ THỐNG';
    }
}

function getNotificationLink(item: NotificationItem): { href: string; label: string } | null {
    if (item.ticketCode) {
        return {
            href: `/user/tickets?q=${encodeURIComponent(item.ticketCode)}`,
            label: `Xem phiếu ${item.ticketCode}`,
        };
    }
    if (item.ticketId) {
        return { href: '/user/tickets', label: 'Xem phiếu hỗ trợ' };
    }
    if (item.eventType === 'ORDER_DELIVERED' || item.eventType === 'ORDER_LATE') {
        const orderCode = item.metadata?.orderCode;
        return {
            href: orderCode ? `/user/orders?q=${encodeURIComponent(String(orderCode))}` : '/user/orders',
            label: orderCode ? `Xem đơn #${orderCode}` : 'Xem đơn hàng',
        };
    }
    if (item.eventType === 'WARRANTY_STATUS') {
        return { href: '/user/orders?tab=warranties', label: 'Xem bảo hành' };
    }
    if (item.eventType === 'REFUND_RESULT') {
        return { href: '/user/orders?tab=refunds', label: 'Xem hoàn tiền' };
    }
    return null;
}

function notifyHeaderUnreadCount(count: number) {
    if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('lotuscare:notifications-updated', { detail: { unreadCount: count } }));
    }
}

export default function UserNotificationsPage() {
    const [notifications, setNotifications] = useState<NotificationItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);

    const [user, setUser] = useState<any>(null);
    const [optOut, setOptOut] = useState(false);
    const [updatingOptOut, setUpdatingOptOut] = useState(false);
    const [channelPrefs, setChannelPrefs] = useState<ChannelPrefs>(DEFAULT_CHANNEL_PREFS);

    const [activeFilter, setActiveFilter] = useState<FilterKey>('ALL');
    const [markingAll, setMarkingAll] = useState(false);
    const [toastMessage, setToastMessage] = useState<string | null>(null);

    const showToast = useCallback((msg: string) => {
        setToastMessage(msg);
        setTimeout(() => setToastMessage((curr) => (curr === msg ? null : curr)), 3500);
    }, []);

    const getPrefsStorageKey = (u: any) =>
        `lotuscare_notify_channels_${u?.customerId || u?.id || 'guest'}`;

    const fetchNotifications = useCallback(async () => {
        setErrorMsg(null);
        const saved = localStorage.getItem('user_account') || localStorage.getItem('user_info');
        let parsedUser: any = null;

        if (saved) {
            try {
                parsedUser = JSON.parse(saved);
                setUser(parsedUser);
                if (typeof parsedUser.notifyOptOut === 'boolean') {
                    setOptOut(parsedUser.notifyOptOut);
                }
                const savedChannels = localStorage.getItem(getPrefsStorageKey(parsedUser));
                if (savedChannels) {
                    try {
                        setChannelPrefs({ ...DEFAULT_CHANNEL_PREFS, ...JSON.parse(savedChannels) });
                    } catch {
                        // ignore
                    }
                }
            } catch {
                parsedUser = null;
            }
        }

        const token = getAuthToken();
        if (!token) {
            setNeedsLogin(true);
            setNotifications([]);
            setLoading(false);
            setRefreshing(false);
            notifyHeaderUnreadCount(0);
            return;
        }

        try {
            const params = new URLSearchParams();
            const customerId = parsedUser?.customerId || parsedUser?.id;
            const email = parsedUser?.email;
            if (customerId) params.set('customerId', String(customerId));
            if (email) params.set('email', email);

            const res = await fetch(`${API_BASE}/api/portal/notifications?${params.toString()}`, {
                headers: getAuthHeaders(),
            });

            if (res.status === 401) {
                setNeedsLogin(true);
                setNotifications([]);
                notifyHeaderUnreadCount(0);
                return;
            }

            if (!res.ok) {
                const err = await res.json().catch(() => null);
                throw new Error(err?.message || err?.error || `Máy chủ phản hồi mã lỗi ${res.status}`);
            }

            const data = await res.json();
            const list: NotificationItem[] = Array.isArray(data) ? data : [];
            setNeedsLogin(false);
            setNotifications(list);
            notifyHeaderUnreadCount(list.filter((n) => !n.isRead).length);
        } catch (err: any) {
            setErrorMsg(err?.message || 'Không thể tải danh sách thông báo từ máy chủ.');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    useEffect(() => {
        fetchNotifications();
    }, [fetchNotifications]);

    const updateBackendOptOut = async (nextOptOut: boolean, customToast?: string) => {
        const token = getAuthToken();
        if (!token) {
            setNeedsLogin(true);
            showToast('Vui lòng đăng nhập để thay đổi cài đặt nhận thông báo.');
            return false;
        }

        setUpdatingOptOut(true);
        try {
            const customerId = user?.customerId || user?.id;
            const query = customerId ? `?customerId=${customerId}` : '';
            const res = await fetch(`${API_BASE}/api/portal/notifications/preferences${query}`, {
                method: 'PATCH',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    notifyOptOut: nextOptOut,
                    ...(customerId ? { customerId } : {}),
                }),
            });

            if (res.status === 401) {
                setNeedsLogin(true);
                showToast('Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.');
                return false;
            }

            if (!res.ok) {
                const err = await res.json().catch(() => null);
                showToast(err?.error || err?.message || 'Không thể cập nhật cài đặt thông báo.');
                return false;
            }

            setOptOut(nextOptOut);
            if (user) {
                const updated = { ...user, notifyOptOut: nextOptOut };
                localStorage.setItem('user_account', JSON.stringify(updated));
                setUser(updated);
            }
            showToast(
                customToast ||
                    (nextOptOut
                        ? 'Đã tắt nhận thông báo chủ động.'
                        : 'Đã bật nhận thông báo chủ động từ LotusCare.')
            );
            return true;
        } catch {
            showToast('Lỗi kết nối máy chủ khi lưu cài đặt.');
            return false;
        } finally {
            setUpdatingOptOut(false);
        }
    };

    const handleToggleInApp = () => {
        updateBackendOptOut(!optOut);
    };

    const handleToggleChannel = async (key: keyof ChannelPrefs, label: string) => {
        const currentlyEnabled = !optOut && channelPrefs[key];
        const nextVal = !currentlyEnabled;

        // If user turns a channel ON while globally opted-out, also re-enable backend notifications
        if (nextVal && optOut) {
            const ok = await updateBackendOptOut(false, `Đã bật nhận thông báo qua ${label}.`);
            if (!ok) return;
        }

        const nextPrefs = { ...channelPrefs, [key]: nextVal };
        setChannelPrefs(nextPrefs);
        localStorage.setItem(getPrefsStorageKey(user), JSON.stringify(nextPrefs));
        if (!(nextVal && optOut)) {
            showToast(nextVal ? `Đã bật nhận thông báo qua ${label}.` : `Đã tắt nhận thông báo qua ${label}.`);
        }
    };

    const handleMarkAsRead = async (id: number) => {
        const target = notifications.find((n) => n.id === id);
        if (!target || target.isRead) return;

        try {
            const customerId = user?.customerId || user?.id;
            const query = customerId ? `?customerId=${customerId}` : '';
            const res = await fetch(`${API_BASE}/api/portal/notifications/${id}/read${query}`, {
                method: 'PATCH',
                headers: getAuthHeaders(),
            });

            if (res.ok) {
                setNotifications((prev) => {
                    const next = prev.map((n) => (n.id === id ? { ...n, isRead: true } : n));
                    notifyHeaderUnreadCount(next.filter((n) => !n.isRead).length);
                    return next;
                });
            }
        } catch {
            showToast('Không thể cập nhật trạng thái đã đọc.');
        }
    };

    const handleMarkAllAsRead = async () => {
        const unreadItems = notifications.filter((n) => !n.isRead);
        if (unreadItems.length === 0 || markingAll) return;

        setMarkingAll(true);
        try {
            const customerId = user?.customerId || user?.id;
            const query = customerId ? `?customerId=${customerId}` : '';
            const results = await Promise.all(
                unreadItems.map((item) =>
                    fetch(`${API_BASE}/api/portal/notifications/${item.id}/read${query}`, {
                        method: 'PATCH',
                        headers: getAuthHeaders(),
                    })
                        .then((res) => (res.ok ? item.id : null))
                        .catch(() => null)
                )
            );
            const succeededIds = new Set(results.filter((id): id is number => id !== null));
            if (succeededIds.size > 0) {
                setNotifications((prev) => {
                    const next = prev.map((n) => (succeededIds.has(n.id) ? { ...n, isRead: true } : n));
                    notifyHeaderUnreadCount(next.filter((n) => !n.isRead).length);
                    return next;
                });
                showToast(`Đã đánh dấu ${succeededIds.size} thông báo là đã đọc.`);
            }
        } finally {
            setMarkingAll(false);
        }
    };

    const unreadCount = notifications.filter((n) => !n.isRead).length;

    const filteredNotifications = notifications.filter((item) => {
        switch (activeFilter) {
            case 'UNREAD':
                return !item.isRead;
            case 'ORDERS':
                return item.eventType === 'ORDER_DELIVERED' || item.eventType === 'ORDER_LATE';
            case 'WARRANTY':
                return item.eventType === 'WARRANTY_STATUS';
            case 'REFUND':
                return item.eventType === 'REFUND_RESULT';
            default:
                return true;
        }
    });

    const todayItems = filteredNotifications.filter(
        (n) => getRelativeGroup(n.sentAt || n.createdAt) === 'TODAY'
    );
    const earlierItems = filteredNotifications.filter(
        (n) => getRelativeGroup(n.sentAt || n.createdAt) === 'EARLIER'
    );

    const filterTabs: { key: FilterKey; label: string }[] = [
        { key: 'ALL', label: 'Tất cả' },
        { key: 'UNREAD', label: unreadCount > 0 ? `Chưa đọc (${unreadCount})` : 'Chưa đọc' },
        { key: 'ORDERS', label: 'Đơn hàng' },
        { key: 'WARRANTY', label: 'Bảo hành' },
        { key: 'REFUND', label: 'Hoàn tiền' },
    ];

    const renderNotificationCard = (item: NotificationItem) => {
        const unread = !item.isRead;
        const timestamp = item.sentAt || item.createdAt;
        const compactTime = formatCompactTime(timestamp);
        const fullTime = timestamp ? new Date(timestamp).toLocaleString('vi-VN') : '';
        const actionLink = getNotificationLink(item);

        return (
            <div
                key={item.id}
                onClick={() => {
                    if (unread) handleMarkAsRead(item.id);
                }}
                role={unread ? 'button' : undefined}
                tabIndex={unread ? 0 : undefined}
                onKeyDown={(e) => {
                    if (unread && (e.key === 'Enter' || e.key === ' ')) {
                        e.preventDefault();
                        handleMarkAsRead(item.id);
                    }
                }}
                className={`rounded-2xl px-4 sm:px-5 py-4 border transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 ${
                    unread
                        ? 'bg-[#E3ECFD] border-[#D2E1FC] hover:border-[#B8D1FA] cursor-pointer'
                        : 'bg-white border-slate-200/80 hover:border-slate-300/90'
                }`}
            >
                <div className="flex items-start sm:items-center gap-3.5 sm:gap-4 min-w-0 flex-1">
                    {/* Left Category Pill Tag */}
                    <span
                        className={`w-[86px] shrink-0 text-center py-2 px-2 rounded-lg text-[11px] font-bold uppercase tracking-[0.04em] ${
                            unread
                                ? 'bg-white text-[#2563EB] shadow-[0_1px_2px_rgba(15,23,42,0.05)]'
                                : 'bg-[#EEF4FE] text-[#2563EB]'
                        }`}
                    >
                        {getEventTag(item.eventType)}
                    </span>

                    {/* Middle Content */}
                    <div className="min-w-0 flex-1">
                        <h3 className="text-[15px] font-bold text-[#0B1B34] leading-snug">
                            {item.title}
                        </h3>
                        <p className="text-[13.5px] text-[#526077] leading-relaxed mt-0.5">
                            {item.content}
                        </p>
                        {actionLink && (
                            <Link
                                href={actionLink.href}
                                onClick={(e) => {
                                    e.stopPropagation();
                                    if (unread) handleMarkAsRead(item.id);
                                }}
                                className="inline-flex items-center gap-1 text-[12.5px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] mt-1.5"
                            >
                                <span>{actionLink.label}</span>
                                <ArrowRight size={12.5} />
                            </Link>
                        )}
                    </div>
                </div>

                {/* Right Timestamp & Unread Dot */}
                <div className="flex items-center justify-end gap-2.5 shrink-0 pl-[100px] sm:pl-0">
                    <span title={fullTime} className="text-[13px] font-medium text-[#64748B] whitespace-nowrap">
                        {compactTime}
                    </span>
                    {unread && (
                        <span
                            title="Chưa đọc — nhấn để đánh dấu đã đọc"
                            className="w-2.5 h-2.5 rounded-full bg-[#10B981] shrink-0"
                        />
                    )}
                </div>
            </div>
        );
    };

    const settingRows = [
        {
            key: 'inapp',
            label: 'Trong ứng dụng',
            enabled: !optOut,
            disabled: updatingOptOut || needsLogin,
            onToggle: handleToggleInApp,
        },
        {
            key: 'email',
            label: 'Email',
            enabled: !optOut && channelPrefs.email,
            disabled: updatingOptOut || needsLogin,
            onToggle: () => handleToggleChannel('email', 'Email'),
        },
        {
            key: 'zalo',
            label: 'Zalo',
            enabled: !optOut && channelPrefs.zalo,
            disabled: updatingOptOut || needsLogin,
            onToggle: () => handleToggleChannel('zalo', 'Zalo'),
        },
        {
            key: 'sms',
            label: 'SMS',
            enabled: !optOut && channelPrefs.sms,
            disabled: updatingOptOut || needsLogin,
            onToggle: () => handleToggleChannel('sms', 'SMS'),
        },
    ];

    return (
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
            {/* Toast Notification */}
            {toastMessage && (
                <div
                    role="status"
                    className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 bg-[#0B1C34] text-white px-4 py-2.5 rounded-xl shadow-lg border border-white/10 text-[13.5px] font-medium flex items-center gap-2"
                >
                    <CheckCircle2 size={16} className="text-[#10B981] shrink-0" />
                    <span>{toastMessage}</span>
                </div>
            )}

            {/* TOP HEADER ROW */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                    <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight">
                        Thông báo
                    </h1>
                    <p className="text-[14px] text-[#64748B] mt-1">
                        {needsLogin
                            ? 'Đăng nhập để theo dõi cập nhật đơn hàng, bảo hành và hoàn tiền'
                            : unreadCount > 0
                                ? `Bạn có ${unreadCount} thông báo chưa đọc`
                                : 'Bạn đã đọc hết tất cả thông báo'}
                    </p>
                </div>

                <div className="flex items-center gap-2.5 self-start sm:self-center">
                    <button
                        type="button"
                        onClick={() => {
                            setRefreshing(true);
                            fetchNotifications();
                        }}
                        disabled={refreshing || loading}
                        aria-label="Làm mới thông báo"
                        title="Làm mới"
                        className="p-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 text-[#64748B] hover:text-[#0B1B34] transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.04)] cursor-pointer disabled:opacity-50"
                    >
                        <RefreshCw size={15} className={refreshing ? 'animate-spin text-[#2563EB]' : ''} />
                    </button>

                    <button
                        type="button"
                        onClick={handleMarkAllAsRead}
                        disabled={unreadCount === 0 || markingAll || needsLogin}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg bg-white hover:bg-slate-50 border border-slate-200/90 text-[#2563EB] text-[13.5px] font-semibold transition-colors shadow-[0_1px_2px_rgba(15,23,42,0.04)] cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                    >
                        <Check size={15} />
                        <span>{markingAll ? 'Đang cập nhật...' : 'Đánh dấu tất cả đã đọc'}</span>
                    </button>
                </div>
            </div>

            {/* FILTER PILLS ROW */}
            <div className="mt-6 flex flex-wrap items-center gap-2.5">
                {filterTabs.map((tab) => {
                    const isActive = activeFilter === tab.key;
                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => setActiveFilter(tab.key)}
                            className={`px-4 py-2 rounded-lg text-[13px] transition-colors cursor-pointer ${
                                isActive
                                    ? 'bg-[#0B1C34] text-white font-semibold shadow-xs'
                                    : 'bg-white text-[#475569] hover:text-[#0B1B34] border border-slate-200/80 hover:border-slate-300 font-medium'
                            }`}
                        >
                            {tab.label}
                        </button>
                    );
                })}
            </div>

            {/* 2-COLUMN CONTENT GRID */}
            <div className="mt-7 grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                {/* LEFT COLUMN: NOTIFICATION LIST */}
                <div className="lg:col-span-8 space-y-6">
                    {loading ? (
                        <div className="space-y-3">
                            {[1, 2, 3].map((idx) => (
                                <div
                                    key={idx}
                                    className="bg-white rounded-2xl border border-slate-200/80 p-5 animate-pulse flex items-center gap-4"
                                >
                                    <div className="w-[86px] h-8 rounded-lg bg-slate-200/80 shrink-0" />
                                    <div className="flex-1 space-y-2">
                                        <div className="h-4 w-2/3 rounded bg-slate-200/80" />
                                        <div className="h-3.5 w-5/6 rounded bg-slate-100" />
                                    </div>
                                    <div className="w-12 h-4 rounded bg-slate-100 shrink-0" />
                                </div>
                            ))}
                        </div>
                    ) : needsLogin ? (
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-4 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                            <div className="w-12 h-12 rounded-xl bg-[#EEF4FE] text-[#2563EB] flex items-center justify-center mx-auto">
                                <LogIn size={22} />
                            </div>
                            <div className="space-y-1">
                                <h2 className="text-[17px] font-bold text-[#0B1B34]">
                                    Đăng nhập để xem thông báo của bạn
                                </h2>
                                <p className="text-[13.5px] text-[#64748B] max-w-md mx-auto">
                                    Cập nhật tự động về trạng thái đơn hàng, tiến độ bảo hành và kết quả hoàn tiền sẽ hiển thị ngay sau khi bạn đăng nhập.
                                </p>
                            </div>
                            <Link
                                href="/login"
                                className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold transition-colors shadow-sm"
                            >
                                <LogIn size={15} />
                                <span>Đăng nhập ngay</span>
                            </Link>
                        </div>
                    ) : errorMsg ? (
                        <div className="bg-white rounded-2xl border border-rose-200 p-8 text-center space-y-3">
                            <div className="w-11 h-11 rounded-xl bg-rose-50 text-rose-600 flex items-center justify-center mx-auto">
                                <AlertCircle size={22} />
                            </div>
                            <h2 className="text-[16px] font-bold text-[#0B1B34]">
                                Không thể tải thông báo
                            </h2>
                            <p className="text-[13.5px] text-[#64748B] max-w-md mx-auto">{errorMsg}</p>
                            <button
                                type="button"
                                onClick={() => {
                                    setLoading(true);
                                    fetchNotifications();
                                }}
                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
                            >
                                <RefreshCw size={14} />
                                <span>Thử lại</span>
                            </button>
                        </div>
                    ) : filteredNotifications.length === 0 ? (
                        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-3 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)]">
                            <div className="w-12 h-12 rounded-xl bg-[#F4F7FB] text-[#64748B] flex items-center justify-center mx-auto">
                                <Bell size={22} />
                            </div>
                            <h2 className="text-[16px] font-bold text-[#0B1B34]">
                                Chưa có thông báo nào phù hợp
                            </h2>
                            <p className="text-[13.5px] text-[#64748B] max-w-sm mx-auto">
                                Khi đơn hàng, phiếu bảo hành hoặc yêu cầu hoàn tiền của bạn có cập nhật mới, hệ thống sẽ thông báo tại đây.
                            </p>
                            {activeFilter !== 'ALL' && (
                                <button
                                    type="button"
                                    onClick={() => setActiveFilter('ALL')}
                                    className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0B1B34] cursor-pointer"
                                >
                                    Xem tất cả thông báo
                                </button>
                            )}
                        </div>
                    ) : (
                        <>
                            {todayItems.length > 0 && (
                                <section aria-label="Thông báo hôm nay">
                                    <h2 className="text-[11.5px] font-bold tracking-[0.07em] uppercase text-[#64748B] mb-3">
                                        Hôm nay
                                    </h2>
                                    <div className="space-y-3">
                                        {todayItems.map(renderNotificationCard)}
                                    </div>
                                </section>
                            )}

                            {earlierItems.length > 0 && (
                                <section aria-label="Thông báo trước đó">
                                    <h2 className="text-[11.5px] font-bold tracking-[0.07em] uppercase text-[#64748B] mb-3">
                                        Trước đó
                                    </h2>
                                    <div className="space-y-3">
                                        {earlierItems.map(renderNotificationCard)}
                                    </div>
                                </section>
                            )}
                        </>
                    )}
                </div>

                {/* RIGHT COLUMN: NOTIFICATION PREFERENCES SIDEBAR CARD */}
                <aside className="lg:col-span-4">
                    <div className="bg-white rounded-2xl p-6 sm:p-7 border border-slate-200/80 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)]">
                        <h2 className="text-[17.5px] font-bold text-[#0B1B34] mb-5">
                            Cài đặt nhận thông báo
                        </h2>

                        <div className="space-y-4">
                            {settingRows.map((row) => (
                                <div key={row.key} className="flex items-center justify-between gap-4">
                                    <span className="text-[14.5px] font-medium text-[#334155]">
                                        {row.label}
                                    </span>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={row.enabled}
                                        disabled={row.disabled}
                                        onClick={row.onToggle}
                                        className={`min-w-[62px] px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                                            row.enabled
                                                ? 'bg-[#10B981] hover:bg-[#059669] text-white shadow-xs'
                                                : 'bg-[#F1F5F9] hover:bg-[#E2E8F0] text-[#64748B]'
                                        }`}
                                    >
                                        {row.enabled ? 'Bật' : 'Tắt'}
                                    </button>
                                </div>
                            ))}
                        </div>

                        <p className="mt-5 pt-4 border-t border-slate-100 text-[12px] text-[#64748B] leading-relaxed">
                            Thông báo tự động cập nhật đơn hàng, bảo hành và hoàn tiền. Khung giờ yên lặng 21:00 – 08:00 sẽ hẹn gửi vào sáng hôm sau.
                        </p>
                    </div>
                </aside>
            </div>
        </div>
    );
}
