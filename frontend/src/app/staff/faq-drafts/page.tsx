'use client';

import { useState, useEffect, useCallback } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import {
    BookOpen,
    CheckCircle2,
    XCircle,
    Edit3,
    RefreshCw,
    AlertCircle,
    Search,
    Sparkles,
    X,
    FileText,
    Clock,
} from 'lucide-react';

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

const STATUS_TABS = [
    { key: 'DRAFT', label: 'Chờ duyệt' },
    { key: 'PUBLISHED', label: 'Đã xuất bản' },
    { key: 'REJECTED', label: 'Đã từ chối' },
    { key: 'ALL', label: 'Tất cả' },
] as const;

const STATUS_META: Record<string, { label: string; cls: string }> = {
    DRAFT: { label: 'Chờ duyệt', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
    APPROVED: { label: 'Đã duyệt', cls: 'bg-blue-50 text-blue-800 border-blue-200' },
    PUBLISHED: { label: 'Đã xuất bản', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
    REJECTED: { label: 'Đã từ chối', cls: 'bg-rose-50 text-rose-800 border-rose-200' },
};

export default function StaffFaqDraftsPage() {
    const [drafts, setDrafts] = useState<FaqDraftItem[]>([]);
    const [statusFilter, setStatusFilter] = useState<string>('DRAFT');
    const [searchQuery, setSearchQuery] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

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
            const url = status === 'ALL'
                ? `${API_BASE}/api/staff/faq-drafts`
                : `${API_BASE}/api/staff/faq-drafts?status=${encodeURIComponent(status)}`;
            const res = await fetch(url, { headers: getAuthHeaders() });
            if (!res.ok) {
                throw new Error(`Không thể tải danh sách bản nháp FAQ (HTTP ${res.status})`);
            }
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

    const showNotice = (type: 'ok' | 'err', text: string) => {
        setNotice({ type, text });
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
            if (!res.ok) {
                throw new Error(json?.error || `HTTP ${res.status}`);
            }
            setEditingDraft(null);
            showNotice('ok', `Đã duyệt bản nháp "${overrides?.title || d.title}" và kích hoạt nạp kho tri thức.`);
            await fetchDrafts(statusFilter);
        } catch (err: any) {
            showNotice('err', `Duyệt thất bại: ${err?.message || 'Lỗi không xác định'}`);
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
            if (!res.ok) {
                throw new Error(json?.error || `HTTP ${res.status}`);
            }
            setRejectingDraft(null);
            setRejectReason('');
            showNotice('ok', 'Đã từ chối bản nháp FAQ.');
            await fetchDrafts(statusFilter);
        } catch (err: any) {
            showNotice('err', `Từ chối thất bại: ${err?.message || 'Lỗi không xác định'}`);
        } finally {
            setSubmitting(false);
        }
    };

    const filtered = drafts.filter((d) => {
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
            String(d.title || '').toLowerCase().includes(q) ||
            String(d.question || '').toLowerCase().includes(q) ||
            String(d.answer || '').toLowerCase().includes(q) ||
            String(d.category || '').toLowerCase().includes(q)
        );
    });

    const stats = {
        total: drafts.length,
        needsSource: drafts.filter((d) => d.needsSource).length,
        highConf: drafts.filter((d) => typeof d.confidence === 'number' && d.confidence >= 0.8).length,
    };

    return (
        <ProtectedRoute>
            <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-6">
                {/* Header */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200">
                    <div>
                        <div className="flex items-center gap-2 mb-1">
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-blue-50 text-blue-700 border border-blue-200">
                                <Sparkles className="w-3.5 h-3.5" />
                                Tự động hóa tri thức (L18)
                            </span>
                        </div>
                        <h1 className="text-2xl font-bold text-slate-900 tracking-tight flex items-center gap-2.5">
                            <BookOpen className="w-6 h-6 text-blue-700" />
                            <span>Duyệt bản nháp FAQ</span>
                        </h1>
                        <p className="text-sm text-slate-600 mt-1">
                            Rà soát, chỉnh sửa và xuất bản các câu hỏi thường gặp sinh ra từ lỗ hổng tri thức.
                        </p>
                    </div>

                    <button
                        type="button"
                        onClick={() => fetchDrafts(statusFilter)}
                        disabled={loading}
                        className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors duration-200 disabled:opacity-50 cursor-pointer focus:outline-none focus:ring-2 focus:ring-blue-500 focus:ring-offset-2"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        <span>Làm mới</span>
                    </button>
                </div>

                {notice && (
                    <div
                        role="status"
                        className={`p-3.5 rounded-xl border text-sm font-medium flex items-center gap-2 ${
                            notice.type === 'ok'
                                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                : 'bg-rose-50 border-rose-200 text-rose-800'
                        }`}
                    >
                        {notice.type === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertCircle className="w-4 h-4 shrink-0" />}
                        <span>{notice.text}</span>
                    </div>
                )}

                {/* KPI Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Số bản nháp hiển thị</p>
                        <p className="text-2xl font-bold text-slate-900 mt-1 tabular-nums">{stats.total}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Cần bổ sung nguồn</p>
                        <p className="text-2xl font-bold text-amber-700 mt-1 tabular-nums">{stats.needsSource}</p>
                    </div>
                    <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
                        <p className="text-xs font-semibold text-slate-600 uppercase tracking-wider">Độ tin cậy cao (&gt;= 80%)</p>
                        <p className="text-2xl font-bold text-emerald-700 mt-1 tabular-nums">{stats.highConf}</p>
                    </div>
                </div>

                {/* Filter bar */}
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="inline-flex flex-wrap gap-1 p-1 rounded-xl bg-slate-100 border border-slate-200">
                        {STATUS_TABS.map((tab) => (
                            <button
                                key={tab.key}
                                type="button"
                                onClick={() => setStatusFilter(tab.key)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors duration-200 cursor-pointer ${
                                    statusFilter === tab.key
                                        ? 'bg-white text-blue-700 shadow-sm'
                                        : 'text-slate-600 hover:text-slate-900'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    <div className="relative w-full sm:w-80">
                        <label htmlFor="faq-draft-search" className="sr-only">Tìm kiếm bản nháp FAQ</label>
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                        <input
                            id="faq-draft-search"
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Tìm tiêu đề, câu hỏi, danh mục..."
                            className="w-full pl-9 pr-3 py-2 bg-white border border-slate-200 rounded-lg text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        />
                    </div>
                </div>

                {/* Error / Loading / Empty / List */}
                {error ? (
                    <div className="p-6 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-sm flex items-center justify-between gap-4">
                        <span className="flex items-center gap-2">
                            <AlertCircle className="w-4 h-4 shrink-0" />
                            {error}
                        </span>
                        <button
                            type="button"
                            onClick={() => fetchDrafts(statusFilter)}
                            className="px-3 py-1.5 rounded-lg bg-white border border-rose-200 text-rose-700 text-xs font-semibold hover:bg-rose-100 cursor-pointer"
                        >
                            Thử lại
                        </button>
                    </div>
                ) : loading ? (
                    <div className="space-y-3">
                        {[1, 2, 3].map((i) => (
                            <div key={i} className="h-28 rounded-xl bg-slate-100 animate-pulse" />
                        ))}
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="p-12 rounded-xl bg-white border border-slate-200 text-center">
                        <FileText className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                        <p className="text-sm font-semibold text-slate-700">Chưa có bản nháp FAQ nào</p>
                        <p className="text-xs text-slate-500 mt-1">
                            Các đề xuất mới từ luồng phát hiện lỗ hổng tri thức sẽ xuất hiện tại đây.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {filtered.map((d) => {
                            const meta = STATUS_META[d.status] || { label: d.status, cls: 'bg-slate-100 text-slate-700 border-slate-200' };
                            const canModerate = d.status === 'DRAFT';
                            return (
                                <article
                                    key={d.id}
                                    className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm hover:border-blue-300 transition-colors duration-200"
                                >
                                    <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                                        <div className="space-y-2.5 min-w-0 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className="font-mono text-xs font-bold text-slate-500">#{d.id}</span>
                                                <span className={`px-2.5 py-0.5 rounded-full text-xs font-semibold border ${meta.cls}`}>
                                                    {meta.label}
                                                </span>
                                                <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200">
                                                    {d.category || 'GENERAL'}
                                                </span>
                                                {d.needsSource && (
                                                    <span className="px-2 py-0.5 rounded-md text-xs font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                                                        Cần đối chiếu nguồn
                                                    </span>
                                                )}
                                                {typeof d.confidence === 'number' && (
                                                    <span className="text-xs text-slate-600 font-medium tabular-nums">
                                                        Độ tin cậy: {Math.round(d.confidence * 100)}%
                                                    </span>
                                                )}
                                            </div>

                                            <h2 className="text-base font-bold text-slate-900">{d.title}</h2>
                                            <div className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-sm">
                                                <p className="text-slate-700">
                                                    <span className="font-semibold text-slate-900">Câu hỏi: </span>
                                                    {d.question}
                                                </p>
                                                <p className="text-slate-700 whitespace-pre-line">
                                                    <span className="font-semibold text-slate-900">Trả lời đề xuất: </span>
                                                    {d.answer}
                                                </p>
                                            </div>

                                            {d.createdAt && (
                                                <p className="text-xs text-slate-500 flex items-center gap-1.5">
                                                    <Clock className="w-3.5 h-3.5" />
                                                    <span>Tạo lúc {new Date(d.createdAt).toLocaleString('vi-VN')}</span>
                                                </p>
                                            )}
                                        </div>

                                        {canModerate && (
                                            <div className="flex flex-row lg:flex-col gap-2 shrink-0 lg:w-44">
                                                <button
                                                    type="button"
                                                    disabled={submitting}
                                                    onClick={() => handleApprove(d)}
                                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold transition-colors duration-200 cursor-pointer disabled:opacity-50"
                                                >
                                                    <CheckCircle2 className="w-4 h-4" />
                                                    <span>Duyệt & Xuất bản</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={submitting}
                                                    onClick={() => openEditModal(d)}
                                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-white hover:bg-slate-50 border border-slate-300 text-slate-700 text-xs font-semibold transition-colors duration-200 cursor-pointer disabled:opacity-50"
                                                >
                                                    <Edit3 className="w-4 h-4" />
                                                    <span>Sửa & Duyệt</span>
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={submitting}
                                                    onClick={() => {
                                                        setRejectingDraft(d);
                                                        setRejectReason('');
                                                    }}
                                                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-xs font-semibold transition-colors duration-200 cursor-pointer disabled:opacity-50"
                                                >
                                                    <XCircle className="w-4 h-4" />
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

                {/* Edit & Approve Modal */}
                {editingDraft && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="faq-edit-title"
                        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setEditingDraft(null)}
                    >
                        <div
                            className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl p-6 shadow-xl space-y-4"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <h3 id="faq-edit-title" className="text-base font-bold text-slate-900">
                                    Chỉnh sửa & duyệt FAQ #{editingDraft.id}
                                </h3>
                                <button
                                    type="button"
                                    aria-label="Đóng hộp thoại"
                                    onClick={() => setEditingDraft(null)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <div className="space-y-3">
                                <div>
                                    <label htmlFor="faq-edit-title-input" className="block text-xs font-semibold text-slate-700 mb-1">Tiêu đề</label>
                                    <input
                                        id="faq-edit-title-input"
                                        type="text"
                                        value={editTitle}
                                        onChange={(e) => setEditTitle(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="faq-edit-category" className="block text-xs font-semibold text-slate-700 mb-1">Danh mục</label>
                                    <select
                                        id="faq-edit-category"
                                        value={editCategory}
                                        onChange={(e) => setEditCategory(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-blue-600"
                                    >
                                        <option value="POLICY">Chính sách (POLICY)</option>
                                        <option value="WARRANTY">Bảo hành (WARRANTY)</option>
                                        <option value="SHIPPING">Vận chuyển (SHIPPING)</option>
                                        <option value="COMPLAINT">Khiếu nại (COMPLAINT)</option>
                                        <option value="SLA">Cam kết SLA (SLA)</option>
                                        <option value="ORDER_LOOKUP">Tra cứu đơn hàng (ORDER_LOOKUP)</option>
                                        <option value="GENERAL">Chung (GENERAL)</option>
                                    </select>
                                </div>
                                <div>
                                    <label htmlFor="faq-edit-question" className="block text-xs font-semibold text-slate-700 mb-1">Câu hỏi chuẩn</label>
                                    <textarea
                                        id="faq-edit-question"
                                        rows={2}
                                        value={editQuestion}
                                        onChange={(e) => setEditQuestion(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="faq-edit-answer" className="block text-xs font-semibold text-slate-700 mb-1">Câu trả lời xuất bản</label>
                                    <textarea
                                        id="faq-edit-answer"
                                        rows={5}
                                        value={editAnswer}
                                        onChange={(e) => setEditAnswer(e.target.value)}
                                        className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                                    />
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 pt-2">
                                <button
                                    type="button"
                                    onClick={() => setEditingDraft(null)}
                                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="button"
                                    disabled={submitting || !editQuestion.trim() || !editAnswer.trim()}
                                    onClick={() => handleApprove(editingDraft, {
                                        title: editTitle.trim(),
                                        question: editQuestion.trim(),
                                        answer: editAnswer.trim(),
                                        category: editCategory,
                                    })}
                                    className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                                >
                                    Lưu & Xuất bản
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Reject Modal */}
                {rejectingDraft && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="faq-reject-title"
                        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setRejectingDraft(null)}
                    >
                        <div
                            className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-xl space-y-4"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100">
                                <h3 id="faq-reject-title" className="text-base font-bold text-slate-900">
                                    Từ chối bản nháp #{rejectingDraft.id}
                                </h3>
                                <button
                                    type="button"
                                    aria-label="Đóng hộp thoại"
                                    onClick={() => setRejectingDraft(null)}
                                    className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
                                >
                                    <X className="w-4 h-4" />
                                </button>
                            </div>
                            <div>
                                <label htmlFor="faq-reject-reason" className="block text-xs font-semibold text-slate-700 mb-1">
                                    Lý do từ chối
                                </label>
                                <textarea
                                    id="faq-reject-reason"
                                    rows={3}
                                    value={rejectReason}
                                    onChange={(e) => setRejectReason(e.target.value)}
                                    placeholder="Ví dụ: Nội dung trùng với tài liệu chính sách hiện tại..."
                                    className="w-full px-3 py-2 bg-white border border-slate-300 rounded-lg text-sm text-slate-900 focus:outline-none focus:border-rose-500 focus:ring-2 focus:ring-rose-100"
                                />
                            </div>
                            <div className="flex justify-end gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setRejectingDraft(null)}
                                    className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 text-xs font-semibold hover:bg-slate-50 cursor-pointer"
                                >
                                    Hủy
                                </button>
                                <button
                                    type="button"
                                    disabled={submitting}
                                    onClick={handleReject}
                                    className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50 cursor-pointer"
                                >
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
