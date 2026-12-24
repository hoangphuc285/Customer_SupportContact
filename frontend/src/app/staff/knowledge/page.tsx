'use client';

import { useState, useEffect, useMemo } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import { BookOpen, Search, Sparkles, Zap, Plus, X, Upload } from 'lucide-react';
import { PageHeader, StatusBadge, NoticeBanner, wsBtn, wsInputClass } from '@/components/workspace/ui';
import { DataTableCard, wsTable, exportRowsToCsv } from '@/components/workspace/DataTableCard';

export default function StaffKnowledgePage() {
    const [docs, setDocs] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [actionMsg, setActionMsg] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const pageSize = 12;

    const [reloading, setReloading] = useState(false);

    const [testQuery, setTestQuery] = useState('Chính sách đổi trả trong bao nhiêu ngày?');
    const [testResults, setTestResults] = useState<any[] | null>(null);
    const [testing, setTesting] = useState(false);

    const [showUploadModal, setShowUploadModal] = useState(false);
    const [newTitle, setNewTitle] = useState('');
    const [newCategory, setNewCategory] = useState('POLICY');
    const [newSourceUrl, setNewSourceUrl] = useState('');
    const [uploading, setUploading] = useState(false);

    const fetchDocuments = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/kb/documents`, { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setDocs(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Lỗi tải tài liệu KB:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchDocuments();
    }, []);

    const handleReloadKb = async () => {
        setReloading(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/kb/reload`, {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                setActionMsg('Đã kích hoạt n8n L04 KBIngestion. Hệ thống đang phân mảnh và nạp vector vào Qdrant.');
                setTimeout(() => setActionMsg(null), 5000);
            }
        } catch (err) {
            console.error('Lỗi kích hoạt L04:', err);
        } finally {
            setReloading(false);
        }
    };

    const handleTestQuery = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!testQuery.trim() || testing) return;
        setTesting(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/kb/test-query`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ query: testQuery.trim() }),
            });
            if (res.ok) {
                const data = await res.json();
                setTestResults(data.results || []);
            }
        } catch (err) {
            console.error('Lỗi kiểm thử truy vấn:', err);
        } finally {
            setTesting(false);
        }
    };

    const handleUploadDoc = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newTitle.trim() || uploading) return;
        setUploading(true);
        try {
            const res = await fetch(`${API_BASE}/api/staff/kb/upload`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({
                    title: newTitle.trim(),
                    category: newCategory,
                    sourceUrl: newSourceUrl.trim() || 'https://kb.support.local/docs/new',
                }),
            });
            if (res.ok) {
                setShowUploadModal(false);
                setNewTitle('');
                setNewSourceUrl('');
                setActionMsg('Đã thêm tài liệu mới & kích hoạt n8n L04 Ingestion.');
                await fetchDocuments();
                setTimeout(() => setActionMsg(null), 5000);
            }
        } catch (err) {
            console.error('Lỗi upload tài liệu:', err);
        } finally {
            setUploading(false);
        }
    };

    const filteredDocs = useMemo(() => {
        if (!searchQuery.trim()) return docs;
        const q = searchQuery.toLowerCase();
        return docs.filter(
            (d) =>
                String(d.title || '').toLowerCase().includes(q) ||
                String(d.category || '').toLowerCase().includes(q)
        );
    }, [docs, searchQuery]);

    const pagedDocs = filteredDocs.slice((page - 1) * pageSize, page * pageSize);
    const totalChunks = useMemo(() => docs.reduce((acc, d) => acc + (Number(d.chunkCount) || 0), 0), [docs]);

    const handleExport = () => {
        exportRowsToCsv(
            'lotuscare-kb-documents.csv',
            ['Tiêu đề', 'Danh mục', 'Phiên bản', 'Chunks', 'Trạng thái'],
            filteredDocs.map((d) => [d.title, d.category || 'POLICY', `v${d.version || '1.0'}`, d.chunkCount || 0, d.status])
        );
    };

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                <PageHeader
                    icon={BookOpen}
                    title="Kho tri thức RAG"
                    subtitle="Lưu trữ tài liệu chính sách, quản lý phiên bản và đồng bộ vector Qdrant (L04)."
                    actions={
                        <>
                            <button type="button" onClick={handleReloadKb} disabled={reloading} className={wsBtn.secondary}>
                                <Zap size={14} className={reloading ? 'animate-spin text-[#2563EB]' : ''} />
                                <span>{reloading ? 'Đang nạp...' : 'Nạp lại L04'}</span>
                            </button>
                            <button type="button" onClick={() => setShowUploadModal(true)} className={wsBtn.primary}>
                                <Plus size={14} />
                                <span>Thêm tài liệu</span>
                            </button>
                        </>
                    }
                />

                {actionMsg && <NoticeBanner tone="success" message={actionMsg} onClose={() => setActionMsg(null)} />}

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
                    {/* Left: Image-2 hairline table */}
                    <div className="lg:col-span-8">
                        <DataTableCard
                            searchValue={searchQuery}
                            onSearchChange={(v) => {
                                setSearchQuery(v);
                                setPage(1);
                            }}
                            searchPlaceholder="Tìm tiêu đề hoặc danh mục..."
                            onExport={handleExport}
                            onRefresh={fetchDocuments}
                            refreshing={loading}
                            loading={loading}
                            totalCount={filteredDocs.length}
                            page={page}
                            pageSize={pageSize}
                            onPageChange={setPage}
                            unitLabel="tài liệu"
                            summaryLabel="Tổng vector chunks"
                            summaryValue={totalChunks}
                            emptyState={
                                <div className="py-14 text-center space-y-1.5">
                                    <BookOpen size={26} className="mx-auto text-[#D1D5DB]" />
                                    <p className="text-[13.5px] font-medium text-[#111827]">Chưa có tài liệu nào</p>
                                </div>
                            }
                        >
                            <table className={wsTable.table}>
                                <thead>
                                    <tr className={wsTable.theadRow}>
                                        <th className={wsTable.th}>Tiêu đề tài liệu</th>
                                        <th className={wsTable.th}>Danh mục</th>
                                        <th className={wsTable.th}>Phiên bản</th>
                                        <th className={wsTable.thRight}>Chunks</th>
                                        <th className={wsTable.th}>Trạng thái</th>
                                    </tr>
                                </thead>
                                <tbody className={wsTable.tbody}>
                                    {pagedDocs.map((d) => (
                                        <tr key={d.id} className={wsTable.tr}>
                                            <td className={`${wsTable.td} font-medium text-[#111827] max-w-[300px] truncate`}>
                                                {d.title}
                                            </td>
                                            <td className={wsTable.td}>
                                                <StatusBadge tone="neutral">{d.category || 'POLICY'}</StatusBadge>
                                            </td>
                                            <td className={`${wsTable.td} font-mono text-[12px] text-[#4B5563]`}>
                                                v{d.version || '1.0'}
                                            </td>
                                            <td className={`${wsTable.tdRight} font-semibold text-[#111827]`}>
                                                {d.chunkCount || 0}
                                            </td>
                                            <td className={wsTable.td}>
                                                <StatusBadge dot tone="success">{d.status}</StatusBadge>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </DataTableCard>
                    </div>

                    {/* Right: RAG test query card */}
                    <div className="lg:col-span-4 bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
                        <div className="space-y-1">
                            <h2 className="text-[15px] font-semibold text-[#111827] flex items-center gap-2">
                                <Sparkles size={15} className="text-[#2563EB]" />
                                <span>Kiểm thử truy vấn RAG</span>
                            </h2>
                            <p className="text-[12px] text-[#6B7280] leading-relaxed">
                                Endpoint backend hiện trả về mẫu minh họa cục bộ. Dùng nút &ldquo;Nạp lại L04&rdquo; để đồng bộ vector thật vào Qdrant.
                            </p>
                        </div>

                        <form onSubmit={handleTestQuery} className="space-y-2.5">
                            <textarea
                                rows={3}
                                value={testQuery}
                                onChange={(e) => setTestQuery(e.target.value)}
                                className={wsInputClass}
                                placeholder="Nhập câu hỏi kiểm thử..."
                            />
                            <button type="submit" disabled={testing} className={`${wsBtn.primary} w-full`}>
                                <Search size={14} />
                                <span>{testing ? 'Đang truy hồi...' : 'Thực hiện kiểm thử'}</span>
                            </button>
                        </form>

                        {testResults && (
                            <div className="space-y-2 pt-3 border-t border-[#F3F4F6]">
                                <div className="text-[11.5px] font-medium text-[#6B7280]">
                                    Kết quả xem trước (dữ liệu mẫu)
                                </div>
                                {testResults.map((item, idx) => (
                                    <div key={idx} className="p-3 rounded-lg bg-[#FCFCFD] border border-[#E5E7EB] space-y-1">
                                        <div className="flex items-center justify-between gap-2">
                                            <span className="text-[12.5px] font-semibold text-[#111827] truncate">
                                                {item.title}
                                            </span>
                                            <StatusBadge tone="warning">Demo</StatusBadge>
                                        </div>
                                        <p className="text-[12px] text-[#4B5563] leading-relaxed">
                                            &ldquo;{item.chunkSample}&rdquo;
                                        </p>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Upload Modal */}
                {showUploadModal && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="fixed inset-0 z-50 bg-[#111827]/35 backdrop-blur-[2px] flex items-center justify-center p-4"
                        onClick={() => setShowUploadModal(false)}
                    >
                        <form
                            onSubmit={handleUploadDoc}
                            onClick={(e) => e.stopPropagation()}
                            className="bg-white border border-[#E5E7EB] rounded-xl max-w-md w-full shadow-xl overflow-hidden"
                        >
                            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                                <h3 className="text-[15px] font-semibold text-[#111827] flex items-center gap-2">
                                    <Upload size={15} className="text-[#111827]" />
                                    <span>Thêm tài liệu mới vào KB</span>
                                </h3>
                                <button
                                    type="button"
                                    onClick={() => setShowUploadModal(false)}
                                    className="p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                            <div className="p-5 space-y-4">
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">
                                        Tiêu đề tài liệu *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={newTitle}
                                        onChange={(e) => setNewTitle(e.target.value)}
                                        className={wsInputClass}
                                        placeholder="Ví dụ: Chính sách hoàn tiền dịp lễ 2026..."
                                    />
                                </div>
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">
                                        Danh mục
                                    </label>
                                    <select
                                        value={newCategory}
                                        onChange={(e) => setNewCategory(e.target.value)}
                                        className={wsInputClass}
                                    >
                                        <option value="POLICY">POLICY — Đổi trả & Hoàn tiền</option>
                                        <option value="WARRANTY">WARRANTY — Quy định Bảo hành</option>
                                        <option value="SHIPPING">SHIPPING — Vận chuyển</option>
                                        <option value="COMPLAINT">COMPLAINT — Quy trình Khiếu nại</option>
                                        <option value="SLA">SLA — Tiêu chuẩn SLA</option>
                                        <option value="ORDER_LOOKUP">ORDER_LOOKUP — Tra cứu đơn & Serial</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">
                                        URL nguồn tài liệu
                                    </label>
                                    <input
                                        type="url"
                                        value={newSourceUrl}
                                        onChange={(e) => setNewSourceUrl(e.target.value)}
                                        className={wsInputClass}
                                        placeholder="https://docs.google.com/document/d/..."
                                    />
                                </div>
                            </div>
                            <div className="px-5 py-3.5 bg-[#FCFCFD] border-t border-[#E5E7EB] flex justify-end gap-2">
                                <button type="button" onClick={() => setShowUploadModal(false)} className={wsBtn.secondary}>
                                    Hủy
                                </button>
                                <button type="submit" disabled={uploading} className={wsBtn.primary}>
                                    {uploading ? 'Đang lưu...' : 'Lưu & Nạp vector'}
                                </button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
