'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import {
    CheckSquare,
    RotateCcw,
    CheckCircle2,
    XCircle,
    Edit3,
    Bot,
    ExternalLink,
    Image as ImageIcon,
    MessageSquare,
    X,
    Clock,
} from 'lucide-react';
import { PageHeader, UnderlineTabs, StatusBadge, wsBtn, wsInputClass } from '@/components/workspace/ui';

export default function StaffApprovalsPage() {
    const [data, setData] = useState<{ pendingRefunds: any[]; pendingAiDrafts: any[] }>({
        pendingRefunds: [],
        pendingAiDrafts: [],
    });
    const [loading, setLoading] = useState(true);
    const [activeTab, setActiveTab] = useState<'ai' | 'refund'>('ai');
    const [canAccessRefundsPage, setCanAccessRefundsPage] = useState(false);

    useEffect(() => {
        try {
            const raw = localStorage.getItem('user_account') || localStorage.getItem('user_info');
            if (!raw) return;
            const u = JSON.parse(raw);
            const r = String(u?.role || '').toUpperCase();
            const d = String(u?.departmentCode || '').toUpperCase();
            if (r.includes('ADMIN') || r.includes('MANAGER') || d === 'ACCOUNTING' || d === 'WAREHOUSE') {
                setCanAccessRefundsPage(true);
            }
        } catch {}
    }, []);

    const [editingTicket, setEditingTicket] = useState<any | null>(null);
    const [revisedContent, setRevisedContent] = useState('');
    const [actionLoading, setActionLoading] = useState(false);

    const fetchApprovals = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/approvals`, { headers: getAuthHeaders() });
            if (res.ok) {
                const json = await res.json();
                if (Array.isArray(json.pendingRefunds)) {
                    json.pendingRefunds.sort((a: any, b: any) => (b.id || 0) - (a.id || 0));
                }
                if (Array.isArray(json.pendingAiDrafts)) {
                    json.pendingAiDrafts.sort((a: any, b: any) => (b.id || 0) - (a.id || 0));
                }
                setData(json);
            }
        } catch (err) {
            console.error('Lỗi tải hàng chờ duyệt:', err);
        } finally {
            setLoading(false);
        }
    };

    const formatDate = (iso: string) => {
        if (!iso) return 'N/A';
        try {
            const d = new Date(iso);
            if (Number.isNaN(d.getTime())) return iso;
            const pad = (n: number) => n.toString().padStart(2, '0');
            return `${pad(d.getHours())}:${pad(d.getMinutes())} ${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
        } catch {
            return iso || 'N/A';
        }
    };

    useEffect(() => {
        fetchApprovals();
    }, []);

    const handleAiDraftAction = async (ticketId: number, action: 'APPROVE' | 'EDIT' | 'REJECT', customText?: string) => {
        setActionLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/approvals/ai-draft/${ticketId}/action`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ action, revisedContent: customText || '' }),
            });
            if (res.ok) {
                setEditingTicket(null);
                setRevisedContent('');
                await fetchApprovals();
            } else {
                const err = await res.json().catch(() => null);
                alert(err?.error || 'Không thể thực hiện thao tác.');
            }
        } catch (err) {
            console.error(err);
        } finally {
            setActionLoading(false);
        }
    };

    const handleRefundAction = async (refundId: number, action: 'approve' | 'reject') => {
        setActionLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/refunds/${refundId}/${action}`, {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                await fetchApprovals();
            } else {
                const err = await res.json().catch(() => null);
                alert(err?.error || err?.message || `Không thể thực hiện phê duyệt (HTTP ${res.status}).`);
            }
        } catch (err) {
            console.error(err);
        } finally {
            setActionLoading(false);
        }
    };

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                <PageHeader
                    icon={CheckSquare}
                    title="Hàng chờ phê duyệt"
                    subtitle="Duyệt câu trả lời gợi ý từ AI (L05, L19) và yêu cầu hoàn tiền (L09) trước khi gửi khách."
                    actions={
                        <button type="button" onClick={fetchApprovals} disabled={loading} className={wsBtn.secondary}>
                            <RotateCcw size={14} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                            <span>Làm mới</span>
                        </button>
                    }
                />

                <UnderlineTabs
                    tabs={[
                        { id: 'ai', label: 'Phản hồi AI', badge: data.pendingAiDrafts.length, badgeTone: data.pendingAiDrafts.length > 0 ? 'blue' : 'neutral' },
                        { id: 'refund', label: 'Hoàn tiền (L09)', badge: data.pendingRefunds.length, badgeTone: data.pendingRefunds.length > 0 ? 'blue' : 'neutral' },
                    ]}
                    activeTab={activeTab}
                    onChange={setActiveTab}
                />

                {activeTab === 'ai' && (
                    <div className="space-y-3.5">
                        {data.pendingAiDrafts.length === 0 ? (
                            <div className="py-16 text-center bg-white border border-[#E5E7EB] rounded-xl space-y-1.5">
                                <CheckCircle2 size={28} className="mx-auto text-[#10B981]" />
                                <h3 className="text-[14px] font-semibold text-[#111827]">Không có bản thảo AI chờ duyệt</h3>
                                <p className="text-[12.5px] text-[#6B7280]">Tất cả câu trả lời AI đều đã được xử lý.</p>
                            </div>
                        ) : (
                            data.pendingAiDrafts.map((t) => (
                                <div
                                    key={t.id}
                                    className="p-5 bg-white border border-[#E5E7EB] rounded-xl flex flex-col md:flex-row gap-5 items-start justify-between"
                                >
                                    <div className="space-y-2.5 flex-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-[13px] font-semibold text-[#111827]">
                                                #{t.ticketCode || t.id}
                                            </span>
                                            <StatusBadge tone="neutral">{t.channel}</StatusBadge>
                                            <StatusBadge tone="blue">{t.intent || 'CHỜ PHÂN LOẠI'}</StatusBadge>
                                            <StatusBadge dot tone="warning">Cần can thiệp</StatusBadge>
                                        </div>
                                        <h3 className="font-semibold text-[#111827] text-[15px]">
                                            {t.subject || 'Yêu cầu từ khách hàng'}
                                        </h3>
                                        <div className="p-3.5 bg-[#FCFCFD] border border-[#E5E7EB] rounded-lg text-[13px] text-[#374151] leading-relaxed whitespace-pre-line">
                                            <div className="text-[11.5px] font-medium text-[#6B7280] mb-1.5 inline-flex items-center gap-1.5">
                                                <Bot size={13} className="text-[#2563EB]" />
                                                <span>Câu trả lời AI gợi ý (L19)</span>
                                            </div>
                                            <div>
                                                {t.aiDraft ? (
                                                    t.aiDraft
                                                ) : (
                                                    <span className="italic text-[#6B7280]">
                                                        Chưa có bản nháp AI cho ticket này. Bấm &ldquo;Soạn &amp; Gửi&rdquo; để nhập phản hồi.
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                    </div>

                                    <div className="flex flex-row md:flex-col gap-2 shrink-0 w-full md:w-40">
                                        <button
                                            type="button"
                                            disabled={actionLoading || !t.aiDraft}
                                            onClick={() => handleAiDraftAction(t.id, 'APPROVE', t.aiDraft)}
                                            className={`${wsBtn.primary} flex-1`}
                                        >
                                            <CheckCircle2 size={14} />
                                            <span>Duyệt & Gửi</span>
                                        </button>
                                        <button
                                            type="button"
                                            disabled={actionLoading}
                                            onClick={() => {
                                                setEditingTicket(t);
                                                setRevisedContent(t.aiDraft || '');
                                            }}
                                            className={`${wsBtn.secondary} flex-1`}
                                        >
                                            <Edit3 size={14} />
                                            <span>{t.aiDraft ? 'Sửa nội dung' : 'Soạn & Gửi'}</span>
                                        </button>
                                        <button
                                            type="button"
                                            disabled={actionLoading}
                                            onClick={() => handleAiDraftAction(t.id, 'REJECT')}
                                            className={`${wsBtn.danger} flex-1`}
                                        >
                                            <XCircle size={14} />
                                            <span>Từ chối</span>
                                        </button>
                                        <Link
                                            href={`/staff/tickets/${t.id}`}
                                            className="inline-flex items-center justify-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline py-1"
                                        >
                                            <span>Chi tiết Ticket</span>
                                            <ExternalLink size={12} />
                                        </Link>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}

                {activeTab === 'refund' && (
                    <div className="space-y-3.5">
                        {data.pendingRefunds.length === 0 ? (
                            <div className="py-16 text-center bg-white border border-[#E5E7EB] rounded-xl space-y-1.5">
                                <CheckCircle2 size={28} className="mx-auto text-[#10B981]" />
                                <h3 className="text-[14px] font-semibold text-[#111827]">Không có yêu cầu hoàn tiền chờ duyệt</h3>
                                <p className="text-[12.5px] text-[#6B7280]">Mọi yêu cầu hoàn tiền đều đã được xử lý.</p>
                            </div>
                        ) : (
                            data.pendingRefunds.map((r) => (
                                <div
                                    key={r.id}
                                    className="p-5 bg-white border border-[#E5E7EB] rounded-xl flex flex-col md:flex-row gap-5 items-start justify-between"
                                >
                                    <div className="space-y-2 flex-1 min-w-0">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-[13px] font-semibold text-[#111827]">
                                                #{r.refundCode}
                                            </span>
                                            <StatusBadge tone="neutral">Đơn: {r.orderCode}</StatusBadge>
                                            <StatusBadge dot tone="warning">Cấp: {r.approvalLevel}</StatusBadge>
                                            {r.status === 'ITEM_RECEIVED' && (
                                                <StatusBadge dot tone="success">RMA: Kho đã kiểm tra đạt</StatusBadge>
                                            )}
                                            {r.staffName && (
                                                <StatusBadge tone="blue">
                                                    Phụ trách: {r.staffName}{r.staffEmail ? ` (${r.staffEmail})` : ''}
                                                </StatusBadge>
                                            )}
                                            {r.ticketId && (
                                                <Link
                                                    href={`/staff/tickets/${r.ticketId}`}
                                                    className="inline-flex items-center gap-1 text-[12px] font-medium text-[#2563EB] hover:underline"
                                                >
                                                    <span>Ticket #{r.ticketCode || r.ticketId}</span>
                                                    <ExternalLink size={11} />
                                                </Link>
                                            )}
                                            <span className="text-[12px] text-[#6B7280] ml-auto inline-flex items-center gap-1 tabular-nums">
                                                <Clock size={12} /> {formatDate(r.createdAt)}
                                            </span>
                                        </div>
                                        <div className="text-[20px] font-semibold text-[#111827] tabular-nums">
                                            {Number(r.amount).toLocaleString('vi-VN')} đ
                                        </div>
                                        <p className="text-[13px] text-[#4B5563]">
                                            <strong className="font-medium text-[#111827]">Lý do:</strong>{' '}
                                            {r.reason || 'Sản phẩm lỗi hoặc không đúng mô tả'}
                                        </p>
                                        {r.evidenceUrl && (
                                            <a
                                                href={r.evidenceUrl}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                className={`${wsBtn.secondary} text-[12px] py-1 px-2.5`}
                                            >
                                                <ImageIcon size={13} />
                                                <span>Xem ảnh bằng chứng</span>
                                            </a>
                                        )}
                                    </div>

                                    <div className="flex flex-row md:flex-col gap-2 shrink-0 w-full md:w-40">
                                        {canAccessRefundsPage && (
                                            <Link href="/staff/refunds" className={`${wsBtn.secondary} flex-1`}>
                                                <MessageSquare size={14} />
                                                <span>Chat & Chi tiết</span>
                                            </Link>
                                        )}
                                        <button
                                            type="button"
                                            disabled={actionLoading}
                                            onClick={() => handleRefundAction(r.id, 'approve')}
                                            className={`${wsBtn.primary} flex-1`}
                                        >
                                            <CheckCircle2 size={14} />
                                            <span>Phê duyệt</span>
                                        </button>
                                        <button
                                            type="button"
                                            disabled={actionLoading}
                                            onClick={() => handleRefundAction(r.id, 'reject')}
                                            className={`${wsBtn.danger} flex-1`}
                                        >
                                            <XCircle size={14} />
                                            <span>Từ chối</span>
                                        </button>
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                )}

                {editingTicket && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="fixed inset-0 z-50 bg-[#111827]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
                        onClick={() => setEditingTicket(null)}
                    >
                        <div
                            className="bg-white border border-[#E5E7EB] rounded-xl max-w-lg w-full shadow-xl overflow-hidden"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                                <h3 className="font-semibold text-[#111827] text-[15px]">
                                    Chỉnh sửa phản hồi #{editingTicket.ticketCode || editingTicket.id}
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setEditingTicket(null)}
                                    className="p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                            <div className="p-5">
                                <textarea
                                    rows={5}
                                    value={revisedContent}
                                    onChange={(e) => setRevisedContent(e.target.value)}
                                    className={wsInputClass}
                                />
                            </div>
                            <div className="px-5 py-3.5 bg-[#FCFCFD] border-t border-[#E5E7EB] flex justify-end gap-2">
                                <button type="button" onClick={() => setEditingTicket(null)} className={wsBtn.secondary}>
                                    Hủy
                                </button>
                                <button
                                    type="button"
                                    onClick={() => handleAiDraftAction(editingTicket.id, 'EDIT', revisedContent.trim())}
                                    disabled={actionLoading || !revisedContent.trim()}
                                    className={wsBtn.primary}
                                >
                                    Lưu & Gửi ngay
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
