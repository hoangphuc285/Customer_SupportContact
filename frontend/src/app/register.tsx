'use client';

import { useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    Eye,
    EyeOff,
    AlertCircle,
    ArrowLeft,
    CheckCircle2,
    MailCheck,
    Clock,
    RefreshCw,
} from 'lucide-react';
import { API_BASE, saveAuthTokens } from '@/utils/api';
import { LotusLogoMark } from '@/components/BrandLogo';

export default function RegisterPage() {
    const router = useRouter();
    const [step, setStep] = useState<'FORM' | 'OTP'>('FORM');
    const [formData, setFormData] = useState({
        fullName: '',
        email: '',
        phone: '',
        password: '',
        confirmPassword: '',
    });
    const [showPassword, setShowPassword] = useState(false);
    const [showConfirmPassword, setShowConfirmPassword] = useState(false);
    const [error, setError] = useState('');
    const [infoMsg, setInfoMsg] = useState('');
    const [loading, setLoading] = useState(false);

    // Trạng thái bước 2: Xác thực OTP 6 chữ số gửi về email
    const [pendingEmail, setPendingEmail] = useState('');
    const [otpDigits, setOtpDigits] = useState<string[]>(['', '', '', '', '', '']);
    const [otpExpirySec, setOtpExpirySec] = useState(0);
    const [resendCooldown, setResendCooldown] = useState(0);
    const [resending, setResending] = useState(false);
    const otpInputRefs = useRef<Array<HTMLInputElement | null>>([]);

    useEffect(() => {
        if (step !== 'OTP' || otpExpirySec <= 0) return;
        const timer = setInterval(() => {
            setOtpExpirySec((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [step, otpExpirySec]);

    useEffect(() => {
        if (step !== 'OTP' || resendCooldown <= 0) return;
        const timer = setInterval(() => {
            setResendCooldown((prev) => (prev > 0 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [step, resendCooldown]);

    const formatCountdown = (totalSeconds: number) => {
        const mins = Math.floor(totalSeconds / 60);
        const secs = totalSeconds % 60;
        return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    };

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        setFormData({ ...formData, [e.target.name]: e.target.value });
        if (error) setError('');
    };

    const passwordStrength = useMemo(() => {
        const pass = formData.password;
        if (!pass) return { score: 0, text: '', color: 'bg-slate-200', textClass: 'text-slate-400' };
        let score = 0;
        if (pass.length >= 8) score += 1;
        if (pass.length >= 12) score += 1;
        if (/[0-9]/.test(pass)) score += 1;
        if (/[A-Z]/.test(pass)) score += 1;

        if (score <= 1) return { score: 1, text: 'Yếu (cần tối thiểu 8 ký tự)', color: 'bg-rose-500', textClass: 'text-rose-600' };
        if (score <= 3) return { score: 2, text: 'Trung bình', color: 'bg-amber-500', textClass: 'text-amber-600' };
        return { score: 3, text: 'Mạnh & An toàn', color: 'bg-[#10B981]', textClass: 'text-[#059669]' };
    }, [formData.password]);

    const isMatch = formData.confirmPassword ? formData.password === formData.confirmPassword : null;

    const isDev = process.env.NODE_ENV !== 'production';
    const fillSampleCustomer = () => {
        const rand = Math.floor(100 + Math.random() * 900);
        setFormData({
            fullName: `Khách hàng mẫu ${rand}`,
            email: `customer${rand}@example.com`,
            phone: `0905${rand}88`,
            password: 'Password@123',
            confirmPassword: 'Password@123',
        });
        setError('');
    };

    const completeLoginAndRedirect = (data: Record<string, any>) => {
        const userAccount = { ...(data.user || data.account || data) };
        if (!userAccount.name && userAccount.fullName) {
            userAccount.name = userAccount.fullName;
        }
        if (!userAccount.id && userAccount.accountId) {
            userAccount.id = userAccount.accountId;
        }
        const token = data.accessToken || data.token;
        saveAuthTokens(token, data.refreshToken);

        localStorage.setItem('user_account', JSON.stringify(userAccount));
        localStorage.setItem('user_info', JSON.stringify(userAccount));
        if (userAccount.role) {
            localStorage.setItem('user_role', String(userAccount.role));
        }
        localStorage.removeItem('customer_ticket_history');

        router.push('/user');
    };

    const handleRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setInfoMsg('');

        if (formData.password.length < 8) {
            setError('Mật khẩu cần có tối thiểu 8 ký tự để bảo vệ tài khoản.');
            return;
        }

        if (formData.password !== formData.confirmPassword) {
            setError('Mật khẩu xác nhận không khớp. Vui lòng kiểm tra lại.');
            return;
        }

        setLoading(true);

        try {
            const normalizedEmail = formData.email.trim().toLowerCase();
            const res = await fetch(`${API_BASE}/api/auth/register`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    fullName: formData.fullName.trim(),
                    email: normalizedEmail,
                    phone: formData.phone.trim() || undefined,
                    password: formData.password,
                }),
            });

            const data = await res.json().catch(() => null);

            if (res.ok && data) {
                if (data.verificationRequired) {
                    setPendingEmail(data.email || normalizedEmail);
                    setOtpDigits(['', '', '', '', '', '']);
                    setOtpExpirySec(Number(data.expiresInSeconds || 600));
                    setResendCooldown(Number(data.resendCooldownSeconds || 60));
                    setInfoMsg(
                        data.message ||
                            `Đã gửi mã xác thực 6 chữ số tới ${data.email || normalizedEmail}. Vui lòng kiểm tra hộp thư (kể cả mục Spam).`
                    );
                    setStep('OTP');
                    setTimeout(() => otpInputRefs.current[0]?.focus(), 60);
                } else if (data.accessToken || data.token) {
                    completeLoginAndRedirect(data);
                } else {
                    setError('Phản hồi hệ thống không hợp lệ. Vui lòng thử lại.');
                }
            } else {
                const msg =
                    (data && (data.error || data.message)) ||
                    'Đăng ký không thành công. Địa chỉ email này có thể đã được sử dụng.';
                setError(msg);
            }
        } catch {
            setError('Không thể kết nối tới hệ thống. Vui lòng kiểm tra kết nối mạng và thử lại sau.');
        } finally {
            setLoading(false);
        }
    };

    const handleOtpChange = (index: number, rawValue: string) => {
        const digitsOnly = rawValue.replace(/\D/g, '');
        if (error) setError('');

        if (!digitsOnly) {
            const next = [...otpDigits];
            next[index] = '';
            setOtpDigits(next);
            return;
        }

        const next = [...otpDigits];
        if (digitsOnly.length > 1) {
            const chars = digitsOnly.slice(0, 6 - index).split('');
            chars.forEach((ch, offset) => {
                next[index + offset] = ch;
            });
            setOtpDigits(next);
            const focusIdx = Math.min(index + chars.length, 5);
            otpInputRefs.current[focusIdx]?.focus();
            return;
        }

        next[index] = digitsOnly;
        setOtpDigits(next);
        if (index < 5) {
            otpInputRefs.current[index + 1]?.focus();
        }
    };

    const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Backspace') {
            if (!otpDigits[index] && index > 0) {
                e.preventDefault();
                const next = [...otpDigits];
                next[index - 1] = '';
                setOtpDigits(next);
                otpInputRefs.current[index - 1]?.focus();
            }
        } else if (e.key === 'ArrowLeft' && index > 0) {
            e.preventDefault();
            otpInputRefs.current[index - 1]?.focus();
        } else if (e.key === 'ArrowRight' && index < 5) {
            e.preventDefault();
            otpInputRefs.current[index + 1]?.focus();
        }
    };

    const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
        e.preventDefault();
        const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
        if (!pasted) return;
        const next = ['', '', '', '', '', ''];
        for (let i = 0; i < pasted.length; i += 1) {
            next[i] = pasted[i];
        }
        setOtpDigits(next);
        if (error) setError('');
        otpInputRefs.current[Math.min(pasted.length, 5)]?.focus();
    };

    const handleVerifyOtp = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        const code = otpDigits.join('');
        if (!/^\d{6}$/.test(code)) {
            setError('Vui lòng nhập đầy đủ mã xác thực gồm 6 chữ số.');
            return;
        }

        setLoading(true);
        try {
            const res = await fetch(`${API_BASE}/api/auth/register/verify`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: pendingEmail,
                    otp: code,
                }),
            });

            const data = await res.json().catch(() => null);
            if (res.ok && data) {
                completeLoginAndRedirect(data);
            } else {
                const msg =
                    (data && (data.error || data.message)) ||
                    'Mã xác thực không chính xác hoặc đã hết hạn.';
                setError(msg);
            }
        } catch {
            setError('Không thể kết nối tới hệ thống. Vui lòng kiểm tra kết nối mạng và thử lại sau.');
        } finally {
            setLoading(false);
        }
    };

    const handleResendOtp = async () => {
        if (resendCooldown > 0 || resending || !pendingEmail) return;
        setError('');
        setInfoMsg('');
        setResending(true);

        try {
            const res = await fetch(`${API_BASE}/api/auth/register/resend`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: pendingEmail }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data) {
                setOtpDigits(['', '', '', '', '', '']);
                setOtpExpirySec(Number(data.expiresInSeconds || 600));
                setResendCooldown(Number(data.resendCooldownSeconds || 60));
                setInfoMsg(
                    data.message || `Đã gửi lại mã xác thực mới tới ${pendingEmail}.`
                );
                setTimeout(() => otpInputRefs.current[0]?.focus(), 60);
            } else {
                const msg =
                    (data && (data.error || data.message)) ||
                    'Chưa thể gửi lại mã xác thực. Vui lòng thử lại sau giây lát.';
                setError(msg);
            }
        } catch {
            setError('Không thể kết nối tới hệ thống. Vui lòng kiểm tra kết nối mạng và thử lại sau.');
        } finally {
            setResending(false);
        }
    };

    const canResumePendingOtp =
        step === 'FORM' &&
        Boolean(pendingEmail) &&
        pendingEmail === formData.email.trim().toLowerCase();

    return (
        <div className="min-h-screen bg-white text-[#0B1B34] font-sans antialiased flex flex-col lg:flex-row">
            {/* LEFT BRAND PANEL — DEEP NAVY WITH IMAGE URL BACKGROUND */}
            <aside
                className="lg:w-[45%] xl:w-[44%] bg-[#0B1C34] bg-cover bg-center text-white flex flex-col justify-between px-7 sm:px-12 lg:px-14 xl:px-16 py-8 lg:py-12 shrink-0"
                style={{ backgroundImage: "url('/images/auth/auth-panel-bg.svg')" }}
            >
                <div className="flex items-center justify-between">
                    <Link
                        href="/"
                        className="inline-flex items-center gap-2 text-[13px] font-medium text-slate-300 hover:text-white transition-colors"
                    >
                        <ArrowLeft size={15} />
                        <span>Về trang chủ</span>
                    </Link>
                </div>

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
                        Tạo tài khoản hỗ trợ chỉ trong vài giây
                    </h1>

                    <p className="text-[15px] text-slate-300 leading-relaxed">
                        Quản lý tập trung đơn hàng, bảo hành chính hãng, đổi trả hoàn tiền và nhận thông báo cập nhật tự động từ LotusCare.
                    </p>

                    <ul className="hidden lg:space-y-2.5 lg:block pt-2 text-[13.5px] text-slate-300">
                        <li className="flex items-center gap-2.5">
                            <CheckCircle2 size={15} className="text-blue-400 shrink-0" />
                            <span>Tự động liên kết lịch sử đơn hàng &amp; hạn bảo hành</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                            <CheckCircle2 size={15} className="text-blue-400 shrink-0" />
                            <span>Hỗ trợ đổi trả 7 ngày &amp; trò chuyện trực tuyến 24/7</span>
                        </li>
                        <li className="flex items-center gap-2.5">
                            <CheckCircle2 size={15} className="text-blue-400 shrink-0" />
                            <span>Xác thực email bằng mã OTP 6 chữ số an toàn</span>
                        </li>
                    </ul>
                </div>

                <div className="hidden lg:flex items-center justify-between text-[12px] text-slate-400">
                    <span>© 2026 LotusCare</span>
                    <span>Hotline: 1900 6868</span>
                </div>
            </aside>

            {/* RIGHT REGISTER / OTP PANEL — CLEAN PURE WHITE */}
            <main className="flex-1 bg-white flex items-center justify-center px-6 sm:px-10 py-10 sm:py-12">
                <div className="w-full max-w-[440px] space-y-5">
                    {step === 'FORM' ? (
                        <>
                            <div className="flex items-start justify-between gap-3">
                                <div>
                                    <h2 className="text-[28px] sm:text-[30px] font-extrabold text-[#0B1B34] tracking-[-0.02em]">
                                        Đăng ký tài khoản
                                    </h2>
                                    <p className="text-[14px] text-[#64748B] mt-1">
                                        Điền thông tin bên dưới — chúng tôi sẽ gửi mã OTP xác thực tới email của bạn.
                                    </p>
                                </div>

                                {isDev && (
                                    <button
                                        type="button"
                                        onClick={fillSampleCustomer}
                                        className="px-2.5 py-1.5 rounded-lg bg-[#F4F7FB] hover:bg-[#EEF4FE] border border-slate-200 text-[#475569] hover:text-[#2563EB] text-[12px] font-semibold transition-colors cursor-pointer shrink-0 mt-1"
                                    >
                                        Điền mẫu
                                    </button>
                                )}
                            </div>

                            {error && (
                                <div
                                    role="alert"
                                    className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[13.5px] flex items-start gap-2.5"
                                >
                                    <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                                    <span>{error}</span>
                                </div>
                            )}

                            <form onSubmit={handleRegister} className="space-y-4">
                                <div className="space-y-1.5">
                                    <label htmlFor="register-fullname" className="block text-[13.5px] font-semibold text-[#0B1B34]">
                                        Họ và tên <span className="text-rose-500">*</span>
                                    </label>
                                    <input
                                        id="register-fullname"
                                        type="text"
                                        name="fullName"
                                        autoComplete="name"
                                        value={formData.fullName}
                                        onChange={handleChange}
                                        required
                                        maxLength={150}
                                        placeholder="Nguyễn Văn A"
                                        className="w-full h-11 px-4 rounded-xl border border-slate-200/90 bg-white text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
                                    />
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                                    <div className="space-y-1.5">
                                        <label htmlFor="register-email" className="block text-[13.5px] font-semibold text-[#0B1B34]">
                                            Địa chỉ Email <span className="text-rose-500">*</span>
                                        </label>
                                        <input
                                            id="register-email"
                                            type="email"
                                            name="email"
                                            autoComplete="email"
                                            value={formData.email}
                                            onChange={handleChange}
                                            required
                                            maxLength={150}
                                            placeholder="ban@gmail.com"
                                            className="w-full h-11 px-4 rounded-xl border border-slate-200/90 bg-white text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <label htmlFor="register-phone" className="block text-[13.5px] font-semibold text-[#0B1B34]">
                                            Số điện thoại
                                        </label>
                                        <input
                                            id="register-phone"
                                            type="tel"
                                            name="phone"
                                            autoComplete="tel"
                                            value={formData.phone}
                                            onChange={handleChange}
                                            maxLength={30}
                                            placeholder="0912 345 678"
                                            className="w-full h-11 px-4 rounded-xl border border-slate-200/90 bg-white text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15 transition-colors"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="register-password" className="block text-[13.5px] font-semibold text-[#0B1B34]">
                                        Mật khẩu <span className="text-rose-500">*</span>
                                    </label>
                                    <div className="relative">
                                        <input
                                            id="register-password"
                                            type={showPassword ? 'text' : 'password'}
                                            name="password"
                                            autoComplete="new-password"
                                            value={formData.password}
                                            onChange={handleChange}
                                            required
                                            minLength={8}
                                            maxLength={72}
                                            placeholder="Tối thiểu 8 ký tự"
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

                                    {formData.password && (
                                        <div className="flex items-center justify-between pt-1 text-[12px]">
                                            <span className="text-[#64748B]">
                                                Độ mạnh:{' '}
                                                <span className={`font-semibold ${passwordStrength.textClass}`}>
                                                    {passwordStrength.text}
                                                </span>
                                            </span>
                                            <div className="flex items-center gap-1">
                                                {[1, 2, 3].map((lvl) => (
                                                    <span
                                                        key={lvl}
                                                        className={`w-5 h-1.5 rounded-full ${
                                                            passwordStrength.score >= lvl ? passwordStrength.color : 'bg-slate-200'
                                                        }`}
                                                    />
                                                ))}
                                            </div>
                                        </div>
                                    )}
                                </div>

                                <div className="space-y-1.5">
                                    <label htmlFor="register-confirm" className="block text-[13.5px] font-semibold text-[#0B1B34]">
                                        Xác nhận mật khẩu <span className="text-rose-500">*</span>
                                    </label>
                                    <div className="relative">
                                        <input
                                            id="register-confirm"
                                            type={showConfirmPassword ? 'text' : 'password'}
                                            name="confirmPassword"
                                            autoComplete="new-password"
                                            value={formData.confirmPassword}
                                            onChange={handleChange}
                                            required
                                            placeholder="Nhập lại mật khẩu"
                                            className={`w-full h-11 pl-4 pr-11 rounded-xl border bg-white text-[14px] text-[#0B1B34] placeholder:text-slate-400 focus:outline-none focus:ring-2 transition-colors ${
                                                isMatch === false
                                                    ? 'border-rose-400 focus:border-rose-500 focus:ring-rose-500/15'
                                                    : isMatch === true
                                                    ? 'border-[#10B981] focus:border-[#10B981] focus:ring-emerald-500/15'
                                                    : 'border-slate-200/90 focus:border-[#2563EB] focus:ring-[#2563EB]/15'
                                            }`}
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setShowConfirmPassword((v) => !v)}
                                            aria-label={showConfirmPassword ? 'Ẩn mật khẩu xác nhận' : 'Hiện mật khẩu xác nhận'}
                                            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-[#0B1B34] transition-colors cursor-pointer"
                                            tabIndex={-1}
                                        >
                                            {showConfirmPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                                        </button>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading}
                                    className="w-full h-11 mt-1 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14.5px] font-semibold shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {loading ? (
                                        <>
                                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            <span>Đang gửi mã xác thực...</span>
                                        </>
                                    ) : (
                                        <span>Tiếp tục &amp; Nhận mã OTP</span>
                                    )}
                                </button>
                            </form>

                            {canResumePendingOtp && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        setError('');
                                        setStep('OTP');
                                        setTimeout(() => otpInputRefs.current[0]?.focus(), 60);
                                    }}
                                    className="w-full h-10 rounded-xl bg-[#EEF4FE] hover:bg-[#E0ECFD] text-[#1D4ED8] text-[13.5px] font-semibold transition-colors cursor-pointer"
                                >
                                    Đã nhận mã? Quay lại bước nhập OTP
                                </button>
                            )}

                            <p className="text-[13.5px] text-[#64748B]">
                                Đã có tài khoản?{' '}
                                <Link
                                    href="/login"
                                    className="font-semibold text-[#2563EB] hover:text-[#1D4ED8] transition-colors"
                                >
                                    Đăng nhập ngay
                                </Link>
                            </p>
                        </>
                    ) : (
                        <>
                            {/* STEP 2: EMAIL OTP VERIFICATION */}
                            <div className="space-y-3">
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EEF4FE] text-[#2563EB] text-[12px] font-semibold">
                                    <MailCheck size={14} />
                                    <span>Bước 2 / 2 • Xác thực Email</span>
                                </span>

                                <div>
                                    <h2 className="text-[26px] sm:text-[28px] font-extrabold text-[#0B1B34] tracking-[-0.02em]">
                                        Nhập mã xác thực OTP
                                    </h2>
                                    <p className="text-[14px] text-[#64748B] mt-1 leading-relaxed">
                                        Nhập mã gồm 6 chữ số chúng tôi vừa gửi đến{' '}
                                        <span className="font-semibold text-[#0B1B34] break-all">{pendingEmail}</span>.
                                    </p>
                                </div>
                            </div>

                            {infoMsg && (
                                <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-[13px] flex items-start gap-2.5">
                                    <CheckCircle2 size={16} className="text-emerald-600 shrink-0 mt-0.5" />
                                    <span className="leading-relaxed">{infoMsg}</span>
                                </div>
                            )}

                            {error && (
                                <div
                                    role="alert"
                                    className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-[13.5px] flex items-start gap-2.5"
                                >
                                    <AlertCircle size={16} className="text-rose-600 shrink-0 mt-0.5" />
                                    <span>{error}</span>
                                </div>
                            )}

                            <form onSubmit={handleVerifyOtp} className="space-y-5">
                                <div className="space-y-2.5">
                                    <label className="block text-[13.5px] font-semibold text-[#0B1B34]">
                                        Mã xác thực 6 chữ số
                                    </label>
                                    <div className="grid grid-cols-6 gap-2 sm:gap-2.5">
                                        {otpDigits.map((digit, idx) => (
                                            <input
                                                key={idx}
                                                ref={(el) => {
                                                    otpInputRefs.current[idx] = el;
                                                }}
                                                type="text"
                                                inputMode="numeric"
                                                autoComplete={idx === 0 ? 'one-time-code' : 'off'}
                                                maxLength={6}
                                                value={digit}
                                                onChange={(e) => handleOtpChange(idx, e.target.value)}
                                                onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                                                onPaste={handleOtpPaste}
                                                aria-label={`Chữ số OTP thứ ${idx + 1}`}
                                                className="h-13 sm:h-14 w-full text-center rounded-xl border border-slate-200/90 bg-white text-[22px] font-extrabold font-mono text-[#0B1B34] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 transition-colors"
                                            />
                                        ))}
                                    </div>

                                    <div className="flex items-center justify-between pt-1 text-[12.5px]">
                                        <span className="inline-flex items-center gap-1.5 text-[#64748B]">
                                            <Clock size={14} className={otpExpirySec > 0 ? 'text-[#2563EB]' : 'text-rose-500'} />
                                            {otpExpirySec > 0 ? (
                                                <>
                                                    Hiệu lực còn{' '}
                                                    <span className="font-mono font-semibold text-[#0B1B34]">
                                                        {formatCountdown(otpExpirySec)}
                                                    </span>
                                                </>
                                            ) : (
                                                <span className="text-rose-600 font-medium">
                                                    Mã đã hết hạn — hãy bấm gửi lại mã mới
                                                </span>
                                            )}
                                        </span>
                                    </div>
                                </div>

                                <button
                                    type="submit"
                                    disabled={loading || otpDigits.join('').length < 6}
                                    className="w-full h-11 rounded-xl bg-[#2563EB] hover:bg-[#1D4ED8] text-white text-[14.5px] font-semibold shadow-sm transition-colors flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                                >
                                    {loading ? (
                                        <>
                                            <span className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                            <span>Đang xác thực...</span>
                                        </>
                                    ) : (
                                        <span>Xác thực &amp; Kích hoạt tài khoản</span>
                                    )}
                                </button>
                            </form>

                            <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3 text-[13px]">
                                <button
                                    type="button"
                                    onClick={handleResendOtp}
                                    disabled={resendCooldown > 0 || resending}
                                    className="inline-flex items-center gap-1.5 font-semibold text-[#2563EB] hover:text-[#1D4ED8] disabled:text-slate-400 transition-colors cursor-pointer disabled:cursor-not-allowed"
                                >
                                    <RefreshCw size={14} className={resending ? 'animate-spin' : ''} />
                                    {resending
                                        ? 'Đang gửi lại...'
                                        : resendCooldown > 0
                                        ? `Gửi lại mã sau ${resendCooldown}s`
                                        : 'Gửi lại mã xác thực'}
                                </button>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setError('');
                                        setInfoMsg('');
                                        setStep('FORM');
                                    }}
                                    className="inline-flex items-center gap-1.5 font-medium text-[#64748B] hover:text-[#0B1B34] transition-colors cursor-pointer"
                                >
                                    <ArrowLeft size={14} />
                                    <span>Đổi email / Sửa thông tin</span>
                                </button>
                            </div>
                        </>
                    )}
                </div>
            </main>
        </div>
    );
}
