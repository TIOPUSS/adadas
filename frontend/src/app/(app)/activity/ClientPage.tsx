'use client';
import React, { useState } from 'react';
import { Activity, ArrowUpRight, ArrowDownLeft, Zap, User, Building2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useCachedFetch } from '@/hooks/useCachedFetch';

interface ActivityItem {
    id: string;
    type: 'sent' | 'received' | 'system';
    description: string;
    contactName: string;
    agentName: string;
    department: string;
    timestamp: string;
}

type FilterType = 'all' | 'sent' | 'received' | 'system';

const roleSubtitles: Record<string, string> = {
    ADMIN: 'Atividades de toda a organização',
    MANAGER: 'Atividades da sua equipe',
    AGENT: 'Suas atividades recentes',
};

function formatRelativeTime(dateStr: string): string {
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Agora';
    if (mins < 60) return `${mins}min atrás`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h atrás`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}d atrás`;
    return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
}

function getTypeIcon(type: string) {
    switch (type) {
        case 'sent':
            return <ArrowUpRight className="w-4 h-4" />;
        case 'received':
            return <ArrowDownLeft className="w-4 h-4" />;
        case 'system':
            return <Zap className="w-4 h-4" />;
        default:
            return <Activity className="w-4 h-4" />;
    }
}

function getTypeStyle(type: string) {
    switch (type) {
        case 'sent':
            return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
        case 'received':
            return 'bg-emerald-500/10 text-emerald-500 border-emerald-500/20';
        case 'system':
            return 'bg-blue-500/10 text-blue-500 border-blue-500/20';
        default:
            return 'bg-foreground/10 text-foreground/60';
    }
}

const filterTabs: { key: FilterType; label: string }[] = [
    { key: 'all', label: 'Todas' },
    { key: 'sent', label: 'Enviadas' },
    { key: 'received', label: 'Recebidas' },
    { key: 'system', label: 'Sistema' },
];

export default function ActivityPage() {
    const auth = useAuth();
    const userRole = auth?.role || '';
    const [filter, setFilter] = useState<FilterType>('all');

    const { data: activitiesRaw, loading } = useCachedFetch<ActivityItem[]>('/api/activity/log');
    const activities = activitiesRaw || [];

    if (loading && !activitiesRaw) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-orange-500/30 border-t-orange-500 rounded-full animate-spin" />
                    <p className="text-sm text-foreground/60 font-medium">Carregando atividades...</p>
                </div>
            </div>
        );
    }

    const filtered = filter === 'all' ? activities : activities.filter((a) => a.type === filter);

    return (
        <div className="flex-1 overflow-y-auto bg-background text-foreground">
                <PageHeader
                    title="Atividades"
                    subtitle={roleSubtitles[userRole] || ''}
                    icon={Activity}
                    iconColor="text-orange-500"
                    iconBg="bg-orange-500/10"
                    badge={userRole}
                />
                <div className="p-4 md:p-8 space-y-6 pb-20 md:pb-8">
                    <div className="flex items-center gap-2 overflow-x-auto">
                        {filterTabs.map((tab) => (
                            <button
                                key={tab.key}
                                onClick={() => setFilter(tab.key)}
                                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${
                                    filter === tab.key
                                        ? 'bg-orange-500/10 text-orange-500 border border-orange-500/30'
                                        : 'bg-foreground/5 text-foreground/50 border border-foreground/10 hover:text-foreground hover:bg-foreground/10'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                        <span className="ml-auto hidden sm:block text-sm text-foreground/40">
                            {filtered.length} {filtered.length === 1 ? 'atividade' : 'atividades'}
                        </span>
                    </div>

                    <div className="glass-card rounded-2xl p-6">
                        {filtered.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-16 text-foreground/30">
                                <Activity className="w-16 h-16 mb-4 opacity-30" />
                                <p className="text-lg font-medium">Nenhuma atividade encontrada</p>
                                <p className="text-sm mt-1">Não há registros para o filtro selecionado</p>
                            </div>
                        ) : (
                            <div className="space-y-1">
                                {filtered.map((item, idx) => (
                                    <div key={item.id} className="relative flex gap-4 py-4">
                                        {idx < filtered.length - 1 && (
                                            <div className="absolute left-[19px] top-[52px] bottom-0 w-px bg-foreground/10" />
                                        )}
                                        <div className={`relative z-10 w-10 h-10 rounded-xl flex items-center justify-center shrink-0 border ${getTypeStyle(item.type)}`}>
                                            {getTypeIcon(item.type)}
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-medium mb-1.5">{item.description}</p>
                                            <div className="flex items-center gap-2 flex-wrap">
                                                {item.contactName && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-orange-500/10 text-orange-500 text-[11px] font-medium">
                                                        <User className="w-3 h-3" />
                                                        {item.contactName}
                                                    </span>
                                                )}
                                                {item.agentName && (
                                                    <span className="text-[11px] text-foreground/50">
                                                        por {item.agentName}
                                                    </span>
                                                )}
                                                {item.department && (
                                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-foreground/5 text-foreground/50 text-[11px] font-medium border border-foreground/10">
                                                        <Building2 className="w-3 h-3" />
                                                        {item.department}
                                                    </span>
                                                )}
                                            </div>
                                        </div>
                                        <span className="text-[11px] text-foreground/40 whitespace-nowrap shrink-0 pt-1">
                                            {formatRelativeTime(item.timestamp)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
        </div>
    );
}
