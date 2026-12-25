'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    AlertTriangle,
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
} from 'lucide-react';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import OrderPicker from '@/components/user/OrderPicker';
import StatusBadge from '@/components/user/StatusBadge';
import EvidenceUploadInput from '@/components/user/EvidenceUploadInput';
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
        sla: 'Xử lý trong 2 giờ',
        desc: 'Sự cố đặc biệt nghiêm trọng cần can thiệp ngay lập tức.',
        badge: 'bg-rose-50 text-rose-700 border-rose-200',
    },
    {
        id: 'MAJOR',
        label: 'Nghiêm trọng',
        sla: 'Xử lý trong 12 giờ',
        desc: 'Ảnh hưởng lớn tới quyền lợi, giao hàng trễ hoặc hoàn tiền sai lệch.',
        badge: 'bg-amber-50 text-amber-800 border-amber-200',
    },
    {
        id: 'MINOR',
        label: 'Thông thường',
        sla: 'Xử lý trong 24–72 giờ',
        desc: 'Góp ý quy trình, khâu đóng gói hoặc trải nghiệm tra cứu.',
        badge: 'bg-[#EEF4FE] text-[#2563EB] border-[#D2E1FC]',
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
    const initialOrderCode = searchParams.get('orderCode') || '';
    const initialTypeParam = (searchParams.get('type') || '').toUpperCase();
    const initialDeptParam = (searchParams.get('departmentCode') || '').toUpperCase();
    const initialReasonParam = searchParams.get('reason') || '';

    const matchedType = COMPLAINT_TYPES.find((t) => t.id === initialTypeParam);
    const defaultType = matchedType ? matchedType.id : 'STAFF';
    const defaultDept = DEPARTMENTS.some((d) => d.code === initialDeptParam)
        ? initialDeptParam
        : matchedType
        ? matchedType.defaultDept
        : 'SUPPORT';
    const defaultDescription =
        initialReasonParam === 'refund_not_received'
            ? `Tôi đã được xác nhận hoàn tiền cho phiếu ${initialRelatedCode ? '#' + initialRelatedCode : ''}${
                  initialOrderCode ? ` (đơn hàng ${initialOrderCode})` : ''
              } nhưng đến nay tiền vẫn chưa về tài khoản. Nhờ Phòng Kế toán kiểm tra và đối soát lại giao dịch chuyển khoản giúp tôi.`
            : '';

    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [copied, setCopied] = useState(false);

    const [complaintType, setComplaintType] = useState(defaultType);
    const [severity, setSeverity] = useState('MAJOR');
    const [departmentCode, setDepartmentCode] = useState(defaultDept);
    const [relatedCode, setRelatedCode] = useState(initialRelatedCode);
    const [description, setDescription] = useState(defaultDescription);
    const [customerPhone, setCustomerPhone] = useState('');
    const [evidenceUrl, setEvidenceUrl] = useState('');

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
        if (matchedType) setComplaintType(matchedType.id);
        if (DEPARTMENTS.some((d) => d.code === initialDeptParam)) {
            setDepartmentCode(initialDeptParam);
        } else if (matchedType) {
            setDepartmentCode(matchedType.defaultDept);
        }
        if (initialReasonParam === 'refund_not_received') {
            setDescription(
                `Tôi đã được xác nhận hoàn tiền cho phiếu ${initialRelatedCode ? '#' + initialRelatedCode : ''}${
                    initialOrderCode ? ` (đơn hàng ${initialOrderCode})` : ''
                } nhưng đến nay tiền vẫn chưa về tài khoản. Nhờ Phòng Kế toán kiểm tra và đối soát lại giao dịch chuyển khoản giúp tôi.`
            );
        }
    }, [initialRelatedCode, initialOrderCode, initialDeptParam, initialReasonParam, matchedType]);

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
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12 space-y-7">
            {/* TOP HEADER ROW */}
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                    <div className="flex items-center gap-2 text-[13px] font-medium text-[#64748B]">
                        <Link href="/" className="hover:text-[#2563EB] transition-colors">
                            Trang chủ
                        </Link>
                        <span className="text-slate-400">/</span>
                        <span className="text-[#475569] font-semibold">Khiếu nại dịch vụ</span>
                    </div>
                    <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight mt-1">
                        Gửi khiếu nại &amp; phản ánh dịch vụ
                    </h1>
                    <p className="text-[14px] text-[#64748B] mt-1">
                        Ban Pháp chế và Trưởng bộ phận trực tiếp giám sát, xác minh minh bạch và phản hồi đúng thời hạn cam kết.
                    </p>
                </div>

                <Link
                    href="/user/orders?tab=complaints"
                    className="self-start sm:self-end inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-[#0B1B34] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors whitespace-nowrap"
                >
                    <Clock size={14} className="text-[#2563EB]" />
                    <span>Lịch sử khiếu nại</span>
                </Link>
            </div>

            {complaintResult ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-7 sm:p-10 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] max-w-2xl mx-auto text-center space-y-6">
                    <div className="w-14 h-14 rounded-2xl bg-rose-50 text-rose-600 border border-rose-200/80 flex items-center justify-center mx-auto">
                        <ShieldAlert size={28} aria-hidden="true" />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-center">
                            <StatusBadge
                                status={complaintResult.status || 'OPEN'}
                                label={COMPLAINT_STATUS_LABEL[complaintResult.status] || 'Đã tiếp nhận'}
                            />
                        </div>
                        <h2 className="text-[22px] font-extrabold text-[#0B1B34] tracking-tight">
                            Đã ghi nhận khiếu nại của bạn
                        </h2>
                        <p className="text-[14px] text-[#526077] max-w-lg mx-auto leading-relaxed">
                            Hồ sơ đã được chuyển tới bộ phận phụ trách với mức ưu tiên tương ứng. Chúng tôi cam kết xác minh minh bạch và phản hồi đúng thời hạn.
                        </p>
                    </div>

                    <div className="p-5 rounded-xl bg-[#F4F7FB] border border-slate-200/70 text-left space-y-3 text-[13.5px]">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                            <span className="text-[#64748B]">Mã khiếu nại</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-rose-700 text-[15px]">
                                    #{complaintResult.complaintCode}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => copyToClipboard(complaintResult.complaintCode)}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[#475569] transition-colors cursor-pointer"
                                    aria-label="Sao chép mã khiếu nại"
                                >
                                    {copied ? <Check size={14} className="text-[#10B981]" /> : <Copy size={14} />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#64748B]">Mức độ nghiêm trọng</span>
                            <StatusBadge
                                status={complaintResult.severity || severity}
                                label={SEVERITY_LABEL[complaintResult.severity || severity] || severity}
                            />
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#64748B]">Thời hạn giải quyết dự kiến</span>
                            <span className="font-mono font-bold text-[#0B1B34]">
                                {complaintResult.dueAt ? formatDateVi(complaintResult.dueAt, true) : selectedSeverityObj.sla}
                            </span>
                        </div>

                        {complaintResult.ticketCode && (
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[#64748B]">Mã phiếu liên kết</span>
                                <span className="font-mono font-bold text-[#2563EB]">{complaintResult.ticketCode}</span>
                            </div>
                        )}
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                        <Link
                            href="/user/orders?tab=complaints"
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[14px] transition-colors shadow-sm"
                        >
                            <span>Xem lịch sử khiếu nại</span>
                            <ArrowRight size={15} />
                        </Link>
                        <Link
                            href={`/user/tickets?q=${encodeURIComponent(complaintResult.ticketCode || complaintResult.complaintCode)}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[#0B1B34] font-semibold text-[14px] transition-colors"
                        >
                            Theo dõi phiếu hỗ trợ
                        </Link>
                        <button
                            type="button"
                            onClick={handleReset}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200/70 text-[#475569] font-semibold text-[14px] transition-colors cursor-pointer"
                        >
                            Gửi phản ánh khác
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                    {/* MAIN FORM */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] overflow-hidden">
                        <div className="px-6 py-5 border-b border-slate-100">
                            <h2 className="text-[17px] font-bold text-[#0B1B34]">
                                Nội dung phản ánh &amp; yêu cầu giải quyết
                            </h2>
                            <p className="text-[13px] text-[#64748B] mt-0.5">
                                LotusCare tiếp nhận mọi góp ý và cam kết xử lý công tâm, bảo mật thông tin người phản ánh.
                            </p>
                        </div>

                        <form onSubmit={handleSubmit} className="p-6 space-y-6">
                            {errorMsg && (
                                <div
                                    role="alert"
                                    className="p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-[13.5px] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div className="flex items-start gap-2.5">
                                        <AlertCircle size={17} className="text-rose-600 shrink-0 mt-0.5" aria-hidden="true" />
                                        <span>{errorMsg}</span>
                                    </div>
                                    {needsLogin && (
                                        <Link
                                            href="/login"
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors"
                                        >
                                            <LogIn size={13} />
                                            <span>Đăng nhập</span>
                                        </Link>
                                    )}
                                </div>
                            )}

                            <OrderPicker
                                mode="complaint"
                                selectedCode={relatedCode}
                                onSelectOrder={(o) => setRelatedCode(o.orderCode)}
                                onSelectTicket={(t) => setRelatedCode(t.ticketCode)}
                            />

                            {/* Section 1 */}
                            <div className="space-y-3 pt-2 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <AlertTriangle size={15} className="text-[#2563EB]" aria-hidden="true" />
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
                                                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-2 ${
                                                    isSelected
                                                        ? 'bg-[#EEF4FE] border-[#2563EB] ring-1 ring-[#2563EB]/20'
                                                        : 'bg-white border-slate-200/80 hover:border-blue-300'
                                                }`}
                                            >
                                                <div className="space-y-1.5">
                                                    <div className="flex items-center gap-2">
                                                        <div
                                                            className={`p-1.5 rounded-lg shrink-0 ${
                                                                isSelected ? 'bg-[#2563EB] text-white' : 'bg-[#F4F7FB] text-[#475569]'
                                                            }`}
                                                        >
                                                            <Icon size={14} aria-hidden="true" />
                                                        </div>
                                                        <span className="text-[13px] font-bold text-[#0B1B34] leading-snug">
                                                            {ct.label}
                                                        </span>
                                                    </div>
                                                    <p className="text-[12px] text-[#526077] leading-relaxed">{ct.desc}</p>
                                                </div>
                                                <span className={`text-[11.5px] font-semibold ${isSelected ? 'text-[#2563EB]' : 'text-[#64748B]'}`}>
                                                    {isSelected ? 'Đã chọn' : 'Chọn nhóm'}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Section 2 */}
                            <div className="space-y-3 pt-5 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <Clock size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>2. Mức độ nghiêm trọng &amp; thời gian xử lý</span>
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
                                                className={`p-3.5 rounded-xl border text-left transition-colors cursor-pointer space-y-2 ${
                                                    isSelected
                                                        ? 'bg-[#EEF4FE] border-[#2563EB] ring-1 ring-[#2563EB]/20'
                                                        : 'bg-white border-slate-200/80 hover:border-blue-300'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between gap-2 flex-wrap">
                                                    <span className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${sev.badge}`}>
                                                        {sev.label}
                                                    </span>
                                                    <span className="text-[11.5px] font-mono font-semibold text-[#475569]">{sev.sla}</span>
                                                </div>
                                                <p className="text-[12.5px] text-[#526077] leading-relaxed">{sev.desc}</p>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Section 3 */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <Building2 size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>3. Bộ phận tiếp nhận &amp; mã liên quan</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="complaint-dept" className="block text-[13px] font-semibold text-[#334155]">
                                            Bộ phận chuyên trách <span className="text-rose-600">*</span>
                                        </label>
                                        <select
                                            id="complaint-dept"
                                            value={departmentCode}
                                            onChange={(e) => setDepartmentCode(e.target.value)}
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors cursor-pointer"
                                        >
                                            {DEPARTMENTS.map((d) => (
                                                <option key={d.code} value={d.code}>
                                                    {d.name}
                                                </option>
                                            ))}
                                        </select>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="complaint-related" className="block text-[13px] font-semibold text-[#334155]">
                                            Mã đơn hàng hoặc mã phiếu (tùy chọn)
                                        </label>
                                        <input
                                            id="complaint-related"
                                            type="text"
                                            value={relatedCode}
                                            onChange={(e) => setRelatedCode(e.target.value)}
                                            placeholder="VD: DH-1001, TK-85D1932A"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-mono font-semibold text-[#0B1B34] uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Section 4 */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <FileText size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>4. Nội dung sự cố &amp; thông tin liên hệ</span>
                                </h3>

                                <div className="space-y-1.5">
                                    <label htmlFor="complaint-description" className="block text-[13px] font-semibold text-[#334155]">
                                        Mô tả chi tiết sự cố <span className="text-rose-600">*</span>
                                    </label>
                                    <textarea
                                        id="complaint-description"
                                        required
                                        rows={4}
                                        value={description}
                                        onChange={(e) => setDescription(e.target.value)}
                                        placeholder="Nêu rõ thời gian xảy ra, sự việc cụ thể và phương án bạn mong muốn LotusCare giải quyết..."
                                        className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors resize-y"
                                    />
                                </div>

                                <div className="space-y-4">
                                    <div className="space-y-1.5 sm:max-w-xs">
                                        <label htmlFor="complaint-phone" className="block text-[13px] font-semibold text-[#334155]">
                                            Số điện thoại phản hồi <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="complaint-phone"
                                            type="tel"
                                            required
                                            value={customerPhone}
                                            onChange={(e) => setCustomerPhone(e.target.value)}
                                            placeholder="VD: 0912345678"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-mono font-semibold text-[#0B1B34] placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="complaint-evidence" className="block text-[13px] font-semibold text-[#334155]">
                                            Ảnh / PDF bằng chứng (tùy chọn)
                                        </label>
                                        <EvidenceUploadInput
                                            id="complaint-evidence"
                                            value={evidenceUrl}
                                            onChange={setEvidenceUrl}
                                            accent="violet"
                                            placeholder="Hoặc dán đường dẫn ảnh chụp màn hình, hóa đơn..."
                                            helperText="Hỗ trợ tải trực tiếp ảnh (JPG, PNG) hoặc tệp PDF tối đa 5 MB để xác minh nhanh hơn."
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Submit */}
                            <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <p className="text-[12.5px] text-[#64748B] flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-[#10B981] shrink-0" aria-hidden="true" />
                                    <span>Thông tin khiếu nại được bảo mật với nhân viên bị phản ánh.</span>
                                </p>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[14px] transition-colors shadow-sm disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                    {loading ? (
                                        <>
                                            <AlertTriangle size={15} className="animate-spin motion-reduce:animate-none" />
                                            <span>Đang gửi khiếu nại...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Gửi khiếu nại dịch vụ</span>
                                            <ArrowRight size={15} />
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* RIGHT SIDEBAR */}
                    <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-24">
                        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] p-6 space-y-4">
                            <h2 className="text-[17px] font-bold text-[#0B1B34]">Tóm tắt hồ sơ</h2>

                            <dl className="space-y-3 text-[13.5px]">
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Nhóm sự cố</dt>
                                    <dd className="font-bold text-[#0B1B34]">{selectedTypeObj.label}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Mức độ</dt>
                                    <dd>
                                        <span className={`px-2 py-0.5 rounded-md text-[11.5px] font-semibold border ${selectedSeverityObj.badge}`}>
                                            {selectedSeverityObj.label}
                                        </span>
                                    </dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Thời gian xử lý</dt>
                                    <dd className="font-semibold text-[#2563EB]">{selectedSeverityObj.sla}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Bộ phận</dt>
                                    <dd className="font-semibold text-[#0B1B34] text-right">{selectedDeptObj.name}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-100">
                                    <dt className="text-[#64748B]">Mã liên quan</dt>
                                    <dd className="font-mono font-bold text-[#0B1B34]">{relatedCode.trim().toUpperCase() || '—'}</dd>
                                </div>
                            </dl>
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] p-6 space-y-3">
                            <h3 className="text-[16px] font-bold text-[#0B1B34]">Cam kết bảo vệ khách hàng</h3>
                            <ul className="space-y-2.5 text-[13px] text-[#526077] leading-relaxed">
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Xác minh độc lập bởi Trưởng bộ phận và Ban Pháp chế.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Theo dõi tiến trình và hạn xử lý minh bạch trong Lịch sử khiếu nại.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <CheckCircle2 size={15} className="text-[#10B981] shrink-0 mt-0.5" aria-hidden="true" />
                                    <span>Đường dây nóng khẩn cấp: <strong className="text-[#0B1B34]">1900 6868</strong>.</span>
                                </li>
                            </ul>
                        </div>

                        <div className="bg-[#E3ECFD] border border-[#D2E1FC] rounded-2xl p-6">
                            <h3 className="text-[16.5px] font-bold text-[#0B1B34]">Cần phản hồi ngay?</h3>
                            <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                                Kết nối trực tiếp với chuyên viên qua Live Chat 24/7 hoặc gọi Hotline 1900 6868.
                            </p>
                            <div className="mt-4">
                                <Link
                                    href="/user/chat"
                                    className="inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white hover:bg-slate-50 text-[#2563EB] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.05)] transition-colors"
                                >
                                    Chat ngay
                                </Link>
                            </div>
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
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center text-[14px] text-[#64748B]">
                    Đang tải biểu mẫu khiếu nại...
                </div>
            }
        >
            <ComplaintFormContent />
        </Suspense>
    );
}
