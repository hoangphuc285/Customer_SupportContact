'use client';

import { useState, useEffect, useMemo } from 'react';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import { Users, UserPlus, X, Copy, Check } from 'lucide-react';
import { PageHeader, StatusBadge, NoticeBanner, wsBtn, wsInputClass } from '@/components/workspace/ui';
import { DataTableCard, wsTable, exportRowsToCsv } from '@/components/workspace/DataTableCard';

export default function StaffCustomersPage() {
    const [customers, setCustomers] = useState<any[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [page, setPage] = useState(1);
    const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
    const pageSize = 15;

    const [name, setName] = useState('');
    const [email, setEmail] = useState('');
    const [phone, setPhone] = useState('');
    const [submitting, setSubmitting] = useState(false);
    const [showAddModal, setShowAddModal] = useState(false);
    const [copiedEmail, setCopiedEmail] = useState<string | null>(null);
    const [notice, setNotice] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

    const fetchCustomers = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/customers`, { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setCustomers(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Lỗi khi tải danh sách khách hàng:', err);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCustomers();
    }, []);

    const handleCreateCustomer = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        try {
            const res = await fetch(`${API_BASE}/api/customers`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ name, email, phone }),
            });
            if (res.ok) {
                setNotice({ tone: 'success', text: 'Tạo khách hàng mới thành công.' });
                setName('');
                setEmail('');
                setPhone('');
                setShowAddModal(false);
                fetchCustomers();
            } else {
                setNotice({ tone: 'error', text: 'Không thể tạo khách hàng. Vui lòng kiểm tra email có bị trùng lặp không.' });
            }
        } catch {
            setNotice({ tone: 'error', text: 'Lỗi kết nối máy chủ.' });
        } finally {
            setSubmitting(false);
            setTimeout(() => setNotice(null), 5000);
        }
    };

    const handleCopy = (text: string) => {
        navigator.clipboard.writeText(text);
        setCopiedEmail(text);
        setTimeout(() => setCopiedEmail(null), 1800);
    };

    const filteredCustomers = useMemo(() => {
        if (!searchQuery.trim()) return customers;
        const q = searchQuery.toLowerCase();
        return customers.filter(
            (c) =>
                String(c.name || '').toLowerCase().includes(q) ||
                String(c.email || '').toLowerCase().includes(q) ||
                String(c.phone || '').toLowerCase().includes(q) ||
                String(c.id || '').toLowerCase().includes(q)
        );
    }, [customers, searchQuery]);

    const paged = useMemo(
        () => filteredCustomers.slice((page - 1) * pageSize, page * pageSize),
        [filteredCustomers, page]
    );

    const toggleAllPage = () => {
        const allSelected = paged.length > 0 && paged.every((c) => selectedIds.has(c.id));
        const next = new Set(selectedIds);
        paged.forEach((c) => (allSelected ? next.delete(c.id) : next.add(c.id)));
        setSelectedIds(next);
    };

    const toggleOne = (id: number) => {
        const next = new Set(selectedIds);
        if (next.has(id)) next.delete(id);
        else next.add(id);
        setSelectedIds(next);
    };

    const handleExport = () => {
        exportRowsToCsv(
            'lotuscare-customers.csv',
            ['ID', 'Khách hàng', 'Email', 'Số điện thoại', 'Trạng thái'],
            filteredCustomers.map((c) => [c.id, c.name, c.email, c.phone || '', 'Hoạt động'])
        );
    };

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                {/* Image 2 Header: clean title left, primary blue button right */}
                <PageHeader
                    title="Khách hàng"
                    subtitle="Hồ sơ liên hệ và thông tin định danh khách hàng đã đăng ký."
                    actions={
                        <button type="button" onClick={() => setShowAddModal(true)} className={wsBtn.primary}>
                            <UserPlus size={14} />
                            <span>Thêm khách hàng</span>
                        </button>
                    }
                />

                {notice && (
                    <NoticeBanner tone={notice.tone} message={notice.text} onClose={() => setNotice(null)} />
                )}

                {/* Image 2 Full-width Enterprise Data Table Card */}
                <DataTableCard
                    searchValue={searchQuery}
                    onSearchChange={(v) => {
                        setSearchQuery(v);
                        setPage(1);
                    }}
                    searchPlaceholder="Tìm kiếm..."
                    onExport={handleExport}
                    exportLabel="Export"
                    onRefresh={fetchCustomers}
                    refreshing={loading}
                    loading={loading}
                    totalCount={filteredCustomers.length}
                    page={page}
                    pageSize={pageSize}
                    onPageChange={setPage}
                    unitLabel="khách hàng"
                    summaryLabel="Tổng khách hàng"
                    summaryValue={customers.length}
                    summaryInfo="Tổng số hồ sơ khách hàng trong hệ thống"
                    emptyState={
                        <div className="py-16 text-center space-y-1.5">
                            <Users size={28} className="mx-auto text-[#D1D5DB]" />
                            <p className="text-[14px] font-medium text-[#111827]">Chưa tìm thấy khách hàng nào</p>
                            <p className="text-[12.5px] text-[#6B7280]">
                                Thử nhập từ khóa khác hoặc nhấn &ldquo;Thêm khách hàng&rdquo;.
                            </p>
                        </div>
                    }
                >
                    <table className={wsTable.table}>
                        <thead>
                            <tr className={wsTable.theadRow}>
                                <th className="py-2.5 px-4 w-10 border-r border-[#F0F1F3]">
                                    <input
                                        type="checkbox"
                                        aria-label="Chọn tất cả khách hàng trên trang"
                                        checked={paged.length > 0 && paged.every((c) => selectedIds.has(c.id))}
                                        onChange={toggleAllPage}
                                        className="w-3.5 h-3.5 rounded border-[#D1D5DB] accent-[#2563EB] cursor-pointer"
                                    />
                                </th>
                                <th className={wsTable.th}>Khách hàng</th>
                                <th className={wsTable.th}>Email</th>
                                <th className={wsTable.th}>Số điện thoại</th>
                                <th className={wsTable.thRight}>Mã KH</th>
                                <th className={wsTable.th}>Trạng thái</th>
                            </tr>
                        </thead>
                        <tbody className={wsTable.tbody}>
                            {paged.map((c) => (
                                <tr key={c.id} className={wsTable.tr}>
                                    <td className="py-3 px-4">
                                        <input
                                            type="checkbox"
                                            aria-label={`Chọn ${c.name}`}
                                            checked={selectedIds.has(c.id)}
                                            onChange={() => toggleOne(c.id)}
                                            className="w-3.5 h-3.5 rounded border-[#D1D5DB] accent-[#2563EB] cursor-pointer"
                                        />
                                    </td>
                                    <td className={`${wsTable.td} font-semibold text-[#111827]`}>{c.name}</td>
                                    <td className={wsTable.td}>
                                        <div className="inline-flex items-center gap-1.5 group text-[#4B5563]">
                                            <span>{c.email}</span>
                                            <button
                                                type="button"
                                                onClick={() => handleCopy(c.email)}
                                                className="opacity-0 group-hover:opacity-100 focus:opacity-100 p-1 text-[#9CA3AF] hover:text-[#111827] rounded cursor-pointer transition-opacity"
                                                title="Sao chép email"
                                                aria-label={`Sao chép ${c.email}`}
                                            >
                                                {copiedEmail === c.email ? (
                                                    <Check size={13} className="text-[#059669]" />
                                                ) : (
                                                    <Copy size={13} />
                                                )}
                                            </button>
                                        </div>
                                    </td>
                                    <td className={`${wsTable.td} tabular-nums text-[#4B5563]`}>{c.phone || '—'}</td>
                                    <td className={`${wsTable.tdRight} font-mono text-[#6B7280]`}>#{c.id}</td>
                                    <td className={wsTable.td}>
                                        <StatusBadge dot tone="success">
                                            Hoạt động
                                        </StatusBadge>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </DataTableCard>

                {/* Add Customer Modal */}
                {showAddModal && (
                    <div
                        role="dialog"
                        aria-modal="true"
                        className="fixed inset-0 z-50 flex items-center justify-center bg-[#111827]/35 backdrop-blur-[2px] p-4"
                        onClick={() => setShowAddModal(false)}
                    >
                        <form
                            onSubmit={handleCreateCustomer}
                            onClick={(e) => e.stopPropagation()}
                            className="w-full max-w-md bg-white rounded-xl border border-[#E5E7EB] shadow-xl overflow-hidden"
                        >
                            <div className="px-5 py-4 border-b border-[#E5E7EB] flex items-center justify-between">
                                <div>
                                    <h3 className="text-[15px] font-semibold text-[#111827]">Thêm khách hàng mới</h3>
                                    <p className="text-[12.5px] text-[#6B7280] mt-0.5">Tạo thông tin định danh khách hàng</p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setShowAddModal(false)}
                                    className="p-1.5 text-[#6B7280] hover:bg-[#F3F4F6] rounded-md cursor-pointer"
                                >
                                    <X size={16} />
                                </button>
                            </div>
                            <div className="p-5 space-y-4">
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">
                                        Họ và tên *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="Nguyễn Văn A"
                                        className={wsInputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">
                                        Email *
                                    </label>
                                    <input
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="customer@example.com"
                                        className={wsInputClass}
                                    />
                                </div>
                                <div>
                                    <label className="block text-[12px] font-medium text-[#374151] mb-1">
                                        Số điện thoại
                                    </label>
                                    <input
                                        type="tel"
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="0905123456"
                                        className={wsInputClass}
                                    />
                                </div>
                            </div>
                            <div className="px-5 py-3.5 bg-[#FCFCFD] border-t border-[#E5E7EB] flex justify-end gap-2">
                                <button type="button" onClick={() => setShowAddModal(false)} className={wsBtn.secondary}>
                                    Hủy
                                </button>
                                <button type="submit" disabled={submitting} className={wsBtn.primary}>
                                    {submitting ? 'Đang tạo...' : 'Xác nhận tạo'}
                                </button>
                            </div>
                        </form>
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
