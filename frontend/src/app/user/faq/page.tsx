'use client';
import { API_BASE } from '@/utils/api';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { 
    Search, 
    BookOpen, 
    HelpCircle, 
    ShieldCheck, 
    ArrowRight, 
    ChevronDown, 
    Sparkles, 
    Database, 
    Layers, 
    ExternalLink, 
    MessageSquare, 
    Filter,
    RefreshCw,
    Shield,
    RotateCcw,
    AlertTriangle,
    Truck,
    X,
    CheckCircle2,
    Send,
    FileText,
    Copy,
    Check,
    Clock,
    AlertCircle,
    User,
    Phone,
    Mail
} from 'lucide-react';

interface KbDocument {
    id: number;
    sourceKey: string;
    title: string;
    category: string;
    version: string;
    language: string;
    sourceUrl?: string;
    vectorCollection?: string;
    chunkCount: number;
    contentHash?: string;
    status: string;
    lastIngestedAt?: string;
}

type ModalActionType = 'WARRANTY' | 'REFUND' | 'COMPLAINT' | 'SHIPPING';

function FaqContent() {
    const router = useRouter();
    const searchParams = useSearchParams();

    const [documents, setDocuments] = useState<KbDocument[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('ALL');
    const [expandedDocId, setExpandedDocId] = useState<number | null>(null);

    // Modal state
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [activeTab, setActiveTab] = useState<ModalActionType>('WARRANTY');
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [submitSuccess, setSubmitSuccess] = useState<any | null>(null);
    const [copiedCode, setCopiedCode] = useState(false);

    // User state
    const [user, setUser] = useState<any>(null);

    // Form inputs: Bảo hành
    const [warrantyForm, setWarrantyForm] = useState({
        serialNumber: '',
        serviceType: 'SEND_IN',
        issueDescription: '',
    });

    // Form inputs: Đổi trả
    const [refundForm, setRefundForm] = useState({
        orderCode: '',
        amount: '',
        reason: 'Sản phẩm lỗi kỹ thuật trong 7 ngày',
        evidenceUrl: '',
    });

    // Form inputs: Khiếu nại
    const [complaintForm, setComplaintForm] = useState({
        type: 'STAFF',
        severity: 'MAJOR',
        departmentCode: 'AUTO',
        description: '',
    });

    // Form inputs: Vận chuyển
    const [shippingForm, setShippingForm] = useState({
        orderCode: '',
        subject: 'Hỗ trợ kiểm tra tiến độ giao hàng',
        content: '',
    });

    // Đọc thông tin user từ localStorage
    useEffect(() => {
        try {
            const saved = localStorage.getItem('user_account') || localStorage.getItem('user_info');
            if (saved) {
                const parsed = JSON.parse(saved);
                setUser(parsed);
            }
        } catch (e) {
            console.error('Lỗi đọc user:', e);
        }
    }, []);

    // Danh mục tương ứng với hệ thống KB
    const categoryLabels: Record<string, { label: string; color: string; actionType?: ModalActionType; actionTitle?: string }> = {
        POLICY: { 
            label: 'Chính sách Đổi trả', 
            color: 'bg-blue-50 text-blue-700 border-blue-200',
            actionType: 'REFUND',
            actionTitle: 'Gửi Yêu Cầu Đổi Trả'
        },
        WARRANTY: { 
            label: 'Bảo hành Thiết bị', 
            color: 'bg-amber-50 text-amber-700 border-amber-200',
            actionType: 'WARRANTY',
            actionTitle: 'Gửi Phiếu Bảo Hành'
        },
        SHIPPING: { 
            label: 'Vận chuyển & Đơn hàng', 
            color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            actionType: 'SHIPPING',
            actionTitle: 'Hỗ Trợ Giao Hàng'
        },
        COMPLAINT: { 
            label: 'Quy trình Khiếu nại', 
            color: 'bg-rose-50 text-rose-700 border-rose-200',
            actionType: 'COMPLAINT',
            actionTitle: 'Gửi Khiếu Nại Dịch Vụ'
        },
        SLA: { label: 'Tiêu chuẩn SLA', color: 'bg-purple-50 text-purple-700 border-purple-200' },
        ORDER_LOOKUP: { label: 'Tra cứu Mã đơn & Serial', color: 'bg-cyan-50 text-cyan-700 border-cyan-200' },
    };

    // Tự động mở modal nếu có URL query param action
    useEffect(() => {
        const actionParam = searchParams.get('action');
        if (actionParam) {
            const upper = actionParam.toUpperCase();
            if (upper === 'WARRANTY' || upper === 'BAOHANH') {
                setActiveTab('WARRANTY');
                setIsModalOpen(true);
            } else if (upper === 'REFUND' || upper === 'DOITRA') {
                setActiveTab('REFUND');
                setIsModalOpen(true);
            } else if (upper === 'COMPLAINT' || upper === 'KHIEUNAI') {
                setActiveTab('COMPLAINT');
                setIsModalOpen(true);
            } else if (upper === 'SHIPPING' || upper === 'DONHANG') {
                setActiveTab('SHIPPING');
                setIsModalOpen(true);
            }
        }
    }, [searchParams]);

    // Tải danh sách bài viết từ backend CSDL kb_documents
    const fetchKbDocuments = async () => {
        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/portal/kb-documents`);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data) && data.length > 0) {
                    setDocuments(data);
                } else {
                    fallbackDocs();
                }
            } else {
                fallbackDocs();
            }
        } catch {
            fallbackDocs();
        } finally {
            setLoading(false);
        }
    };

    const fallbackDocs = () => {
        setDocuments([
            {
                id: 1,
                sourceKey: 'policy-refund-7days',
                title: 'Chính sách Đổi trả & Hoàn tiền 7 ngày',
                category: 'POLICY',
                version: '1',
                language: 'vi',
                chunkCount: 3,
                vectorCollection: 'support_kb',
                status: 'ACTIVE',
                lastIngestedAt: new Date().toISOString(),
            },
            {
                id: 2,
                sourceKey: 'warranty-policy-rules',
                title: 'Quy định Bảo hành thiết bị và Tiếp nhận sửa chữa',
                category: 'WARRANTY',
                version: '1',
                language: 'vi',
                chunkCount: 4,
                vectorCollection: 'support_kb',
                status: 'ACTIVE',
                lastIngestedAt: new Date().toISOString(),
            },
            {
                id: 3,
                sourceKey: 'shipping-tracking-guide',
                title: 'Hướng dẫn Tra cứu Tiến độ Giao hàng & Vận chuyển',
                category: 'SHIPPING',
                version: '1',
                language: 'vi',
                chunkCount: 2,
                vectorCollection: 'support_kb',
                status: 'ACTIVE',
                lastIngestedAt: new Date().toISOString(),
            },
            {
                id: 4,
                sourceKey: 'complaint-intake-rules',
                title: 'Quy trình Tiếp nhận và Xử lý Khiếu nại Dịch vụ CSKH',
                category: 'COMPLAINT',
                version: '1',
                language: 'vi',
                chunkCount: 3,
                vectorCollection: 'support_kb',
                status: 'ACTIVE',
                lastIngestedAt: new Date().toISOString(),
            },
        ]);
    };

    useEffect(() => {
        fetchKbDocuments();
    }, []);

    // Mở modal theo loại
    const handleOpenModal = (tab: ModalActionType) => {
        setActiveTab(tab);
        setSubmitError(null);
        setSubmitSuccess(null);
        setIsModalOpen(true);
    };

    // Xử lý gửi biểu mẫu
    const handleSubmitForm = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setSubmitError(null);

        const customerId = user?.customerId || user?.id || 2;
        const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (token) headers['Authorization'] = `Bearer ${token}`;

        try {
            if (activeTab === 'WARRANTY') {
                if (!warrantyForm.serialNumber.trim()) {
                    setSubmitError('Vui lòng nhập số Serial thiết bị');
                    setSubmitting(false);
                    return;
                }
                const res = await fetch(`${API_BASE}/api/portal/warranties/claims`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        serialNumber: warrantyForm.serialNumber.trim(),
                        issueDescription: warrantyForm.issueDescription.trim() || 'Yêu cầu bảo hành thiết bị',
                        serviceType: warrantyForm.serviceType,
                        customerId: Number(customerId),
                    }),
                });
                if (res.ok) {
                    const data = await res.json();
                    setSubmitSuccess({
                        type: 'WARRANTY',
                        code: data.caseCode || 'WR-CLAIM',
                        ticketCode: data.ticketCode,
                        title: 'Phiếu Bảo Hành Tiếp Nhận Thành Công',
                        staffName: data.staffName || 'Kỹ thuật viên phòng dịch vụ',
                        description: `Thiết bị Serial ${warrantyForm.serialNumber} đã được hệ thống phân công kỹ thuật viên kiểm tra xử lý.`,
                    });
                } else {
                    const err = await res.json().catch(() => ({}));
                    setSubmitError(err.message || 'Lỗi khi gửi yêu cầu bảo hành');
                }
            } else if (activeTab === 'REFUND') {
                if (!refundForm.orderCode.trim()) {
                    setSubmitError('Vui lòng nhập mã đơn hàng');
                    setSubmitting(false);
                    return;
                }
                const parsedAmount = refundForm.amount.trim() ? Number(refundForm.amount) : undefined;
                if (parsedAmount !== undefined && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
                    setSubmitError('Số tiền đề xuất hoàn phải lớn hơn 0 hoặc để trống để hệ thống lấy theo tổng giá trị đơn.');
                    setSubmitting(false);
                    return;
                }
                const res = await fetch(`${API_BASE}/api/portal/refunds`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        orderCode: refundForm.orderCode.trim(),
                        ...(parsedAmount !== undefined ? { amount: parsedAmount } : {}),
                        reason: refundForm.reason.trim(),
                        evidenceUrl: refundForm.evidenceUrl.trim(),
                        customerId: Number(customerId),
                    }),
                });
                if (res.ok) {
                    const data = await res.json();
                    setSubmitSuccess({
                        type: 'REFUND',
                        code: data.refundCode || 'REF-REQ',
                        ticketCode: data.ticketCode,
                        title: 'Yêu Cầu Đổi Trả / Hoàn Tiền Đã Tiếp Nhận',
                        staffName: data.staffName || 'Bộ phận Kế toán & CSKH',
                        description: `Hệ thống tiếp nhận yêu cầu đổi trả đơn hàng #${refundForm.orderCode}. Cấp phê duyệt: ${data.approvalLevel || 'Tự động'}.`,
                    });
                } else {
                    const err = await res.json().catch(() => ({}));
                    setSubmitError(err.message || 'Lỗi khi gửi yêu cầu đổi trả');
                }
            } else if (activeTab === 'COMPLAINT') {
                if (!complaintForm.description.trim()) {
                    setSubmitError('Vui lòng nhập nội dung khiếu nại chi tiết');
                    setSubmitting(false);
                    return;
                }
                const res = await fetch(`${API_BASE}/api/portal/complaints`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        description: complaintForm.description.trim(),
                        departmentCode: complaintForm.departmentCode === 'AUTO' ? null : complaintForm.departmentCode,
                        severity: complaintForm.severity,
                        type: complaintForm.type,
                        customerId: Number(customerId),
                    }),
                });
                if (res.ok) {
                    const data = await res.json();
                    setSubmitSuccess({
                        type: 'COMPLAINT',
                        code: data.complaintCode || 'CP-INTAKE',
                        ticketCode: data.ticketCode,
                        title: 'Khiếu Nại Đã Được Chuyển Ban Quản Trị',
                        staffName: data.staffName || 'Trưởng nhóm CSKH',
                        description: `Khiếu nại mức độ [${data.severity || complaintForm.severity}] đã được tiếp nhận. Đích danh chuyên viên phụ trách và cam kết hạn xử lý SLA.`,
                    });
                } else {
                    const err = await res.json().catch(() => ({}));
                    setSubmitError(err.message || 'Lỗi khi gửi khiếu nại');
                }
            } else if (activeTab === 'SHIPPING') {
                const res = await fetch(`${API_BASE}/api/portal/tickets`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        subject: shippingForm.subject.trim() || `Hỗ trợ đơn hàng #${shippingForm.orderCode}`,
                        content: shippingForm.content.trim() || `Khách hàng cần kiểm tra đơn hàng #${shippingForm.orderCode}`,
                        customerId: Number(customerId),
                    }),
                });
                if (res.ok) {
                    const data = await res.json();
                    setSubmitSuccess({
                        type: 'SHIPPING',
                        code: data.ticketCode || 'TK-SHIP',
                        ticketCode: data.ticketCode,
                        title: 'Yêu Cầu Hỗ Trợ Đơn Hàng Đã Gửi',
                        staffName: data.assignee || data.assigneeName || 'Điều phối viên giao vận',
                        description: `Phiếu hỗ trợ đã được tạo cho đơn hàng #${shippingForm.orderCode}. Bộ phận vận chuyển sẽ kiểm tra lộ trình ngay.`,
                    });
                } else {
                    const err = await res.json().catch(() => ({}));
                    setSubmitError(err.message || 'Lỗi khi gửi yêu cầu hỗ trợ đơn hàng');
                }
            }
        } catch (err: any) {
            setSubmitError(err.message || 'Lỗi kết nối máy chủ');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCopyCode = (code: string) => {
        navigator.clipboard.writeText(code);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 2000);
    };

    // Lọc theo search & category
    const filteredDocs = documents.filter((doc) => {
        const matchesQuery = 
            !searchQuery || 
            (doc.title || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
            (doc.sourceKey || '').toLowerCase().includes(searchQuery.toLowerCase()) ||
            (doc.category || '').toLowerCase().includes(searchQuery.toLowerCase());
        const matchesCategory = selectedCategory === 'ALL' || doc.category === selectedCategory;
        return matchesQuery && matchesCategory;
    });

    const availableCategories = ['ALL', ...Array.from(new Set(documents.map(d => d.category).filter(Boolean)))];

    return (
        <div className="space-y-6">
            {/* HERO BANNER & SEARCH */}
            <div className="bg-gradient-to-r from-blue-700 via-indigo-700 to-sky-700 rounded-3xl p-6 sm:p-8 text-white shadow-xl relative overflow-hidden">
                <div className="absolute right-0 top-0 w-80 h-80 bg-white/10 rounded-full blur-3xl pointer-events-none" />
                
                <div className="relative z-10 max-w-2xl space-y-4">
                    <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold bg-white/20 text-white backdrop-blur-md">
                        <Database size={13} />
                        <span>Thư viện chính sách & hướng dẫn LotusCare</span>
                    </div>

                    <h1 className="text-2xl sm:text-3xl font-black tracking-tight leading-snug">
                        Trung Tâm Trợ Giúp & Hỏi Đáp (FAQ)
                    </h1>

                    <p className="text-sky-100 text-xs sm:text-sm leading-relaxed">
                        Tìm kiếm bài viết chính sách, hướng dẫn kỹ thuật và gửi trực tiếp yêu cầu <strong>Đổi trả</strong>, <strong>Bảo hành</strong> hoặc <strong>Khiếu nại</strong> ngay tại đây.
                    </p>

                    {/* Ô TÌM KIẾM BÀI VIẾT */}
                    <div className="pt-2">
                        <div className="relative flex items-center bg-white rounded-2xl p-1.5 shadow-lg">
                            <Search size={18} className="text-slate-400 ml-3 shrink-0" />
                            <input
                                type="text"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                placeholder="Nhập từ khóa tìm kiếm (bảo hành, hoàn tiền 7 ngày, tra cứu đơn...)"
                                className="w-full px-3 py-2 text-xs sm:text-sm text-slate-800 placeholder:text-slate-400 focus:outline-none rounded-xl"
                            />
                            {searchQuery && (
                                <button
                                    type="button"
                                    onClick={() => setSearchQuery('')}
                                    className="px-3 text-xs text-slate-400 hover:text-slate-600 font-semibold cursor-pointer"
                                >
                                    Xóa
                                </button>
                            )}
                        </div>
                    </div>
                </div>
            </div>

            {/* ======================================================== */}
            {/* THANH CHỌN DANH MỤC (PILL TABS THEO KB_DOCUMENTS)       */}
            {/* ======================================================== */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
                <span className="text-xs font-bold text-slate-500 shrink-0 flex items-center gap-1 mr-1">
                    <Filter size={13} /> Danh mục:
                </span>
                {availableCategories.map((cat) => {
                    const isSelected = selectedCategory === cat;
                    const catInfo = categoryLabels[cat] || { label: cat, color: 'bg-slate-100 text-slate-700' };
                    return (
                        <button
                            key={cat}
                            type="button"
                            onClick={() => setSelectedCategory(cat)}
                            className={`px-3.5 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap transition cursor-pointer ${
                                isSelected
                                    ? 'bg-indigo-600 text-white shadow-sm'
                                    : 'bg-white border border-slate-200 text-slate-600 hover:border-slate-300'
                            }`}
                        >
                            {cat === 'ALL' ? 'Tất cả bài viết' : catInfo.label}
                        </button>
                    );
                })}
            </div>

            {/* ======================================================== */}
            {/* BANNER HÀNH ĐỘNG NGỮ CẢNH KHI CHỌN 1 DANH MỤC CỤ THỂ */}
            {/* ======================================================== */}
            {selectedCategory !== 'ALL' && (
                <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 text-white flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
                    <div className="space-y-1 text-center sm:text-left">
                        <div className="inline-flex items-center gap-1.5 text-xs text-indigo-300 font-bold">
                            <Sparkles size={13} />
                            <span>Thao tác nhanh cho danh mục này</span>
                        </div>
                        <h4 className="font-extrabold text-sm sm:text-base text-white">
                            {selectedCategory === 'WARRANTY' && 'Bạn muốn gửi yêu cầu bảo hành hoặc sửa chữa thiết bị?'}
                            {selectedCategory === 'POLICY' && 'Bạn muốn yêu cầu đổi sản phẩm mới hoặc hoàn tiền trong 7 ngày?'}
                            {selectedCategory === 'COMPLAINT' && 'Bạn muốn khiếu nại chất lượng dịch vụ hoặc thái độ nhân viên?'}
                            {selectedCategory === 'SHIPPING' && 'Bạn cần hỗ trợ tra cứu lộ trình vận chuyển và giao nhận?'}
                            {selectedCategory === 'SLA' && 'Cam kết SLA dịch vụ và kiểm tra thời hạn xử lý phiếu'}
                            {selectedCategory === 'ORDER_LOOKUP' && 'Tra cứu trực tiếp mã vận đơn hoặc số serial thiết bị'}
                        </h4>
                        <p className="text-xs text-slate-300">
                            Hệ thống tiếp nhận trực tiếp và phân công xử lý theo quy trình tự động.
                        </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                        {selectedCategory === 'WARRANTY' && (
                            <button
                                type="button"
                                onClick={() => handleOpenModal('WARRANTY')}
                                className="px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer"
                            >
                                <Shield size={14} />
                                <span>Gửi Phiếu Bảo Hành</span>
                            </button>
                        )}
                        {selectedCategory === 'POLICY' && (
                            <button
                                type="button"
                                onClick={() => handleOpenModal('REFUND')}
                                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer"
                            >
                                <RotateCcw size={14} />
                                <span>Gửi Yêu Cầu Đổi Trả</span>
                            </button>
                        )}
                        {selectedCategory === 'COMPLAINT' && (
                            <button
                                type="button"
                                onClick={() => handleOpenModal('COMPLAINT')}
                                className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer"
                            >
                                <AlertTriangle size={14} />
                                <span>Gửi Khiếu Nại Dịch Vụ</span>
                            </button>
                        )}
                        {selectedCategory === 'SHIPPING' && (
                            <button
                                type="button"
                                onClick={() => handleOpenModal('SHIPPING')}
                                className="px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer"
                            >
                                <Truck size={14} />
                                <span>Gửi Yêu Cầu Hỗ Trợ Đơn</span>
                            </button>
                        )}
                        {(selectedCategory === 'SLA' || selectedCategory === 'ORDER_LOOKUP') && (
                            <button
                                type="button"
                                onClick={() => handleOpenModal('WARRANTY')}
                                className="px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs shadow-md transition flex items-center gap-1.5 cursor-pointer"
                            >
                                <Send size={14} />
                                <span>Gửi Yêu Cầu Hỗ Trợ</span>
                            </button>
                        )}
                    </div>
                </div>
            )}

            {/* DANH SÁCH BÀI VIẾT CHÍNH SÁCH & HƯỚNG DẪN */}
            <div className="space-y-3">
                <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Hiển thị <strong>{filteredDocs.length}</strong> bài viết hướng dẫn</span>
                    <button
                        type="button"
                        onClick={fetchKbDocuments}
                        className="flex items-center gap-1 text-indigo-600 hover:text-indigo-800 font-semibold cursor-pointer"
                    >
                        <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
                        <span>Tải lại</span>
                    </button>
                </div>

                {loading ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-xs text-slate-400 space-y-2">
                        <RefreshCw size={20} className="animate-spin mx-auto text-indigo-600" />
                        <p>Đang tải danh sách bài viết hướng dẫn...</p>
                    </div>
                ) : filteredDocs.length === 0 ? (
                    <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center space-y-2">
                        <BookOpen size={32} className="mx-auto text-slate-300" />
                        <p className="text-xs font-bold text-slate-700">Không tìm thấy bài viết nào phù hợp</p>
                        <p className="text-[11px] text-slate-400">Thử tìm kiếm với từ khóa khác hoặc mở chat để được hỗ trợ</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-3">
                        {filteredDocs.map((doc) => {
                            const isExpanded = expandedDocId === doc.id;
                            const catInfo = categoryLabels[doc.category] || { label: doc.category, color: 'bg-slate-100 text-slate-700 border-slate-200' };

                            return (
                                <div
                                    key={doc.id}
                                    className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-xs hover:border-indigo-300 transition"
                                >
                                    <div
                                        onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                                        className="p-4 sm:p-5 flex items-start justify-between gap-4 cursor-pointer"
                                    >
                                        <div className="space-y-1.5 flex-1">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${catInfo.color}`}>
                                                    {catInfo.label}
                                                </span>
                                                <span className="px-1.5 py-0.5 bg-slate-100 text-slate-600 font-semibold rounded text-[10px]">
                                                    Phiên bản {doc.version}
                                                </span>
                                            </div>

                                            <h3 className="font-bold text-sm sm:text-base text-slate-900 leading-snug hover:text-indigo-600 transition">
                                                {doc.title}
                                            </h3>

                                            <p className="text-xs text-slate-500 line-clamp-2">
                                                Tài liệu hướng dẫn chính thức của LotusCare. Nhấn để xem tóm tắt chính sách và gửi yêu cầu hỗ trợ nhanh.
                                            </p>
                                        </div>

                                        <ChevronDown
                                            size={20}
                                            className={`text-slate-400 shrink-0 transition-transform duration-200 mt-1 ${
                                                isExpanded ? 'rotate-180 text-indigo-600' : ''
                                            }`}
                                        />
                                    </div>

                                    {/* CHI TIẾT TÀI LIỆU KHI MỞ RỘNG */}
                                    {isExpanded && (
                                        <div className="px-5 pb-5 pt-2 border-t border-slate-100 bg-slate-50/60 space-y-3 text-xs text-slate-700">
                                            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 text-[11px] p-3 rounded-xl bg-white border border-slate-200">
                                                <div>
                                                    <span className="text-slate-500 block">Danh mục:</span>
                                                    <strong className="text-slate-800">{catInfo.label}</strong>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block">Phiên bản:</span>
                                                    <strong className="text-indigo-700">v{doc.version}</strong>
                                                </div>
                                                <div>
                                                    <span className="text-slate-500 block">Ngôn ngữ:</span>
                                                    <strong className="text-slate-800 uppercase">{doc.language || 'vi'}</strong>
                                                </div>
                                            </div>

                                            <div className="bg-white p-3.5 rounded-xl border border-slate-200 space-y-2">
                                                <div className="flex items-center gap-1.5 text-indigo-700 font-bold text-xs">
                                                    <Sparkles size={14} />
                                                    <span>Tóm tắt chính sách áp dụng:</span>
                                                </div>
                                                <p className="text-slate-600 leading-relaxed">
                                                    {doc.category === 'POLICY' && (
                                                        'Khách hàng có quyền yêu cầu hoàn tiền hoặc đổi mới sản phẩm lỗi kỹ thuật trong vòng 7 ngày kể từ khi nhận hàng (tùy chính sách áp dụng theo từng đơn). Hệ thống phân cấp duyệt: Đơn ≤ 500.000đ được duyệt tự động sau khi kiểm tra hợp lệ; đơn > 500.000đ đến 5.000.000đ duyệt bởi Trưởng nhóm CSKH; đơn > 5.000.000đ duyệt bởi Quản lý.'
                                                    )}
                                                    {doc.category === 'WARRANTY' && (
                                                        'Thời hạn bảo hành 12 – 24 tháng theo số Serial thiết bị. Khách hàng có 3 hình thức tiếp nhận: Gửi qua bưu điện, mang trực tiếp đến trạm bảo hành LotusCare, hoặc kỹ thuật viên hỗ trợ tận nơi. Bạn có thể xem số serial trong mục Đơn hàng của tôi.'
                                                    )}
                                                    {doc.category === 'SHIPPING' && (
                                                        'Bạn chỉ cần cung cấp mã đơn hàng trong mục Đơn hàng của tôi hoặc qua cửa sổ Chat hỗ trợ để nhân viên kiểm tra trạng thái giao hàng và hỗ trợ xử lý kịp thời.'
                                                    )}
                                                    {doc.category === 'COMPLAINT' && (
                                                        'Phản ánh chất lượng dịch vụ được chuyển trực tiếp đến bộ phận phụ trách và Ban Quản lý. Khiếu nại mức Khẩn cấp (P1) có thời gian phản hồi mục tiêu ≤ 15 phút và xử lý mục tiêu ≤ 2 giờ.'
                                                    )}
                                                    {doc.category === 'SLA' && (
                                                        'Thời gian phản hồi / giải quyết mục tiêu theo quy tắc SLA của hệ thống: P1 (Khẩn cấp) phản hồi ≤ 15 phút, giải quyết ≤ 4 giờ (khiếu nại ≤ 2 giờ); P2 (Cao) phản hồi ≤ 1 giờ, giải quyết ≤ 24 giờ (hoàn tiền ≤ 12 giờ); P3 (Trung bình) phản hồi ≤ 24 giờ, giải quyết ≤ 72 giờ; P4 (Thấp) phản hồi ≤ 48 giờ, giải quyết ≤ 120 giờ.'
                                                    )}
                                                    {doc.category === 'ORDER_LOOKUP' && (
                                                        'Bạn có thể tra cứu trực tiếp bằng mã đơn hàng hoặc số Serial thiết bị qua cửa sổ Chat hỗ trợ hoặc tại trang Đơn hàng của tôi sau khi đăng nhập.'
                                                    )}
                                                </p>
                                            </div>

                                            <div className="flex flex-col sm:flex-row items-center justify-between gap-3 pt-1">
                                                <span className="text-[10px] text-slate-400">
                                                    Cập nhật lúc: {doc.lastIngestedAt ? new Date(doc.lastIngestedAt).toLocaleString('vi-VN') : 'Mới đây'}
                                                </span>
                                                
                                                {/* NÚT THAO TÁC TRỰC TIẾP TỪ BÀI VIẾT */}
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        const targetType: ModalActionType = 
                                                            doc.category === 'WARRANTY' ? 'WARRANTY' :
                                                            doc.category === 'POLICY' ? 'REFUND' :
                                                            doc.category === 'COMPLAINT' ? 'COMPLAINT' : 'SHIPPING';
                                                        handleOpenModal(targetType);
                                                    }}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 text-indigo-700 font-bold text-xs transition cursor-pointer"
                                                >
                                                    <span>Gửi yêu cầu theo chính sách này</span>
                                                    <ArrowRight size={13} />
                                                </button>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* CALLOUT ACTION BOX */}
            <div className="p-5 rounded-2xl bg-indigo-50 border border-indigo-100 flex flex-col sm:flex-row items-center justify-between gap-4">
                <div className="space-y-1 text-center sm:text-left">
                    <h4 className="font-bold text-sm text-indigo-950">Chưa tìm thấy giải đáp cho vấn đề của bạn?</h4>
                    <p className="text-xs text-indigo-700">Chat ngay với Trợ lý AI ở góc phải hoặc gửi Phiếu hỗ trợ mới để được giải quyết.</p>
                </div>
                <div className="flex items-center gap-2">
                    <Link
                        href="/user/chat"
                        className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition flex items-center gap-1.5 shadow-xs"
                    >
                        <MessageSquare size={14} />
                        <span>Mở Live Chat AI</span>
                    </Link>
                    <button
                        type="button"
                        onClick={() => handleOpenModal('WARRANTY')}
                        className="px-4 py-2 rounded-xl bg-white border border-indigo-200 text-indigo-700 hover:bg-indigo-50 font-bold text-xs transition cursor-pointer"
                    >
                        <span>Gửi Yêu Cầu Mới</span>
                    </button>
                </div>
            </div>

            {/* ======================================================== */}
            {/* POPUP MODAL CHỌN VÀ GỬI BẢO HÀNH / ĐỔI TRẢ / KHIẾU NẠI   */}
            {/* ======================================================== */}
            {isModalOpen && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
                    <div 
                        className="bg-white rounded-3xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* MODAL HEADER */}
                        <div className="px-6 py-4 bg-slate-900 text-white flex items-center justify-between shrink-0">
                            <div>
                                <h3 className="font-black text-base sm:text-lg flex items-center gap-2">
                                    <Sparkles size={18} className="text-amber-400" />
                                    <span>Gửi Yêu Cầu Dịch Vụ Khách Hàng</span>
                                </h3>
                                <p className="text-xs text-slate-300 mt-0.5">
                                    Chọn loại yêu cầu bên dưới để hệ thống chuyển đến bộ phận chuyên trách
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {/* SUCCESS SCREEN */}
                        {submitSuccess ? (
                            <div className="p-6 sm:p-8 text-center space-y-4 overflow-y-auto">
                                <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto">
                                    <CheckCircle2 size={36} />
                                </div>

                                <div className="space-y-1">
                                    <h4 className="text-lg font-black text-slate-900">{submitSuccess.title}</h4>
                                    <p className="text-xs text-slate-600 max-w-md mx-auto">{submitSuccess.description}</p>
                                </div>

                                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2 text-left max-w-md mx-auto">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs text-slate-500">Mã hồ sơ:</span>
                                        <div className="flex items-center gap-1.5">
                                            <span className="font-mono font-bold text-sm text-indigo-600">{submitSuccess.code}</span>
                                            <button
                                                type="button"
                                                onClick={() => handleCopyCode(submitSuccess.code)}
                                                className="p-1 text-slate-400 hover:text-slate-600"
                                            >
                                                {copiedCode ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                            </button>
                                        </div>
                                    </div>
                                    {submitSuccess.ticketCode && (
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs text-slate-500">Mã vé hỗ trợ (Ticket):</span>
                                            <span className="font-mono font-bold text-xs text-slate-800">{submitSuccess.ticketCode}</span>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs text-slate-500">Nhân viên phụ trách:</span>
                                        <span className="font-bold text-xs text-emerald-600">{submitSuccess.staffName}</span>
                                    </div>
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs text-slate-500">Trạng thái:</span>
                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-blue-100 text-blue-800">
                                            Đã tiếp nhận (Open)
                                        </span>
                                    </div>
                                </div>

                                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2">
                                    <Link
                                        href={`/user/tickets?q=${encodeURIComponent(submitSuccess.ticketCode || submitSuccess.code)}`}
                                        onClick={() => setIsModalOpen(false)}
                                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-xs transition flex items-center justify-center gap-1.5 shadow-md shadow-indigo-600/20"
                                    >
                                        <FileText size={14} />
                                        <span>Xem Tiến Trình Tại Vé Hỗ Trợ</span>
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSubmitSuccess(null);
                                            setSubmitError(null);
                                        }}
                                        className="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-xs transition cursor-pointer"
                                    >
                                        Gửi Yêu Cầu Khác
                                    </button>
                                </div>
                            </div>
                        ) : (
                            /* BIỂU MẪU NHẬP LIỆU */
                            <div className="flex flex-col flex-1 overflow-hidden">
                                {/* TAB HEADER CHỌN LOẠI YÊU CẦU */}
                                <div className="grid grid-cols-4 border-b border-slate-200 bg-slate-50 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('WARRANTY')}
                                        className={`py-3 px-2 text-center text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1.5 border-b-2 cursor-pointer ${
                                            activeTab === 'WARRANTY'
                                                ? 'border-amber-500 text-amber-700 bg-white'
                                                : 'border-transparent text-slate-500 hover:text-slate-900'
                                        }`}
                                    >
                                        <Shield size={14} className={activeTab === 'WARRANTY' ? 'text-amber-500' : ''} />
                                        <span>Bảo Hành</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('REFUND')}
                                        className={`py-3 px-2 text-center text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1.5 border-b-2 cursor-pointer ${
                                            activeTab === 'REFUND'
                                                ? 'border-blue-600 text-blue-700 bg-white'
                                                : 'border-transparent text-slate-500 hover:text-slate-900'
                                        }`}
                                    >
                                        <RotateCcw size={14} className={activeTab === 'REFUND' ? 'text-blue-600' : ''} />
                                        <span>Đổi Trả</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('COMPLAINT')}
                                        className={`py-3 px-2 text-center text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1.5 border-b-2 cursor-pointer ${
                                            activeTab === 'COMPLAINT'
                                                ? 'border-rose-600 text-rose-700 bg-white'
                                                : 'border-transparent text-slate-500 hover:text-slate-900'
                                        }`}
                                    >
                                        <AlertTriangle size={14} className={activeTab === 'COMPLAINT' ? 'text-rose-600' : ''} />
                                        <span>Khiếu Nại</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setActiveTab('SHIPPING')}
                                        className={`py-3 px-2 text-center text-xs font-bold transition flex flex-col sm:flex-row items-center justify-center gap-1.5 border-b-2 cursor-pointer ${
                                            activeTab === 'SHIPPING'
                                                ? 'border-emerald-600 text-emerald-700 bg-white'
                                                : 'border-transparent text-slate-500 hover:text-slate-900'
                                        }`}
                                    >
                                        <Truck size={14} className={activeTab === 'SHIPPING' ? 'text-emerald-600' : ''} />
                                        <span>Đơn Hàng</span>
                                    </button>
                                </div>

                                {/* FORM BODY */}
                                <form onSubmit={handleSubmitForm} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
                                    {submitError && (
                                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
                                            <AlertCircle size={15} className="shrink-0" />
                                            <span>{submitError}</span>
                                        </div>
                                    )}

                                    {/* TAB 1: BẢO HÀNH */}
                                    {activeTab === 'WARRANTY' && (
                                        <div className="space-y-3.5">
                                            <div className="p-3 rounded-xl bg-amber-50/80 border border-amber-200 text-amber-900 text-xs">
                                                <strong>Chính sách bảo hành:</strong> Tiếp nhận sửa chữa/bảo hành thiết bị theo số Serial. Hệ thống tự động gán kỹ thuật viên phòng Kỹ thuật xử lý.
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                                    Số Serial thiết bị <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    value={warrantyForm.serialNumber}
                                                    onChange={(e) => setWarrantyForm({ ...warrantyForm, serialNumber: e.target.value })}
                                                    placeholder="Nhập số serial trên thiết bị hoặc trong mục Đơn hàng"
                                                    required
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono focus:outline-none focus:border-amber-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                                    Hình thức tiếp nhận bảo hành
                                                </label>
                                                <select
                                                    value={warrantyForm.serviceType}
                                                    onChange={(e) => setWarrantyForm({ ...warrantyForm, serviceType: e.target.value })}
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-amber-500"
                                                >
                                                    <option value="SEND_IN">Gửi qua Bưu điện (Miễn cước VNPost theo hợp đồng)</option>
                                                    <option value="CARRY_IN">Mang trực tiếp đến Trạm dịch vụ LotusCare</option>
                                                    <option value="ON_SITE">Kỹ thuật viên hỗ trợ tận nơi (Dành cho thiết bị lớn)</option>
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                                    Mô tả tình trạng lỗi kỹ thuật
                                                </label>
                                                <textarea
                                                    rows={3}
                                                    value={warrantyForm.issueDescription}
                                                    onChange={(e) => setWarrantyForm({ ...warrantyForm, issueDescription: e.target.value })}
                                                    placeholder="Mô tả hiện tượng lỗi (ví dụ: máy không lên nguồn, rè loa, mất kết nối Bluetooth...)"
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-amber-500"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* TAB 2: ĐỔI TRẢ */}
                                    {activeTab === 'REFUND' && (
                                        <div className="space-y-3.5">
                                            <div className="p-3 rounded-xl bg-blue-50/80 border border-blue-200 text-blue-900 text-xs">
                                                <strong>Chính sách đổi trả:</strong> Áp dụng đổi trả / hoàn tiền trong 7 ngày. Đơn ≤ 500k tự động duyệt, đơn ≤ 5 triệu Trưởng nhóm duyệt, đơn &gt; 5 triệu Giám đốc duyệt.
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                                        Mã đơn hàng <span className="text-rose-500">*</span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={refundForm.orderCode}
                                                        onChange={(e) => setRefundForm({ ...refundForm, orderCode: e.target.value })}
                                                        placeholder="Nhập mã đơn hàng của bạn"
                                                        required
                                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono focus:outline-none focus:border-blue-500"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                                        Số tiền đề xuất hoàn (VNĐ)
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={1}
                                                        value={refundForm.amount}
                                                        onChange={(e) => setRefundForm({ ...refundForm, amount: e.target.value })}
                                                        placeholder="Để trống để hoàn toàn bộ đơn"
                                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-blue-500"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                                    Lý do yêu cầu đổi trả / hoàn tiền
                                                </label>
                                                <select
                                                    value={refundForm.reason}
                                                    onChange={(e) => setRefundForm({ ...refundForm, reason: e.target.value })}
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-blue-500"
                                                >
                                                    <option value="Sản phẩm lỗi kỹ thuật trong 7 ngày">Sản phẩm lỗi kỹ thuật trong 7 ngày</option>
                                                    <option value="Hàng bể vỡ do quá trình vận chuyển">Hàng bể vỡ do quá trình vận chuyển</option>
                                                    <option value="Giao sai mẫu mã, chủng loại so với đơn đặt">Giao sai mẫu mã, chủng loại so với đơn đặt</option>
                                                    <option value="Sản phẩm không đúng với thông số mô tả">Sản phẩm không đúng với thông số mô tả</option>
                                                    <option value="Khách hàng đổi ý, không có nhu cầu sử dụng">Khách hàng đổi ý, không có nhu cầu sử dụng</option>
                                                </select>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                                    Link ảnh / video bằng chứng (nếu có)
                                                </label>
                                                <input
                                                    type="url"
                                                    value={refundForm.evidenceUrl}
                                                    onChange={(e) => setRefundForm({ ...refundForm, evidenceUrl: e.target.value })}
                                                    placeholder="https://..."
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-blue-500"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* TAB 3: KHIẾU NẠI */}
                                    {activeTab === 'COMPLAINT' && (
                                        <div className="space-y-3.5">
                                            <div className="p-3 rounded-xl bg-rose-50/80 border border-rose-200 text-rose-900 text-xs">
                                                <strong>Quy trình khiếu nại:</strong> Khiếu nại dịch vụ được chuyển thẳng đến Ban Quản trị & Trưởng bộ phận phụ trách. Cam kết phản hồi SLA ≤ 15 phút.
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                                        Phân loại khiếu nại
                                                    </label>
                                                    <select
                                                        value={complaintForm.type}
                                                        onChange={(e) => setComplaintForm({ ...complaintForm, type: e.target.value })}
                                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-rose-500"
                                                    >
                                                        <option value="STAFF">Thái độ phục vụ của nhân viên</option>
                                                        <option value="DELIVERY">Vận chuyển & Giao hàng chậm trễ</option>
                                                        <option value="PRODUCT">Chất lượng sản phẩm không đảm bảo</option>
                                                        <option value="PAYMENT">Vấn đề thanh toán & trừ tiền</option>
                                                        <option value="OTHER">Vấn đề khác</option>
                                                    </select>
                                                </div>

                                                <div>
                                                    <label className="block text-xs font-bold text-slate-700 mb-1">
                                                        Mức độ nghiêm trọng
                                                    </label>
                                                    <select
                                                        value={complaintForm.severity}
                                                        onChange={(e) => setComplaintForm({ ...complaintForm, severity: e.target.value })}
                                                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-rose-500"
                                                    >
                                                        <option value="CRITICAL">P1 - Khẩn cấp (phản hồi ≤ 15p, xử lý ≤ 2h)</option>
                                                        <option value="MAJOR">P2 - Nghiêm trọng (phản hồi ≤ 1h, xử lý ≤ 12h)</option>
                                                        <option value="MINOR">P3 - Tiêu chuẩn (phản hồi ≤ 24h, xử lý ≤ 72h)</option>
                                                    </select>
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                                    Chi tiết sự việc phản ánh <span className="text-rose-500">*</span>
                                                </label>
                                                <textarea
                                                    rows={3}
                                                    value={complaintForm.description}
                                                    onChange={(e) => setComplaintForm({ ...complaintForm, description: e.target.value })}
                                                    placeholder="Vui lòng cung cấp chi tiết sự việc, thời gian xảy ra, nhân viên hoặc shipper liên quan..."
                                                    required
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-rose-500"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* TAB 4: VẬN CHUYỂN */}
                                    {activeTab === 'SHIPPING' && (
                                        <div className="space-y-3.5">
                                            <div className="p-3 rounded-xl bg-emerald-50/80 border border-emerald-200 text-emerald-900 text-xs">
                                                <strong>Hỗ trợ vận chuyển:</strong> Kiểm tra lộ trình đơn hàng, hỗ trợ giục đơn hoặc cập nhật lại địa chỉ nhận hàng kết nối trực tiếp đối tác GHN / GHTK / VNPost.
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                                    Mã đơn hàng cần hỗ trợ
                                                </label>
                                                <input
                                                    type="text"
                                                    value={shippingForm.orderCode}
                                                    onChange={(e) => setShippingForm({ ...shippingForm, orderCode: e.target.value })}
                                                    placeholder="Nhập mã đơn hàng cần kiểm tra"
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm font-mono focus:outline-none focus:border-emerald-500"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-xs font-bold text-slate-700 mb-1">
                                                    Nội dung yêu cầu giao vận
                                                </label>
                                                <textarea
                                                    rows={3}
                                                    value={shippingForm.content}
                                                    onChange={(e) => setShippingForm({ ...shippingForm, content: e.target.value })}
                                                    placeholder="Ví dụ: Đơn hàng giao trễ 2 ngày, xin kiểm tra vị trí bưu phẩm..."
                                                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-xs sm:text-sm focus:outline-none focus:border-emerald-500"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {/* FOOTER NÚT BẤM */}
                                    <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
                                        <button
                                            type="button"
                                            onClick={() => setIsModalOpen(false)}
                                            className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-100 font-semibold text-xs cursor-pointer"
                                        >
                                            Hủy bỏ
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={submitting}
                                            className={`px-5 py-2.5 rounded-xl text-white font-bold text-xs transition flex items-center gap-2 shadow-md cursor-pointer ${
                                                activeTab === 'WARRANTY' ? 'bg-amber-600 hover:bg-amber-700 shadow-amber-600/20' :
                                                activeTab === 'REFUND' ? 'bg-blue-600 hover:bg-blue-700 shadow-blue-600/20' :
                                                activeTab === 'COMPLAINT' ? 'bg-rose-600 hover:bg-rose-700 shadow-rose-600/20' :
                                                'bg-emerald-600 hover:bg-emerald-700 shadow-emerald-600/20'
                                            }`}
                                        >
                                            {submitting ? (
                                                <>
                                                    <RefreshCw size={14} className="animate-spin" />
                                                    <span>Đang gửi...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Send size={14} />
                                                    <span>
                                                        {activeTab === 'WARRANTY' && 'Gửi Phiếu Bảo Hành'}
                                                        {activeTab === 'REFUND' && 'Gửi Yêu Cầu Đổi Trả'}
                                                        {activeTab === 'COMPLAINT' && 'Gửi Khiếu Nại Dịch Vụ'}
                                                        {activeTab === 'SHIPPING' && 'Gửi Yêu Cầu Hỗ Trợ Đơn'}
                                                    </span>
                                                </>
                                            )}
                                        </button>
                                    </div>
                                </form>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}

export default function FaqPage() {
    return (
        <Suspense fallback={
            <div className="bg-white rounded-3xl border border-slate-200 p-8 text-center text-xs text-slate-400 space-y-2">
                <RefreshCw size={24} className="animate-spin mx-auto text-indigo-600" />
                <p>Đang tải Trung Tâm Trợ Giúp...</p>
            </div>
        }>
            <FaqContent />
        </Suspense>
    );
}
