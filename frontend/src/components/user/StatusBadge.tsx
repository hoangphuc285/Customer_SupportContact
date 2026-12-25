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

type Tone = 'emerald' | 'violet' | 'sky' | 'amber' | 'rose' | 'slate';

const TONE_CLASSES: Record<Tone, string> = {
    emerald: 'bg-[#ECFDF5] text-[#047857] border-[#D1FAE5]',
    violet: 'bg-[#EEF4FE] text-[#2563EB] border-[#D2E1FC]',
    sky: 'bg-[#F0F9FF] text-[#0369A1] border-[#BAE6FD]',
    amber: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    rose: 'bg-[#FEF2F2] text-[#B91C1C] border-[#FECACA]',
    slate: 'bg-[#F5F6F8] text-[#4B4F5A] border-[#E5E7EB]',
};

function resolveTone(status: string): { tone: Tone; icon: typeof CheckCircle2 } {
    const s = (status || '').toUpperCase();
    if (['DELIVERED', 'COMPLETED', 'PAID', 'RESOLVED', 'ACTIVE', 'APPROVED', 'ITEM_RECEIVED'].includes(s)) {
        return { tone: 'emerald', icon: s === 'ACTIVE' ? ShieldCheck : CheckCircle2 };
    }
    if (['SHIPPING', 'PACKING', 'IN_PROGRESS', 'INSPECTING', 'REPAIRING', 'RECEIVED', 'ITEM_SHIPPED'].includes(s)) {
        return { tone: 'sky', icon: s === 'SHIPPING' || s === 'ITEM_SHIPPED' ? Truck : RotateCcw };
    }
    if (['NEW', 'OPEN', 'CONFIRMED', 'CREATED', 'MINOR', 'RETURN_APPROVED'].includes(s)) {
        return { tone: 'violet', icon: Clock };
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
            className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md text-[11.5px] font-medium border whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
        >
            <Icon size={12} className="shrink-0" aria-hidden="true" />
            <span>{label}</span>
        </span>
    );
}
