'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { API_BASE } from '@/utils/api';
import {
    ShieldCheck,
    Mail,
    Lock,
    Eye,
    EyeOff,
    ArrowRight,
    CheckCircle2,
    Headphones,
    Layers,
    Wrench,
    Users,
    AlertCircle,
    Truck,
    CreditCard,
    Scale,
} from 'lucide-react';
import { wsBtn, wsInputClass } from '@/components/workspace/ui';

interface StaffPreset {
    roleName: string;
    roleKey: string;
    email: string;
    dept: string;
    icon: any;
}

const STAFF_PRESETS: StaffPreset[] = [
    { roleName: 'Chuyên viên CSKH', roleKey: 'AGENT', email: 'agent@support.local', dept: 'Phòng CSKH', icon: Headphones },
    { roleName: 'Điều phối Giao hàng', roleKey: 'AGENT', email: 'delivery@support.local', dept: 'Phòng Giao hàng', icon: Truck },
    { roleName: 'Kỹ thuật viên', roleKey: 'TECHNICIAN', email: 'tech@support.local', dept: 'Phòng Kỹ thuật', icon: Wrench },
    { roleName: 'Kế toán viên', roleKey: 'AGENT', email: 'accounting@support.local', dept: 'Phòng Kế toán', icon: CreditCard },
    { roleName: 'Chuyên viên Pháp chế', roleKey: 'LEGAL', email: 'legal@support.local', dept: 'Ban Pháp chế', icon: Scale },
    { roleName: 'Trưởng nhóm CSKH', roleKey: 'TEAM_LEAD', email: 'teamlead@support.local', dept: 'Phòng CSKH', icon: Users },
    { roleName: 'Quản lý CSKH', roleKey: 'MANAGER', email: 'manager@support.local', dept: 'Ban Quản lý', icon: Layers },
    { roleName: 'Quản trị hệ thống', roleKey: 'ADMIN', email: 'admin@support.local', dept: 'Toàn quyền', icon: ShieldCheck },
];

export default function StaffLoginPage() {
    const router = useRouter();
    const [email, setEmail] = useState('agent@support.local');
    const [password, setPassword] = useState('ChangeMe@123');
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [activeRoleKey, setActiveRoleKey] = useState('AGENT');

    const handleSelectPreset = (preset: StaffPreset) => {
        setEmail(preset.email);
        setPassword('ChangeMe@123');
        setActiveRoleKey(preset.roleKey);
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
            if (!res.ok || !data) {
                throw new Error((data && (data.error || data.message)) || 'Email hoặc mật khẩu không chính xác.');
            }
            const accountData = data.account || data.user || data;
            const rawRole = accountData.role || data.role || '';
            const roleStr = String(rawRole).toUpperCase();
            const isStaff =
                roleStr.includes('STAFF') ||
                roleStr.includes('AGENT') ||
                roleStr.includes('ADMIN') ||
                roleStr.includes('MANAGER') ||
                roleStr.includes('TEAM_LEAD') ||
                roleStr.includes('TECHNICIAN') ||
                roleStr.includes('LEGAL') ||
                roleStr === '1';
            if (!isStaff) {
                throw new Error(`Tài khoản "${email}" là tài khoản Khách hàng (${rawRole}), không có quyền vào Cổng CSKH.`);
            }
            const token = data.accessToken || data.token;
            if (token) {
                localStorage.setItem('jwt_token', token);
                localStorage.setItem('agent_token', token);
            }
            const storageUser = {
                ...accountData,
                id: accountData.staffId ?? accountData.accountId ?? accountData.id ?? data.id,
                accountId: accountData.accountId ?? accountData.id ?? data.id,
                staffId: accountData.staffId ?? null,
                customerId: accountData.customerId ?? null,
                departmentCode: accountData.departmentCode ?? null,
                departmentName: accountData.departmentName ?? null,
                email: accountData.email || email,
                name: accountData.fullName || accountData.name || 'Chuyên viên CSKH',
                fullName: accountData.fullName || accountData.name || 'Chuyên viên CSKH',
                role: rawRole,
            };
            localStorage.setItem('user_account', JSON.stringify(storageUser));
            localStorage.setItem('user_info', JSON.stringify(storageUser));
            localStorage.setItem('user_role', rawRole);
            router.push('/staff/dashboard');
        } catch (err: any) {
            setError(err.message || 'Lỗi hệ thống khi đăng nhập.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen bg-[#FCFCFD] text-[#111827] flex items-center justify-center p-4 sm:p-6 lg:p-8 font-sans antialiased">
            <div className="max-w-4xl w-full grid grid-cols-1 lg:grid-cols-12 rounded-xl bg-white border border-[#E5E7EB] overflow-hidden">
                {/* Left column: overview & quick demo presets */}
                <div className="lg:col-span-5 p-6 sm:p-8 bg-[#FCFCFD] border-b lg:border-b-0 lg:border-r border-[#E5E7EB] flex flex-col justify-between gap-8">
                    <div className="space-y-5">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-[#111827] text-white flex items-center justify-center shrink-0">
                                <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                                    <path d="M12 3C12 7.5 7.5 12 3 12C7.5 12 12 16.5 12 21C12 16.5 16.5 12 21 12C16.5 12 12 7.5 12 3Z" fill="currentColor" fillOpacity="0.2" />
                                    <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                                </svg>
                            </div>
                            <div>
                                <div className="text-[14px] font-semibold text-[#111827] leading-tight">LotusCare</div>
                                <div className="text-[11.5px] text-[#6B7280] leading-tight">Không gian vận hành nội bộ</div>
                            </div>
                        </div>

                        <div>
                            <h1 className="text-[20px] font-semibold text-[#111827] tracking-[-0.02em] leading-snug">
                                Hệ thống điều phối & xử lý ticket
                            </h1>
                            <p className="text-[13px] text-[#6B7280] mt-2 leading-relaxed">
                                Bàn làm việc dành cho chuyên viên CSKH, xử lý khiếu nại SLA, bảo hành, hoàn tiền và tự động hóa n8n.
                            </p>
                        </div>

                        <ul className="space-y-2 text-[12.5px] text-[#4B5563]">
                            <li className="flex items-center gap-2">
                                <CheckCircle2 size={14} className="text-[#059669] shrink-0" />
                                <span>Phân loại ticket theo mức P1–P4</span>
                            </li>
                            <li className="flex items-center gap-2">
                                <CheckCircle2 size={14} className="text-[#059669] shrink-0" />
                                <span>Thẩm định bảo hành (L10) & hoàn tiền (L09)</span>
                            </li>
                            <li className="flex items-center gap-2">
                                <CheckCircle2 size={14} className="text-[#059669] shrink-0" />
                                <span>Hỗ trợ đa kênh theo chuẩn SLA</span>
                            </li>
                        </ul>
                    </div>

                    <div className="pt-5 border-t border-[#E5E7EB] space-y-2.5">
                        <div className="flex items-center justify-between text-[11.5px]">
                            <span className="font-medium text-[#6B7280]">Chọn tài khoản mẫu</span>
                            <span className="text-[#2563EB] font-medium">1-click</span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                            {STAFF_PRESETS.slice(0, 6).map((preset) => {
                                const isSelected = activeRoleKey === preset.roleKey && email === preset.email;
                                const Icon = preset.icon;
                                return (
                                    <button
                                        key={preset.email}
                                        type="button"
                                        onClick={() => handleSelectPreset(preset)}
                                        className={`px-2.5 py-2 rounded-lg text-left transition-colors flex items-center gap-2 cursor-pointer border ${
                                            isSelected
                                                ? 'bg-[#EFEFF1] border-[#111827]/20 text-[#111827]'
                                                : 'bg-white border-[#E5E7EB] text-[#374151] hover:bg-[#F9FAFB]'
                                        }`}
                                    >
                                        <Icon size={13} className={isSelected ? 'text-[#111827]' : 'text-[#6B7280]'} />
                                        <div className="min-w-0">
                                            <div className="text-[11.5px] font-medium leading-tight truncate">{preset.roleName}</div>
                                            <div className="text-[10.5px] text-[#6B7280] font-mono truncate">{preset.email}</div>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                </div>

                {/* Right column: form */}
                <div className="lg:col-span-7 p-6 sm:p-10 flex flex-col justify-between bg-white">
                    <div>
                        <div className="mb-6">
                            <h2 className="text-[20px] font-semibold text-[#111827] tracking-[-0.02em]">
                                Đăng nhập nhân viên
                            </h2>
                            <p className="text-[13px] text-[#6B7280] mt-1">
                                Sử dụng tài khoản nội bộ để tiếp nhận và xử lý yêu cầu.
                            </p>
                        </div>

                        {error && (
                            <div className="mb-5 px-3.5 py-2.5 rounded-lg bg-[#FEF2F2] border border-[#FECACA] text-[#991B1B] text-[13px] flex items-start gap-2">
                                <AlertCircle size={15} className="shrink-0 mt-0.5" />
                                <span>{error}</span>
                            </div>
                        )}

                        <form onSubmit={handleLogin} className="space-y-4">
                            <div>
                                <label htmlFor="staff-email" className="block text-[12px] font-medium text-[#374151] mb-1">
                                    Email chuyên viên
                                </label>
                                <div className="relative">
                                    <Mail size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
                                    <input
                                        id="staff-email"
                                        type="email"
                                        required
                                        value={email}
                                        onChange={(e) => {
                                            setEmail(e.target.value);
                                            setActiveRoleKey('');
                                        }}
                                        className={`${wsInputClass} pl-9`}
                                        placeholder="agent@support.local"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="staff-password" className="block text-[12px] font-medium text-[#374151] mb-1">
                                    Mật khẩu
                                </label>
                                <div className="relative">
                                    <Lock size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
                                    <input
                                        id="staff-password"
                                        type={showPassword ? 'text' : 'password'}
                                        required
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        className={`${wsInputClass} pl-9 pr-9 font-mono`}
                                        placeholder="••••••••••••"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#9CA3AF] hover:text-[#4B5563] p-1 cursor-pointer"
                                        tabIndex={-1}
                                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                                    >
                                        {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
                                    </button>
                                </div>
                            </div>

                            <button type="submit" disabled={loading} className={`${wsBtn.primary} w-full py-2.5 mt-2`}>
                                {loading ? (
                                    <span className="inline-flex items-center gap-2">
                                        <span className="w-3.5 h-3.5 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                                        Đang xác thực...
                                    </span>
                                ) : (
                                    <>
                                        <span>Vào bảng điều khiển CSKH</span>
                                        <ArrowRight size={14} />
                                    </>
                                )}
                            </button>
                        </form>
                    </div>

                    <div className="mt-8 pt-5 border-t border-[#F0F1F3] flex items-center justify-between text-[12.5px] text-[#6B7280]">
                        <Link href="/user" className="text-[#2563EB] hover:text-[#1D4ED8] font-medium">
                            &larr; Chuyển sang Cổng Khách hàng
                        </Link>
                        <span>LotusCare</span>
                    </div>
                </div>
            </div>
        </div>
    );
}
