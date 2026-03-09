'use client';

import React from 'react';

interface PageHeaderProps {
    title: string;
    subtitle: string;
    icon: React.ElementType;
    iconColor?: string;
    iconBg?: string;
    actions?: React.ReactNode;
    badge?: string | null;
}

export function PageHeader({
    title,
    subtitle,
    icon: Icon,
    iconColor = 'text-brand-gold',
    iconBg = 'bg-brand-gold/10',
    actions,
    badge,
}: PageHeaderProps) {
    return (
        <header className="glass-header px-4 md:px-8 py-3 md:py-4 sticky top-0 z-40">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3 md:gap-4 min-w-0">
                    <div className={`w-9 h-9 md:w-10 md:h-10 rounded-xl ${iconBg} flex items-center justify-center flex-shrink-0`}>
                        <Icon className={`w-4 h-4 md:w-5 md:h-5 ${iconColor}`} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-2 md:gap-3 mb-0.5">
                            <h1 className="font-bold text-base md:text-lg truncate">{title}</h1>
                            {badge && (
                                <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-brand-gold/10 text-brand-gold border border-brand-gold/20">
                                    {badge}
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-foreground/50">{subtitle}</p>
                    </div>
                </div>
                {actions && <div className="flex items-center gap-3">{actions}</div>}
            </div>
        </header>
    );
}
