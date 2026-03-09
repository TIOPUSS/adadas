'use client';
import React, { useEffect } from 'react';
import { Shield, Clock, MessageSquare, AlertTriangle, Activity, Users, Building2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useCachedFetch } from '@/hooks/useCachedFetch';

function getSLAColor(level: string) {
    switch (level) {
        case 'GREEN': return { bg: 'bg-emerald-500/10', text: 'text-emerald-500', label: 'Verde' };
        case 'YELLOW': return { bg: 'bg-blue-500/10', text: 'text-blue-500', label: 'Amarelo' };
        case 'RED': return { bg: 'bg-red-500/10', text: 'text-red-500', label: 'Vermelho' };
        default: return { bg: 'bg-gray-500/10', text: 'text-gray-500', label: '—' };
    }
}

const roleSubtitles: Record<string, string> = {
    ADMIN: 'Monitoramento SLA de toda a organização',
    MANAGER: 'Monitoramento SLA da sua equipe',
    AGENT: 'Seu desempenho SLA',
};

const funnelColors: Record<string, string> = {
    Novos: 'bg-blue-500',
    Ativos: 'bg-emerald-500',
    Resolvidos: 'bg-gray-500',
    Inativos: 'bg-blue-500',
    'Sem Atribuição': 'bg-red-500',
};

const slaOrder: Record<string, number> = { RED: 0, YELLOW: 1, GREEN: 2 };

export default function SLADashboardPage() {
    const auth = useAuth();
    const userRole = auth?.role || '';

    const { data: slaData, loading: loadingSla, refetch: refetchSla } = useCachedFetch<any>('/api/dashboard/sla-overview', { ttl: 30_000 });
    const { data: funnelData, refetch: refetchFunnel } = useCachedFetch<any>('/api/dashboard/operation-funnel', { ttl: 30_000 });
    const { data: violationsRaw, refetch: refetchViolations } = useCachedFetch<any>('/api/dashboard/sla-violations', { ttl: 30_000 });
    const violations = Array.isArray(violationsRaw) ? violationsRaw : violationsRaw?.violations || [];

    useEffect(() => {
        const interval = setInterval(() => {
            refetchSla();
            refetchFunnel();
            refetchViolations();
        }, 30000);
        return () => clearInterval(interval);
    }, [refetchSla, refetchFunnel, refetchViolations]);

    const loading = loadingSla && !slaData;

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-brand-gold/30 border-t-brand-gold rounded-full animate-spin" />
                    <p className="text-sm text-foreground/60 font-medium">Carregando Dashboard SLA...</p>
                </div>
            </div>
        );
    }

    const global = slaData?.global || {};
    const byDepartment = (slaData?.byDepartment || []).sort((a: any, b: any) => (slaOrder[a.slaLevel] ?? 3) - (slaOrder[b.slaLevel] ?? 3));
    const byAgent = slaData?.byAgent || [];
    const globalSLA = getSLAColor(global.slaLevel || '');

    const funnelItems = funnelData?.funnel || funnelData?.stages || [];
    const funnelTotal = funnelItems.reduce((s: number, i: any) => s + (i.count || 0), 0) || 1;
    const maxFunnelCount = Math.max(...funnelItems.map((i: any) => i.count || 0), 1);

    return (
        <div className="flex-1 overflow-y-auto bg-background text-foreground">
                <PageHeader
                    title="Dashboard SLA"
                    subtitle={roleSubtitles[userRole] || ''}
                    icon={Shield}
                    iconColor="text-brand-gold"
                    iconBg="bg-brand-gold/10"
                    badge={userRole}
                />
                <div className="p-4 md:p-8 space-y-6 md:space-y-8 pb-20 md:pb-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                        <div className="metric-card rounded-2xl p-4 md:p-6 group cursor-pointer">
                            <div className="flex items-start justify-between mb-4">
                                <div className={`p-3 rounded-xl ${getSLAColor(global.slaLevel || '').bg}`}>
                                    <Clock className={`w-5 h-5 ${getSLAColor(global.slaLevel || '').text}`} />
                                </div>
                            </div>
                            <p className="text-2xl md:text-3xl font-bold tracking-tight mb-1">{global.avgResponseTime || '—'}</p>
                            <p className="text-sm text-foreground/50">TMT (Tempo Médio)</p>
                        </div>

                        <div className="metric-card rounded-2xl p-4 md:p-6 group cursor-pointer">
                            <div className="flex items-start justify-between mb-4">
                                <div className="p-3 rounded-xl bg-blue-500/10">
                                    <Activity className="w-5 h-5 text-blue-500" />
                                </div>
                            </div>
                            <p className="text-2xl md:text-3xl font-bold tracking-tight mb-1">{global.responseRate != null ? `${global.responseRate}%` : '—'}</p>
                            <p className="text-sm text-foreground/50">Taxa de Resposta</p>
                        </div>

                        <div className="metric-card rounded-2xl p-4 md:p-6 group cursor-pointer">
                            <div className="flex items-start justify-between mb-4">
                                <div className="p-3 rounded-xl bg-violet-500/10">
                                    <MessageSquare className="w-5 h-5 text-violet-500" />
                                </div>
                            </div>
                            <p className="text-2xl md:text-3xl font-bold tracking-tight mb-1">{global.totalMessages ?? 0}</p>
                            <p className="text-sm text-foreground/50">Mensagens Totais</p>
                        </div>

                        <div className="metric-card rounded-2xl p-4 md:p-6 group cursor-pointer">
                            <div className="flex items-start justify-between mb-4">
                                <div className={`p-3 rounded-xl ${(global.violations || 0) > 0 ? 'bg-red-500/10' : 'bg-gray-500/10'}`}>
                                    <AlertTriangle className={`w-5 h-5 ${(global.violations || 0) > 0 ? 'text-red-500' : 'text-gray-500'}`} />
                                </div>
                            </div>
                            <p className="text-2xl md:text-3xl font-bold tracking-tight mb-1">{global.violations ?? 0}</p>
                            <p className="text-sm text-foreground/50">Violações SLA</p>
                        </div>
                    </div>

                    <div className="glass-card rounded-2xl p-6">
                        <div className="flex flex-col items-center justify-center py-8">
                            <div className={`w-24 h-24 rounded-full ${globalSLA.bg} flex items-center justify-center mb-4`}>
                                <Shield className={`w-12 h-12 ${globalSLA.text}`} />
                            </div>
                            <h3 className="text-xl font-bold mb-1">Nível SLA: {globalSLA.label}</h3>
                            <p className="text-sm text-foreground/50">Indicador global de qualidade de atendimento</p>
                        </div>
                    </div>

                    {funnelItems.length > 0 && (
                        <div className="glass-card rounded-2xl p-6">
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <h3 className="font-bold">Funil de Operação</h3>
                                    <p className="text-sm text-foreground/50">Distribuição por estágio</p>
                                </div>
                                <div className="flex items-center gap-1 text-sm text-foreground/50">
                                    <Activity className="w-4 h-4" />
                                    {funnelTotal} total
                                </div>
                            </div>
                            <div className="space-y-4">
                                {funnelItems.map((item: any) => {
                                    const label = item.stage || item.label || item.name || '';
                                    const count = item.count || 0;
                                    const pct = ((count / funnelTotal) * 100).toFixed(1);
                                    const barColor = funnelColors[label] || 'bg-gray-500';
                                    return (
                                        <div key={label} className="flex items-center gap-4">
                                            <span className="text-sm font-medium w-32 truncate">{label}</span>
                                            <div className="flex-1 h-8 bg-foreground/5 rounded-lg overflow-hidden">
                                                <div
                                                    className={`h-full ${barColor} rounded-lg transition-all duration-500 flex items-center justify-end pr-3`}
                                                    style={{ width: `${Math.max((count / maxFunnelCount) * 100, 8)}%` }}
                                                >
                                                    <span className="text-xs font-bold text-white">{count}</span>
                                                </div>
                                            </div>
                                            <span className="text-xs text-foreground/50 w-14 text-right">{pct}%</span>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    <div className="glass-card rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h3 className="font-bold">SLA por Departamento</h3>
                                <p className="text-sm text-foreground/50">Performance por equipe</p>
                            </div>
                            <div className="flex items-center gap-1 text-sm text-foreground/50">
                                <Building2 className="w-4 h-4" />
                                {byDepartment.length} departamentos
                            </div>
                        </div>
                        <div className="overflow-x-auto">
                            <table className="w-full">
                                <thead>
                                    <tr className="border-b border-foreground/10">
                                        <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">Departamento</th>
                                        <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">TMT</th>
                                        <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">Taxa Resposta</th>
                                        <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">Nível SLA</th>
                                        <th className="text-right text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">Violações</th>
                                    </tr>
                                </thead>
                                <tbody>
                                    {byDepartment.map((dept: any) => {
                                        const sla = getSLAColor(dept.slaLevel || '');
                                        return (
                                            <tr key={dept.departmentId || dept.name} className="border-b border-foreground/5 hover:bg-foreground/[0.03] transition-colors">
                                                <td className="py-3 text-sm font-medium">{dept.name}</td>
                                                <td className="py-3 text-sm text-foreground/60">{dept.avgResponseTime || '—'}</td>
                                                <td className="py-3 text-sm text-foreground/60">{dept.responseRate != null ? `${dept.responseRate}%` : '—'}</td>
                                                <td className="py-3">
                                                    <span className={`px-2 py-1 rounded-lg text-xs font-bold ${sla.bg} ${sla.text}`}>
                                                        {sla.label}
                                                    </span>
                                                </td>
                                                <td className="py-3 text-right">
                                                    <span className={`px-2 py-1 rounded-lg text-xs font-bold ${(dept.violations || 0) > 0 ? 'bg-red-500/10 text-red-500' : 'bg-gray-500/10 text-gray-500'}`}>
                                                        {dept.violations ?? 0}
                                                    </span>
                                                </td>
                                            </tr>
                                        );
                                    })}
                                    {byDepartment.length === 0 && (
                                        <tr>
                                            <td colSpan={5} className="py-4 text-sm text-foreground/40 text-center">Nenhum departamento encontrado</td>
                                        </tr>
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {(userRole === 'ADMIN' || userRole === 'MANAGER') && (
                        <div className="glass-card rounded-2xl p-6">
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <h3 className="font-bold">SLA por Analista</h3>
                                    <p className="text-sm text-foreground/50">Performance individual</p>
                                </div>
                                <div className="flex items-center gap-1 text-sm text-foreground/50">
                                    <Users className="w-4 h-4" />
                                    {byAgent.length} analistas
                                </div>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-foreground/10">
                                            <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">Analista</th>
                                            <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3 hidden sm:table-cell">Departamento</th>
                                            <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">TMT</th>
                                            <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">Taxa Resposta</th>
                                            <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">SLA</th>
                                            <th className="text-right text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">Conversas</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {byAgent.map((agent: any) => {
                                            const sla = getSLAColor(agent.slaLevel || '');
                                            return (
                                                <tr key={agent.userId || agent.name} className="border-b border-foreground/5 hover:bg-foreground/[0.03] transition-colors">
                                                    <td className="py-3 text-sm font-medium">{agent.name}</td>
                                                    <td className="py-3 text-sm text-foreground/60 hidden sm:table-cell">{agent.department || '—'}</td>
                                                    <td className="py-3 text-sm text-foreground/60">{agent.avgResponseTime || '—'}</td>
                                                    <td className="py-3 text-sm text-foreground/60">{agent.responseRate != null ? `${agent.responseRate}%` : '—'}</td>
                                                    <td className="py-3">
                                                        <span className={`px-2 py-1 rounded-lg text-xs font-bold ${sla.bg} ${sla.text}`}>
                                                            {sla.label}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 text-right">
                                                        <span className="px-2 py-1 rounded-lg bg-brand-gold/10 text-brand-gold text-xs font-bold">
                                                            {agent.chatCount ?? agent.conversations ?? 0}
                                                        </span>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                        {byAgent.length === 0 && (
                                            <tr>
                                                <td colSpan={6} className="py-4 text-sm text-foreground/40 text-center">Nenhum analista encontrado</td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    )}

                    <div className="glass-card rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h3 className="font-bold">Violações Ativas</h3>
                                <p className="text-sm text-foreground/50">Atendimentos fora do SLA</p>
                            </div>
                            <div className="flex items-center gap-1 text-sm text-foreground/50">
                                <AlertTriangle className="w-4 h-4" />
                                {violations.length} violações
                            </div>
                        </div>
                        {violations.length === 0 ? (
                            <p className="text-sm text-foreground/40 text-center py-4">Nenhuma violação ativa</p>
                        ) : (
                            <div className="space-y-3">
                                {violations.map((v: any, idx: number) => {
                                    const sla = getSLAColor(v.slaLevel || 'RED');
                                    return (
                                        <div key={v.id || idx} className={`flex items-center justify-between p-4 rounded-xl ${sla.bg}`}>
                                            <div className="flex items-center gap-4 min-w-0">
                                                <div className={`w-10 h-10 rounded-full ${sla.bg} flex items-center justify-center flex-shrink-0`}>
                                                    <AlertTriangle className={`w-5 h-5 ${sla.text}`} />
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium truncate">{v.contactName || v.contact || 'Contato'}</p>
                                                    <p className="text-xs text-foreground/50">
                                                        {v.agentName || v.agent || 'Sem agente'} • {v.department || '—'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex items-center gap-3 flex-shrink-0">
                                                <div className="text-right">
                                                    <p className={`text-sm font-bold ${sla.text}`}>{v.waitingTime || v.elapsed || '—'}</p>
                                                    <p className="text-xs text-foreground/50">em espera</p>
                                                </div>
                                                <span className={`px-2 py-1 rounded-lg text-xs font-bold ${sla.bg} ${sla.text}`}>
                                                    {sla.label}
                                                </span>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>
        </div>
    );
}
