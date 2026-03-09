'use client';
import React from 'react';
import { useRouter } from 'next/navigation';
import {
    LayoutDashboard, DollarSign, Clock, TrendingUp,
    Activity, Package, ArrowUpRight, ArrowDownRight, Tablet,
    Briefcase, Users, MessageSquare, CheckCircle, Timer,
    Bot, UserX, Building2, BarChart3,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useCachedFetch } from '@/hooks/useCachedFetch';
import { useTenantFeatures } from '@/hooks/useTenantFeatures';
import {
    AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, ResponsiveContainer,
    BarChart, Bar, Cell,
} from 'recharts';

interface PharmacyMetrics {
    revenueToday: number;
    revenueMonth: number;
    avgTicket: number;
    pendingQuotes: number;
    conversionRate: number;
    topCompounds: { name: string; count: number }[];
    revenueTrend: { date: string; value: number }[];
}

interface RhMetrics {
    activeVacancies: number;
    closedVacancies: number;
    activeCandidates: number;
    openChats: number;
    resolvedMonth: number;
    resolvedToday: number;
    avgSlaMinutes: number;
    totalContacts: number;
    botContacts: number;
    unassignedContacts: number;
    messagesToday: number;
    messagesWeek: number;
    messagesMonth: number;
    candidatesByStage: { stage: string; label: string; count: number }[];
    contactsByDepartment: { name: string; count: number }[];
    messageTrend: { date: string; value: number }[];
    agentPerformance: { name: string; chats: number; messages: number }[];
}

interface GeneralMetrics {
    totalMessagesToday: number;
    openChats: number;
    resolvedToday: number;
    avgSlaMinutes: number;
    messagesTrend: { date: string; value: number }[];
}

function MetricCard({ label, value, icon: Icon, color, trend, trendLabel, prefix = '' }: {
    label: string;
    value: string | number;
    icon: React.ElementType;
    color: string;
    trend?: 'up' | 'down';
    trendLabel?: string;
    prefix?: string;
}) {
    const colors: Record<string, string> = {
        emerald: 'bg-emerald-500/10 text-emerald-500',
        blue: 'bg-blue-500/10 text-blue-500',
        violet: 'bg-violet-500/10 text-violet-500',
        amber: 'bg-amber-500/10 text-amber-500',
        rose: 'bg-rose-500/10 text-rose-500',
        cyan: 'bg-cyan-500/10 text-cyan-500',
    };

    return (
        <div className="glass-card rounded-2xl p-6 relative overflow-hidden group">
            <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity">
                <Icon className="w-16 h-16" />
            </div>
            <div className={`w-10 h-10 rounded-xl ${colors[color] || colors.blue} flex items-center justify-center mb-4`}>
                <Icon className="w-5 h-5" />
            </div>
            <div className="relative z-10">
                <p className="text-sm text-foreground/50 font-medium mb-1">{label}</p>
                <div className="flex items-baseline gap-1">
                    {prefix && <span className="text-lg text-foreground/50 font-medium">{prefix}</span>}
                    <h3 className="text-3xl font-bold tracking-tight">{value}</h3>
                </div>
                {trend && trendLabel && (
                    <div className={`flex items-center gap-1 text-xs font-medium mt-2 ${trend === 'up' ? 'text-emerald-500' : 'text-rose-500'}`}>
                        {trend === 'up' ? <ArrowUpRight className="w-3 h-3" /> : <ArrowDownRight className="w-3 h-3" />}
                        {trendLabel}
                    </div>
                )}
            </div>
        </div>
    );
}

function FarmaciaDashboard() {
    const router = useRouter();
    const { data: metrics, loading } = useCachedFetch<PharmacyMetrics>('/api/dashboard/pharmacy-metrics');
    const formatCurrency = (val: number) => new Intl.NumberFormat('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(val);

    if (loading && !metrics) {
        return <div className="flex-1 flex items-center justify-center"><div className="w-10 h-10 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" /></div>;
    }

    return (
        <div className="p-4 md:p-8 space-y-6 pb-20 md:pb-8 max-w-[1600px] mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                <MetricCard label="Faturamento Hoje" value={formatCurrency(metrics?.revenueToday || 0)} prefix="R$" icon={DollarSign} color="emerald" trend="up" trendLabel="Atualizado em tempo real" />
                <MetricCard label="Ticket Médio (Mês)" value={formatCurrency(metrics?.avgTicket || 0)} prefix="R$" icon={ShoppingBagIcon} color="violet" />
                <MetricCard label="Orçamentos Pendentes" value={metrics?.pendingQuotes || 0} icon={Clock} color="amber" trendLabel="Requer atenção" />
                <MetricCard label="Taxa de Conversão" value={(metrics?.conversionRate || 0).toFixed(1) + '%'} icon={TrendingUp} color="blue" />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 glass-card rounded-2xl p-6 flex flex-col">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="font-bold text-lg">Evolução de Vendas</h3>
                            <p className="text-sm text-foreground/50">Faturamento confirmado nos últimos 7 dias</p>
                        </div>
                        <div className="p-2 bg-emerald-500/10 rounded-lg"><Activity className="w-5 h-5 text-emerald-500" /></div>
                    </div>
                    <div style={{ width: '100%', height: 300 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={metrics?.revenueTrend || []}>
                                <defs>
                                    <linearGradient id="colorRevenue" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#10b981" stopOpacity={0.2} />
                                        <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,128,0.15)" />
                                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'rgba(160,160,160,0.8)', fontSize: 12 }} dy={10} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(160,160,160,0.8)', fontSize: 12 }} tickFormatter={(val) => `R$${val}`} />
                                <RechartsTooltip contentStyle={{ backgroundColor: 'var(--glass-bg)', borderColor: 'var(--glass-border)', borderRadius: '12px', color: 'var(--foreground)' }} formatter={(val: number | undefined) => [`R$ ${formatCurrency(val ?? 0)}`, 'Faturamento']} />
                                <Area type="monotone" dataKey="value" stroke="#10b981" strokeWidth={3} fillOpacity={1} fill="url(#colorRevenue)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="glass-card rounded-2xl p-6 flex flex-col">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="font-bold text-lg">Mais Vendidos</h3>
                            <p className="text-sm text-foreground/50">Compostos em alta</p>
                        </div>
                        <div className="p-2 bg-amber-500/10 rounded-lg"><Tablet className="w-5 h-5 text-amber-500" /></div>
                    </div>
                    <div className="flex-1 space-y-4 overflow-y-auto max-h-[350px]">
                        {metrics?.topCompounds && metrics.topCompounds.length > 0 ? (
                            metrics.topCompounds.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-foreground/5 hover:bg-foreground/10 transition-colors">
                                    <div className="flex items-center gap-3">
                                        <span className="w-6 h-6 flex items-center justify-center rounded-full bg-background text-xs font-bold text-foreground/70">{idx + 1}</span>
                                        <span className="font-medium text-sm text-foreground/90">{item.name}</span>
                                    </div>
                                    <div className="px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-500 text-xs font-bold">{item.count} un</div>
                                </div>
                            ))
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-foreground/40 text-center p-4">
                                <Package className="w-10 h-10 mb-2 opacity-20" />
                                <p className="text-sm">Nenhum dado de venda ainda.</p>
                            </div>
                        )}
                    </div>
                    <div className="mt-4 pt-4 border-t border-foreground/10 text-center">
                        <button onClick={() => router.push('/commercial-config')} className="text-xs font-medium text-amber-500 hover:text-amber-400 transition-colors">
                            Gerenciar Produtos e Preços &rarr;
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

const STAGE_COLORS: Record<string, string> = {
    novo: '#3b82f6',
    triagem: '#f59e0b',
    entrevista: '#8b5cf6',
    aprovado: '#10b981',
    reprovado: '#ef4444',
};

const DEPT_COLORS = ['#3b82f6', '#8b5cf6', '#f59e0b', '#10b981', '#ef4444', '#06b6d4', '#ec4899', '#f97316'];

function RhDashboard() {
    const router = useRouter();
    const { data: metrics, loading } = useCachedFetch<RhMetrics>('/api/dashboard/rh-metrics');

    if (loading && !metrics) {
        return <div className="flex-1 flex items-center justify-center"><div className="w-10 h-10 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" /></div>;
    }

    const botRate = metrics && metrics.totalContacts > 0
        ? Math.round((metrics.botContacts / metrics.totalContacts) * 100)
        : 0;

    return (
        <div className="p-4 md:p-8 space-y-6 pb-20 md:pb-8 max-w-[1600px] mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                <MetricCard label="Contatos Ativos" value={metrics?.totalContacts || 0} icon={Users} color="blue" trend="up" trendLabel="Colaboradores atendidos" />
                <MetricCard label="Aguardando Atendente" value={metrics?.unassignedContacts || 0} icon={UserX} color="violet" />
                <MetricCard label="Chats em Atendimento" value={metrics?.openChats || 0} icon={MessageSquare} color="amber" />
                <MetricCard label="Resolvidos este Mês" value={metrics?.resolvedMonth || 0} icon={CheckCircle} color="emerald" trend="up" trendLabel={`${metrics?.resolvedToday || 0} hoje`} />
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                <div data-testid="metric-messages-today" className="glass-card rounded-xl p-4 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-blue-500/10 flex items-center justify-center shrink-0"><MessageSquare className="w-4 h-4 text-blue-500" /></div>
                    <div><p className="text-2xl font-bold">{metrics?.messagesToday || 0}</p><p className="text-xs text-foreground/50">Msg Hoje</p></div>
                </div>
                <div data-testid="metric-messages-week" className="glass-card rounded-xl p-4 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-violet-500/10 flex items-center justify-center shrink-0"><BarChart3 className="w-4 h-4 text-violet-500" /></div>
                    <div><p className="text-2xl font-bold">{metrics?.messagesWeek || 0}</p><p className="text-xs text-foreground/50">Msg Semana</p></div>
                </div>
                <div data-testid="metric-bot-rate" className="glass-card rounded-xl p-4 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-cyan-500/10 flex items-center justify-center shrink-0"><Bot className="w-4 h-4 text-cyan-500" /></div>
                    <div><p className="text-2xl font-bold">{botRate}%</p><p className="text-xs text-foreground/50">No Bot</p></div>
                </div>
                <div data-testid="metric-unassigned" className="glass-card rounded-xl p-4 flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-rose-500/10 flex items-center justify-center shrink-0"><UserX className="w-4 h-4 text-rose-500" /></div>
                    <div><p className="text-2xl font-bold">{metrics?.unassignedContacts || 0}</p><p className="text-xs text-foreground/50">Sem Atendente</p></div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                <div className="lg:col-span-2 glass-card rounded-2xl p-6 flex flex-col">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="font-bold text-lg">Volume de Mensagens</h3>
                            <p className="text-sm text-foreground/50">Últimos 7 dias ({metrics?.messagesMonth || 0} no mês)</p>
                        </div>
                        <div className="p-2 bg-blue-500/10 rounded-lg"><Activity className="w-5 h-5 text-blue-500" /></div>
                    </div>
                    <div style={{ width: '100%', height: 260 }}>
                        <ResponsiveContainer width="100%" height="100%">
                            <AreaChart data={metrics?.messageTrend || []}>
                                <defs>
                                    <linearGradient id="colorMsgRh" x1="0" y1="0" x2="0" y2="1">
                                        <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.25} />
                                        <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                    </linearGradient>
                                </defs>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,128,0.15)" />
                                <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'rgba(160,160,160,0.8)', fontSize: 12 }} dy={10} />
                                <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(160,160,160,0.8)', fontSize: 12 }} />
                                <RechartsTooltip contentStyle={{ backgroundColor: 'var(--glass-bg)', borderColor: 'var(--glass-border)', borderRadius: '12px', color: 'var(--foreground)' }} formatter={(val: number | undefined) => [val ?? 0, 'Mensagens']} />
                                <Area type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorMsgRh)" />
                            </AreaChart>
                        </ResponsiveContainer>
                    </div>
                </div>

                <div className="glass-card rounded-2xl p-6 flex flex-col">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h3 className="font-bold text-lg">SLA e Performance</h3>
                            <p className="text-sm text-foreground/50">Indicadores de atendimento</p>
                        </div>
                        <div className="p-2 bg-cyan-500/10 rounded-lg"><Timer className="w-5 h-5 text-cyan-500" /></div>
                    </div>
                    <div className="flex flex-col items-center justify-center flex-1 gap-2 py-4">
                        <p className="text-5xl font-bold text-cyan-500">{Math.round(metrics?.avgSlaMinutes || 0)}</p>
                        <p className="text-sm text-foreground/50">min. tempo médio resposta</p>
                    </div>
                    <div className="space-y-3 pt-4 border-t border-foreground/10">
                        <div className="flex justify-between text-sm">
                            <span className="text-foreground/60">Total de contatos</span>
                            <span className="font-semibold">{metrics?.totalContacts || 0}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-foreground/60">Resolvidos hoje</span>
                            <span className="font-semibold text-emerald-500">{metrics?.resolvedToday || 0}</span>
                        </div>
                        <div className="flex justify-between text-sm">
                            <span className="text-foreground/60">Aguardando agente</span>
                            <span className="font-semibold text-amber-500">{metrics?.unassignedContacts || 0}</span>
                        </div>
                    </div>
                    <div className="pt-4 mt-2 border-t border-foreground/10 text-center">
                        <button onClick={() => router.push('/contacts')} className="text-xs font-medium text-blue-400 hover:text-blue-300 transition-colors">
                            Ver Atendimentos &rarr;
                        </button>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="glass-card rounded-2xl p-6 flex flex-col">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="font-bold text-lg">Status dos Atendimentos</h3>
                            <p className="text-sm text-foreground/50">Visão geral dos chamados</p>
                        </div>
                        <div className="p-2 bg-violet-500/10 rounded-lg"><Users className="w-5 h-5 text-violet-500" /></div>
                    </div>
                    <div className="flex-1 space-y-4">
                        {[
                            { label: 'Bot Ativo', value: metrics?.botContacts || 0, color: '#06b6d4' },
                            { label: 'Em Atendimento', value: metrics?.openChats || 0, color: '#f59e0b' },
                            { label: 'Aguardando', value: metrics?.unassignedContacts || 0, color: '#8b5cf6' },
                            { label: 'Resolvidos', value: metrics?.resolvedMonth || 0, color: '#10b981' },
                        ].map((item) => {
                            const maxVal = Math.max(metrics?.totalContacts || 1, 1);
                            const pct = Math.round((item.value / maxVal) * 100);
                            return (
                                <div key={item.label} className="space-y-1.5">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-foreground/80 font-medium">{item.label}</span>
                                        <span className="font-bold">{item.value}</span>
                                    </div>
                                    <div className="w-full h-2.5 rounded-full bg-foreground/5 overflow-hidden">
                                        <div className="h-full rounded-full transition-all duration-500" style={{ width: `${Math.max(pct, 2)}%`, backgroundColor: item.color }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                <div className="glass-card rounded-2xl p-6 flex flex-col">
                    <div className="flex items-center justify-between mb-4">
                        <div>
                            <h3 className="font-bold text-lg">Atendimentos por Departamento</h3>
                            <p className="text-sm text-foreground/50">Distribuição de contatos ativos</p>
                        </div>
                        <div className="p-2 bg-amber-500/10 rounded-lg"><Building2 className="w-5 h-5 text-amber-500" /></div>
                    </div>
                    <div className="flex-1 space-y-3 overflow-y-auto max-h-[280px]">
                        {metrics?.contactsByDepartment && metrics.contactsByDepartment.length > 0 ? (
                            metrics.contactsByDepartment.map((dept, idx) => {
                                const maxCount = metrics.contactsByDepartment[0]?.count || 1;
                                const pct = Math.round((dept.count / maxCount) * 100);
                                return (
                                    <div key={idx} data-testid={`dept-row-${idx}`} className="space-y-1.5">
                                        <div className="flex justify-between text-sm">
                                            <span className="text-foreground/80 font-medium">{dept.name}</span>
                                            <span className="font-bold">{dept.count}</span>
                                        </div>
                                        <div className="w-full h-2 rounded-full bg-foreground/5 overflow-hidden">
                                            <div className="h-full rounded-full transition-all duration-500" style={{ width: `${pct}%`, backgroundColor: DEPT_COLORS[idx % DEPT_COLORS.length] }} />
                                        </div>
                                    </div>
                                );
                            })
                        ) : (
                            <div className="flex flex-col items-center justify-center h-full text-foreground/40 text-center p-4">
                                <Building2 className="w-10 h-10 mb-2 opacity-20" />
                                <p className="text-sm">Nenhum contato ativo por departamento.</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {metrics?.agentPerformance && metrics.agentPerformance.length > 0 && (
                <div className="glass-card rounded-2xl p-6">
                    <div className="flex items-center justify-between mb-6">
                        <div>
                            <h3 className="font-bold text-lg">Performance dos Agentes</h3>
                            <p className="text-sm text-foreground/50">Chats atribuídos por agente</p>
                        </div>
                        <div className="p-2 bg-emerald-500/10 rounded-lg"><TrendingUp className="w-5 h-5 text-emerald-500" /></div>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3">
                        {metrics.agentPerformance.map((agent, idx) => (
                            <div key={idx} data-testid={`agent-card-${idx}`} className="flex items-center gap-3 p-3 rounded-xl bg-foreground/5 hover:bg-foreground/8 transition-colors">
                                <div className="w-9 h-9 rounded-full flex items-center justify-center text-sm font-bold text-white shrink-0" style={{ backgroundColor: DEPT_COLORS[idx % DEPT_COLORS.length] }}>
                                    {agent.name.charAt(0).toUpperCase()}
                                </div>
                                <div className="min-w-0 flex-1">
                                    <p className="text-sm font-medium truncate">{agent.name}</p>
                                    <p className="text-xs text-foreground/50">{agent.chats} chats</p>
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            )}
        </div>
    );
}

function GeneralDashboard() {
    const { data: metrics, loading } = useCachedFetch<GeneralMetrics>('/api/dashboard/general-metrics');

    if (loading && !metrics) {
        return <div className="flex-1 flex items-center justify-center"><div className="w-10 h-10 border-4 border-blue-500/30 border-t-blue-500 rounded-full animate-spin" /></div>;
    }

    return (
        <div className="p-4 md:p-8 space-y-6 pb-20 md:pb-8 max-w-[1600px] mx-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6">
                <MetricCard label="Mensagens Hoje" value={metrics?.totalMessagesToday || 0} icon={MessageSquare} color="blue" trend="up" trendLabel="Atualizado em tempo real" />
                <MetricCard label="Chats em Atendimento" value={metrics?.openChats || 0} icon={Users} color="violet" />
                <MetricCard label="Resolvidos Hoje" value={metrics?.resolvedToday || 0} icon={CheckCircle} color="emerald" />
                <MetricCard label="Tempo Médio SLA" value={`${Math.round(metrics?.avgSlaMinutes || 0)}min`} icon={Timer} color="amber" />
            </div>

            <div className="glass-card rounded-2xl p-6">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h3 className="font-bold text-lg">Volume de Mensagens</h3>
                        <p className="text-sm text-foreground/50">Últimos 7 dias</p>
                    </div>
                    <div className="p-2 bg-blue-500/10 rounded-lg"><Activity className="w-5 h-5 text-blue-500" /></div>
                </div>
                <div style={{ width: '100%', height: 260 }}>
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={metrics?.messagesTrend || []}>
                            <defs>
                                <linearGradient id="colorMsg" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.2} />
                                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="rgba(128,128,128,0.15)" />
                            <XAxis dataKey="date" axisLine={false} tickLine={false} tick={{ fill: 'rgba(160,160,160,0.8)', fontSize: 12 }} dy={10} />
                            <YAxis axisLine={false} tickLine={false} tick={{ fill: 'rgba(160,160,160,0.8)', fontSize: 12 }} />
                            <RechartsTooltip contentStyle={{ backgroundColor: 'var(--glass-bg)', borderColor: 'var(--glass-border)', borderRadius: '12px', color: 'var(--foreground)' }} formatter={(val: number | undefined) => [val ?? 0, 'Mensagens']} />
                            <Area type="monotone" dataKey="value" stroke="#3b82f6" strokeWidth={3} fillOpacity={1} fill="url(#colorMsg)" />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </div>
    );
}

export default function DashboardPage() {
    const features = useTenantFeatures();
    const tenantType = features.tenantType || 'geral';

    const subtitleMap: Record<string, string> = {
        farmacia: 'Métricas de desempenho da sua farmácia',
        rh: 'Painel de atendimento ao colaborador',
        geral: 'Visão geral do atendimento',
    };

    const badgeMap: Record<string, string> = {
        farmacia: 'Comercial',
        rh: 'Atendimento',
        geral: 'Atendimento',
    };

    return (
        <div className="flex-1 overflow-y-auto bg-background text-foreground min-h-0">
            <PageHeader
                title="Visão Geral"
                subtitle={subtitleMap[tenantType]}
                icon={LayoutDashboard}
                badge={badgeMap[tenantType]}
            />
            {tenantType === 'farmacia' && <FarmaciaDashboard />}
            {tenantType === 'rh' && <RhDashboard />}
            {tenantType === 'geral' && <GeneralDashboard />}
        </div>
    );
}

function ShoppingBagIcon(props: any) {
    return (
        <svg {...props} xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z" />
            <path d="M3 6h18" />
            <path d="M16 10a4 4 0 0 1-8 0" />
        </svg>
    );
}
