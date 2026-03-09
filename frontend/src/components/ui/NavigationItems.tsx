"use client";

import React, { useState, useEffect, useCallback, useRef, memo } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';

export function useTooltipHover(delay = 80) {
    const [show, setShow] = useState(false);
    const ref = useRef<HTMLElement>(null);
    const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

    const onEnter = useCallback(() => {
        if (timerRef.current) clearTimeout(timerRef.current);
        timerRef.current = setTimeout(() => setShow(true), delay);
    }, [delay]);

    const onLeave = useCallback(() => {
        if (timerRef.current) clearTimeout(timerRef.current);
        setShow(false);
    }, []);

    useEffect(() => { return () => { if (timerRef.current) clearTimeout(timerRef.current); }; }, []);

    return { show, ref, onEnter, onLeave };
}

export function PortalTooltip({ text, visible, anchorRef, brandColor }: { text: React.ReactNode; visible: boolean; anchorRef: React.RefObject<HTMLElement | null>; brandColor?: string; children?: never }) {
    const [pos, setPos] = useState({ top: 0, left: 0 });
    const [mounted, setMounted] = useState(false);
    const color = brandColor || '#2563EB';

    useEffect(() => { setMounted(true); }, []);

    useEffect(() => {
        if (visible && anchorRef.current) {
            const rect = anchorRef.current.getBoundingClientRect();
            setPos({ top: rect.top + rect.height / 2, left: rect.right + 16 });
        }
    }, [visible, anchorRef]);

    if (!mounted) return null;

    return createPortal(
        <div style={{ position: 'fixed', top: pos.top, left: pos.left, transform: visible ? 'translateY(-50%) translateX(0) scale(1)' : 'translateY(-50%) translateX(-8px) scale(0.92)', opacity: visible ? 1 : 0, transition: 'opacity 200ms cubic-bezier(0.16, 1, 0.3, 1), transform 200ms cubic-bezier(0.16, 1, 0.3, 1)', pointerEvents: 'none', zIndex: 9999 }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <div style={{ position: 'absolute', left: -6, width: 12, height: 12, transform: 'rotate(45deg)', borderRadius: 2, backgroundColor: color, boxShadow: '-2px 2px 4px rgba(0,0,0,0.08)' }} />
                <div style={{ position: 'relative', padding: '8px 14px', borderRadius: 10, whiteSpace: 'nowrap', backgroundColor: color, backdropFilter: 'blur(16px)', boxShadow: `0 4px 24px ${color}40, 0 1px 4px rgba(0,0,0,0.1), inset 0 1px 0 rgba(255,255,255,0.15)` }}>
                    {typeof text === 'string' ? (
                        <span style={{ fontSize: 13, fontWeight: 600, color: '#fff', letterSpacing: '0.025em' }}>{text}</span>
                    ) : text}
                </div>
            </div>
        </div>,
        document.body
    );
}

export const NavLink = memo(function NavLink({ icon: Icon, active, tooltip, href, brandColor }: { icon: React.ElementType; active?: boolean; tooltip: string; href: string; brandColor?: string }) {
    const { show, ref, onEnter, onLeave } = useTooltipHover();
    const color = brandColor || '#2563EB';

    return (
        <Link
            ref={ref as React.Ref<HTMLAnchorElement>}
            href={href}
            prefetch={true}
            onMouseEnter={onEnter}
            onMouseLeave={onLeave}
            className={`relative p-3 rounded-xl transition-all duration-150 ease-out ${active ? 'text-white shadow-lg scale-100' : 'text-foreground/50 hover:text-foreground hover:bg-foreground/5 active:scale-90 active:bg-foreground/10'}`}
            style={active ? { backgroundColor: color, boxShadow: `0 4px 14px ${color}40` } : undefined}
        >
            <Icon className="w-5 h-5 transition-transform duration-150" />
            <PortalTooltip text={tooltip} visible={show} anchorRef={ref} brandColor={color} />
        </Link>
    );
});

export function NavButton({ icon: Icon, active, tooltip, onClick, brandColor }: { icon: React.ElementType; active?: boolean; tooltip: string; onClick?: () => void; brandColor?: string }) {
    const { show, ref, onEnter, onLeave } = useTooltipHover();
    const color = brandColor || '#2563EB';

    return (
        <button
            ref={ref as React.Ref<HTMLButtonElement>}
            onClick={onClick}
            onMouseEnter={onEnter}
            onMouseLeave={onLeave}
            className={`relative p-3 rounded-xl transition-all duration-200 ${active ? 'text-white shadow-lg' : 'text-foreground/50 hover:text-foreground hover:bg-foreground/5'}`}
            style={active ? { backgroundColor: color, boxShadow: `0 4px 14px ${color}40` } : undefined}
        >
            <Icon className="w-5 h-5" />
            <PortalTooltip text={tooltip} visible={show} anchorRef={ref} brandColor={color} />
        </button>
    );
}

export const MobileNavLink = memo(function MobileNavLink({ icon: Icon, active, label, href, onClick, brandColor }: { icon: React.ElementType; active?: boolean; label: string; href: string; onClick?: () => void; brandColor?: string }) {
    const color = brandColor || '#2563EB';
    return (
        <Link
            href={href}
            prefetch={true}
            onClick={onClick}
            className={`flex flex-col items-center gap-0.5 px-2 py-1.5 rounded-lg transition-all duration-150 min-w-[3.5rem] active:scale-90`}
            style={active ? { color } : { color: 'rgba(var(--foreground), 0.4)' }}
        >
            <Icon className="w-5 h-5 transition-transform duration-150" />
            <span className="text-[10px] font-medium leading-tight">{label}</span>
        </Link>
    );
});

export const MobileMenuLink = memo(function MobileMenuLink({ icon: Icon, label, active, href, onClick, brandColor }: { icon: React.ElementType; label: string; active?: boolean; href: string; onClick: () => void; brandColor?: string }) {
    const color = brandColor || '#2563EB';
    return (
        <Link
            href={href}
            prefetch={true}
            onClick={onClick}
            className={`w-full flex items-center gap-3 px-4 py-3 text-sm transition-all duration-150 active:scale-[0.97] ${active ? 'font-semibold' : 'text-foreground/70 hover:bg-foreground/5'}`}
            style={active ? { backgroundColor: `${color}15`, color } : undefined}
        >
            <Icon className="w-5 h-5" />
            {label}
        </Link>
    );
});

export function UserAvatar({ userName, isAdmin, isManager }: { userName: string; isAdmin: boolean; isManager: boolean }) {
    const { show, ref, onEnter, onLeave } = useTooltipHover();
    const roleName = isAdmin ? 'Administrador' : isManager ? 'Supervisor' : 'Analista';

    return (
        <div ref={ref as React.Ref<HTMLDivElement>} className="relative mb-2" onMouseEnter={onEnter} onMouseLeave={onLeave}>
            <div className={`w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold ${isAdmin ? 'bg-violet-500/15 text-violet-400' : isManager ? 'bg-blue-500/15 text-blue-400' : 'bg-emerald-500/15 text-emerald-400'}`}>
                {userName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
            </div>
            <PortalTooltip
                text={<><span style={{ display: 'block', fontSize: 13, fontWeight: 700, color: '#fff', letterSpacing: '0.025em' }}>{userName}</span><span style={{ display: 'block', fontSize: 11, color: 'rgba(255,255,255,0.7)', fontWeight: 500 }}>{roleName}</span></>}
                visible={show}
                anchorRef={ref}
            />
        </div>
    );
}

import { Bell } from 'lucide-react';
export function NotificationLink({ activePage, alertCount, brandColor }: { activePage: string; alertCount: number; brandColor?: string }) {
    const { show, ref, onEnter, onLeave } = useTooltipHover();
    const color = brandColor || '#2563EB';
    const isActive = activePage === 'notifications';

    return (
        <Link
            ref={ref as React.Ref<HTMLAnchorElement>}
            href="/notifications"
            prefetch={true}
            onMouseEnter={onEnter}
            onMouseLeave={onLeave}
            className={`relative p-3 rounded-xl transition-all duration-200 ${isActive ? 'text-white shadow-lg' : alertCount > 0 ? 'text-red-400 hover:bg-red-500/10' : 'text-foreground/50 hover:text-foreground hover:bg-foreground/5'}`}
            style={isActive ? { backgroundColor: color, boxShadow: `0 4px 14px ${color}40` } : undefined}
        >
            <Bell className="w-5 h-5" />
            {alertCount > 0 && !isActive && (
                <span className="absolute -top-1 -right-1 w-5 h-5 rounded-full bg-red-500 text-white text-[10px] font-bold flex items-center justify-center animate-pulse">
                    {alertCount > 9 ? '9+' : alertCount}
                </span>
            )}
            <PortalTooltip text="Notificações" visible={show} anchorRef={ref} brandColor={color} />
        </Link>
    );
}
