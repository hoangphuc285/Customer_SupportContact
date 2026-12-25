'use client';

import React, { useState, useEffect, useMemo } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
    Search,
    ChevronsLeft,
    ChevronsRight,
    ChevronsUpDown,
    LogOut,
    ExternalLink,
    Menu,
    X,
    CornerDownLeft,
    type LucideIcon,
} from 'lucide-react';
import { cn } from './ui';

export interface WorkspaceNavItem {
    label: string;
    href: string;
    icon: LucideIcon;
    badge?: string;
    badgeTone?: 'neutral' | 'blue' | 'success' | 'warning';
    exact?: boolean;
}

export interface WorkspaceNavGroup {
    label: string;
    items: WorkspaceNavItem[];
}

export interface WorkspaceSwitchLink {
    label: string;
    href: string;
    meta?: string;
    icon: LucideIcon;
}

/**
 * Shared minimalist light SaaS shell modeled after Reference Image 1:
 * - Off-white/white hairline-bordered collapsible sidebar (244px <-> 68px)
 * - Workspace header + Search ⌘K command palette modal
 * - Grouped navigation with muted sentence-case labels & subtle gray active state
 * - Mobile slide-over drawer for viewports < lg
 * - Pure white main content canvas with hairline borders
 */
export function WorkspaceShell({
    brandName = 'LotusCare',
    brandSubtitle,
    brandTag,
    groups,
    utilityLinks = [],
    userName,
    userRole,
    onLogout,
    sidebarStatusSlot,
    mobileHeaderSlot,
    storageKey = 'lotuscare_sidebar_collapsed',
    children,
}: {
    brandName?: string;
    brandSubtitle: string;
    brandTag?: string;
    groups: WorkspaceNavGroup[];
    utilityLinks?: WorkspaceSwitchLink[];
    userName: string;
    userRole: string;
    onLogout: () => void;
    sidebarStatusSlot?: (isMini: boolean) => React.ReactNode;
    mobileHeaderSlot?: React.ReactNode;
    storageKey?: string;
    children: React.ReactNode;
}) {
    const pathname = usePathname();
    const router = useRouter();
    const [collapsed, setCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [paletteOpen, setPaletteOpen] = useState(false);
    const [paletteQuery, setPaletteQuery] = useState('');
    const [paletteIdx, setPaletteIdx] = useState(0);

    useEffect(() => {
        try {
            const saved = localStorage.getItem(storageKey);
            if (saved === '1') setCollapsed(true);
        } catch {}
    }, [storageKey]);

    const toggleCollapse = () => {
        setCollapsed((prev) => {
            const next = !prev;
            try {
                localStorage.setItem(storageKey, next ? '1' : '0');
            } catch {}
            return next;
        });
    };

    // Global ⌘K / Ctrl+K command palette shortcut
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
                e.preventDefault();
                setPaletteOpen((v) => !v);
                setPaletteQuery('');
                setPaletteIdx(0);
            } else if (e.key === 'Escape') {
                setPaletteOpen(false);
                setMobileOpen(false);
            }
        };
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, []);

    // Close mobile menu on navigation
    useEffect(() => {
        setMobileOpen(false);
    }, [pathname]);

    const allNavItems = useMemo(() => {
        const list: Array<{ label: string; group: string; href: string; icon: WorkspaceNavItem['icon']; badge?: string }> = [];
        groups.forEach((g) => {
            g.items.forEach((item) => {
                list.push({ label: item.label, group: g.label, href: item.href, icon: item.icon, badge: item.badge });
            });
        });
        utilityLinks.forEach((u) => {
            list.push({ label: u.label, group: 'Chuyển cổng', href: u.href, icon: u.icon });
        });
        return list;
    }, [groups, utilityLinks]);

    const filteredPalette = useMemo(() => {
        const q = paletteQuery.trim().toLowerCase();
        if (!q) return allNavItems;
        return allNavItems.filter(
            (i) => i.label.toLowerCase().includes(q) || i.group.toLowerCase().includes(q) || i.href.toLowerCase().includes(q)
        );
    }, [allNavItems, paletteQuery]);

    const handlePaletteKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'ArrowDown') {
            e.preventDefault();
            setPaletteIdx((prev) => Math.min(filteredPalette.length - 1, prev + 1));
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setPaletteIdx((prev) => Math.max(0, prev - 1));
        } else if (e.key === 'Enter' && filteredPalette[paletteIdx]) {
            e.preventDefault();
            const target = filteredPalette[paletteIdx];
            setPaletteOpen(false);
            router.push(target.href);
        }
    };

    const isActiveItem = (item: WorkspaceNavItem) => {
        if (item.exact) return pathname === item.href;
        if (item.href === '/admin' || item.href === '/staff/dashboard') {
            return pathname === item.href;
        }
        return pathname === item.href || pathname.startsWith(`${item.href}/`);
    };

    const badgeToneClass = (tone?: WorkspaceNavItem['badgeTone']) => {
        if (tone === 'blue') return 'bg-[#EFF6FF] text-[#1D4ED8]';
        if (tone === 'success') return 'bg-[#ECFDF5] text-[#047857]';
        if (tone === 'warning') return 'bg-[#FFFBEB] text-[#B45309]';
        return 'bg-[#F3F4F6] text-[#4B5563]';
    };

    const initials = userName ? userName.trim().slice(0, 2).toUpperCase() : 'LC';

    const renderSidebarInner = (isMobile = false) => {
        const isMini = !isMobile && collapsed;
        return (
            <div className="flex flex-col h-full bg-[#FCFCFD] text-[#111827]">
                {/* Brand switcher header */}
                <div className={cn('px-3.5 pt-3.5 pb-2.5 flex items-center justify-between gap-2', isMini && 'justify-center px-2')}>
                    <Link
                        href={groups[0]?.items[0]?.href || '/'}
                        className={cn(
                            'flex items-center gap-2.5 min-w-0 rounded-lg p-1 -m-1 hover:bg-[#F3F4F6] transition-colors flex-1',
                            isMini && 'justify-center flex-none'
                        )}
                        title={brandName}
                    >
                        <div className="w-7 h-7 rounded-lg bg-[#111827] text-white flex items-center justify-center shrink-0">
                            <svg viewBox="0 0 24 24" fill="none" className="w-4 h-4" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round">
                                <path d="M12 3C12 7.5 7.5 12 3 12C7.5 12 12 16.5 12 21C12 16.5 16.5 12 21 12C16.5 12 12 7.5 12 3Z" fill="currentColor" fillOpacity="0.2" />
                                <circle cx="12" cy="12" r="2.2" fill="currentColor" />
                            </svg>
                        </div>
                        {!isMini && (
                            <div className="flex items-center justify-between flex-1 min-w-0">
                                <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                        <span className="text-[14px] font-semibold tracking-[-0.015em] text-[#111827] truncate">
                                            {brandName}
                                        </span>
                                        {brandTag && (
                                            <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[10px] font-semibold text-[#4B5563] leading-none">
                                                {brandTag}
                                            </span>
                                        )}
                                    </div>
                                    <span className="block text-[11px] text-[#6B7280] truncate leading-tight">
                                        {brandSubtitle}
                                    </span>
                                </div>
                                <ChevronsUpDown size={14} className="text-[#9CA3AF] shrink-0 ml-1" />
                            </div>
                        )}
                    </Link>
                    {isMobile && (
                        <button
                            type="button"
                            onClick={() => setMobileOpen(false)}
                            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] cursor-pointer"
                            aria-label="Đóng menu"
                        >
                            <X size={18} />
                        </button>
                    )}
                </div>

                {/* Search ⌘K bar */}
                <div className={cn('px-3 pb-3', isMini && 'px-2 flex justify-center')}>
                    <button
                        type="button"
                        onClick={() => {
                            setPaletteOpen(true);
                            setPaletteQuery('');
                            setPaletteIdx(0);
                        }}
                        className={cn(
                            'flex items-center justify-between bg-white border border-[#E5E7EB] hover:border-[#D1D5DB] rounded-lg text-[13px] text-[#6B7280] transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30',
                            isMini ? 'w-9 h-9 justify-center p-0' : 'w-full px-2.5 py-1.5'
                        )}
                        title="Tìm kiếm nhanh (Ctrl+K)"
                    >
                        <span className="inline-flex items-center gap-2 min-w-0">
                            <Search size={14} className="text-[#9CA3AF] shrink-0" />
                            {!isMini && <span className="truncate">Tìm nhanh</span>}
                        </span>
                        {!isMini && (
                            <kbd className="text-[10.5px] font-medium text-[#6B7280] bg-[#F3F4F6] border border-[#E5E7EB] px-1.5 py-0.5 rounded leading-none">
                                ⌘K
                            </kbd>
                        )}
                    </button>
                </div>

                {/* Optional Status Slot (e.g. Staff On-Duty Switch) */}
                {sidebarStatusSlot && (
                    <div className={cn('px-3 pb-3', isMini && 'px-2 flex justify-center')}>
                        {sidebarStatusSlot(isMini)}
                    </div>
                )}

                {/* Grouped Navigation */}
                <nav aria-label="Điều hướng chính" className="flex-1 overflow-y-auto px-2.5 pb-4 space-y-5">
                    {groups.map((grp, gIdx) => (
                        <div key={gIdx} className="space-y-0.5">
                            {!isMini && (
                                <div className="px-2.5 pb-1 text-[11.5px] font-medium text-[#6B7280]">
                                    {grp.label}
                                </div>
                            )}
                            {grp.items.map((item) => {
                                const Icon = item.icon;
                                const active = isActiveItem(item);
                                return (
                                    <Link
                                        key={item.href}
                                        href={item.href}
                                        title={isMini ? item.label : undefined}
                                        className={cn(
                                            'flex items-center rounded-lg text-[13px] transition-colors duration-150 group focus:outline-none focus-visible:ring-2 focus-visible:ring-[#2563EB]/30',
                                            isMini ? 'justify-center w-9 h-9 mx-auto' : 'justify-between px-2.5 py-1.5 gap-2',
                                            active
                                                ? 'bg-[#EFEFF1] text-[#111827] font-medium'
                                                : 'text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6]/80 font-normal'
                                        )}
                                    >
                                        <span className="flex items-center gap-2.5 min-w-0">
                                            <Icon
                                                size={16}
                                                className={cn(
                                                    'shrink-0 transition-colors',
                                                    active ? 'text-[#111827]' : 'text-[#6B7280] group-hover:text-[#111827]'
                                                )}
                                            />
                                            {!isMini && <span className="truncate">{item.label}</span>}
                                        </span>
                                        {!isMini && item.badge && (
                                            <span
                                                className={cn(
                                                    'px-1.5 py-0.5 rounded text-[10.5px] font-medium leading-none shrink-0',
                                                    badgeToneClass(item.badgeTone)
                                                )}
                                            >
                                                {item.badge}
                                            </span>
                                        )}
                                    </Link>
                                );
                            })}
                        </div>
                    ))}
                </nav>

                {/* Bottom collapse + utility links + profile */}
                <div className="border-t border-[#E5E7EB] p-2.5 space-y-1.5 shrink-0">
                    {!isMobile && (
                        <button
                            type="button"
                            onClick={toggleCollapse}
                            className={cn(
                                'flex items-center gap-2 rounded-lg text-[12.5px] text-[#6B7280] hover:text-[#111827] hover:bg-[#F3F4F6] transition-colors cursor-pointer',
                                isMini ? 'justify-center w-9 h-8 mx-auto' : 'w-full px-2.5 py-1.5'
                            )}
                            title={isMini ? 'Mở rộng menu' : 'Thu gọn menu'}
                            aria-label={isMini ? 'Mở rộng menu' : 'Thu gọn menu'}
                        >
                            {isMini ? <ChevronsRight size={15} /> : <ChevronsLeft size={15} />}
                            {!isMini && <span>Thu gọn</span>}
                        </button>
                    )}

                    {utilityLinks.map((u) => {
                        const UIcon = u.icon;
                        return (
                            <Link
                                key={u.href}
                                href={u.href}
                                title={isMini ? u.label : undefined}
                                className={cn(
                                    'flex items-center rounded-lg text-[13px] text-[#4B5563] hover:text-[#111827] hover:bg-[#F3F4F6] transition-colors',
                                    isMini ? 'justify-center w-9 h-9 mx-auto' : 'justify-between px-2.5 py-1.5 gap-2'
                                )}
                            >
                                <span className="flex items-center gap-2.5 min-w-0">
                                    <UIcon size={15} className="text-[#6B7280] shrink-0" />
                                    {!isMini && <span className="truncate">{u.label}</span>}
                                </span>
                                {!isMini && (
                                    <ExternalLink size={12} className="text-[#9CA3AF] shrink-0" />
                                )}
                            </Link>
                        );
                    })}

                    <div
                        className={cn(
                            'flex items-center pt-1.5 mt-1 border-t border-[#F0F1F3]',
                            isMini ? 'flex-col gap-1.5' : 'justify-between px-1.5 gap-2'
                        )}
                    >
                        <div className="flex items-center gap-2.5 min-w-0" title={`${userName} — ${userRole}`}>
                            <div className="w-7 h-7 rounded-full bg-[#111827] text-white text-[10.5px] font-semibold flex items-center justify-center shrink-0">
                                {initials}
                            </div>
                            {!isMini && (
                                <div className="min-w-0">
                                    <div className="text-[12.5px] font-semibold text-[#111827] truncate leading-tight">
                                        {userName}
                                    </div>
                                    <div className="text-[11px] text-[#6B7280] truncate leading-tight">
                                        {userRole}
                                    </div>
                                </div>
                            )}
                        </div>
                        <button
                            type="button"
                            onClick={onLogout}
                            className="p-1.5 rounded-lg text-[#6B7280] hover:text-[#DC2626] hover:bg-[#FEF2F2] transition-colors cursor-pointer shrink-0"
                            title="Đăng xuất"
                            aria-label="Đăng xuất"
                        >
                            <LogOut size={14} />
                        </button>
                    </div>
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-white text-[#111827] flex font-sans antialiased selection:bg-[#DBEAFE] selection:text-[#1E3A8A]">
            {/* Desktop collapsible sidebar */}
            <aside
                className={cn(
                    'hidden lg:block sticky top-0 h-screen border-r border-[#E5E7EB] shrink-0 z-30 transition-[width] duration-200 ease-out',
                    collapsed ? 'w-[68px]' : 'w-[244px]'
                )}
            >
                {renderSidebarInner(false)}
            </aside>

            {/* Mobile drawer sidebar */}
            {mobileOpen && (
                <div className="fixed inset-0 z-50 lg:hidden flex">
                    <div
                        className="fixed inset-0 bg-[#111827]/30 backdrop-blur-[1px]"
                        onClick={() => setMobileOpen(false)}
                    />
                    <aside className="relative w-[264px] max-w-[82vw] h-full border-r border-[#E5E7EB] z-10 shadow-xl">
                        {renderSidebarInner(true)}
                    </aside>
                </div>
            )}

            {/* Main content area */}
            <div className="flex-1 flex flex-col min-w-0 bg-white">
                {/* Mobile top bar */}
                <header className="lg:hidden sticky top-0 z-20 h-14 px-4 bg-white/95 backdrop-blur-xs border-b border-[#E5E7EB] flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                        <button
                            type="button"
                            onClick={() => setMobileOpen(true)}
                            className="p-1.5 -ml-1.5 rounded-lg text-[#374151] hover:bg-[#F3F4F6] cursor-pointer"
                            aria-label="Mở menu điều hướng"
                        >
                            <Menu size={19} />
                        </button>
                        <span className="text-[14px] font-semibold text-[#111827]">{brandName}</span>
                        {brandTag && (
                            <span className="px-1.5 py-0.5 rounded bg-[#F3F4F6] text-[10px] font-semibold text-[#4B5563]">
                                {brandTag}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2">
                        {mobileHeaderSlot}
                        <button
                            type="button"
                            onClick={() => {
                                setPaletteOpen(true);
                                setPaletteQuery('');
                                setPaletteIdx(0);
                            }}
                            className="p-1.5 rounded-lg text-[#6B7280] hover:bg-[#F3F4F6] cursor-pointer"
                            aria-label="Tìm nhanh"
                        >
                            <Search size={17} />
                        </button>
                    </div>
                </header>

                <main className="flex-1 min-w-0">{children}</main>
            </div>

            {/* ⌘K Command Palette Modal */}
            {paletteOpen && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Tìm kiếm và điều hướng nhanh"
                    className="fixed inset-0 z-50 bg-[#111827]/35 backdrop-blur-[2px] flex items-start justify-center pt-[12vh] px-4"
                    onClick={() => setPaletteOpen(false)}
                >
                    <div
                        className="w-full max-w-lg bg-white rounded-xl border border-[#E5E7EB] shadow-xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center gap-2.5 px-4 py-3 border-b border-[#E5E7EB]">
                            <Search size={16} className="text-[#9CA3AF] shrink-0" />
                            <input
                                autoFocus
                                type="text"
                                value={paletteQuery}
                                onChange={(e) => {
                                    setPaletteQuery(e.target.value);
                                    setPaletteIdx(0);
                                }}
                                onKeyDown={handlePaletteKeyDown}
                                placeholder="Đi tới trang, nghiệp vụ hoặc báo cáo..."
                                className="flex-1 text-[14px] text-[#111827] placeholder:text-[#9CA3AF] bg-transparent focus:outline-none"
                            />
                            <kbd className="text-[11px] text-[#6B7280] bg-[#F3F4F6] border border-[#E5E7EB] px-1.5 py-0.5 rounded">
                                ESC
                            </kbd>
                        </div>
                        <div className="max-h-80 overflow-y-auto py-1.5">
                            {filteredPalette.length === 0 ? (
                                <div className="py-10 text-center text-[13px] text-[#6B7280]">
                                    Không tìm thấy trang phù hợp với &ldquo;{paletteQuery}&rdquo;
                                </div>
                            ) : (
                                filteredPalette.map((item, idx) => {
                                    const Icon = item.icon;
                                    const isSelected = idx === paletteIdx;
                                    return (
                                        <button
                                            key={`${item.href}-${idx}`}
                                            type="button"
                                            onMouseEnter={() => setPaletteIdx(idx)}
                                            onClick={() => {
                                                setPaletteOpen(false);
                                                router.push(item.href);
                                            }}
                                            className={cn(
                                                'w-full px-4 py-2.5 flex items-center justify-between text-left text-[13px] transition-colors cursor-pointer',
                                                isSelected ? 'bg-[#F3F4F6] text-[#111827]' : 'text-[#374151]'
                                            )}
                                        >
                                            <span className="flex items-center gap-2.5 min-w-0">
                                                <Icon size={15} className="text-[#6B7280] shrink-0" />
                                                <span className="font-medium truncate">{item.label}</span>
                                                <span className="text-[11.5px] text-[#9CA3AF] truncate">{item.group}</span>
                                            </span>
                                            {isSelected && <CornerDownLeft size={13} className="text-[#6B7280] shrink-0" />}
                                        </button>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
