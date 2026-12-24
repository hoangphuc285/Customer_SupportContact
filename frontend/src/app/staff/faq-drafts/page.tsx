'use client';

import { useState, useEffect, useCallback, useMemo } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import {
    BookOpen,
    CheckCircle2,
    XCircle,
    Edit3,
    RefreshCw,
    Search,
    X,
    FileText,
    Clock,
} from 'lucide-react';
import { PageHeader, UnderlineTabs, KpiMetric, StatusBadge, NoticeBanner, wsBtn, wsInputClass } from '@/components/workspace/ui';

interface FaqDraftItem {
    id: number;
    title: string;
    question: string;
    answer: string;
    category: string;
    language: string;
    status: string;
    needsSource?: boolean;
    gapIds?: string | null;
    confidence?: number | null;
    createdAt?: string | null;
    reviewedAt?: string | null;
}

const STATUS_META: Record<string, { label: string; tone: 'warning' | 'blue' | 'success' | 'danger' | 'neutral' }> = {
    DRAFT: { label: 'Chờ duyệt', tone: 'warning' },
    APPROVED: { label: 'Đã duyệt', tone: 'blue' },
    PUBLISHED: { label: 'Đã xuất bản', tone: 'success' },
    REJECTED: { label: 'Đã từ chối', tone: 'danger' },
};

export default function StaffFaqDraftsPage() {
    const [drafts, setDrafts] = useState<FaqDraftItem[]>([]);
    const [statusFilter, setStatusFilter] = useState<'DRAFT' | 'PUBLISHED' | 'REJECTED' | 'ALL'>('DRAFT');
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

    const [editingDraft, setEditingDraft] = useState<FaqDraftItem | null>(null);
    const [editTitle, setEditTitle] = useState('');
    const [editQuestion, setEditQuestion] = useState('');
    const [editAnswer, setEditAnswer] = useState('');
    const [editCategory, setEditCategory] = useState('POLICY');
    const [rejectingDraft, setRejectingDraft] = useState<FaqDraftItem | null>(null);
    const [rejectReason, setRejectReason] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const fetchDrafts = useCallback(async (status: string) => {
        setLoading(true);
        setError(null);
        try {
            const url =
                status === 'ALL'
                    ? `${API_BASE}/api/staff/faq-drafts`
                    : `${API_BASE}/api/staff/faq-drafts?status=${encodeURIComponent(status)}`;
            const res = await fetch(url, { headers: getAuthHeaders() });
            if (!res.ok) throw new Error(`Không thể tải danh sách bản nháp FAQ (HTTP ${res.status})`);
            const data = await res.json();
            setDrafts(Array.isArray(data) ? data : []);
        } catch (err: any) {
            setError(err?.message || 'Lỗi kết nối khi tải bản nháp FAQ.');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchDrafts(statusFilter);
    }, [statusFilter, fetchDrafts]);

    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setEditingDraft(null);
                setRejectingDraft(null);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    const showNotice = (tone: 'success' | 'error', text: string) => {
        setNotice({ tone, text });
        setTimeout(() => setNotice(null), 5000);
    };

    const openEditModal = (d: FaqDraftItem) => {
        setEditingDraft(d);
        setEditTitle(d.title || '');
        setEditQuestion(d.question || '');
        setEditAnswer(d.answer || '');
        setEditCategory(d.category || 'POLICY');
    };

    const handleApprove = async (d: FaqDraftItem, overrides?: { title: string; question: string; answer: string; category: string }) => {
        setSubmitting(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/faq-drafts/${d.id}/approve`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify(overrides || {}),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
            setEditingDraft(null);
            showNotice('success', `Đã duyệt bản nháp "${overrides?.title || d.title}" và kích hoạt nạp kho tri thức.`);
            await fetchDrafts(statusFilter);
        } catch (err: any) {
            showNotice('error', `Duyệt thất bại: ${err?.message || 'Lỗi không xác định'}`);
        } finally {
            setSubmitting(false);
        }
    };

    const handleReject = async () => {
        if (!rejectingDraft) return;
        setSubmitting(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/faq-drafts/${rejectingDraft.id}/reject`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ reason: rejectReason.trim() || 'Không phù hợp chính sách hiện hành' }),
            });
            const json = await res.json().catch(() => null);
            if (!res.ok) throw new Error(json?.error || `HTTP ${res.status}`);
            setRejectingDraft(null);
            setRejectReason('');
            showNotice('success', 'Đã từ chối bản nháp FAQ.');
            await fetchDrafts(statusFilter);
        } catch (err: any) {
            showNotice('error', `Từ chối thất bại: ${err?.message || 'Lỗi không xác định'}`);
        } finally {
            setSubmitting(false);
        }
    };

    const filtered = useMemo(() => {
        if (!searchQuery.trim()) return drafts;
        const q = searchQuery.toLowerCase();
        return drafts.filter(
            (d) =>
                String(d.title || '').toLowerCase().includes(q) ||
                String(d.question || '').toLowerCase().includes(q) ||
                String(d.answer || '').toLowerCase().includes(q) ||
                String(d.category || '').toLowerCase().includes(q)
        );
    }, [drafts, searchQuery]);

    const stats = {
        total: drafts.length,
        needsSource: drafts.filter((d) => d.needsSource).length,
        highConf: drafts.filter((d) => typeof d.confidence === 'number' && d.confidence >= 0.8).length,
    };

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                <PageHeader
                    icon={BookOpen}
                    title="Duyệt bản nháp FAQ"
                    subtitle="Rà soát, chỉnh sửa và xuất bản các câu hỏi thường gặp từ lỗ hổng tri thức (L18)."
                    actions={
                        <button type="button" onClick={() => fetchDrafts(statusFilter)} disabled={loading} className={wsBtn.primary}>
                            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
                            <span>Làm mới</span>
                        </button>
                    }
                />

                <UnderlineTabs
                    tabs={[
                        { id: 'DRAFT', label: 'Chờ duyệt' },
                        { id: 'PUBLISHED', label: 'Đã xuất bản' },
                        { id: 'REJECTED', label: 'Đã từ chối' },
                        { id: 'ALL', label: 'Tất cả' },
                    ]}
                    activeTab={statusFilter}
                    onChange={setStatusFilter}
                />

                {notice && <NoticeBanner tone={notice.tone} message={notice.text} onClose={() => setNotice(null)} />}
                {error && <NoticeBanner tone="error" message={error} onClose={() => setError(null)} />}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <KpiMetric label="Số bản nháp hiển thị" value={stats.total} />
                    <KpiMetric label="Cần bổ sung nguồn" value={stats.needsSource} deltaTone="warning" />
                    <KpiMetric label="Độ tin cậy cao (≥80%)" value={stats.highConf} deltaTone="positive" />
                </div>

                <div className="relative max-w-md">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Tìm tiêu đề, câu hỏi, danh mục..."
                        className="w-full pl-9 pr-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                    />
                </div>

                {loading ? (
                    <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-24 rounded-xl bg-[#F3F4F6] animate-pulse" />
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="py-16 text-center bg-white border border-[#E5E7EB] rounded-xl space-y-1.5">
                        <FileText size={28} className="mx-auto text-[#D1D5DB]" />
                        <p className="text-[14px] font-medium text-[#111827]">Chưa có bản nháp FAQ nào</p>
                        <p className="text-[12.5px] text-[#6B7280]">Các đề xuất mới từ luồng lỗ hổng tri thức sẽ xuất hiện tại đây.</p>
                    </div>
                ) : (
                    <div className="space-y-3.5">
                        {filtered.map((d) => {
                            const meta = STATUS_META[d.status] || { label: d.status, tone: 'neutral' as const };
                            const canModerate = d.status === 'DRAFT';
                            return (
                                <article key={d.id} className="bg-white border border-[#E5E7EB] rounded-xl p-5">
                                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                        <div className="space-y-2.5 min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-[12px] text-[#6B7280]">#{d.id}</span>
                                                <StatusBadge dot tone={meta.tone}>{meta.label}</StatusBadge>
                                                <StatusBadge tone="neutral">{d.category || 'GENERAL'}</StatusBadge>
                                                {d.needsSource && <StatusBadge tone="warning">Cần đối chiếu nguồn</StatusBadge>}
                                                {typeof d.confidence === 'number' && (
                                                    <span className="text-[12px] text-[#6B7280] tabular-nums">
                                                        Tin cậy: {Math.round(d.confidence * 100)}%
                                                    </span>
                                                )}
                                            </div>
                                            <h2 className="text-[15px] font-semibold text-[#111827]">{d.title}</h2>
                                            <div className="p-3.5 rounded-lg bg-[#FCFCFD] border border-[#E5E7EB] space-y-1.5 text-[13px]">
                                                <p className="text-[#374151]">
                                                    <strong className="font-medium text-[#111827]">Câu hỏi:</strong> {d.question}
                                                </p>
                                                <p className="text-[#374151] whitespace-pre-line">
                                                    <strong className="font-medium text-[#111827]">Trả lời đề xuất:</strong> {d.answer}
                                                </p>
                                            </div>
                                            {d.createdAt && (
                                                <p className="text-[12px] text-[#6B7280] inline-flex items-center gap-1.5 tabular-nums">
                                                    <Clock size={12} /> Tạo lúc {new Date(d.createdAt).toLocaleString('vi-VN')}
                                                </p>
                                            )}
                                        </div>

                                        {canModerate && (
                                            <div className="flex flex-row lg:flex-col gap-2 shrink-0 lg:w-44">
                                                <button type="button" disabled={submitting} onClick={() => handleApprove(d)} className={`${wsBtn.primary} flex-1`}>
                                                    <CheckCircle2 size={14} />
                                                    <span>Duyệt & Xuất bản</span>
                                                </button>
                                                <button type="button" disabled={submitting} onClick={() => openEditModal(d)} className={`${wsBtn.secondary} flex-1`}>
                                                    <Edit3 size={14} />
                                                    <span>Sửa & Duyệt</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={submitting}
                                                    onClick={() => {
                                                        setRejectingDraft(d);
                                                        setRejectReason('');
                                                    }}
                                                    className={`${wsBtn.danger} flex-1`}
                                                >
                                                    <XCircle size={14} />
                                                    <span>Từ chối</span>
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </article>
                            );
                        })}
                    </div>
                )}

                {editingDraft && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="fixed inset-0 z-50 bg-[#111827]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
                        onClick={() => setEditingDraft(null)}
                    >
                        <div className="bg-white border border-[#E5E7EB] rounded-xl w-full max-w-xl shadow-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
                            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                                <h3 className="text-[15px] font-semibold text-[#111827]">Chỉnh sửa & duyệt FAQ #{editingDraft.id}</h3>
                                <button type="button" onClick={() => setEditingDraft(null)} className="p-1.5 rounded-md text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer">
                                    <X size={16} />
                                </button>
                            </div>
                            <div className="p-5 space-y-3.5">
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">Tiêu đề</label>
                                    <input type="text" value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className={wsInputClass} />
                                </div>
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">Danh mục</label>
                                    <select value={editCategory} onChange={(e) => setEditCategory(e.target.value)} className={wsInputClass}>
                                        <option value="POLICY">POLICY</option>
                                        <option value="WARRANTY">WARRANTY</option>
                                        <option value="SHIPPING">SHIPPING</option>
                                        <option value="COMPLAINT">COMPLAINT</option>
                                        <option value="SLA">SLA</option>
                                        <option value="ORDER_LOOKUP">ORDER_LOOKUP</option>
                                        <option value="GENERAL">GENERAL</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">Câu hỏi chuẩn</label>
                                    <textarea rows={2} value={editQuestion} onChange={(e) => setEditQuestion(e.target.value)} className={wsInputClass} />
                                </div>
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">Câu trả lời xuất bản</label>
                                    <textarea rows={5} value={editAnswer} onChange={(e) => setEditAnswer(e.target.value)} className={wsInputClass} />
                                </div>
                            </div>
                            <div className="px-5 py-3.5 bg-[#FCFCFD] border-t border-[#E5E7EB] flex justify-end gap-2">
                                <button type="button" onClick={() => setEditingDraft(null)} className={wsBtn.secondary}>Hủy</button>
                                <button
                                    type="button"
                                    disabled={submitting || !editQuestion.trim() || !editAnswer.trim()}
                                    onClick={() =>
                                        handleApprove(editingDraft, {
                                            title: editTitle.trim(),
                                            question: editQuestion.trim(),
                                            answer: editAnswer.trim(),
                                            category: editCategory,
                                        })
                                    }
                                    className={wsBtn.primary}
                                >
                                    Lưu & Xuất bản
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {rejectingDraft && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="fixed inset-0 z-50 bg-[#111827]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
                        onClick={() => setRejectingDraft(null)}
                    >
                        <div className="bg-white border border-[#E5E7EB] rounded-xl w-full max-w-md shadow-xl overflow-hidden" onClick={(e) => e.stopPropagation()}>
                            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                                <h3 className="text-[15px] font-semibold text-[#111827]">Từ chối bản nháp #{rejectingDraft.id}</h3>
                                <button type="button" onClick={() => setRejectingDraft(null)} className="p-1.5 rounded-md text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer">
                                    <X size={16} />
                                </button>
                            </div>
                            <div className="p-5">
                                <label className="block text-[12px] font-medium text-[#374151] mb-1">Lý do từ chối</label>
                                <textarea
                                    rows={3}
                                    value={rejectReason}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                    placeholder="Ví dụ: Nội dung trùng với tài liệu chính sách hiện tại..."
                                    className={wsInputClass}
                                />
                            </div>
                            <div className="px-5 py-3.5 bg-[#FCFCFD] border-t border-[#E5E7EB] flex justify-end gap-2">
                                <button type="button" onClick={() => setRejectingDraft(null)} className={wsBtn.secondary}>Hủy</button>
                                <button type="button" disabled={submitting} onClick={handleReject} className={wsBtn.danger}>
                                    Xác nhận từ chối
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
