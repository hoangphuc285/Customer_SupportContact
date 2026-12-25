'use client';

import { useState, useEffect, useCallback, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import {
    Plus,
    Minus,
    ArrowRight,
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
    AlertCircle,
    BookOpen,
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
type FaqCategory = 'ALL' | 'ORDER' | 'REFUND' | 'WARRANTY' | 'TICKET';

interface FaqItem {
    id: string;
    category: Exclude<FaqCategory, 'ALL'>;
    question: string;
    answer: string;
    actionHref?: string;
    actionLabel?: string;
}

const FAQ_TABS: { key: FaqCategory; label: string }[] = [
    { key: 'ALL', label: 'Tất cả' },
    { key: 'ORDER', label: 'Đơn hàng' },
    { key: 'REFUND', label: 'Hoàn tiền' },
    { key: 'WARRANTY', label: 'Bảo hành' },
    { key: 'TICKET', label: 'Phiếu & Tài khoản' },
];

const FAQ_ITEMS: FaqItem[] = [
    {
        id: 'track-ticket',
        category: 'TICKET',
        question: 'Làm sao để theo dõi phiếu hỗ trợ?',
        answer: 'Vào mục "Phiếu của tôi" và nhập mã phiếu (VD: TK-...) để xem tiến trình 5 bước, chuyên viên phụ trách và phản hồi mới nhất theo thời gian thực.',
        actionHref: '/user/tickets',
        actionLabel: 'Mở Phiếu của tôi',
    },
    {
        id: 'sla-time',
        category: 'TICKET',
        question: 'Bao lâu thì yêu cầu của tôi được phản hồi?',
        answer: 'LotusCare cam kết thời gian phản hồi rõ ràng: sự cố khẩn cấp phản hồi trong 15 phút, yêu cầu ưu tiên cao (như hoàn tiền) trong 1 giờ, yêu cầu thông thường trong 24 giờ và mức thấp trong 48 giờ.',
    },
    {
        id: 'late-order',
        category: 'ORDER',
        question: 'Đơn hàng giao chậm, tôi cần làm gì?',
        answer: 'Truy cập mục "Đơn hàng & Lịch sử" để kiểm tra mã vận đơn hoặc nhắn mã đơn (VD: DH-2103) qua Live Chat 24/7 để bộ phận giao vận hỗ trợ đôn đốc giao gấp.',
        actionHref: '/user/orders',
        actionLabel: 'Kiểm tra đơn hàng',
    },
    {
        id: 'refund-time',
        category: 'REFUND',
        question: 'Khi nào tôi nhận được tiền hoàn sau khi đổi trả?',
        answer: 'Khách hàng được đổi trả hoặc hoàn tiền 100% trong vòng 7 ngày nếu sản phẩm lỗi từ nhà sản xuất. Đơn ≤ 500.000đ duyệt tự động khi hợp lệ; tiền hoàn về tài khoản trong 24–48 giờ (tối đa 3–5 ngày làm việc tùy ngân hàng).',
        actionHref: '/user/refund',
        actionLabel: 'Gửi yêu cầu hoàn tiền',
    },
    {
        id: 'warranty-serial',
        category: 'WARRANTY',
        question: 'Cách kiểm tra thời hạn bảo hành của thiết bị?',
        answer: 'Mở mục "Bảo hành chính hãng" hoặc mục Bảo hành trong "Đơn hàng & Lịch sử", chọn thiết bị đã mua hoặc nhập số Serial / mã máy (SN-...) để kiểm tra hạn 12–24 tháng và đăng ký sửa chữa miễn phí vận chuyển 2 chiều.',
        actionHref: '/user/warranty',
        actionLabel: 'Đăng ký bảo hành',
    },
    {
        id: 'complaint-process',
        category: 'TICKET',
        question: 'Tôi muốn phản ánh chất lượng dịch vụ thì gửi ở đâu?',
        answer: 'Bạn có thể gửi trực tiếp tại mục "Khiếu nại dịch vụ" kèm mã đơn hàng hoặc mã phiếu liên quan. Yêu cầu sẽ được chuyển thẳng tới bộ phận phụ trách và Ban Quản lý.',
        actionHref: '/user/complaint',
        actionLabel: 'Gửi khiếu nại',
    },
];

const FALLBACK_KB_DOCS: KbDocument[] = [
    {
        id: 1,
        sourceKey: 'policy-refund-7days',
        title: 'Chính sách đổi trả & hoàn tiền 7 ngày',
        category: 'POLICY',
        version: '1',
        language: 'vi',
        chunkCount: 3,
        status: 'ACTIVE',
    },
    {
        id: 2,
        sourceKey: 'warranty-policy-rules',
        title: 'Chính sách bảo hành thiết bị chính hãng',
        category: 'WARRANTY',
        version: '1',
        language: 'vi',
        chunkCount: 4,
        status: 'ACTIVE',
    },
    {
        id: 3,
        sourceKey: 'sla-commitment-rules',
        title: 'Cam kết thời gian xử lý',
        category: 'SLA',
        version: '1',
        language: 'vi',
        chunkCount: 2,
        status: 'ACTIVE',
    },
    {
        id: 4,
        sourceKey: 'complaint-intake-rules',
        title: 'Quy trình tiếp nhận & xử lý khiếu nại',
        category: 'COMPLAINT',
        version: '1',
        language: 'vi',
        chunkCount: 3,
        status: 'ACTIVE',
    },
];

function cleanCustomerTitle(rawTitle: string, category?: string): string {
    const cleaned = (rawTitle || '')
        .replace(/\s*\((?:Luồng|Flow)\s*L\d+[^)]*\)/gi, '')
        .replace(/\s*\(SLA\)/gi, '')
        .replace(/\bVKU Store\b/gi, 'LotusCare')
        .trim();

    // If backend returns a raw internal filename (e.g. Tai_Lieu_VKU_V2), present a clear customer-friendly title
    if (!cleaned || /[_]/.test(cleaned) || /\bVKU\b/i.test(cleaned)) {
        switch ((category || '').toUpperCase()) {
            case 'POLICY':
                return 'Chính sách đổi trả & hoàn tiền 7 ngày';
            case 'WARRANTY':
                return 'Chính sách bảo hành thiết bị chính hãng';
            case 'COMPLAINT':
                return 'Quy trình tiếp nhận & xử lý khiếu nại';
            case 'SHIPPING':
            case 'ORDER_LOOKUP':
                return 'Chính sách giao hàng & tra cứu đơn';
            default:
                return 'Chính sách & Cam kết thời gian hỗ trợ LotusCare';
        }
    }
    return cleaned;
}

function getPolicySummary(category: string): { short: string; bullets: string[]; modalTab: ModalActionType; actionLabel: string } {
    switch ((category || '').toUpperCase()) {
        case 'POLICY':
            return {
                short: 'Đổi trả hoặc hoàn tiền 100% trong 7 ngày nếu lỗi từ nhà sản xuất.',
                bullets: [
                    'Áp dụng đổi mới hoặc hoàn tiền 100% trong vòng 7 ngày kể từ ngày nhận hàng đối với lỗi kỹ thuật.',
                    'Quy trình duyệt minh bạch: đơn ≤ 500.000đ duyệt tự động khi hợp lệ; > 500.000đ đến 5.000.000đ Trưởng nhóm duyệt; > 5.000.000đ Quản lý duyệt.',
                    'Tiền hoàn về tài khoản trong 24–48 giờ (tối đa 3–5 ngày làm việc tùy ngân hàng).',
                ],
                modalTab: 'REFUND',
                actionLabel: 'Gửi yêu cầu đổi trả',
            };
        case 'WARRANTY':
            return {
                short: 'Bảo hành tiêu chuẩn 12–24 tháng theo số Serial, miễn phí vận chuyển 2 chiều.',
                bullets: [
                    'Thời hạn bảo hành từ 12 đến 24 tháng theo từng sản phẩm và số Serial / mã máy (SN-...).',
                    'Hỗ trợ 3 hình thức: gửi qua bưu điện, mang trực tiếp đến trạm LotusCare hoặc kỹ thuật viên hỗ trợ tận nơi.',
                    'Hỗ trợ 100% phí vận chuyển 2 chiều cho thiết bị đủ điều kiện bảo hành.',
                    'Từ chối bảo hành với thiết bị rơi vỡ, ngấm nước hoặc rách tem bảo hành.',
                ],
                modalTab: 'WARRANTY',
                actionLabel: 'Gửi phiếu bảo hành',
            };
        case 'COMPLAINT':
            return {
                short: 'Tiếp nhận phản ánh dịch vụ và chuyển thẳng tới Ban Quản lý để ưu tiên giải quyết.',
                bullets: [
                    'Mọi phản ánh về chất lượng phục vụ, giao hàng hoặc sản phẩm được chuyển tự động đến đúng bộ phận phụ trách.',
                    'Khiếu nại mức Khẩn cấp được phản hồi trong 15 phút và giải quyết trong 2 giờ.',
                    'Khách hàng theo dõi đầy đủ tiến trình xử lý tại mục Phiếu của tôi.',
                ],
                modalTab: 'COMPLAINT',
                actionLabel: 'Gửi khiếu nại dịch vụ',
            };
        case 'SHIPPING':
        case 'ORDER_LOOKUP':
            return {
                short: 'Tra cứu hành trình giao nhận, mã vận đơn và hỗ trợ giục đơn giao chậm.',
                bullets: [
                    'Tra cứu trạng thái đơn hàng và số Serial trực tiếp trong mục Đơn hàng & Lịch sử.',
                    'Nhắn mã đơn (DH-...) vào Live Chat 24/7 để kiểm tra tiến độ vận chuyển tức thì.',
                    'Đơn trễ dự kiến sẽ được hệ thống tự động gửi thông báo cập nhật và đôn đốc giao gấp.',
                ],
                modalTab: 'SHIPPING',
                actionLabel: 'Hỗ trợ đơn hàng',
            };
        default:
            return {
                short: 'Phản hồi nhanh từ 15 phút đến 1 giờ, giải quyết đúng hẹn theo mức độ ưu tiên.',
                bullets: [
                    'Mức Khẩn cấp: Phản hồi trong 15 phút, giải quyết trong 4 giờ (riêng khiếu nại trong 2 giờ).',
                    'Mức Ưu tiên cao: Phản hồi trong 1 giờ, giải quyết trong 24 giờ (riêng hoàn tiền trong 12 giờ).',
                    'Mức Thông thường: Phản hồi trong 24 giờ, giải quyết trong 72 giờ.',
                    'Mức Thấp: Phản hồi trong 48 giờ, giải quyết trong 120 giờ.',
                ],
                modalTab: 'SHIPPING',
                actionLabel: 'Gửi phiếu hỗ trợ',
            };
    }
}

function FaqContent() {
    const searchParams = useSearchParams();

    const [documents, setDocuments] = useState<KbDocument[]>([]);
    const [loadingDocs, setLoadingDocs] = useState(true);
    const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
    const [activeCategory, setActiveCategory] = useState<FaqCategory>('ALL');
    const [openFaqId, setOpenFaqId] = useState<string | null>(FAQ_ITEMS[0].id);
    const [selectedDoc, setSelectedDoc] = useState<KbDocument | null>(null);

    // Quick Request Modal state (preserves ?action=WARRANTY|REFUND|COMPLAINT|SHIPPING)
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [activeModalTab, setActiveModalTab] = useState<ModalActionType>('WARRANTY');
    const [submitting, setSubmitting] = useState(false);
    const [submitError, setSubmitError] = useState<string | null>(null);
    const [submitSuccess, setSubmitSuccess] = useState<any | null>(null);
    const [copiedCode, setCopiedCode] = useState(false);
    const [user, setUser] = useState<any>(null);

    const [warrantyForm, setWarrantyForm] = useState({
        serialNumber: '',
        serviceType: 'SEND_IN',
        issueDescription: '',
    });
    const [refundForm, setRefundForm] = useState({
        orderCode: '',
        amount: '',
        reason: 'Sản phẩm lỗi kỹ thuật trong 7 ngày',
        evidenceUrl: '',
    });
    const [complaintForm, setComplaintForm] = useState({
        type: 'STAFF',
        severity: 'MAJOR',
        departmentCode: 'AUTO',
        description: '',
    });
    const [shippingForm, setShippingForm] = useState({
        orderCode: '',
        subject: 'Hỗ trợ kiểm tra tiến độ giao hàng',
        content: '',
    });

    useEffect(() => {
        try {
            const saved = localStorage.getItem('user_account') || localStorage.getItem('user_info');
            if (saved) setUser(JSON.parse(saved));
        } catch {
            // ignore
        }
    }, []);

    useEffect(() => {
        const q = searchParams.get('q');
        if (q !== null) setSearchQuery(q);

        const actionParam = searchParams.get('action');
        if (actionParam) {
            const upper = actionParam.toUpperCase();
            if (upper === 'WARRANTY' || upper === 'BAOHANH') {
                setActiveModalTab('WARRANTY');
                setIsModalOpen(true);
            } else if (upper === 'REFUND' || upper === 'DOITRA') {
                setActiveModalTab('REFUND');
                setIsModalOpen(true);
            } else if (upper === 'COMPLAINT' || upper === 'KHIEUNAI') {
                setActiveModalTab('COMPLAINT');
                setIsModalOpen(true);
            } else if (upper === 'SHIPPING' || upper === 'DONHANG') {
                setActiveModalTab('SHIPPING');
                setIsModalOpen(true);
            }
        }
    }, [searchParams]);

    useEffect(() => {
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') {
                setSelectedDoc(null);
                setIsModalOpen(false);
            }
        };
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, []);

    const fetchKbDocuments = useCallback(async () => {
        setLoadingDocs(true);
        try {
            const res = await fetch(`${API_BASE}/api/portal/kb-documents`);
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data) && data.length > 0) {
                    const existingCategories = new Set(
                        data.map((d: KbDocument) => (d.category || '').toUpperCase())
                    );
                    const supplementary = FALLBACK_KB_DOCS.filter(
                        (fallback) => !existingCategories.has(fallback.category.toUpperCase())
                    ).map((fallback, idx) => ({ ...fallback, id: -100 - idx }));
                    setDocuments([...data, ...supplementary]);
                    return;
                }
            }
            setDocuments(FALLBACK_KB_DOCS);
        } catch {
            setDocuments(FALLBACK_KB_DOCS);
        } finally {
            setLoadingDocs(false);
        }
    }, []);

    useEffect(() => {
        fetchKbDocuments();
    }, [fetchKbDocuments]);

    const handleOpenModal = (tab: ModalActionType) => {
        setSelectedDoc(null);
        setActiveModalTab(tab);
        setSubmitError(null);
        setSubmitSuccess(null);
        setIsModalOpen(true);
    };

    const handleSubmitForm = async (e: React.FormEvent) => {
        e.preventDefault();
        setSubmitting(true);
        setSubmitError(null);

        const customerId = user?.customerId || user?.id;
        const headers = getAuthHeaders(true);

        try {
            if (activeModalTab === 'WARRANTY') {
                if (!warrantyForm.serialNumber.trim()) {
                    setSubmitError('Vui lòng nhập số Serial thiết bị.');
                    return;
                }
                const res = await fetch(`${API_BASE}/api/portal/warranties/claims`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        serialNumber: warrantyForm.serialNumber.trim(),
                        issueDescription: warrantyForm.issueDescription.trim() || 'Yêu cầu bảo hành thiết bị',
                        serviceType: warrantyForm.serviceType,
                        ...(customerId ? { customerId: Number(customerId) } : {}),
                    }),
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    setSubmitSuccess({
                        code: data.caseCode || 'WR-CLAIM',
                        ticketCode: data.ticketCode,
                        title: 'Đã tiếp nhận phiếu bảo hành',
                        staffName: data.staffName || 'Kỹ thuật viên LotusCare',
                        description: `Thiết bị Serial ${warrantyForm.serialNumber} đã được phân công kiểm tra và xử lý.`,
                    });
                } else {
                    setSubmitError(data.message || data.error || 'Vui lòng đăng nhập để gửi yêu cầu bảo hành.');
                }
            } else if (activeModalTab === 'REFUND') {
                if (!refundForm.orderCode.trim()) {
                    setSubmitError('Vui lòng nhập mã đơn hàng.');
                    return;
                }
                const parsedAmount = refundForm.amount.trim() ? Number(refundForm.amount) : undefined;
                if (parsedAmount !== undefined && (!Number.isFinite(parsedAmount) || parsedAmount <= 0)) {
                    setSubmitError('Số tiền đề xuất hoàn phải lớn hơn 0 hoặc để trống.');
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
                        ...(customerId ? { customerId: Number(customerId) } : {}),
                    }),
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    setSubmitSuccess({
                        code: data.refundCode || 'REF-REQ',
                        ticketCode: data.ticketCode,
                        title: 'Đã tiếp nhận yêu cầu đổi trả & hoàn tiền',
                        staffName: data.staffName || 'Bộ phận Kế toán & Hỗ trợ',
                        description: `Yêu cầu đổi trả đơn hàng #${refundForm.orderCode} đã được tạo thành công.`,
                    });
                } else {
                    setSubmitError(data.message || data.error || 'Vui lòng đăng nhập để gửi yêu cầu hoàn tiền.');
                }
            } else if (activeModalTab === 'COMPLAINT') {
                if (!complaintForm.description.trim()) {
                    setSubmitError('Vui lòng nhập nội dung khiếu nại chi tiết.');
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
                        ...(customerId ? { customerId: Number(customerId) } : {}),
                    }),
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    setSubmitSuccess({
                        code: data.complaintCode || 'CP-INTAKE',
                        ticketCode: data.ticketCode,
                        title: 'Đã tiếp nhận khiếu nại dịch vụ',
                        staffName: data.staffName || 'Trưởng nhóm Chăm sóc khách hàng',
                        description: 'Khiếu nại của bạn đã được chuyển tới bộ phận chuyên trách để ưu tiên xử lý sớm nhất.',
                    });
                } else {
                    setSubmitError(data.message || data.error || 'Vui lòng đăng nhập để gửi khiếu nại.');
                }
            } else {
                const res = await fetch(`${API_BASE}/api/portal/tickets`, {
                    method: 'POST',
                    headers,
                    body: JSON.stringify({
                        subject: shippingForm.subject.trim() || `Hỗ trợ đơn hàng #${shippingForm.orderCode}`,
                        content: shippingForm.content.trim() || `Cần kiểm tra tiến độ đơn hàng #${shippingForm.orderCode}`,
                        ...(customerId ? { customerId: Number(customerId) } : {}),
                    }),
                });
                const data = await res.json().catch(() => ({}));
                if (res.ok) {
                    setSubmitSuccess({
                        code: data.ticketCode || 'TK-SHIP',
                        ticketCode: data.ticketCode,
                        title: 'Đã gửi yêu cầu hỗ trợ đơn hàng',
                        staffName: data.assignee || data.assigneeName || 'Chuyên viên giao vận',
                        description: `Phiếu hỗ trợ cho đơn hàng #${shippingForm.orderCode} đã được tiếp nhận.`,
                    });
                } else {
                    setSubmitError(data.message || data.error || 'Vui lòng đăng nhập để gửi yêu cầu hỗ trợ.');
                }
            }
        } catch (err: any) {
            setSubmitError(err?.message || 'Lỗi kết nối máy chủ.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleCopyCode = (code: string) => {
        navigator.clipboard?.writeText(code);
        setCopiedCode(true);
        setTimeout(() => setCopiedCode(false), 1800);
    };

    const q = searchQuery.trim().toLowerCase();

    const filteredFaqs = FAQ_ITEMS.filter((item) => {
        const matchCat = activeCategory === 'ALL' || item.category === activeCategory;
        const matchQ = !q || item.question.toLowerCase().includes(q) || item.answer.toLowerCase().includes(q);
        return matchCat && matchQ;
    });

    const filteredDocs = documents.filter((doc) => {
        if (!q) return true;
        const cleanTitle = cleanCustomerTitle(doc.title, doc.category).toLowerCase();
        const summary = getPolicySummary(doc.category).short.toLowerCase();
        return cleanTitle.includes(q) || summary.includes(q) || (doc.category || '').toLowerCase().includes(q);
    });

    const handleSearchSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const el = document.getElementById('faq-main-content');
        if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    };

    return (
        <div>
            {/* DARK NAVY SEARCH HEADER — EXACT IMAGE 2 STYLE */}
            <section className="bg-[#0B1C34] py-14 sm:py-16 px-4">
                <div className="max-w-3xl mx-auto text-center">
                    <h1 className="text-[28px] sm:text-[38px] font-extrabold text-white tracking-[-0.025em] leading-tight">
                        Câu hỏi thường gặp &amp; Chính sách
                    </h1>
                    <p className="text-[14.5px] sm:text-[15.5px] text-slate-300 mt-2.5">
                        Tìm câu trả lời nhanh hoặc tra cứu các chính sách chính thức của LotusCare
                    </p>

                    <form
                        onSubmit={handleSearchSubmit}
                        className="max-w-[620px] mx-auto mt-7 bg-white rounded-xl p-1.5 pl-4 sm:pl-5 flex items-center gap-2 shadow-[0_14px_34px_-12px_rgba(0,0,0,0.45)]"
                    >
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            aria-label="Tìm kiếm câu hỏi thường gặp và chính sách"
                            placeholder="Nhập từ khóa: đơn hàng, hoàn tiền, bảo hành, khiếu nại..."
                            className="flex-1 min-w-0 bg-transparent text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none py-2"
                        />
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                aria-label="Xóa từ khóa"
                                className="p-1.5 text-slate-400 hover:text-slate-700 cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        )}
                        <button
                            type="submit"
                            className="px-5 sm:px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold transition-colors shrink-0 cursor-pointer"
                        >
                            Tìm kiếm
                        </button>
                    </form>
                </div>
            </section>

            {/* 2-COLUMN FAQ & POLICIES BODY */}
            <section id="faq-main-content" className="bg-[#F4F7FB] py-12 sm:py-16">
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
                    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
                        {/* LEFT COLUMN: FAQ ACCORDION */}
                        <div className="lg:col-span-7">
                            <h2 className="text-[22px] font-extrabold text-[#0B1B34] tracking-[-0.015em]">
                                Câu hỏi thường gặp
                            </h2>

                            {/* Filter Pills */}
                            <div className="flex flex-wrap items-center gap-2 mt-4 mb-5">
                                {FAQ_TABS.map((tab) => {
                                    const active = activeCategory === tab.key;
                                    return (
                                        <button
                                            key={tab.key}
                                            type="button"
                                            onClick={() => setActiveCategory(tab.key)}
                                            className={`px-4 py-1.5 rounded-lg text-[13px] font-semibold transition-colors cursor-pointer ${
                                                active
                                                    ? 'bg-[#2563EB] text-white shadow-xs'
                                                    : 'bg-white text-[#475569] hover:text-[#0B1B34] border border-slate-200/80 hover:border-slate-300'
                                            }`}
                                        >
                                            {tab.label}
                                        </button>
                                    );
                                })}
                            </div>

                            {filteredFaqs.length === 0 ? (
                                <div className="bg-white rounded-xl border border-slate-200/80 p-8 text-center space-y-3">
                                    <p className="text-[14.5px] font-bold text-[#0B1B34]">
                                        Không tìm thấy câu hỏi phù hợp với &ldquo;{searchQuery}&rdquo;
                                    </p>
                                    <p className="text-[13px] text-[#64748B]">
                                        Thử từ khóa khác hoặc mở Live Chat 24/7 để Trợ lý AI giải đáp ngay.
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearchQuery('');
                                            setActiveCategory('ALL');
                                        }}
                                        className="px-4 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-[13px] font-semibold text-[#0B1B34] cursor-pointer"
                                    >
                                        Xem tất cả câu hỏi
                                    </button>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {filteredFaqs.map((item) => {
                                        const isOpen = openFaqId === item.id;
                                        return (
                                            <div
                                                key={item.id}
                                                className="bg-white rounded-xl border border-slate-200/80 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-slate-300/90 transition-colors"
                                            >
                                                <button
                                                    type="button"
                                                    aria-expanded={isOpen}
                                                    onClick={() => setOpenFaqId(isOpen ? null : item.id)}
                                                    className="w-full px-5 sm:px-6 py-4 flex items-center justify-between gap-4 text-left cursor-pointer"
                                                >
                                                    <span className="text-[14.5px] font-bold text-[#0B1B34]">
                                                        {item.question}
                                                    </span>
                                                    <span className="text-[#2563EB] shrink-0">
                                                        {isOpen ? <Minus size={17} /> : <Plus size={17} />}
                                                    </span>
                                                </button>

                                                {isOpen && (
                                                    <div className="px-5 sm:px-6 pb-5 pt-0 space-y-2.5">
                                                        <p className="text-[13.5px] text-[#526077] leading-relaxed">
                                                            {item.answer}
                                                        </p>
                                                        {item.actionHref && item.actionLabel && (
                                                            <Link
                                                                href={item.actionHref}
                                                                className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8]"
                                                            >
                                                                <span>{item.actionLabel}</span>
                                                                <ArrowRight size={13.5} />
                                                            </Link>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>

                        {/* RIGHT COLUMN: POLICIES FROM BACKEND KB_DOCUMENTS */}
                        <div className="lg:col-span-5">
                            <div className="flex items-center justify-between gap-3">
                                <h2 className="text-[22px] font-extrabold text-[#0B1B34] tracking-[-0.015em]">
                                    Chính sách
                                </h2>
                                <button
                                    type="button"
                                    onClick={fetchKbDocuments}
                                    disabled={loadingDocs}
                                    className="inline-flex items-center gap-1 text-[13px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] cursor-pointer disabled:opacity-50"
                                >
                                    <RefreshCw size={13} className={loadingDocs ? 'animate-spin' : ''} />
                                    <span>Tải lại</span>
                                </button>
                            </div>

                            {loadingDocs ? (
                                <div className="space-y-3.5 mt-4">
                                    {[1, 2, 3, 4].map((n) => (
                                        <div
                                            key={n}
                                            className="bg-white rounded-xl border border-slate-200/80 p-5 animate-pulse space-y-2.5"
                                        >
                                            <div className="h-4 w-2/3 bg-slate-200 rounded" />
                                            <div className="h-3.5 w-full bg-slate-100 rounded" />
                                            <div className="h-3.5 w-24 bg-slate-200 rounded" />
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="space-y-3.5 mt-4">
                                    {(filteredDocs.length > 0 ? filteredDocs : documents).map((doc) => {
                                        const info = getPolicySummary(doc.category);
                                        const cleanTitle = cleanCustomerTitle(doc.title, doc.category);

                                        return (
                                            <div
                                                key={doc.id}
                                                className="bg-white rounded-xl border border-slate-200/80 p-5 shadow-[0_1px_3px_rgba(15,23,42,0.03)] hover:border-blue-200 transition-colors"
                                            >
                                                <h3 className="text-[15px] font-bold text-[#0B1B34] leading-snug">
                                                    {cleanTitle}
                                                </h3>
                                                <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                                                    {info.short}
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() => setSelectedDoc(doc)}
                                                    className="mt-3 inline-flex items-center gap-1 text-[13.5px] font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors cursor-pointer"
                                                >
                                                    <span>Xem chi tiết</span>
                                                    <ArrowRight size={14} />
                                                </button>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* SOFT BLUE BOTTOM CALLOUT — EXACT IMAGE 2 STYLE */}
            <section className="bg-[#E3ECFD] py-12 px-4 text-center">
                <div className="max-w-xl mx-auto">
                    <h2 className="text-[20px] sm:text-[22px] font-extrabold text-[#0B1B34] tracking-[-0.015em]">
                        Chưa tìm thấy câu trả lời?
                    </h2>
                    <p className="text-[13.5px] text-[#526077] mt-1.5">
                        Gửi phiếu hỗ trợ để được chuyên viên tiếp nhận hoặc tạo nhanh yêu cầu đổi trả, bảo hành.
                    </p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                        <Link
                            href="/user/new"
                            className="inline-flex items-center justify-center px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14px] font-semibold shadow-sm transition-colors"
                        >
                            Gửi phiếu hỗ trợ
                        </Link>
                        <button
                            type="button"
                            onClick={() => handleOpenModal('WARRANTY')}
                            className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white hover:bg-slate-50 text-[#2563EB] border border-slate-200/80 text-[14px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors cursor-pointer"
                        >
                            Gửi yêu cầu nhanh
                        </button>
                    </div>
                </div>
            </section>

            {/* POLICY DETAIL MODAL */}
            {selectedDoc && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-labelledby="kb-policy-title"
                    onClick={() => setSelectedDoc(null)}
                    className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-[2px] flex items-center justify-center p-4"
                >
                    <div
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-lg rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden animate-scale-in"
                    >
                        <div className="px-6 py-5 bg-[#0B1C34] text-white flex items-start justify-between gap-4">
                            <div>
                                <div className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-blue-300 uppercase tracking-wider">
                                    <BookOpen size={13} />
                                    <span>Chính sách LotusCare</span>
                                </div>
                                <h3 id="kb-policy-title" className="text-[18px] font-bold mt-1">
                                    {cleanCustomerTitle(selectedDoc.title, selectedDoc.category)}
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setSelectedDoc(null)}
                                aria-label="Đóng cửa sổ"
                                className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer"
                            >
                                <X size={17} />
                            </button>
                        </div>

                        <div className="p-6 space-y-4">
                            {(() => {
                                const info = getPolicySummary(selectedDoc.category);
                                return (
                                    <>
                                        <p className="text-[14px] text-[#526077] leading-relaxed">{info.short}</p>
                                        <ul className="space-y-2.5">
                                            {info.bullets.map((line) => (
                                                <li
                                                    key={line}
                                                    className="flex items-start gap-2.5 text-[13.5px] text-[#0B1B34] leading-relaxed"
                                                >
                                                    <CheckCircle2 size={16} className="text-[#2563EB] shrink-0 mt-0.5" />
                                                    <span>{line}</span>
                                                </li>
                                            ))}
                                        </ul>

                                        <div className="pt-3 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
                                            <span className="text-[12px] text-[#64748B]">
                                                {selectedDoc.lastIngestedAt
                                                    ? `Cập nhật: ${new Date(selectedDoc.lastIngestedAt).toLocaleDateString('vi-VN')}`
                                                    : 'Áp dụng hiện hành'}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => handleOpenModal(info.modalTab)}
                                                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[13.5px] font-semibold transition-colors cursor-pointer"
                                            >
                                                <span>{info.actionLabel}</span>
                                                <ArrowRight size={14} />
                                            </button>
                                        </div>
                                    </>
                                );
                            })()}
                        </div>
                    </div>
                </div>
            )}

            {/* QUICK SERVICE REQUEST MODAL (4 TABS: WARRANTY / REFUND / COMPLAINT / SHIPPING) */}
            {isModalOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    onClick={() => setIsModalOpen(false)}
                    className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-[2px]"
                >
                    <div
                        className="bg-white rounded-2xl shadow-2xl w-full max-w-xl overflow-hidden border border-slate-200 flex flex-col max-h-[90vh]"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-6 py-4 bg-[#0B1C34] text-white flex items-center justify-between shrink-0">
                            <div>
                                <h3 className="font-bold text-[17px]">Gửi yêu cầu dịch vụ khách hàng</h3>
                                <p className="text-[12.5px] text-slate-300 mt-0.5">
                                    Chọn loại yêu cầu để hệ thống chuyển thẳng tới bộ phận phụ trách
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIsModalOpen(false)}
                                aria-label="Đóng biểu mẫu"
                                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center transition cursor-pointer"
                            >
                                <X size={16} />
                            </button>
                        </div>

                        {submitSuccess ? (
                            <div className="p-6 sm:p-8 text-center space-y-4 overflow-y-auto">
                                <div className="w-14 h-14 rounded-full bg-emerald-50 border border-emerald-200 text-[#10B981] flex items-center justify-center mx-auto">
                                    <CheckCircle2 size={30} />
                                </div>

                                <div className="space-y-1">
                                    <h4 className="text-[18px] font-bold text-[#0B1B34]">{submitSuccess.title}</h4>
                                    <p className="text-[13.5px] text-[#526077] max-w-md mx-auto">
                                        {submitSuccess.description}
                                    </p>
                                </div>

                                <div className="p-4 rounded-xl bg-[#F4F7FB] border border-slate-200/80 space-y-2 text-left max-w-md mx-auto text-[13px]">
                                    <div className="flex items-center justify-between">
                                        <span className="text-[#64748B]">Mã hồ sơ</span>
                                        <div className="flex items-center gap-1.5">
                                            <span className="font-mono font-bold text-[#2563EB]">{submitSuccess.code}</span>
                                            <button
                                                type="button"
                                                onClick={() => handleCopyCode(submitSuccess.code)}
                                                className="p-1 text-slate-400 hover:text-[#0B1B34] cursor-pointer"
                                            >
                                                {copiedCode ? (
                                                    <Check size={14} className="text-[#10B981]" />
                                                ) : (
                                                    <Copy size={14} />
                                                )}
                                            </button>
                                        </div>
                                    </div>
                                    {submitSuccess.ticketCode && (
                                        <div className="flex items-center justify-between">
                                            <span className="text-[#64748B]">Mã phiếu hỗ trợ</span>
                                            <span className="font-mono font-bold text-[#0B1B34]">
                                                {submitSuccess.ticketCode}
                                            </span>
                                        </div>
                                    )}
                                    <div className="flex items-center justify-between">
                                        <span className="text-[#64748B]">Phụ trách</span>
                                        <span className="font-semibold text-[#059669]">{submitSuccess.staffName}</span>
                                    </div>
                                </div>

                                <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-2.5">
                                    <Link
                                        href={`/user/tickets?q=${encodeURIComponent(submitSuccess.ticketCode || submitSuccess.code)}`}
                                        onClick={() => setIsModalOpen(false)}
                                        className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[13.5px] transition flex items-center justify-center gap-1.5"
                                    >
                                        <FileText size={14} />
                                        <span>Xem tiến trình phiếu</span>
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSubmitSuccess(null);
                                            setSubmitError(null);
                                        }}
                                        className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200/70 text-[#0B1B34] font-semibold text-[13.5px] transition cursor-pointer"
                                    >
                                        Gửi yêu cầu khác
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col flex-1 overflow-hidden">
                                <div className="grid grid-cols-4 border-b border-slate-200 bg-[#F4F7FB] shrink-0">
                                    {[
                                        { key: 'WARRANTY' as const, label: 'Bảo hành', icon: Shield },
                                        { key: 'REFUND' as const, label: 'Đổi trả', icon: RotateCcw },
                                        { key: 'COMPLAINT' as const, label: 'Khiếu nại', icon: AlertTriangle },
                                        { key: 'SHIPPING' as const, label: 'Đơn hàng', icon: Truck },
                                    ].map((t) => {
                                        const Icon = t.icon;
                                        const active = activeModalTab === t.key;
                                        return (
                                            <button
                                                key={t.key}
                                                type="button"
                                                onClick={() => setActiveModalTab(t.key)}
                                                className={`py-3 px-2 text-center text-[12.5px] font-semibold transition flex flex-col sm:flex-row items-center justify-center gap-1.5 border-b-2 cursor-pointer ${
                                                    active
                                                        ? 'border-[#2563EB] text-[#2563EB] bg-white'
                                                        : 'border-transparent text-[#64748B] hover:text-[#0B1B34]'
                                                }`}
                                            >
                                                <Icon size={14} />
                                                <span>{t.label}</span>
                                            </button>
                                        );
                                    })}
                                </div>

                                <form onSubmit={handleSubmitForm} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
                                    {submitError && (
                                        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[13px] flex items-center gap-2">
                                            <AlertCircle size={15} className="shrink-0" />
                                            <span>{submitError}</span>
                                        </div>
                                    )}

                                    {activeModalTab === 'WARRANTY' && (
                                        <div className="space-y-3.5">
                                            <div>
                                                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                    Số Serial thiết bị <span className="text-rose-500">*</span>
                                                </label>
                                                <input
                                                    type="text"
                                                    required
                                                    value={warrantyForm.serialNumber}
                                                    onChange={(e) =>
                                                        setWarrantyForm({ ...warrantyForm, serialNumber: e.target.value })
                                                    }
                                                    placeholder="VD: SN-LAN-2026-01"
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] font-mono text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                    Hình thức tiếp nhận
                                                </label>
                                                <select
                                                    value={warrantyForm.serviceType}
                                                    onChange={(e) =>
                                                        setWarrantyForm({ ...warrantyForm, serviceType: e.target.value })
                                                    }
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                >
                                                    <option value="SEND_IN">Gửi qua bưu điện (miễn phí 2 chiều)</option>
                                                    <option value="CARRY_IN">Mang trực tiếp đến trạm LotusCare</option>
                                                    <option value="ON_SITE">Kỹ thuật viên hỗ trợ tận nơi</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                    Mô tả lỗi kỹ thuật
                                                </label>
                                                <textarea
                                                    rows={3}
                                                    value={warrantyForm.issueDescription}
                                                    onChange={(e) =>
                                                        setWarrantyForm({ ...warrantyForm, issueDescription: e.target.value })
                                                    }
                                                    placeholder="Mô tả tình trạng thiết bị..."
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {activeModalTab === 'REFUND' && (
                                        <div className="space-y-3.5">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                        Mã đơn hàng <span className="text-rose-500">*</span>
                                                    </label>
                                                    <input
                                                        type="text"
                                                        required
                                                        value={refundForm.orderCode}
                                                        onChange={(e) =>
                                                            setRefundForm({ ...refundForm, orderCode: e.target.value })
                                                        }
                                                        placeholder="VD: DH-2101"
                                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] font-mono text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                        Số tiền đề xuất hoàn (VNĐ)
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min={1}
                                                        value={refundForm.amount}
                                                        onChange={(e) =>
                                                            setRefundForm({ ...refundForm, amount: e.target.value })
                                                        }
                                                        placeholder="Để trống để hoàn toàn bộ"
                                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                    />
                                                </div>
                                            </div>
                                            <div>
                                                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                    Lý do đổi trả / hoàn tiền
                                                </label>
                                                <select
                                                    value={refundForm.reason}
                                                    onChange={(e) =>
                                                        setRefundForm({ ...refundForm, reason: e.target.value })
                                                    }
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                >
                                                    <option value="Sản phẩm lỗi kỹ thuật trong 7 ngày">
                                                        Sản phẩm lỗi kỹ thuật trong 7 ngày
                                                    </option>
                                                    <option value="Hàng bể vỡ do quá trình vận chuyển">
                                                        Hàng bể vỡ do quá trình vận chuyển
                                                    </option>
                                                    <option value="Giao sai mẫu mã, chủng loại so với đơn đặt">
                                                        Giao sai mẫu mã, chủng loại so với đơn đặt
                                                    </option>
                                                    <option value="Sản phẩm không đúng với thông số mô tả">
                                                        Sản phẩm không đúng với thông số mô tả
                                                    </option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                    Link ảnh / video bằng chứng (tùy chọn)
                                                </label>
                                                <input
                                                    type="url"
                                                    value={refundForm.evidenceUrl}
                                                    onChange={(e) =>
                                                        setRefundForm({ ...refundForm, evidenceUrl: e.target.value })
                                                    }
                                                    placeholder="https://..."
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {activeModalTab === 'COMPLAINT' && (
                                        <div className="space-y-3.5">
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                        Phân loại khiếu nại
                                                    </label>
                                                    <select
                                                        value={complaintForm.type}
                                                        onChange={(e) =>
                                                            setComplaintForm({ ...complaintForm, type: e.target.value })
                                                        }
                                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                    >
                                                        <option value="STAFF">Thái độ phục vụ của nhân viên</option>
                                                        <option value="DELIVERY">Vận chuyển &amp; giao hàng chậm</option>
                                                        <option value="PRODUCT">Chất lượng sản phẩm</option>
                                                        <option value="PAYMENT">Thanh toán &amp; hoàn tiền</option>
                                                        <option value="OTHER">Vấn đề khác</option>
                                                    </select>
                                                </div>
                                                <div>
                                                    <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                        Mức độ nghiêm trọng
                                                    </label>
                                                    <select
                                                        value={complaintForm.severity}
                                                        onChange={(e) =>
                                                            setComplaintForm({ ...complaintForm, severity: e.target.value })
                                                        }
                                                        className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                    >
                                                        <option value="CRITICAL">Khẩn cấp (phản hồi trong 15 phút)</option>
                                                        <option value="MAJOR">Nghiêm trọng (phản hồi trong 1 giờ)</option>
                                                        <option value="MINOR">Thông thường (phản hồi trong 24 giờ)</option>
                                                    </select>
                                                </div>
                                            </div>
                                            <div>
                                                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                    Nội dung phản ánh <span className="text-rose-500">*</span>
                                                </label>
                                                <textarea
                                                    rows={3}
                                                    required
                                                    value={complaintForm.description}
                                                    onChange={(e) =>
                                                        setComplaintForm({ ...complaintForm, description: e.target.value })
                                                    }
                                                    placeholder="Mô tả chi tiết sự việc cần xử lý..."
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    {activeModalTab === 'SHIPPING' && (
                                        <div className="space-y-3.5">
                                            <div>
                                                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                    Mã đơn hàng cần hỗ trợ
                                                </label>
                                                <input
                                                    type="text"
                                                    value={shippingForm.orderCode}
                                                    onChange={(e) =>
                                                        setShippingForm({ ...shippingForm, orderCode: e.target.value })
                                                    }
                                                    placeholder="VD: DH-2103"
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] font-mono text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[12.5px] font-semibold text-[#334155] mb-1">
                                                    Nội dung yêu cầu
                                                </label>
                                                <textarea
                                                    rows={3}
                                                    value={shippingForm.content}
                                                    onChange={(e) =>
                                                        setShippingForm({ ...shippingForm, content: e.target.value })
                                                    }
                                                    placeholder="Mô tả vấn đề giao hàng bạn gặp phải..."
                                                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-[13.5px] text-[#0B1B34] focus:outline-none focus:border-[#2563EB]"
                                                />
                                            </div>
                                        </div>
                                    )}

                                    <div className="pt-3 flex items-center justify-end gap-2.5 border-t border-slate-100">
                                        <button
                                            type="button"
                                            onClick={() => setIsModalOpen(false)}
                                            className="px-4 py-2 rounded-lg text-[#475569] hover:bg-slate-100 font-semibold text-[13.5px] cursor-pointer"
                                        >
                                            Hủy bỏ
                                        </button>
                                        <button
                                            type="submit"
                                            disabled={submitting}
                                            className="px-5 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[13.5px] transition inline-flex items-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-50"
                                        >
                                            {submitting ? (
                                                <>
                                                    <RefreshCw size={14} className="animate-spin" />
                                                    <span>Đang gửi...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <Send size={14} />
                                                    <span>Gửi yêu cầu</span>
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
        <Suspense
            fallback={
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center text-[14px] text-[#64748B]">
                    Đang tải Trung tâm trợ giúp...
                </div>
            }
        >
            <FaqContent />
        </Suspense>
    );
}
