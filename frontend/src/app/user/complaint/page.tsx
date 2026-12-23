'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    AlertTriangle,
    ArrowLeft,
    Scale,
    CheckCircle2,
    AlertCircle,
    ArrowRight,
    Copy,
    Check,
    Clock,
    Building2,
    ShieldAlert,
    FileText,
    ShieldCheck,
    UserX,
    Truck,
    CreditCard,
    Package,
    LogIn,
    Info,
} from 'lucide-react';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import OrderPicker from '@/components/user/OrderPicker';
import StatusBadge from '@/components/user/StatusBadge';
import {
    COMPLAINT_STATUS_LABEL,
    SEVERITY_LABEL,
    formatDateVi,
    getStoredUser,
} from '@/components/user/types';

const COMPLAINT_TYPES = [
    {
        id: 'STAFF',
        label: 'Thái độ / Tư vấn',
        desc: 'Phản hồi chậm, thái độ chưa phù hợp hoặc tư vấn thông tin sai lệch.',
        icon: UserX,
        defaultDept: 'SUPPORT',
    },
    {
        id: 'DELIVERY',
        label: 'Giao hàng / Vận chuyển',
        desc: 'Đơn giao trễ, bưu tá không liên hệ hoặc kiện hàng hư hỏng.',
        icon: Truck,
        defaultDept: 'DELIVERY',
    },
    {
        id: 'PAYMENT',
        label: 'Thanh toán / Hoàn tiền',
        desc: 'Trừ tiền nhầm, chậm hoàn tiền hoặc sai lệch hóa đơn.',
        icon: CreditCard,
        defaultDept: 'ACCOUNTING',
    },
    {
        id: 'PRODUCT',
        label: 'Chất lượng sản phẩm',
        desc: 'Hàng khác mô tả, thiếu phụ kiện hoặc nghi ngờ lỗi chất lượng.',
        icon: Package,
        defaultDept: 'TECH',
    },
    {
        id: 'LEGAL',
        label: 'Pháp lý / Tranh chấp',
        desc: 'Vi phạm cam kết dịch vụ cần Ban Pháp chế trực tiếp xử lý.',
        icon: Scale,
        defaultDept: 'LEGAL',
    },
];

const SEVERITIES = [
    {
        id: 'CRITICAL',
        label: 'Khẩn cấp',
        sla: 'SLA 2 giờ',
        desc: 'Sự cố đặc biệt nghiêm trọng cần can thiệp ngay lập tức.',
        badge: 'bg-rose-50 text-rose-700 border-rose-200',
    },
    {
        id: 'MAJOR',
        label: 'Nghiêm trọng',
        sla: 'SLA 12 giờ',
        desc: 'Ảnh hưởng lớn tới quyền lợi, giao hàng trễ hoặc hoàn tiền sai lệch.',
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
        id: 'MINOR',
        label: 'Thông thường',
        sla: 'Phản hồi ≤ 24h • Xử lý ≤ 72h',
        desc: 'Góp ý quy trình, khâu đóng gói hoặc trải nghiệm tra cứu.',
        badge: 'bg-blue-50 text-blue-700 border-blue-200',
    },
];

const DEPARTMENTS = [
    { code: 'LEGAL', name: 'Ban Pháp chế & Khiếu nại' },
    { code: 'DELIVERY', name: 'Phòng Giao hàng & Vận chuyển' },
    { code: 'ACCOUNTING', name: 'Phòng Kế toán & Thanh toán' },
    { code: 'TECH', name: 'Phòng Kỹ thuật & Bảo hành' },
    { code: 'SUPPORT', name: 'Phòng Chăm sóc khách hàng' },
];

function ComplaintFormContent() {
    const searchParams = useSearchParams();
    const initialRelatedCode = searchParams.get('relatedCode') || searchParams.get('orderCode') || '';

    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [copied, setCopied] = useState(false);

    // Form inputs
    const [complaintType, setComplaintType] = useState('STAFF');
    const [severity, setSeverity] = useState('MAJOR');
    const [departmentCode, setDepartmentCode] = useState('SUPPORT');
    const [relatedCode, setRelatedCode] = useState(initialRelatedCode);
    const [description, setDescription] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [evidenceUrl, setEvidenceUrl] = useState('');

    // Result
    const [complaintResult, setComplaintResult] = useState<any | null>(null);

    useEffect(() => {
        const u = getStoredUser();
        if (u) {
            setUser(u);
            if (u.phone) setCustomerPhone(String(u.phone));
        }
    }, []);

    useEffect(() => {
        if (initialRelatedCode) setRelatedCode(initialRelatedCode);
    }, [initialRelatedCode]);

    const copyToClipboard = (text: string) => {
        navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const handleSelectType = (typeId: string, defaultDept: string) => {
        setComplaintType(typeId);
        setDepartmentCode(defaultDept);
    };

    const handleReset = () => {
        setComplaintResult(null);
        setErrorMsg(null);
        setNeedsLogin(false);
        setRelatedCode('');
        setDescription('');
        setEvidenceUrl('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setNeedsLogin(false);
        setLoading(true);

        const fullDescription =
            description.trim() +
            (relatedCode.trim() ? ` [Mã liên quan: ${relatedCode.trim().toUpperCase()}]` : '') +
            (customerPhone.trim() ? ` [SĐT phản hồi: ${customerPhone.trim()}]` : '') +
            (evidenceUrl.trim() ? ` [Bằng chứng: ${evidenceUrl.trim()}]` : '');

        const payload: Record<string, any> = {
            type: complaintType,
            severity,
            departmentCode,
            description: fullDescription || 'Khách hàng gửi khiếu nại chất lượng dịch vụ',
        };
        if (user?.customerId || user?.id) {
            payload.customerId = user.customerId || user.id;
        }

        try {
            const res = await fetch(`${API_BASE}/api/portal/complaints`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify(payload),
            });

            if (res.status === 401) {
                setNeedsLogin(true);
                setErrorMsg('Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng đăng nhập để gửi khiếu nại.');
                return;
            }

            const data = await res.json().catch(() => null);

            if (res.ok && data) {
                setComplaintResult(data);
            } else {
                setErrorMsg(data?.message || data?.error || 'Không thể gửi khiếu nại. Vui lòng kiểm tra lại thông tin.');
            }
        } catch {
            setErrorMsg('Không thể kết nối đến máy chủ. Vui lòng thử lại sau giây lát.');
        } finally {
            setLoading(false);
        }
    };

    const selectedTypeObj = COMPLAINT_TYPES.find((c) => c.id === complaintType) || COMPLAINT_TYPES[0];
    const selectedSeverityObj = SEVERITIES.find((s) => s.id === severity) || SEVERITIES[1];
    const selectedDeptObj = DEPARTMENTS.find((d) => d.code === departmentCode) || DEPARTMENTS[0];

    return (
        <div className="max-w-6xl mx-auto space-y-6 pb-16">
            {/* Header */}
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                <div className="flex items-start gap-3">
                    <Link
                        href="/user"
                        className="mt-1 p-2.5 rounded-xl bg-white border border-slate-200 text-slate-600 hover:text-slate-900 hover:bg-slate-50 transition-colors cursor-pointer shrink-0"
                        aria-label="Quay lại trang chủ"
                    >
                        <ArrowLeft size={16} />
                    </Link>
                    <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                                <AlertTriangle size={11} aria-hidden="true" />
                                Khiếu nại ưu tiên
                            </span>
                            <span className="text-xs text-slate-500">Ban Pháp chế & Trưởng bộ phận giám sát</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                            Gửi khiếu nại & phản ánh dịch vụ
                        </h1>
                    </div>
                </div>

                <Link
                    href="/user/orders?tab=complaints"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-rose-300 text-slate-700 hover:text-rose-700 text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-center cursor-pointer"
                >
                    <Clock size={14} aria-hidden="true" />
                    <span>Xem lịch sử khiếu nại</span>
                </Link>
            </div>

            {complaintResult ? (
                /* Confirmation Screen */
                <div className="bg-white rounded-2xl border border-rose-200 p-6 sm:p-10 shadow-sm max-w-2xl mx-auto text-center space-y-6">
                    <div className="w-16 h-16 rounded-2xl bg-rose-50 text-rose-600 border border-rose-100 flex items-center justify-center mx-auto">
                        <ShieldAlert size={32} aria-hidden="true" />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-center">
                            <StatusBadge
                                status={complaintResult.status || 'OPEN'}
                                label={COMPLAINT_STATUS_LABEL[complaintResult.status] || 'Đang thụ lý'}
                            />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                            Đã ghi nhận khiếu nại của bạn
                        </h2>
                        <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                            Hồ sơ đã được chuyển tới bộ phận phụ trách với mức ưu tiên tương ứng. Chúng tôi cam kết xác minh minh bạch và phản hồi đúng thời hạn SLA.
                        </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-3 text-sm">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                            <span className="text-slate-600 text-xs font-medium">Mã khiếu nại</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-rose-700 text-base">
                                    {complaintResult.complaintCode}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => copyToClipboard(complaintResult.complaintCode)}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                                    aria-label="Sao chép mã khiếu nại"
                                >
                                    {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="text-slate-600">Mức độ nghiêm trọng</span>
                            <StatusBadge
                                status={complaintResult.severity || severity}
                                label={SEVERITY_LABEL[complaintResult.severity || severity] || severity}
                            />
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="text-slate-600">Hạn chót giải quyết (SLA)</span>
                            <span className="font-mono font-semibold text-slate-900">
                                {complaintResult.dueAt ? formatDateVi(complaintResult.dueAt, true) : selectedSeverityObj.sla}
                            </span>
                        </div>

                        {complaintResult.ticketCode && (
                            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                                <span className="text-slate-600">Mã vé liên kết</span>
                                <span className="font-mono font-semibold text-blue-700">{complaintResult.ticketCode}</span>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                        <Link
                            href="/user/orders?tab=complaints"
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm transition-colors cursor-pointer"
                        >
                            <span>Xem lịch sử khiếu nại</span>
                            <ArrowRight size={15} />
                        </Link>
                        <Link
                            href={`/user/tickets?q=${encodeURIComponent(complaintResult.ticketCode || complaintResult.complaintCode)}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors cursor-pointer"
                        >
                            Theo dõi vé hỗ trợ
                        </Link>
                        <button
                            type="button"
                            onClick={handleReset}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition-colors cursor-pointer"
                        >
                            Gửi phản ánh khác
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Main Form */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/60">
                            <h2 className="text-base font-bold text-slate-900">
                                Nội dung phản ánh & yêu cầu giải quyết
                            </h2>
                            <p className="text-xs text-slate-600 mt-0.5">
                                LotusCare tiếp nhận mọi góp ý và cam kết xử lý công tâm, bảo mật thông tin người phản ánh.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-6">
                            {errorMsg && (
                                <div
                                    role="alert"
                                    className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="flex items-start gap-2.5">
                                        <AlertCircle size={18} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                                        <span>{errorMsg}</span>
                                    </div>
                                    {needsLogin && (
                                        <Link
                                            href="/login"
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer"
                                        >
                                            <LogIn size={13} />
                                            <span>Đăng nhập</span>
                                        </Link>
                                    )}
                                </div>
                            )}

                            {/* Reusable Order / Ticket Picker */}
                            <OrderPicker
                                mode="complaint"
                                selectedCode={relatedCode}
                                onSelectOrder={(o) => setRelatedCode(o.orderCode)}
                                onSelectTicket={(t) => setRelatedCode(t.ticketCode)}
                            />

                            {/* Section 1: Type */}
                            <div className="space-y-3 pt-2 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <AlertTriangle size={15} className="text-rose-600" aria-hidden="true" />
                                    <span>1. Nhóm sự cố khiếu nại</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3" role="radiogroup" aria-label="Nhóm sự cố khiếu nại">
                                    {COMPLAINT_TYPES.map((ct) => {
                                        const Icon = ct.icon;
                                        const isSelected = complaintType === ct.id;
                                        return (
                                            <button
                                                key={ct.id}
                                                type="button"
                                                role="radio"
                                                aria-checked={isSelected}
                                                onClick={() => handleSelectType(ct.id, ct.defaultDept)}
                                                className={`p-3.5 rounded-xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 ${
                                                    isSelected
                                                        ? 'bg-rose-50/70 border-rose-600 ring-2 ring-rose-500/15'
                                                        : 'bg-white border-slate-200 hover:border-rose-300'
                                                }`}
                                            >
                                                <div className="space-y-1.5">
                                                    <div className="flex items-center gap-2">
                                                        <div
                                                            className={`p-1.5 rounded-lg shrink-0 ${
                                                                isSelected ? 'bg-rose-600 text-white' : 'bg-slate-100 text-slate-600'
                                                            }`}
                                                        >
                                                            <Icon size={15} aria-hidden="true" />
                                                        </div>
                                                        <span className="text-xs font-bold text-slate-900 leading-snug">{ct.label}</span>
                                                    </div>
                                                    <p className="text-[11px] text-slate-600 leading-relaxed">{ct.desc}</p>
                                                </div>
                                                <span className={`text-[11px] font-semibold ${isSelected ? 'text-rose-700' : 'text-slate-500'}`}>
                                                    {isSelected ? 'Đã chọn' : 'Chọn nhóm'}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Section 2: Severity */}
                            <div className="space-y-3 pt-5 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <Clock size={15} className="text-rose-600" aria-hidden="true" />
                                    <span>2. Mức độ nghiêm trọng & cam kết SLA</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Mức độ nghiêm trọng">
                                    {SEVERITIES.map((sev) => {
                                        const isSelected = severity === sev.id;
                                        return (
                                            <button
                                                key={sev.id}
                                                type="button"
                                                role="radio"
                                                aria-checked={isSelected}
                                                onClick={() => setSeverity(sev.id)}
                                                className={`p-3.5 rounded-xl border text-left transition-all duration-200 cursor-pointer space-y-2 focus:outline-none focus-visible:ring-2 focus-visible:ring-rose-600 ${
                                                    isSelected
                                                        ? 'bg-rose-50/70 border-rose-600 ring-2 ring-rose-500/15'
                                                        : 'bg-white border-slate-200 hover:border-rose-300'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${sev.badge}`}>
                                                        {sev.label}
                                                    </span>
                                                    <span className="text-[11px] font-mono font-semibold text-slate-600">{sev.sla}</span>
                                                </div>
                                                <p className="text-xs text-slate-600 leading-relaxed">{sev.desc}</p>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Section 3: Department & Reference */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <Building2 size={15} className="text-rose-600" aria-hidden="true" />
                                    <span>3. Bộ phận tiếp nhận & mã tham chiếu</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="complaint-dept" className="block text-xs font-semibold text-slate-700">
                                            Bộ phận chuyên trách <span className="text-rose-600">*</span>
                                        </label>
                                        <select
                                            id="complaint-dept"
                                            value={departmentCode}
                                            onChange={(e) => setDepartmentCode(e.target.value)}
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 focus:outline-none focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600 transition-colors cursor-pointer"
                                        >
                                            {DEPARTMENTS.map((d) => (
                                                <option key={d.code} value={d.code}>
                                                    {d.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="complaint-related" className="block text-xs font-semibold text-slate-700">
                                            Mã đơn hàng hoặc mã vé (tùy chọn)
                                        </label>
                                        <input
                                            id="complaint-related"
                                            type="text"
                                            value={relatedCode}
                                            onChange={(e) => setRelatedCode(e.target.value)}
                                            placeholder="Ví dụ: DH-1001, TK-85D1932A"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold text-slate-900 uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600 transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Section 4: Details */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <FileText size={15} className="text-rose-600" aria-hidden="true" />
                                    <span>4. Nội dung sự cố & thông tin liên hệ</span>
                                </h3>

                                <div className="space-y-1.5">
                                    <label htmlFor="complaint-description" className="block text-xs font-semibold text-slate-700">
                                        Mô tả chi tiết sự cố <span className="text-rose-600">*</span>
                                    </label>
                                    <textarea
                                        id="complaint-description"
                                        required
                                        rows={4}
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        placeholder="Nêu rõ thời gian xảy ra, sự việc cụ thể và phương án bạn mong muốn LotusCare giải quyết..."
                                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600 transition-colors resize-y"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="complaint-phone" className="block text-xs font-semibold text-slate-700">
                                            Số điện thoại phản hồi <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="complaint-phone"
                                            type="tel"
                                            required
                                            value={customerPhone}
                                            onChange={(e) => setCustomerPhone(e.target.value)}
                                            placeholder="Ví dụ: 0912345678"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600 transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="complaint-evidence" className="block text-xs font-semibold text-slate-700">
                                            Link bằng chứng (tùy chọn)
                                        </label>
                                        <input
                                            id="complaint-evidence"
                                            type="url"
                                            value={evidenceUrl}
                                            onChange={(e) => setEvidenceUrl(e.target.value)}
                                            placeholder="Dán link ảnh chụp màn hình, hóa đơn..."
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-rose-500/20 focus:border-rose-600 transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Submit */}
                            <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <p className="text-xs text-slate-600 flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-rose-600 shrink-0" aria-hidden="true" />
                                    <span>Thông tin khiếu nại được bảo mật với nhân viên bị phản ánh.</span>
                                </p>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-semibold text-sm transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                                >
                                    {loading ? (
                                        <>
                                            <AlertTriangle size={16} className="animate-spin motion-reduce:animate-none" />
                                            <span>Đang gửi khiếu nại...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Gửi khiếu nại dịch vụ</span>
                                            <ArrowRight size={16} />
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Sticky SLA Sidebar */}
                    <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-4">
                            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Scale size={16} className="text-rose-600" aria-hidden="true" />
                                <span>Tóm tắt hồ sơ khiếu nại</span>
                            </h2>

                            <dl className="space-y-2.5 text-xs">
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Nhóm sự cố</dt>
                                    <dd className="font-semibold text-slate-900">{selectedTypeObj.label}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Mức độ</dt>
                                    <dd>
                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${selectedSeverityObj.badge}`}>
                                            {selectedSeverityObj.label}
                                        </span>
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Cam kết phản hồi</dt>
                                    <dd className="font-mono font-bold text-rose-700">{selectedSeverityObj.sla}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Bộ phận tiếp nhận</dt>
                                    <dd className="font-semibold text-slate-800 text-right">{selectedDeptObj.name}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-2 border-t border-slate-100">
                                    <dt className="text-slate-500">Mã liên quan</dt>
                                    <dd className="font-mono font-bold text-slate-900">{relatedCode.trim().toUpperCase() || '—'}</dd>
                                </div>
                            </dl>
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-3">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Info size={16} className="text-blue-600" aria-hidden="true" />
                                <span>Cam kết bảo vệ khách hàng</span>
                            </h3>
                            <ul className="space-y-2.5 text-xs text-slate-600 leading-relaxed">
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Xác minh độc lập bởi Trưởng bộ phận và Ban Pháp chế.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Theo dõi tiến trình và hạn xử lý minh bạch trong Lịch sử khiếu nại.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={14} className="text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Đường dây nóng khẩn cấp: <strong className="text-slate-900">1900 6868</strong>.</span>
                                </li>
                            </ul>
                        </div>
                    </aside>
                </div>
            )}
        </div>
    );
}

export default function UserComplaintPage() {
    return (
        <Suspense
            fallback={
                <div className="max-w-6xl mx-auto py-10">
                    <div className="h-96 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                </div>
            }
        >
            <ComplaintFormContent />
        </Suspense>
    );
}
