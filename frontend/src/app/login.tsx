'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Eye, EyeOff, AlertCircle, ArrowLeft, CheckCircle2 } from 'lucide-react';
import { API_BASE, saveAuthTokens } from '@/utils/api';
import { LotusLogoMark } from '@/components/BrandLogo';

interface PresetAccount {
    label: string;
    role: string;
    email: string;
    pass: string;
}

const PRESET_ACCOUNTS: PresetAccount[] =
    process.env.NODE_ENV !== 'production'
        ? [
              { label: 'Khách hàng', role: 'CUSTOMER', email: 'customer@example.com', pass: 'ChangeMe@123' },
              { label: 'Nhân viên hỗ trợ', role: 'AGENT', email: 'agent@support.local', pass: 'ChangeMe@123' },
              { label: 'Kỹ thuật viên', role: 'TECHNICIAN', email: 'tech@support.local', pass: 'ChangeMe@123' },
              { label: 'Quản trị viên', role: 'ADMIN', email: 'admin@support.local', pass: 'ChangeMe@123' },
          ]
        : [];

export default function LoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [rememberMe, setRememberMe] = useState(true);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [activeTab, setActiveTab] = useState<'CUSTOMER' | 'STAFF'>('CUSTOMER');
    const [activePreset, setActivePreset] = useState<string | null>(null);

    useEffect(() => {
        const savedEmail = localStorage.getItem('saved_login_email');
        if (savedEmail) {
            setEmail(savedEmail);
        }
    }, []);

    const handleApplyPreset = (preset: PresetAccount) => {
        setEmail(preset.email);
        setPassword(preset.pass);
        setActivePreset(preset.role);
        setActiveTab(preset.role === 'CUSTOMER' ? 'CUSTOMER' : 'STAFF');
        setError('');
    };

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);

        try {
            const res = await fetch(`${API_BASE}/api/auth/login`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: email.trim(), password }),
            });

            const data = await res.json().catch(() => null);

            if (res.ok && data) {
                const userAccount = { ...(data.user || data.account || data) };
                if (!userAccount.name && userAccount.fullName) {
                    userAccount.name = userAccount.fullName;
                }
                if (!userAccount.id) {
                    userAccount.id = userAccount.staffId ?? userAccount.customerId ?? userAccount.accountId;
                }
                const token = data.accessToken || data.token;
                saveAuthTokens(token, data.refreshToken);

                localStorage.setItem('user_account', JSON.stringify(userAccount));
                localStorage.setItem('user_info', JSON.stringify(userAccount));
                if (userAccount.role) {
                    localStorage.setItem('user_role', String(userAccount.role));
                }

                if (rememberMe) {
                    localStorage.setItem('saved_login_email', email.trim());
                } else {
                    localStorage.removeItem('saved_login_email');
                }

                localStorage.removeItem('customer_ticket_history');

                const roleStr = String(userAccount.role || '').toUpperCase();
                const isStaff =
                    roleStr.includes('STAFF') ||
                    roleStr.includes('AGENT') ||
                    roleStr.includes('ADMIN') ||
                    roleStr.includes('MANAGER') ||
                    roleStr.includes('TEAM_LEAD') ||
                    roleStr.includes('TECHNICIAN') ||
                    roleStr.includes('LEGAL') ||
                    roleStr === '1';

                const isAdmin = roleStr === 'ADMIN' || roleStr === 'ROLE_ADMIN' || roleStr.includes('ADMIN');

                if (isAdmin) {
                    router.push('/admin');
                } else if (isStaff) {
                    router.push('/staff/dashboard');
                } else {
                    router.push('/user');
                }
            } else {
                let fallback = 'Email hoặc mật khẩu không chính xác.';
                if (res.status === 403) {
                    fallback = 'Không thể xác thực yêu cầu đăng nhập lúc này. Vui lòng thử lại sau.';
                } else if (res.status >= 500) {
                    fallback = 'Hệ thống đang tạm bận. Vui lòng thử lại sau giây lát.';
                } else if (res.status === 404) {
                    fallback = 'Dịch vụ đăng nhập tạm thời gián đoạn. Vui lòng thử lại sau.';
                }
                const message = (data && (data.error || data.message)) || fallback;
                setError(message);
            }
        } catch {
            setError('Không thể kết nối tới hệ thống. Vui lòng kiểm tra kết nối mạng và thử lại sau.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-white text-[#0B1B34] font-sans antialiased flex flex-col lg:flex-row">
            {/* LEFT BRAND PANEL — DEEP NAVY WITH IMAGE URL BACKGROUND */}
            <aside
                className="lg:w-[45%] xl:w-[44%] bg-[#0B1C34] bg-cover bg-center text-white flex flex-col justify-between px-7 sm:px-12 lg:px-14 xl:px-16 py-8 lg:py-12 shrink-0"
                style={{ backgroundImage: "url('/images/auth/auth-panel-bg.svg')" }}
            >
                {/* Top back-to-home link */}
                <div className="flex items-center justify-between">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2 text-[13px] font-medium text-slate-300 hover:text-white transition-colors"
                    >
                        <ArrowLeft size={15} />
                        <span>Về trang chủ</span>
                    </Link>
                </div>

                {/* Vertically centered brand copy (matches reference composition) */}
                <div className="py-10 lg:py-0 max-w-md space-y-5">
                    <Link href="/" className="inline-flex items-center gap-3 group">
                        <LotusLogoMark
                            className="w-10 h-10 group-hover:brightness-110 transition-all"
                            iconClassName="w-[26px] h-[26px]"
                        />
                        <span className="text-[22px] font-extrabold tracking-tight leading-none text-white">
                            Lotus<span className="text-blue-400">Care</span>
                        </span>
                    </Link>

                    <h1 className="text-[30px] sm:text-[36px] xl:text-[40px] font-extrabold text-white tracking-[-0.025em] leading-[1.18]">
                        {activeTab === 'STAFF'
                            ? 'Bàn làm việc tiếp nhận & xử lý hỗ trợ'
                            : 'Theo dõi và gửi yêu cầu hỗ trợ dễ dàng'}
                    </h1>

                    <p className="text-[15px] text-slate-300 leading-relaxed">
                        {activeTab === 'STAFF'
                            ? 'Quản lý tập trung phiếu hỗ trợ, phản hồi khách hàng nhanh chóng và phối hợp xử lý đơn hàng, bảo hành, hoàn tiền.'
                            : 'Xem tiến trình phiếu, tra cứu đơn hàng, nhận thông báo tự động và trò chuyện trực tiếp với chuyên viên LotusCare.'}
                    </p>

                    <ul className="hidden lg:space-y-2.5 lg:block pt-2 text-[13.5px] text-slate-300">
                        <li className="flex items-center gap-2.5">
                            <CheckCircle2 size={15} className="text-blue-400 shrink-0" />
                            <span>Tra cứu đơn hàng, bảo hành và hoàn tiền tại một nơi</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                            <CheckCircle2 size={15} className="text-blue-400 shrink-0" />
                            <span>Cập nhật tiến trình xử lý minh bạch theo thời gian thực</span>
                        </li>
                    </ul>
                </div>

                {/* Subtle bottom footer */}
                <div className="hidden lg:flex items-center justify-between text-[12px] text-slate-400">
                    <span>© 2026 LotusCare</span>
                    <span>Hotline: 1900 6868</span>
                </div>
            </aside>

            {/* RIGHT AUTH FORM PANEL — CLEAN PURE WHITE */}
            <main className="flex-1 bg-white flex items-center justify-center px-6 sm:px-10 py-10 sm:py-14">
                <div className="w-full max-w-[420px] space-y-6">
                    {/* Heading */}
                    <div>
                        <h2 className="text-[28px] sm:text-[30px] font-extrabold text-[#0B1B34] tracking-[-0.02em]">
                            Đăng nhập
                        </h2>
                        <p className="text-[14px] text-[#64748B] mt-1">
                            {activeTab === 'STAFF'
                                ? 'Đăng nhập bằng tài khoản nội bộ LotusCare của bạn.'
                                : 'Đăng nhập để quản lý đơn hàng và phiếu hỗ trợ của bạn.'}
                        </p>
                    </div>

                    {/* Role Segmented Control (Khách hàng | Nhân viên) */}
                    <div
                        role="tablist"
                        aria-label="Chọn loại tài khoản đăng nhập"
                        className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-[#F4F7FB] border border-slate-200/70"
                    >
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'CUSTOMER'}
                            onClick={() => {
                                setActiveTab('CUSTOMER');
                                setError('');
                            }}
                            className={`py-2.5 px-4 rounded-lg text-[14px] transition-all cursor-pointer ${
                                activeTab === 'CUSTOMER'
                                    ? 'bg-[#2563EB] text-white font-semibold shadow-xs'
                                    : 'text-[#475569] hover:text-[#0B1B34] font-medium'
                            }`}
                        >
                            Khách hàng
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'STAFF'}
                            onClick={() => {
                                setActiveTab('STAFF');
                                setError('');
                            }}
                            className={`py-2.5 px-4 rounded-lg text-[14px] transition-all cursor-pointer ${
                                activeTab === 'STAFF'
                                    ? 'bg-[#2563EB] text-white font-semibold shadow-xs'
                                    : 'text-[#475569] hover:text-[#0B1B34] font-medium'
                            }`}
                        >
                            Nhân viên
                        </button>
                    </div>

                    {/* Dev-only quick account presets */}
                    {PRESET_ACCOUNTS.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                            {PRESET_ACCOUNTS.map((preset) => (
                                <button
                                    key={preset.role}
                                    type="button"
                                    onClick={() => handleApplyPreset(preset)}
                                    className={`px-2.5 py-1 rounded-lg text-[11.5px] font-semibold border transition-colors cursor-pointer ${
                                        activePreset === preset.role
                                            ? 'bg-[#EEF4FE] border-[#2563EB] text-[#2563EB]'
                                            : 'bg-[#F8FAFC] border-slate-200 text-[#475569] hover:border-slate-300'
                                    }`}
                                >
                                    {preset.label}
                                </button>
                            ))}
                        </div>
                    )}

                    {/* Error Alert */}
                    {error && (
                        <div
                            role="alert"
                            className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[13.5px] flex items-start gap-2.5"
                        >
                            <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                            <span>{error}</span>
                        </div>
                    )}

                    {/* Form */}
                    <form onSubmit={handleLogin} className="space-y-4">
                        <div className="space-y-1.5">
                            <label htmlFor="login-email" className="block text-[13.5px] font-semibold text-[#0B1B34]">
                                Địa chỉ Email
                            </label>
                            <input
                                id="login-email"
                                type="email"
                                autoComplete="email"
                                value={email}
                                onChange={(e) => {
                                    setEmail(e.target.value);
                                    setActivePreset(null);
                                }}
                                required
                                placeholder={activeTab === 'STAFF' ? 'nhanvien@lotuscare.vn' : 'ban@email.com'}
                                className="w-full h-11 px-4 rounded-xl border border-slate-200/90 bg-white text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
                            />
                        </div>

                        <div className="space-y-1.5">
                            <label htmlFor="login-password" className="block text-[13.5px] font-semibold text-[#0B1B34]">
                                Mật khẩu
                            </label>
                            <div className="relative">
                                <input
                                    id="login-password"
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    placeholder="••••••••"
                                    className="w-full h-11 pl-4 pr-11 rounded-xl border border-slate-200/90 bg-white text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                    className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1B34] transition-colors cursor-pointer"
                                    tabIndex={-1}
                                >
                                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                </button>
                            </div>
                        </div>

                        {/* Remember me & Forgot password row */}
                        <div className="flex items-center justify-between gap-3 pt-0.5 text-[13.5px]">
                            <label className="inline-flex items-center gap-2 text-[#475569] cursor-pointer select-none">
                                <input
                                    type="checkbox"
                                    checked={rememberMe}
                                    onChange={(e) => setRememberMe(e.target.checked)}
                                    className="w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]/30 accent-[#2563EB] cursor-pointer"
                                />
                                <span>Ghi nhớ đăng nhập</span>
                            </label>

                            <Link
                                href="/user/faq"
                                className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                            >
                                Quên mật khẩu?
                            </Link>
                        </div>

                        {/* Submit Button */}
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full h-11 mt-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14.5px] font-semibold shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                        >
                            {loading ? (
                                <>
                                    <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                    <span>Đang đăng nhập...</span>
                                </>
                            ) : (
                                <span>Đăng nhập</span>
                            )}
                        </button>
                    </form>

                    {/* Footer Redirect */}
                    {activeTab === 'CUSTOMER' ? (
                        <p className="text-[13.5px] text-[#64748B]">
                            Chưa có tài khoản?{' '}
                            <Link
                                href="/register"
                                className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                            >
                                Đăng ký ngay
                            </Link>
                        </p>
                    ) : (
                        <p className="text-[13.5px] text-[#64748B]">
                            Cần chọn nhanh phòng ban nội bộ?{' '}
                            <Link
                                href="/staff/login"
                                className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                            >
                                Mở cổng nhân viên
                            </Link>
                        </p>
                    )}
                </div>
            </main>
        </div>
    );
}
