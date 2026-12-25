'use client';
import { API_BASE, saveAuthTokens } from '@/utils/api';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { 
    Eye, 
    EyeOff, 
    AlertCircle, 
    Check, 
    Sparkles, 
    ShieldCheck, 
    ArrowRight 
} from 'lucide-react';

interface PresetAccount {
    label: string;
    role: string;
    email: string;
    pass: string;
    badge: string;
}

const PRESET_ACCOUNTS: PresetAccount[] =
    process.env.NODE_ENV !== 'production'
        ? [
              { label: 'Khách hàng', role: 'CUSTOMER', email: 'customer@example.com', pass: 'ChangeMe@123', badge: 'bg-emerald-500/20 text-emerald-300' },
              { label: 'CSKH (Agent)', role: 'AGENT', email: 'agent@support.local', pass: 'ChangeMe@123', badge: 'bg-lime-500/20 text-lime-300' },
              { label: 'Admin', role: 'ADMIN', email: 'admin@support.local', pass: 'ChangeMe@123', badge: 'bg-purple-500/20 text-purple-300' },
              { label: 'Kỹ thuật viên', role: 'TECHNICIAN', email: 'tech@support.local', pass: 'ChangeMe@123', badge: 'bg-amber-500/20 text-amber-300' },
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

    // Tự động tải email đã lưu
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
                const isStaff = roleStr.includes('STAFF') || 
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
                let fallback = 'Email hoặc mật khẩu không chính xác!';
                if (res.status === 403) {
                    fallback = 'Máy chủ từ chối yêu cầu (HTTP 403 — kiểm tra cấu hình CORS_ALLOWED_ORIGINS).';
                } else if (res.status >= 500) {
                    fallback = `Máy chủ Backend đang khởi động hoặc lỗi (HTTP ${res.status}). Vui lòng thử lại sau giây lát.`;
                } else if (res.status === 404) {
                    fallback = `Không tìm thấy API đăng nhập tại ${API_BASE || window.location.origin}/api/auth/login (HTTP 404).`;
                }
                const message = (data && (data.error || data.message)) || fallback;
                setError(message);
            }
        } catch (err) {
            setError(`Không thể kết nối đến máy chủ API (${API_BASE}). Hãy đảm bảo backend đang chạy.`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#c8e2d4] flex items-center justify-center p-3 sm:p-6 relative overflow-hidden font-sans selection:bg-[#5cb334] selection:text-white">
            {/* AMBIENT MINT BACKGROUND DECORATIONS (THEO ẢNH MẪU) */}
            <div className="absolute top-[-10%] left-[-10%] w-[420px] h-[420px] rounded-full bg-[#9bc9b1]/60 blur-3xl pointer-events-none" />
            <div className="absolute bottom-[-10%] right-[-10%] w-[460px] h-[460px] rounded-full bg-[#83bfa0]/50 blur-3xl pointer-events-none" />

            {/* CONTAINER DẠNG KHUNG ĐIỆN THOẠI BO TRÒN THEO MẪU */}
            <div className="w-full max-w-[430px] min-h-[720px] rounded-[42px] p-2 bg-slate-900/40 shadow-[0_30px_90px_rgba(20,50,30,0.35)] border border-white/40 backdrop-blur-md relative z-10">
                <div 
                    className="w-full h-full min-h-[704px] rounded-[36px] overflow-hidden relative flex flex-col justify-between p-6 sm:p-7 bg-cover bg-center"
                    style={{ 
                        backgroundImage: `linear-gradient(to bottom, rgba(5, 20, 15, 0.45) 0%, rgba(3, 15, 10, 0.75) 100%), url('/images/botanical-bg.jpg')` 
                    }}
                >
                    {/* TOP HEADER: ROLE TABS & PRESETS */}
                    <div className="relative z-10 space-y-3 pt-2">
                        {/* ROLE SELECTOR PILL */}
                        <div className="flex items-center justify-between">
                            <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/10 backdrop-blur-md border border-white/20 text-white text-[11px] font-semibold">
                                <span className="w-1.5 h-1.5 rounded-full bg-lime-400"></span>
                                <span>LotusCare</span>
                            </div>

                            <div className="inline-flex p-1 rounded-full bg-black/30 backdrop-blur-md border border-white/15 text-[11px] font-bold text-white">
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('CUSTOMER')}
                                    className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                                        activeTab === 'CUSTOMER' ? 'bg-[#5cb334] text-white shadow-sm' : 'text-white/60 hover:text-white'
                                    }`}
                                >
                                    Khách hàng
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setActiveTab('STAFF')}
                                    className={`px-3 py-1 rounded-full transition-all cursor-pointer ${
                                        activeTab === 'STAFF' ? 'bg-[#5cb334] text-white shadow-sm' : 'text-white/60 hover:text-white'
                                    }`}
                                >
                                    CSKH
                                </button>
                            </div>
                        </div>

                        {/* PRESETS QUICK CHIPS (CHỈ HIỂN THỊ KHI DEV) */}
                        {PRESET_ACCOUNTS.length > 0 && (
                            <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-1">
                                {PRESET_ACCOUNTS.map((preset) => (
                                    <button
                                        key={preset.role}
                                        type="button"
                                        onClick={() => handleApplyPreset(preset)}
                                        className={`shrink-0 px-2.5 py-1 rounded-full text-[11px] font-semibold border transition-all cursor-pointer ${
                                            activePreset === preset.role 
                                                ? 'bg-white/25 border-lime-400 text-white shadow-xs' 
                                                : 'bg-white/10 hover:bg-white/15 border-white/15 text-white/80'
                                        }`}
                                    >
                                        {preset.label}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* FROSTED GLASS LOGIN CARD (CHÍNH GIỮA THEO ĐÚNG HÌNH MẪU) */}
                    <div className="relative z-10 w-full rounded-[30px] p-6 sm:p-7 bg-white/[0.08] backdrop-blur-xl border border-white/20 shadow-2xl space-y-4 my-auto">
                        
                        {error && (
                            <div className="p-3 rounded-2xl bg-rose-500/20 border border-rose-400/30 text-rose-200 text-xs flex items-center gap-2">
                                <AlertCircle size={15} className="text-rose-400 shrink-0" />
                                <span className="line-clamp-2">{error}</span>
                            </div>
                        )}

                        <form onSubmit={handleLogin} className="space-y-3.5">
                            {/* EMAIL INPUT */}
                            <div>
                                <input
                                    type="email"
                                    value={email}
                                    onChange={(e) => {
                                        setEmail(e.target.value);
                                        setActivePreset(null);
                                    }}
                                    required
                                    placeholder="example@mail.com"
                                    className="w-full px-5 py-3.5 rounded-2xl bg-white/[0.08] border border-white/20 text-white placeholder-white/40 text-sm focus:outline-none focus:bg-white/[0.14] focus:border-lime-400 focus:ring-2 focus:ring-lime-400/25 transition font-medium"
                                />
                            </div>

                            {/* PASSWORD INPUT WITH EYE TOGGLE */}
                            <div className="relative">
                                <input
                                    type={showPassword ? 'text' : 'password'}
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    required
                                    placeholder="••••••••"
                                    className="w-full px-5 pr-12 py-3.5 rounded-2xl bg-white/[0.08] border border-white/20 text-white placeholder-white/40 text-sm focus:outline-none focus:bg-white/[0.14] focus:border-lime-400 focus:ring-2 focus:ring-lime-400/25 transition font-medium font-mono"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword(!showPassword)}
                                    className="absolute right-4 top-1/2 -translate-y-1/2 text-white/50 hover:text-white transition p-1 cursor-pointer"
                                    tabIndex={-1}
                                >
                                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                                </button>
                            </div>

                            {/* ĐĂNG NHẬP BUTTON */}
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full mt-2 py-3.5 rounded-2xl bg-[#5cb334] hover:bg-[#509d2e] active:scale-[0.98] text-white font-extrabold text-sm tracking-wider uppercase shadow-lg shadow-[#5cb334]/35 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                            >
                                {loading ? (
                                    <div className="flex items-center gap-2">
                                        <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        <span>Đang đăng nhập...</span>
                                    </div>
                                ) : (
                                    <span>Đăng nhập</span>
                                )}
                            </button>

                            {/* HỖ TRỢ QUÊN MẬT KHẨU */}
                            <div className="text-center pt-1">
                                <Link 
                                    href="/user/faq" 
                                    className="text-xs text-white/70 hover:text-white transition cursor-pointer"
                                >
                                    Cần hỗ trợ đăng nhập? Liên hệ CSKH
                                </Link>
                            </div>
                        </form>

                        {/* SIGN UP REDIRECT */}
                        <div className="text-center text-xs text-white/70 pt-2">
                            Chưa có tài khoản?{' '}
                            <Link href="/register" className="text-lime-400 font-bold hover:underline cursor-pointer">
                                Đăng ký ngay
                            </Link>
                        </div>
                    </div>

                    {/* BOTTOM INFO BAR */}
                    <div className="relative z-10 text-center text-[11px] text-white/60 pt-2 flex items-center justify-center gap-2">
                        <ShieldCheck size={13} className="text-lime-400/80" />
                        <span>LotusCare • Xác thực JWT an toàn</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
