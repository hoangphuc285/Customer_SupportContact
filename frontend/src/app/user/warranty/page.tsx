'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    ShieldCheck,
    Wrench,
    CheckCircle2,
    AlertCircle,
    ArrowRight,
    Copy,
    Check,
    Clock,
    Building2,
    Truck,
    MapPin,
    Tag,
    LogIn,
    Calendar,
} from 'lucide-react';
import { API_BASE, getAuthHeaders } from '@/utils/api';
import OrderPicker from '@/components/user/OrderPicker';
import StatusBadge from '@/components/user/StatusBadge';
import {
    PortalOrder,
    PortalWarranty,
    WARRANTY_STATUS_LABEL,
    formatDateVi,
    getDaysRemaining,
    getStoredUser,
} from '@/components/user/types';

const COMMON_SYMPTOMS = [
    'Liệt phím / Phím bấm không ăn',
    'Màn hình sọc ngang dọc / Chớp nháy',
    'Chai pin / Không nhận sạc / Nóng máy',
    'Mất kết nối Bluetooth / Chập chờn',
    'Loa rè / Micro thu âm nhỏ',
    'Máy không lên nguồn / Tự động sập nguồn',
];

const SERVICE_TYPES = [
    {
        id: 'SEND_IN',
        title: 'Gửi máy qua bưu tá',
        desc: 'Miễn phí 2 chiều — nhân viên giao nhận lấy máy tại nhà và hoàn trả sau sửa chữa.',
        badge: 'Khuyên dùng',
        icon: Truck,
    },
    {
        id: 'CARRY_IN',
        title: 'Mang tới trung tâm',
        desc: 'Kỹ thuật viên kiểm tra lỗi phần cứng trực tiếp và lập biên bản ngay.',
        badge: 'Nhanh chóng',
        icon: Building2,
    },
    {
        id: 'ON_SITE',
        title: 'Hỗ trợ tận nơi',
        desc: 'Áp dụng cho PC, màn hình lớn hoặc khách hàng khu vực nội thành.',
        badge: 'Tại nhà',
        icon: Wrench,
    },
];

function WarrantyFormContent() {
    const searchParams = useSearchParams();
    const initialSerial = searchParams.get('serial') || '';
    const initialOrderCode = searchParams.get('orderCode') || '';

    const [user, setUser] = useState<any>(null);
    const [loading, setLoading] = useState(false);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [needsLogin, setNeedsLogin] = useState(false);
    const [copied, setCopied] = useState(false);

    const [selectedWarranty, setSelectedWarranty] = useState<PortalWarranty | null>(null);

    const [serialNumber, setSerialNumber] = useState(initialSerial);
    const [orderCode, setOrderCode] = useState(initialOrderCode);
    const [serviceType, setServiceType] = useState('SEND_IN');
    const [issueDescription, setIssueDescription] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [returnAddress, setReturnAddress] = useState('');

    const [warrantyResult, setWarrantyResult] = useState<any | null>(null);

    useEffect(() => {
        const u = getStoredUser();
        if (u) {
            setUser(u);
            if (u.phone) setCustomerPhone(String(u.phone));
        }
    }, []);

    useEffect(() => {
        if (initialSerial) setSerialNumber(initialSerial);
        if (initialOrderCode) setOrderCode(initialOrderCode);
    }, [initialSerial, initialOrderCode]);

    const handleSelectWarranty = (warranty: PortalWarranty, matchedOrder?: PortalOrder) => {
        setSelectedWarranty(warranty);
        setSerialNumber(warranty.serialNumber);
        if (matchedOrder?.orderCode) {
            setOrderCode(matchedOrder.orderCode);
        }
    };

    const copyToClipboard = (text: string) => {
        navigator.clipboard?.writeText(text);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const addSymptom = (symptom: string) => {
        if (!issueDescription) {
            setIssueDescription(symptom);
        } else if (!issueDescription.toLowerCase().includes(symptom.toLowerCase())) {
            setIssueDescription((prev) => `${prev}, ${symptom.toLowerCase()}`);
        }
    };

    const handleReset = () => {
        setWarrantyResult(null);
        setErrorMsg(null);
        setNeedsLogin(false);
        setSelectedWarranty(null);
        setSerialNumber('');
        setOrderCode('');
        setIssueDescription('');
        setReturnAddress('');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMsg(null);
        setNeedsLogin(false);
        setLoading(true);

        const fullDescription =
            issueDescription.trim() +
            (returnAddress.trim()
                ? ` | Địa chỉ nhận lại máy: ${returnAddress.trim()} (SĐT: ${customerPhone.trim()})`
                : customerPhone.trim()
                ? ` | SĐT liên hệ: ${customerPhone.trim()}`
                : '');

        const payload: Record<string, any> = {
            serialNumber: serialNumber.trim().toUpperCase(),
            serviceType,
            issueDescription: fullDescription || 'Kiểm tra và bảo hành thiết bị',
            orderCode: orderCode.trim().toUpperCase() || undefined,
        };
        if (user?.customerId || user?.id) {
            payload.customerId = user.customerId || user.id;
        }

        try {
            const res = await fetch(`${API_BASE}/api/portal/warranties/claims`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify(payload),
            });

            if (res.status === 401) {
                setNeedsLogin(true);
                setErrorMsg('Phiên đăng nhập đã hết hạn hoặc bạn chưa đăng nhập. Vui lòng đăng nhập để tạo hồ sơ bảo hành.');
                return;
            }

            const data = await res.json().catch(() => null);

            if (res.ok && data) {
                setWarrantyResult(data);
            } else {
                setErrorMsg(data?.message || data?.error || 'Không thể tạo hồ sơ bảo hành. Vui lòng kiểm tra lại số Serial.');
            }
        } catch {
            setErrorMsg('Không thể kết nối đến máy chủ. Vui lòng thử lại sau giây lát.');
        } finally {
            setLoading(false);
        }
    };

    const selectedServiceObj = SERVICE_TYPES.find((s) => s.id === serviceType) || SERVICE_TYPES[0];
    const selectedDaysLeft = getDaysRemaining(selectedWarranty?.endDate);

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
                        <span className="text-[#475569] font-semibold">Bảo hành chính hãng</span>
                    </div>
                    <h1 className="text-[28px] sm:text-[32px] font-extrabold text-[#0B1B34] tracking-[-0.025em] leading-tight mt-1">
                        Đăng ký bảo hành &amp; sửa chữa
                    </h1>
                    <p className="text-[14px] text-[#64748B] mt-1">
                        Chọn thiết bị theo số Serial từ lịch sử mua hàng để tạo hồ sơ kiểm định tại Trung tâm Kỹ thuật LotusCare.
                    </p>
                </div>

                <Link
                    href="/user/orders?tab=warranties"
                    className="self-start sm:self-end inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white hover:bg-slate-50 border border-slate-200/90 text-[#0B1B34] text-[13.5px] font-semibold shadow-[0_1px_2px_rgba(15,23,42,0.04)] transition-colors whitespace-nowrap"
                >
                    <Clock size={14} className="text-[#2563EB]" />
                    <span>Lịch sử bảo hành</span>
                </Link>
            </div>

            {warrantyResult ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-7 sm:p-10 shadow-[0_2px_12px_-4px_rgba(15,23,42,0.05)] max-w-2xl mx-auto text-center space-y-6">
                    <div className="w-14 h-14 rounded-2xl bg-[#EEF4FE] text-[#2563EB] border border-[#D2E1FC] flex items-center justify-center mx-auto">
                        <CheckCircle2 size={28} aria-hidden="true" />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-center">
                            <StatusBadge status="CREATED" label="Đã tiếp nhận hồ sơ" />
                        </div>
                        <h2 className="text-[22px] font-extrabold text-[#0B1B34] tracking-tight">
                            Đăng ký bảo hành thành công
                        </h2>
                        <p className="text-[14px] text-[#526077] max-w-lg mx-auto leading-relaxed">
                            Thiết bị đã được phân công cho <strong>{warrantyResult.staffName || 'Kỹ thuật viên LotusCare'}</strong> tiếp nhận kiểm tra. Bạn có thể theo dõi tiến độ tại mục Bảo hành.
                        </p>
                    </div>

                    <div className="p-5 rounded-xl bg-[#F4F7FB] border border-slate-200/70 text-left space-y-3 text-[13.5px]">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200/80">
                            <span className="text-[#64748B]">Mã hồ sơ bảo hành</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-[#2563EB] text-[15px]">
                                    #{warrantyResult.caseCode}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => copyToClipboard(warrantyResult.caseCode)}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[#475569] transition-colors cursor-pointer"
                                    aria-label="Sao chép mã hồ sơ bảo hành"
                                >
                                    {copied ? <Check size={14} className="text-[#10B981]" /> : <Copy size={14} />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#64748B]">Số Serial thiết bị</span>
                            <span className="font-mono font-bold text-[#0B1B34]">{warrantyResult.serialNumber || serialNumber}</span>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#64748B]">Kỹ thuật viên phụ trách</span>
                            <span className="font-semibold text-[#2563EB] inline-flex items-center gap-1.5">
                                <Wrench size={14} aria-hidden="true" />
                                {warrantyResult.staffName || 'Kỹ thuật viên LotusCare'}
                            </span>
                        </div>

                        {warrantyResult.ticketCode && (
                            <div className="flex items-center justify-between gap-2">
                                <span className="text-[#64748B]">Mã phiếu hỗ trợ</span>
                                <span className="font-mono font-bold text-[#0B1B34]">{warrantyResult.ticketCode}</span>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-2">
                            <span className="text-[#64748B]">Trung tâm tiếp nhận</span>
                            <span className="font-semibold text-[#0B1B34]">
                                {warrantyResult.serviceCenter || 'Trung tâm bảo hành LotusCare'}
                            </span>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                        <Link
                            href="/user/orders?tab=warranties"
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[14px] transition-colors shadow-sm"
                        >
                            <span>Xem lịch sử bảo hành</span>
                            <ArrowRight size={15} />
                        </Link>
                        <Link
                            href={`/user/tickets?q=${encodeURIComponent(warrantyResult.ticketCode || warrantyResult.caseCode)}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[#0B1B34] font-semibold text-[14px] transition-colors"
                        >
                            Theo dõi phiếu hỗ trợ
                        </Link>
                        <button
                            type="button"
                            onClick={handleReset}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-2.5 rounded-lg bg-[#F4F7FB] hover:bg-slate-200/70 text-[#475569] font-semibold text-[14px] transition-colors cursor-pointer"
                        >
                            Tạo phiếu khác
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 items-start">
                    {/* MAIN FORM */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] overflow-hidden">
                        <div className="px-6 py-5 border-b border-slate-100">
                            <h2 className="text-[17px] font-bold text-[#0B1B34]">
                                Thông tin thiết bị &amp; triệu chứng lỗi
                            </h2>
                            <p className="text-[13px] text-[#64748B] mt-0.5">
                                Chọn thiết bị còn bảo hành trong tài khoản để tự động điền số Serial, hoặc nhập trực tiếp mã in trên thân máy.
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
                                mode="warranty"
                                selectedCode={serialNumber}
                                onSelectWarranty={handleSelectWarranty}
                            />

                            {/* Section 1 */}
                            <div className="space-y-4 pt-2 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <Tag size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>1. Thông tin thiết bị</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="warranty-serial" className="block text-[13px] font-semibold text-[#334155]">
                                            Số Serial / Mã máy (S/N) <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="warranty-serial"
                                            type="text"
                                            required
                                            value={serialNumber}
                                            onChange={(e) => {
                                                const v = e.target.value;
                                                setSerialNumber(v);
                                                if (selectedWarranty && selectedWarranty.serialNumber.toUpperCase() !== v.trim().toUpperCase()) {
                                                    setSelectedWarranty(null);
                                                }
                                            }}
                                            placeholder="VD: SN-ANC-2026-881"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-mono font-semibold text-[#0B1B34] uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                        <p className="text-[12px] text-[#64748B]">
                                            Xem trên tem mã vạch mặt lưng máy hoặc hóa đơn mua hàng.
                                        </p>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="warranty-order-code" className="block text-[13px] font-semibold text-[#334155]">
                                            Mã đơn hàng liên kết (tùy chọn)
                                        </label>
                                        <input
                                            id="warranty-order-code"
                                            type="text"
                                            value={orderCode}
                                            onChange={(e) => setOrderCode(e.target.value)}
                                            placeholder="VD: DH-1001"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-mono font-semibold text-[#0B1B34] uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                        <p className="text-[12px] text-[#64748B]">
                                            Giúp đối chiếu ngày mua và hạn bảo hành nhanh hơn.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Section 2 */}
                            <div className="space-y-3 pt-5 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <Truck size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>2. Hình thức tiếp nhận thiết bị</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3" role="radiogroup" aria-label="Hình thức tiếp nhận thiết bị">
                                    {SERVICE_TYPES.map((st) => {
                                        const Icon = st.icon;
                                        const isSelected = serviceType === st.id;
                                        return (
                                            <button
                                                key={st.id}
                                                type="button"
                                                role="radio"
                                                aria-checked={isSelected}
                                                onClick={() => setServiceType(st.id)}
                                                className={`p-4 rounded-xl border text-left transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                                                    isSelected
                                                        ? 'bg-[#EEF4FE] border-[#2563EB] ring-1 ring-[#2563EB]/20'
                                                        : 'bg-white border-slate-200/80 hover:border-blue-300'
                                                }`}
                                            >
                                                <div className="space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div
                                                            className={`p-2 rounded-lg ${
                                                                isSelected ? 'bg-[#2563EB] text-white' : 'bg-[#F4F7FB] text-[#475569]'
                                                            }`}
                                                        >
                                                            <Icon size={15} aria-hidden="true" />
                                                        </div>
                                                        <span
                                                            className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                                                                isSelected
                                                                    ? 'bg-white text-[#2563EB]'
                                                                    : 'bg-[#F4F7FB] text-[#64748B]'
                                                            }`}
                                                        >
                                                            {st.badge}
                                                        </span>
                                                    </div>
                                                    <p className="text-[14px] font-bold text-[#0B1B34]">{st.title}</p>
                                                    <p className="text-[12.5px] text-[#526077] leading-relaxed">{st.desc}</p>
                                                </div>
                                                <span className={`text-[12px] font-semibold ${isSelected ? 'text-[#2563EB]' : 'text-[#64748B]'}`}>
                                                    {isSelected ? 'Đã chọn' : 'Chọn hình thức'}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Section 3 */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <Wrench size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>3. Triệu chứng lỗi &amp; mô tả kỹ thuật</span>
                                </h3>

                                <div className="space-y-2">
                                    <p className="text-[12.5px] text-[#64748B] font-medium">Chọn nhanh dấu hiệu lỗi thường gặp:</p>
                                    <div className="flex flex-wrap gap-2">
                                        {COMMON_SYMPTOMS.map((sym) => (
                                            <button
                                                key={sym}
                                                type="button"
                                                onClick={() => addSymptom(sym)}
                                                className="px-3 py-1.5 rounded-lg text-[12.5px] font-medium bg-[#F4F7FB] hover:bg-[#EEF4FE] text-[#334155] hover:text-[#2563EB] border border-slate-200/80 hover:border-blue-200 transition-colors cursor-pointer"
                                            >
                                                + {sym}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="warranty-issue" className="block text-[13px] font-semibold text-[#334155]">
                                        Mô tả chi tiết sự cố <span className="text-rose-600">*</span>
                                    </label>
                                    <textarea
                                        id="warranty-issue"
                                        required
                                        rows={4}
                                        value={issueDescription}
                                        onChange={(e) => setIssueDescription(e.target.value)}
                                        placeholder="Ví dụ: Thiết bị mua được 2 tháng, phím Space không nhận tín hiệu và đèn LED nhấp nháy liên tục..."
                                        className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors resize-y"
                                    />
                                </div>
                            </div>

                            {/* Section 4 */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-[12.5px] font-bold text-[#0B1B34] uppercase tracking-wider flex items-center gap-2">
                                    <MapPin size={15} className="text-[#2563EB]" aria-hidden="true" />
                                    <span>4. Liên hệ &amp; địa chỉ nhận lại máy</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="warranty-phone" className="block text-[13px] font-semibold text-[#334155]">
                                            Số điện thoại liên hệ <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="warranty-phone"
                                            type="tel"
                                            required
                                            value={customerPhone}
                                            onChange={(e) => setCustomerPhone(e.target.value)}
                                            placeholder="VD: 0912345678"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] font-mono font-semibold text-[#0B1B34] placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="warranty-address" className="block text-[13px] font-semibold text-[#334155]">
                                            Địa chỉ nhận lại thiết bị
                                        </label>
                                        <input
                                            id="warranty-address"
                                            type="text"
                                            value={returnAddress}
                                            onChange={(e) => setReturnAddress(e.target.value)}
                                            placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành"
                                            className="w-full px-3.5 py-2.5 bg-[#F4F7FB] border border-slate-200/90 rounded-xl text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-[#2563EB]/15 focus:border-[#2563EB] transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Submit */}
                            <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <p className="text-[12.5px] text-[#64748B] flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-[#2563EB] shrink-0" aria-hidden="true" />
                                    <span>Kỹ thuật viên xác nhận tình trạng và chi phí (nếu ngoài bảo hành) trước khi sửa.</span>
                                </p>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-lg bg-[#2563EB] hover:bg-[#1D4ED8] text-white font-semibold text-[14px] transition-colors shadow-sm disabled:opacity-50 cursor-pointer shrink-0"
                                >
                                    {loading ? (
                                        <>
                                            <Wrench size={15} className="animate-spin motion-reduce:animate-none" />
                                            <span>Đang đăng ký...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Đăng ký bảo hành</span>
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
                            <h2 className="text-[17px] font-bold text-[#0B1B34]">Thiết bị đã chọn</h2>

                            {selectedWarranty ? (
                                <div className="p-4 rounded-xl bg-[#EEF4FE] border border-[#D2E1FC] space-y-2 text-[13px]">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono font-bold text-[#0B1B34]">{selectedWarranty.serialNumber}</span>
                                        <StatusBadge
                                            status={selectedWarranty.status}
                                            label={WARRANTY_STATUS_LABEL[selectedWarranty.status] || selectedWarranty.status}
                                        />
                                    </div>
                                    <p className="font-semibold text-[#0B1B34]">{selectedWarranty.productName}</p>
                                    <p className="text-[12px] text-[#526077] flex items-center gap-1.5">
                                        <Calendar size={12.5} aria-hidden="true" />
                                        <span>
                                            Hết hạn: {formatDateVi(selectedWarranty.endDate)}
                                            {selectedDaysLeft !== null && selectedDaysLeft >= 0
                                                ? ` (còn ${selectedDaysLeft} ngày)`
                                                : selectedDaysLeft !== null
                                                ? ' (đã hết hạn)'
                                                : ''}
                                        </span>
                                    </p>
                                </div>
                            ) : (
                                <div className="p-4 rounded-xl bg-[#F4F7FB] border border-slate-200/70 text-[13px] text-[#64748B]">
                                    Chưa chọn thiết bị từ danh sách. Bạn có thể chọn nhanh ở khung trên hoặc nhập số Serial thủ công.
                                </div>
                            )}

                            <dl className="space-y-3 text-[13.5px] pt-2 border-t border-slate-100">
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Số Serial</dt>
                                    <dd className="font-mono font-bold text-[#0B1B34]">{serialNumber.trim().toUpperCase() || '—'}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Mã đơn liên kết</dt>
                                    <dd className="font-mono font-semibold text-[#0B1B34]">{orderCode.trim().toUpperCase() || '—'}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-[#64748B]">Hình thức</dt>
                                    <dd className="font-bold text-[#2563EB]">{selectedServiceObj.title}</dd>
                                </div>
                            </dl>
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_-4px_rgba(15,23,42,0.04)] p-6 space-y-3">
                            <h3 className="text-[16px] font-bold text-[#0B1B34]">Quy trình bảo hành 3 bước</h3>
                            <ol className="space-y-2.5 text-[13px] text-[#526077] leading-relaxed list-decimal list-inside">
                                <li>Tiếp nhận hồ sơ và gán kỹ thuật viên kiểm tra số Serial.</li>
                                <li>Chẩn đoán lỗi, thông báo phương án sửa chữa hoặc đổi mới.</li>
                                <li>Hoàn tất sửa chữa, bàn giao máy kèm biên bản bảo hành.</li>
                            </ol>
                        </div>

                        <div className="bg-[#E3ECFD] border border-[#D2E1FC] rounded-2xl p-6">
                            <h3 className="text-[16.5px] font-bold text-[#0B1B34]">Cần hỗ trợ kỹ thuật?</h3>
                            <p className="text-[13.5px] text-[#526077] leading-relaxed mt-1.5">
                                Tra cứu hạn bảo hành nhanh hoặc trò chuyện trực tiếp cùng chuyên viên LotusCare 24/7.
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

export default function UserWarrantyPage() {
    return (
        <Suspense
            fallback={
                <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 text-center text-[14px] text-[#64748B]">
                    Đang tải biểu mẫu bảo hành...
                </div>
            }
        >
            <WarrantyFormContent />
        </Suspense>
    );
}
