'use client';

import { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import ProtectedRoute from '@/components/ProtectedRoute';
import { API_BASE } from '@/utils/api';
import {
    Award,
    Search,
    RotateCcw,
    Sparkles,
    GraduationCap,
    ExternalLink,
    UserCheck,
    Clock,
    AlertTriangle,
    ShieldAlert,
} from 'lucide-react';
import {
    PageHeader,
    UnderlineTabs,
    KpiMetric,
    StatusBadge,
    NoticeBanner,
    wsBtn,
} from '@/components/workspace/ui';

const RUBRIC_LABELS: Record<string, string> = {
    greeting: 'Chào hỏi',
    understanding: 'Hiểu vấn đề',
    policy_accuracy: 'Đúng chính sách',
    tone: 'Thái độ',
    resolution: 'Giải quyết',
};

const normalizeScore100 = (val: unknown): number => {
    const num = Number(val);
    if (!Number.isFinite(num)) return 0;
    const scaled = num > 0 && num <= 10 ? num * 10 : num;
    return Math.round(scaled * 10) / 10;
};

export default function StaffQaPage() {
    const [records, setRecords] = useState<any[]>([]);
    const [overview, setOverview] = useState<any>(null);
    const [loading, setLoading] = useState(true);
    const [evaluating, setEvaluating] = useState(false);
    const [notice, setNotice] = useState<string | null>(null);
    const [errorMsg, setErrorMsg] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [gradeFilter, setGradeFilter] = useState<'ALL' | 'PASS' | 'NEEDS_IMPROVEMENT' | 'FAIL'>('ALL');

    const getAuthHeaders = (withJson = false): Record<string, string> => {
        const headers: Record<string, string> = {};
        if (withJson) headers['Content-Type'] = 'application/json';
        if (typeof window !== 'undefined') {
            const token = localStorage.getItem('jwt_token') || localStorage.getItem('agent_token');
            if (token) headers['Authorization'] = `Bearer ${token}`;
        }
        return headers;
    };

    const fetchQaData = async () => {
        setLoading(true);
        setErrorMsg(null);
        try {
            const headers = getAuthHeaders();
            const [resScores, resOverview] = await Promise.all([
                fetch(`${API_BASE}/api/staff/qa`, { headers }),
                fetch(`${API_BASE}/api/staff/qa/overview`, { headers }),
            ]);
            if (resScores.ok) {
                const data = await resScores.json();
                setRecords(Array.isArray(data) ? data : []);
            } else {
                const err = await resScores.json().catch(() => null);
                setErrorMsg(err?.error || err?.message || `Không thể tải dữ liệu QA (HTTP ${resScores.status})`);
            }
            if (resOverview.ok) setOverview(await resOverview.json());
        } catch {
            setErrorMsg('Không thể kết nối máy chủ Backend để tải dữ liệu QA L11.');
        } finally {
            setLoading(false);
        }
    };

    const handleTriggerQa = async () => {
        setEvaluating(true);
        setNotice(null);
        setErrorMsg(null);
        try {
            const res = await fetch(`${API_BASE}/api/staff/qa/trigger`, {
                method: 'POST',
                headers: getAuthHeaders(true),
                body: JSON.stringify({ actor: 'STAFF_PORTAL' }),
            });
            const data = await res.json().catch(() => null);
            if (res.ok && data?.success) {
                setNotice(data.message || 'Đã kích hoạt chấm điểm QA L11 thành công.');
                if (data.overview) setOverview(data.overview);
                await fetchQaData();
                if (data.mode === 'N8N_WORKFLOW') setTimeout(() => fetchQaData(), 3500);
            } else {
                setErrorMsg(data?.error || data?.message || `Lỗi kích hoạt QA (HTTP ${res.status})`);
            }
        } catch (e: any) {
            setErrorMsg('Không thể kết nối tới Backend QA: ' + (e?.message || 'Unknown error'));
        } finally {
            setEvaluating(false);
            setTimeout(() => setNotice(null), 7000);
        }
    };

    useEffect(() => {
        fetchQaData();
    }, []);

    const filtered = useMemo(() => {
        return records.filter((r) => {
            if (gradeFilter !== 'ALL' && r.grade !== gradeFilter) return false;
            if (!searchTerm.trim()) return true;
            const q = searchTerm.toLowerCase();
            return (
                (r.ticketCode && r.ticketCode.toLowerCase().includes(q)) ||
                (r.ticketSubject && r.ticketSubject.toLowerCase().includes(q)) ||
                (r.staffName && r.staffName.toLowerCase().includes(q)) ||
                (r.summary && r.summary.toLowerCase().includes(q)) ||
                (r.violations && r.violations.toLowerCase().includes(q)) ||
                (r.coachingTip && r.coachingTip.toLowerCase().includes(q))
            );
        });
    }, [records, gradeFilter, searchTerm]);

    const getGradeBadge = (grade: string) => {
        if (grade === 'PASS') return <StatusBadge dot tone="success">Đạt (PASS)</StatusBadge>;
        if (grade === 'NEEDS_IMPROVEMENT') return <StatusBadge dot tone="warning">Cần cải thiện</StatusBadge>;
        return <StatusBadge dot tone="danger">Không đạt</StatusBadge>;
    };

    return (
        <ProtectedRoute>
            <div className="max-w-[1380px] mx-auto px-5 sm:px-8 py-6 sm:py-7 space-y-6">
                <PageHeader
                    icon={Award}
                    title="Đánh giá chất lượng QA"
                    subtitle="Chấm điểm tự động hội thoại (0–100), nhận diện vi phạm quy trình & gợi ý huấn luyện (L11)."
                    actions={
                        <>
                            <button type="button" onClick={fetchQaData} disabled={loading} className={wsBtn.secondary}>
                                <RotateCcw size={14} className={loading ? 'animate-spin text-[#2563EB]' : ''} />
                                <span>Làm mới</span>
                            </button>
                            <button type="button" onClick={handleTriggerQa} disabled={evaluating} className={wsBtn.primary}>
                                <Sparkles size={14} className={evaluating ? 'animate-spin' : ''} />
                                <span>{evaluating ? 'Đang chấm...' : 'Kích hoạt QA (L11)'}</span>
                            </button>
                        </>
                    }
                />

                <UnderlineTabs
                    tabs={[
                        { id: 'ALL', label: 'Tất cả', badge: records.length },
                        { id: 'PASS', label: 'Đạt (PASS)', badge: records.filter((r) => r.grade === 'PASS').length },
                        { id: 'NEEDS_IMPROVEMENT', label: 'Cần cải thiện', badge: records.filter((r) => r.grade === 'NEEDS_IMPROVEMENT').length },
                        { id: 'FAIL', label: 'Không đạt', badge: records.filter((r) => r.grade === 'FAIL').length },
                    ]}
                    activeTab={gradeFilter}
                    onChange={setGradeFilter}
                />

                {notice && <NoticeBanner tone="success" message={notice} onClose={() => setNotice(null)} />}
                {errorMsg && <NoticeBanner tone="error" message={errorMsg} onClose={() => setErrorMsg(null)} />}

                {overview && (
                    <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
                        <KpiMetric label="Đã chấm QA" value={overview.totalEvaluated ?? 0} />
                        <KpiMetric label="Điểm trung bình" value={`${overview.avgScore ?? 0}/100`} />
                        <KpiMetric label="Tỷ lệ Đạt (PASS)" value={`${overview.passRate ?? 0}%`} deltaTone="positive" />
                        <KpiMetric label="Vi phạm nghiêm trọng" value={overview.criticalViolationCount ?? 0} deltaTone="negative" />
                        <KpiMetric label="Chờ chấm QA" value={overview.pendingTicketsCount ?? 0} className="col-span-2 lg:col-span-1" />
                    </div>
                )}

                {/* Search bar */}
                <div className="relative max-w-md">
                    <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-[#9CA3AF]" />
                    <input
                        type="text"
                        placeholder="Tìm mã ticket, nhân viên, vi phạm, gợi ý huấn luyện..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-9 pr-3 py-2 bg-white border border-[#E5E7EB] rounded-lg text-[13px] text-[#111827] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/15"
                    />
                </div>

                {/* QA Records */}
                {loading ? (
                    <div className="py-16 text-center bg-white border border-[#E5E7EB] rounded-xl space-y-2">
                        <RotateCcw size={20} className="animate-spin text-[#2563EB] mx-auto" />
                        <p className="text-[13px] text-[#6B7280]">Đang tải dữ liệu đánh giá QA L11...</p>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="py-16 text-center bg-white border border-[#E5E7EB] rounded-xl space-y-1.5">
                        <Award size={28} className="mx-auto text-[#D1D5DB]" />
                        <p className="text-[14px] font-medium text-[#111827]">Chưa có bản ghi QA phù hợp</p>
                        <p className="text-[12.5px] text-[#6B7280]">
                            Nhấn &ldquo;Kích hoạt QA (L11)&rdquo; để chấm điểm các ticket đã giải quyết.
                        </p>
                    </div>
                ) : (
                    <div className="space-y-3.5">
                        {filtered.map((r) => {
                            const scoreDisplay = normalizeScore100(r.totalScore);
                            const rubricEntries = r.scores && typeof r.scores === 'object' ? Object.entries(r.scores) : [];
                            return (
                                <div key={r.id} className="bg-white border border-[#E5E7EB] rounded-xl p-5 space-y-4">
                                    <div className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b border-[#F3F4F6]">
                                        <div className="flex items-start gap-3.5">
                                            <div className="w-14 h-14 rounded-lg bg-[#FCFCFD] border border-[#E5E7EB] flex flex-col items-center justify-center shrink-0">
                                                <span className="text-[18px] font-semibold text-[#111827] leading-none tabular-nums">
                                                    {scoreDisplay}
                                                </span>
                                                <span className="text-[10.5px] text-[#6B7280] mt-0.5">/100</span>
                                            </div>
                                            <div>
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className="font-mono text-[13.5px] font-semibold text-[#111827]">
                                                        #{r.ticketCode}
                                                    </span>
                                                    {getGradeBadge(r.grade)}
                                                    {r.criticalViolation && (
                                                        <StatusBadge tone="danger">
                                                            <ShieldAlert size={11} /> Vi phạm nghiêm trọng
                                                        </StatusBadge>
                                                    )}
                                                </div>
                                                <p className="text-[13px] text-[#4B5563] mt-1">
                                                    {r.summary || 'Đánh giá tự động từ LLM QA L11'}
                                                </p>
                                                <div className="flex flex-wrap items-center gap-3 text-[12px] text-[#6B7280] mt-1">
                                                    <span className="inline-flex items-center gap-1">
                                                        <UserCheck size={12} /> {r.staffName || 'AI / Hệ thống'}
                                                    </span>
                                                    {r.createdAt && (
                                                        <span className="inline-flex items-center gap-1 tabular-nums">
                                                            <Clock size={12} /> {new Date(r.createdAt).toLocaleString('vi-VN')}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                        {r.ticketId && (
                                            <Link href={`/staff/tickets/${r.ticketId}`} className={wsBtn.secondary}>
                                                <span>Mở ticket</span>
                                                <ExternalLink size={12} />
                                            </Link>
                                        )}
                                    </div>

                                    {rubricEntries.length > 0 && (
                                        <div className="flex flex-wrap gap-2">
                                            {rubricEntries.map(([k, v]) => (
                                                <span
                                                    key={k}
                                                    className="px-2.5 py-1 rounded-md bg-[#F9FAFB] border border-[#E5E7EB] text-[12px] text-[#4B5563]"
                                                >
                                                    {RUBRIC_LABELS[k] || k}:{' '}
                                                    <strong className="text-[#111827] tabular-nums">{normalizeScore100(v)}</strong>
                                                </span>
                                            ))}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 text-[12.5px]">
                                        <div className="p-3.5 rounded-lg bg-[#FCFCFD] border border-[#F0F1F3] space-y-1">
                                            <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                                                <AlertTriangle size={13} className={r.criticalViolation ? 'text-[#DC2626]' : 'text-[#D97706]'} />
                                                <span>Kiểm tra vi phạm</span>
                                            </div>
                                            <p className={r.criticalViolation ? 'text-[#B91C1C]' : 'text-[#4B5563]'}>
                                                {r.violations || 'Không phát hiện vi phạm quy trình.'}
                                            </p>
                                        </div>
                                        <div className="p-3.5 rounded-lg bg-[#FCFCFD] border border-[#F0F1F3] space-y-1">
                                            <div className="font-semibold text-[#111827] flex items-center gap-1.5">
                                                <GraduationCap size={13} className="text-[#2563EB]" />
                                                <span>Gợi ý huấn luyện</span>
                                            </div>
                                            <p className="text-[#4B5563]">
                                                {r.coachingTip || 'Duy trì văn phong chuẩn mực và tích cực lắng nghe nhu cầu khách hàng.'}
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>
        </ProtectedRoute>
    );
}
