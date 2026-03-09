'use client';
import React from 'react';
import { BarChart3, Users, Bot, Zap, TrendingUp, Building2 } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { useAuth } from '@/hooks/useAuth';
import { useCachedFetch } from '@/hooks/useCachedFetch';

interface StatusItem {
    status: string;
    count: number;
}

interface LifecycleItem {
    lifecycle: string;
    count: number;
}

interface DepartmentItem {
    departmentId: string;
    name: string;
    color: string;
    count: number;
}

interface AgentItem {
    userId: string;
    name: string;
    role: string;
    department: string;
    contactCount: number;
}

interface ReportData {
    totalContacts: number;
    byStatus: StatusItem[];
    byLifecycle: LifecycleItem[];
    byDepartment: DepartmentItem[];
    agentPerformance: AgentItem[];
}

const deptColorMap: Record<string, string> = {
    blue: 'bg-blue-500',
    red: 'bg-red-500',
    green: 'bg-green-500',
    yellow: 'bg-blue-500',
    purple: 'bg-purple-500',
    pink: 'bg-pink-500',
    orange: 'bg-orange-500',
    teal: 'bg-teal-500',
    cyan: 'bg-cyan-500',
    indigo: 'bg-indigo-500',
    emerald: 'bg-emerald-500',
    amber: 'bg-blue-500',
};

const roleSubtitles: Record<string, string> = {
    ADMIN: 'Relatórios globais da organização',
    MANAGER: 'Relatórios da sua equipe',
    AGENT: 'Seu relatório pessoal',
};

export default function ReportsPage() {
    const auth = useAuth();
    const userRole = auth?.role || '';

    const { data, loading } = useCachedFetch<ReportData>('/api/reports/summary');

    if (loading && !data) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
                    <p className="text-sm text-foreground/60 font-medium">Carregando relatórios...</p>
                </div>
            </div>
        );
    }

    const totalStatus = data?.byStatus?.reduce((s, i) => s + i.count, 0) || 1;
    const totalLifecycle = data?.byLifecycle?.reduce((s, i) => s + i.count, 0) || 1;
    const maxDeptCount = Math.max(...(data?.byDepartment?.map((d) => d.count) || [1]), 1);

    const statusColors: Record<string, string> = {
        human: 'bg-emerald-500',
        bot: 'bg-violet-500',
    };

    const statusLabels: Record<string, string> = {
        human: 'Humano',
        bot: 'Bot',
    };

    const lifecycleColors: Record<string, string> = {
        New: 'bg-blue-500',
        Active: 'bg-emerald-500',
        Resolved: 'bg-gray-500',
        Inactive: 'bg-blue-500',
    };

    return (
        <div className="flex-1 overflow-y-auto bg-background text-foreground">
                <PageHeader
                    title="Relatórios"
                    subtitle={roleSubtitles[userRole] || ''}
                    icon={BarChart3}
                    iconColor="text-violet-500"
                    iconBg="bg-violet-500/10"
                    badge={userRole}
                />
                <div className="p-4 md:p-8 space-y-6 pb-20 md:pb-8">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                        <div className="glass-card rounded-2xl p-6">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-3 rounded-xl bg-violet-500/10">
                                    <Users className="w-5 h-5 text-violet-500" />
                                </div>
                                <div>
                                    <p className="text-sm text-foreground/50">Total Contatos</p>
                                    <p className="text-2xl md:text-3xl font-bold tracking-tight">{data?.totalContacts || 0}</p>
                                </div>
                            </div>
                        </div>

                        <div className="glass-card rounded-2xl p-6">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-3 rounded-xl bg-violet-500/10">
                                    <Bot className="w-5 h-5 text-violet-500" />
                                </div>
                                <p className="text-sm text-foreground/50">Por Status</p>
                            </div>
                            <div className="space-y-3">
                                {data?.byStatus?.map((item) => (
                                    <div key={item.status} className="flex items-center gap-3">
                                        <span className="text-xs font-medium w-16 text-foreground/60">
                                            {statusLabels[item.status] || item.status}
                                        </span>
                                        <div className="flex-1 h-6 bg-foreground/5 rounded-lg overflow-hidden">
                                            <div
                                                className={`h-full ${statusColors[item.status] || 'bg-gray-500'} rounded-lg transition-all duration-500 flex items-center justify-end pr-2`}
                                                style={{ width: `${Math.max((item.count / totalStatus) * 100, 8)}%` }}
                                            >
                                                <span className="text-[10px] font-bold text-white">{item.count}</span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {(!data?.byStatus || data.byStatus.length === 0) && (
                                    <p className="text-sm text-foreground/40 text-center py-2">Sem dados</p>
                                )}
                            </div>
                        </div>

                        <div className="glass-card rounded-2xl p-6">
                            <div className="flex items-center gap-3 mb-4">
                                <div className="p-3 rounded-xl bg-violet-500/10">
                                    <Zap className="w-5 h-5 text-violet-500" />
                                </div>
                                <p className="text-sm text-foreground/50">Por Lifecycle</p>
                            </div>
                            <div className="space-y-3">
                                {data?.byLifecycle?.map((item) => (
                                    <div key={item.lifecycle} className="flex items-center gap-3">
                                        <span className="text-xs font-medium w-16 text-foreground/60">{item.lifecycle}</span>
                                        <div className="flex-1 h-6 bg-foreground/5 rounded-lg overflow-hidden">
                                            <div
                                                className={`h-full ${lifecycleColors[item.lifecycle] || 'bg-gray-500'} rounded-lg transition-all duration-500 flex items-center justify-end pr-2`}
                                                style={{ width: `${Math.max((item.count / totalLifecycle) * 100, 8)}%` }}
                                            >
                                                <span className="text-[10px] font-bold text-white">{item.count}</span>
                                            </div>
                                        </div>
                                    </div>
                                ))}
                                {(!data?.byLifecycle || data.byLifecycle.length === 0) && (
                                    <p className="text-sm text-foreground/40 text-center py-2">Sem dados</p>
                                )}
                            </div>
                        </div>
                    </div>

                    <div className="glass-card rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-6">
                            <div>
                                <h3 className="font-bold">Distribuição por Departamento</h3>
                                <p className="text-sm text-foreground/50">Contatos por equipe</p>
                            </div>
                            <div className="flex items-center gap-1 text-sm text-foreground/50">
                                <Building2 className="w-4 h-4" />
                                {data?.byDepartment?.length || 0} departamentos
                            </div>
                        </div>
                        <div className="space-y-4">
                            {data?.byDepartment?.map((dept) => (
                                <div key={dept.departmentId} className="flex items-center gap-4">
                                    <span className="text-sm font-medium w-28 truncate">{dept.name}</span>
                                    <div className="flex-1 h-8 bg-foreground/5 rounded-lg overflow-hidden">
                                        <div
                                            className={`h-full ${deptColorMap[dept.color] || 'bg-violet-500'} rounded-lg transition-all duration-500 flex items-center justify-end pr-3`}
                                            style={{
                                                width: `${Math.max((dept.count / maxDeptCount) * 100, 8)}%`,
                                                opacity: 0.8,
                                            }}
                                        >
                                            <span className="text-xs font-bold text-white">{dept.count}</span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                            {(!data?.byDepartment || data.byDepartment.length === 0) && (
                                <p className="text-sm text-foreground/40 text-center py-4">Nenhum departamento encontrado</p>
                            )}
                        </div>
                    </div>

                    {(userRole === 'ADMIN' || userRole === 'MANAGER') && (
                        <div className="glass-card rounded-2xl p-6">
                            <div className="flex items-center justify-between mb-6">
                                <div>
                                    <h3 className="font-bold">Ranking de Analistas</h3>
                                    <p className="text-sm text-foreground/50">Performance da equipe</p>
                                </div>
                                <div className="flex items-center gap-1 text-sm text-foreground/50">
                                    <TrendingUp className="w-4 h-4" />
                                    {data?.agentPerformance?.length || 0} analistas
                                </div>
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-foreground/10">
                                            <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">#</th>
                                            <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">Nome</th>
                                            <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3 hidden sm:table-cell">Departamento</th>
                                            <th className="text-left text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3 hidden sm:table-cell">Cargo</th>
                                            <th className="text-right text-xs font-semibold text-foreground/50 uppercase tracking-wider pb-3">Contatos</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {data?.agentPerformance
                                            ?.sort((a, b) => b.contactCount - a.contactCount)
                                            .map((agent, idx) => (
                                                <tr key={agent.userId} className="border-b border-foreground/5 hover:bg-foreground/[0.03] transition-colors">
                                                    <td className="py-3 text-sm text-foreground/40 font-medium">{idx + 1}</td>
                                                    <td className="py-3 text-sm font-medium">{agent.name}</td>
                                                    <td className="py-3 text-sm text-foreground/60 hidden sm:table-cell">{agent.department}</td>
                                                    <td className="py-3 hidden sm:table-cell">
                                                        <span className="px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider bg-violet-500/10 text-violet-500 border border-violet-500/20">
                                                            {agent.role}
                                                        </span>
                                                    </td>
                                                    <td className="py-3 text-right">
                                                        <span className="px-2 py-1 rounded-lg bg-violet-500/10 text-violet-500 text-xs font-bold">
                                                            {agent.contactCount}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                    </tbody>
                                </table>
                                {(!data?.agentPerformance || data.agentPerformance.length === 0) && (
                                    <p className="text-sm text-foreground/40 text-center py-4">Nenhum analista encontrado</p>
                                )}
                            </div>
                        </div>
                    )}
                </div>
        </div>
    );
}
