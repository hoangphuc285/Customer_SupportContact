'use client';

import {
    CheckCircle2,
    Clock,
    AlertCircle,
    Truck,
    XCircle,
    ShieldCheck,
    ShieldAlert,
    RotateCcw,
} from 'lucide-react';

type Tone = 'emerald' | 'blue' | 'sky' | 'amber' | 'rose' | 'slate';

const TONE_CLASSES: Record<Tone, string> = {
    emerald: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    blue: 'bg-blue-50 text-blue-700 border-blue-200',
    sky: 'bg-sky-50 text-sky-700 border-sky-200',
    amber: 'bg-amber-50 text-amber-800 border-amber-200',
    rose: 'bg-rose-50 text-rose-700 border-rose-200',
    slate: 'bg-slate-100 text-slate-700 border-slate-200',
};

function resolveTone(status: string): { tone: Tone; icon: typeof CheckCircle2 } {
    const s = (status || '').toUpperCase();
    if (['DELIVERED', 'COMPLETED', 'PAID', 'RESOLVED', 'ACTIVE', 'APPROVED'].includes(s)) {
        return { tone: 'emerald', icon: s === 'ACTIVE' ? ShieldCheck : CheckCircle2 };
    }
    if (['SHIPPING', 'PACKING', 'IN_PROGRESS', 'INSPECTING', 'REPAIRING', 'RECEIVED'].includes(s)) {
        return { tone: 'sky', icon: s === 'SHIPPING' ? Truck : RotateCcw };
    }
    if (['NEW', 'OPEN', 'CONFIRMED', 'CREATED', 'MINOR'].includes(s)) {
        return { tone: 'blue', icon: Clock };
    }
    if (['PENDING', 'PENDING_INFO', 'PENDING_APPROVAL', 'PENDING_CUSTOMER', 'WAITING_DEPARTMENT', 'MAJOR'].includes(s)) {
        return { tone: 'amber', icon: Clock };
    }
    if (['ESCALATED', 'CRITICAL', 'REJECTED', 'CANCELLED', 'EXPIRED', 'VOID'].includes(s)) {
        return { tone: 'rose', icon: s === 'EXPIRED' || s === 'VOID' ? ShieldAlert : s === 'REJECTED' || s === 'CANCELLED' ? XCircle : AlertCircle };
    }
    return { tone: 'slate', icon: Clock };
}

export default function StatusBadge({
    status,
    label,
    className = '',
}: {
    status: string;
    label: string;
    className?: string;
}) {
    const { tone, icon: Icon } = resolveTone(status);
    return (
        <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold border whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
        >
            <Icon size={12} className="shrink-0" aria-hidden="true" />
            <span>{label}</span>
        </span>
    );
}
