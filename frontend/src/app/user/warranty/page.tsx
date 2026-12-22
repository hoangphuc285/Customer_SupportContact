'use client';

import { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import {
    Shield,
    ShieldCheck,
    ArrowLeft,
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
    Info,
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
        desc: 'Miễn phí 2 chiều — shipper lấy máy tại nhà và hoàn trả sau sửa chữa.',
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

    // Form inputs
    const [serialNumber, setSerialNumber] = useState(initialSerial);
    const [orderCode, setOrderCode] = useState(initialOrderCode);
    const [serviceType, setServiceType] = useState('SEND_IN');
    const [issueDescription, setIssueDescription] = useState('');
    const [customerPhone, setCustomerPhone] = useState('');
    const [returnAddress, setReturnAddress] = useState('');

    // Submission result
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
            issueDescription: fullDescription || 'Kiểm tra và thẩm định bảo hành thiết bị',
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
                            <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-blue-50 text-blue-700 border border-blue-200">
                                <Shield size={11} aria-hidden="true" />
                                Bảo hành chính hãng
                            </span>
                            <span className="text-xs text-slate-500">Trung tâm Kỹ thuật & Sửa chữa LotusCare</span>
                        </div>
                        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
                            Đăng ký bảo hành & sửa chữa
                        </h1>
                    </div>
                </div>

                <Link
                    href="/user/orders?tab=warranties"
                    className="inline-flex items-center justify-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 hover:border-blue-300 text-slate-700 hover:text-blue-700 text-xs font-semibold transition-colors whitespace-nowrap self-start sm:self-center cursor-pointer"
                >
                    <Clock size={14} aria-hidden="true" />
                    <span>Xem thiết bị & lịch sử bảo hành</span>
                </Link>
            </div>

            {warrantyResult ? (
                /* Confirmation Screen */
                <div className="bg-white rounded-2xl border border-blue-200 p-6 sm:p-10 shadow-sm max-w-2xl mx-auto text-center space-y-6">
                    <div className="w-16 h-16 rounded-2xl bg-blue-50 text-blue-600 border border-blue-100 flex items-center justify-center mx-auto">
                        <CheckCircle2 size={32} aria-hidden="true" />
                    </div>

                    <div className="space-y-2">
                        <div className="flex justify-center">
                            <StatusBadge status="CREATED" label="Đã tiếp nhận hồ sơ" />
                        </div>
                        <h2 className="text-2xl font-bold text-slate-900 tracking-tight">
                            Đăng ký bảo hành thành công
                        </h2>
                        <p className="text-sm text-slate-600 max-w-lg mx-auto leading-relaxed">
                            Thiết bị đã được phân công cho <strong>{warrantyResult.staffName || 'Kỹ thuật viên LotusCare'}</strong> tiếp nhận kiểm tra. Bạn có thể theo dõi tiến độ sửa chữa tại mục Bảo hành.
                        </p>
                    </div>

                    <div className="p-5 rounded-2xl bg-slate-50 border border-slate-200 text-left space-y-3 text-sm">
                        <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-200">
                            <span className="text-slate-600 text-xs font-medium">Mã hồ sơ bảo hành</span>
                            <div className="flex items-center gap-2">
                                <span className="font-mono font-bold text-blue-700 text-base">
                                    {warrantyResult.caseCode}
                                </span>
                                <button
                                    type="button"
                                    onClick={() => copyToClipboard(warrantyResult.caseCode)}
                                    className="p-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-slate-600 transition-colors cursor-pointer"
                                    aria-label="Sao chép mã hồ sơ bảo hành"
                                >
                                    {copied ? <Check size={14} className="text-emerald-600" /> : <Copy size={14} />}
                                </button>
                            </div>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="text-slate-600">Số Serial thiết bị</span>
                            <span className="font-mono font-bold text-slate-900">{warrantyResult.serialNumber || serialNumber}</span>
                        </div>

                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="text-slate-600">Kỹ thuật viên phụ trách</span>
                            <span className="font-semibold text-blue-700 inline-flex items-center gap-1.5">
                                <Wrench size={14} aria-hidden="true" />
                                {warrantyResult.staffName || 'Kỹ thuật viên LotusCare'}
                            </span>
                        </div>

                        {warrantyResult.ticketCode && (
                            <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                                <span className="text-slate-600">Mã vé hỗ trợ</span>
                                <span className="font-mono font-semibold text-slate-900">{warrantyResult.ticketCode}</span>
                            </div>
                        )}

                        <div className="flex items-center justify-between gap-2 text-xs sm:text-sm">
                            <span className="text-slate-600">Trung tâm tiếp nhận</span>
                            <span className="font-medium text-slate-800">{warrantyResult.serviceCenter || 'Trung tâm bảo hành LotusCare'}</span>
                        </div>
                    </div>

                    <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-1">
                        <Link
                            href="/user/orders?tab=warranties"
                            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors cursor-pointer"
                        >
                            <span>Xem lịch sử bảo hành</span>
                            <ArrowRight size={15} />
                        </Link>
                        <Link
                            href={`/user/tickets?q=${encodeURIComponent(warrantyResult.ticketCode || warrantyResult.caseCode)}`}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 font-semibold text-sm transition-colors cursor-pointer"
                        >
                            Theo dõi vé hỗ trợ
                        </Link>
                        <button
                            type="button"
                            onClick={handleReset}
                            className="w-full sm:w-auto inline-flex items-center justify-center px-5 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold text-sm transition-colors cursor-pointer"
                        >
                            Tạo phiếu khác
                        </button>
                    </div>
                </div>
            ) : (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
                    {/* Main Form */}
                    <div className="lg:col-span-8 bg-white rounded-2xl border border-slate-200/90 shadow-sm overflow-hidden">
                        <div className="px-6 py-5 border-b border-slate-100 bg-slate-50/60">
                            <h2 className="text-base font-bold text-slate-900">
                                Thông tin thiết bị & triệu chứng lỗi
                            </h2>
                            <p className="text-xs text-slate-600 mt-0.5">
                                Chọn thiết bị còn bảo hành trong tài khoản để tự động điền số Serial, hoặc nhập trực tiếp mã in trên thân máy.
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

                            {/* Reusable Warranty / Order Picker */}
                            <OrderPicker
                                mode="warranty"
                                selectedCode={serialNumber}
                                onSelectWarranty={handleSelectWarranty}
                            />

                            {/* Section 1: Device ID */}
                            <div className="space-y-4 pt-2 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <Tag size={15} className="text-blue-600" aria-hidden="true" />
                                    <span>1. Định danh thiết bị</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="warranty-serial" className="block text-xs font-semibold text-slate-700">
                                            Số Serial Number (S/N) <span className="text-rose-600">*</span>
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
                                            placeholder="Ví dụ: SN-ANC-2026-881"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold text-slate-900 uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                                        />
                                        <p className="text-xs text-slate-500">
                                            Xem trên tem barcode mặt lưng máy hoặc hóa đơn mua hàng.
                                        </p>
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="warranty-order-code" className="block text-xs font-semibold text-slate-700">
                                            Mã đơn hàng liên kết (tùy chọn)
                                        </label>
                                        <input
                                            id="warranty-order-code"
                                            type="text"
                                            value={orderCode}
                                            onChange={(e) => setOrderCode(e.target.value)}
                                            placeholder="Ví dụ: DH-1001"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold text-slate-900 uppercase placeholder:normal-case placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                                        />
                                        <p className="text-xs text-slate-500">
                                            Giúp đối chiếu ngày mua và hạn bảo hành nhanh hơn.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Section 2: Service Method */}
                            <div className="space-y-3 pt-5 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <Truck size={15} className="text-blue-600" aria-hidden="true" />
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
                                                className={`p-4 rounded-xl border text-left transition-all duration-200 cursor-pointer flex flex-col justify-between gap-3 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                                                    isSelected
                                                        ? 'bg-blue-50/70 border-blue-600 ring-2 ring-blue-500/15'
                                                        : 'bg-white border-slate-200 hover:border-blue-300'
                                                }`}
                                            >
                                                <div className="space-y-2">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <div
                                                            className={`p-2 rounded-lg ${
                                                                isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                                                            }`}
                                                        >
                                                            <Icon size={16} aria-hidden="true" />
                                                        </div>
                                                        <span
                                                            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                                                isSelected
                                                                    ? 'bg-blue-600 text-white'
                                                                    : 'bg-slate-100 text-slate-600'
                                                            }`}
                                                        >
                                                            {st.badge}
                                                        </span>
                                                    </div>
                                                    <p className="text-sm font-bold text-slate-900">{st.title}</p>
                                                    <p className="text-xs text-slate-600 leading-relaxed">{st.desc}</p>
                                                </div>
                                                <span className={`text-xs font-semibold ${isSelected ? 'text-blue-700' : 'text-slate-500'}`}>
                                                    {isSelected ? 'Đã chọn' : 'Chọn hình thức'}
                                                </span>
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            {/* Section 3: Symptoms */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <Wrench size={15} className="text-blue-600" aria-hidden="true" />
                                    <span>3. Triệu chứng lỗi & mô tả kỹ thuật</span>
                                </h3>

                                <div className="space-y-2">
                                    <p className="text-xs text-slate-600 font-medium">Chọn nhanh dấu hiệu lỗi thường gặp:</p>
                                    <div className="flex flex-wrap gap-2">
                                        {COMMON_SYMPTOMS.map((sym) => (
                                            <button
                                                key={sym}
                                                type="button"
                                                onClick={() => addSymptom(sym)}
                                                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-slate-100 hover:bg-blue-50 text-slate-700 hover:text-blue-700 border border-slate-200 hover:border-blue-300 transition-colors cursor-pointer"
                                            >
                                                + {sym}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="warranty-issue" className="block text-xs font-semibold text-slate-700">
                                        Mô tả chi tiết sự cố <span className="text-rose-600">*</span>
                                    </label>
                                    <textarea
                                        id="warranty-issue"
                                        required
                                        rows={4}
                                        value={issueDescription}
                                        onChange={(e) => setIssueDescription(e.target.value)}
                                        placeholder="Ví dụ: Thiết bị mua được 2 tháng, phím Space không nhận tín hiệu và đèn LED nhấp nháy liên tục..."
                                        className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors resize-y"
                                    />
                                </div>
                            </div>

                            {/* Section 4: Contact & Return Address */}
                            <div className="space-y-4 pt-5 border-t border-slate-100">
                                <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider flex items-center gap-2">
                                    <MapPin size={15} className="text-blue-600" aria-hidden="true" />
                                    <span>4. Liên hệ & địa chỉ nhận lại máy</span>
                                </h3>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div className="space-y-1.5">
                                        <label htmlFor="warranty-phone" className="block text-xs font-semibold text-slate-700">
                                            Số điện thoại liên hệ <span className="text-rose-600">*</span>
                                        </label>
                                        <input
                                            id="warranty-phone"
                                            type="tel"
                                            required
                                            value={customerPhone}
                                            onChange={(e) => setCustomerPhone(e.target.value)}
                                            placeholder="Ví dụ: 0912345678"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm font-mono font-semibold text-slate-900 placeholder:font-normal placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="warranty-address" className="block text-xs font-semibold text-slate-700">
                                            Địa chỉ nhận lại thiết bị
                                        </label>
                                        <input
                                            id="warranty-address"
                                            type="text"
                                            value={returnAddress}
                                            onChange={(e) => setReturnAddress(e.target.value)}
                                            placeholder="Số nhà, đường, phường/xã, quận/huyện, tỉnh/thành"
                                            className="w-full px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-600 transition-colors"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Submit */}
                            <div className="pt-5 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <p className="text-xs text-slate-600 flex items-center gap-2">
                                    <ShieldCheck size={16} className="text-blue-600 shrink-0" aria-hidden="true" />
                                    <span>Kỹ thuật viên xác nhận tình trạng và chi phí (nếu ngoài bảo hành) trước khi sửa.</span>
                                </p>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-7 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-sm transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                                >
                                    {loading ? (
                                        <>
                                            <Wrench size={16} className="animate-spin motion-reduce:animate-none" />
                                            <span>Đang đăng ký...</span>
                                        </>
                                    ) : (
                                        <>
                                            <span>Đăng ký bảo hành</span>
                                            <ArrowRight size={16} />
                                        </>
                                    )}
                                </button>
                            </div>
                        </form>
                    </div>

                    {/* Sticky Device Summary Sidebar */}
                    <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-4">
                            <h2 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <ShieldCheck size={16} className="text-blue-600" aria-hidden="true" />
                                <span>Thiết bị đã chọn</span>
                            </h2>

                            {selectedWarranty ? (
                                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200 space-y-2 text-xs">
                                    <div className="flex items-center justify-between gap-2">
                                        <span className="font-mono font-bold text-slate-900">{selectedWarranty.serialNumber}</span>
                                        <StatusBadge
                                            status={selectedWarranty.status}
                                            label={WARRANTY_STATUS_LABEL[selectedWarranty.status] || selectedWarranty.status}
                                        />
                                    </div>
                                    <p className="font-semibold text-slate-800">{selectedWarranty.productName}</p>
                                    <p className="text-slate-600 flex items-center gap-1.5">
                                        <Calendar size={12} aria-hidden="true" />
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
                                <div className="p-3.5 rounded-xl bg-slate-50 border border-dashed border-slate-200 text-xs text-slate-600">
                                    Chưa chọn thiết bị từ danh sách. Bạn có thể chọn ở khung phía trên hoặc nhập số Serial thủ công.
                                </div>
                            )}

                            <dl className="space-y-2.5 text-xs pt-2 border-t border-slate-100">
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Số Serial</dt>
                                    <dd className="font-mono font-bold text-slate-900">{serialNumber.trim().toUpperCase() || '—'}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Mã đơn liên kết</dt>
                                    <dd className="font-mono font-semibold text-slate-800">{orderCode.trim().toUpperCase() || '—'}</dd>
                                </div>
                                <div className="flex items-center justify-between gap-2">
                                    <dt className="text-slate-500">Hình thức</dt>
                                    <dd className="font-semibold text-blue-700">{selectedServiceObj.title}</dd>
                                </div>
                            </dl>
                        </div>

                        <div className="bg-white rounded-2xl border border-slate-200/90 shadow-sm p-5 space-y-3">
                            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Info size={16} className="text-blue-600" aria-hidden="true" />
                                <span>Quy trình bảo hành 3 bước</span>
                            </h3>
                            <ol className="space-y-2.5 text-xs text-slate-600 leading-relaxed list-decimal list-inside">
                                <li>Tiếp nhận hồ sơ và gán kỹ thuật viên kiểm tra số Serial.</li>
                                <li>Chẩn đoán lỗi, thông báo phương án sửa chữa hoặc đổi mới.</li>
                                <li>Hoàn tất sửa chữa, bàn giao máy kèm biên bản bảo hành.</li>
                            </ol>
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
                <div className="max-w-6xl mx-auto py-10">
                    <div className="h-96 rounded-2xl bg-white border border-slate-200 animate-pulse" />
                </div>
            }
        >
            <WarrantyFormContent />
        </Suspense>
    );
}
