'use client';

import { useState, useEffect, useCallback } from 'react';
import {
    Building2, Users, MessageSquare,
    Loader2, Contact, Activity, Calendar,
    TrendingUp, BarChart3, Search
} from 'lucide-react';
import { superadminFetch, isSuperAdminAuthenticated } from '@/lib/superadmin-auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';

interface OverviewData {
    totalTenants: number;
    activeTenants: number;
    totalUsers: number;
    totalContacts: number;
    totalMessages: number;
}

interface TenantConversation {
    tenantId: string;
    tenantName: string;
    slug: string;
    messagesToday: number;
    messagesMonth: number;
    totalContacts: number;
}

interface DailyVolume {
    date: string;
    count: number;
}

interface ConversationsData {
    global: {
        totalToday: number;
        totalWeek: number;
        totalMonth: number;
    };
    tenants: TenantConversation[];
    dailyVolume: DailyVolume[];
}

export default function SuperAdminDashboard() {
    const [data, setData] = useState<OverviewData | null>(null);
    const [convData, setConvData] = useState<ConversationsData | null>(null);
    const [loading, setLoading] = useState(true);
    const [authed, setAuthed] = useState(false);
    const [period, setPeriod] = useState<'7' | '30'>('7');
    const [search, setSearch] = useState('');

    useEffect(() => {
        if (!isSuperAdminAuthenticated()) {
            window.location.href = '/superadmin/login';
            return;
        }
        setAuthed(true);
    }, []);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const [overviewRes, convRes] = await Promise.all([
                superadminFetch('/api/superadmin/overview'),
                superadminFetch(`/api/superadmin/conversations/overview?period=${period}`),
            ]);
            if (overviewRes.ok) setData(await overviewRes.json());
            if (convRes.ok) setConvData(await convRes.json());
        } catch {}
        setLoading(false);
    }, [period]);

    useEffect(() => {
        if (authed) loadData();
    }, [authed, loadData]);

    const stats = [
        { label: 'Total de Empresas', value: data?.totalTenants ?? 0, icon: Building2, color: 'bg-blue-500' },
        { label: 'Empresas Ativas', value: data?.activeTenants ?? 0, icon: Activity, color: 'bg-green-500' },
        { label: 'Total de Usuários', value: data?.totalUsers ?? 0, icon: Users, color: 'bg-purple-500' },
        { label: 'Total de Contatos', value: data?.totalContacts ?? 0, icon: Contact, color: 'bg-orange-500' },
        { label: 'Total de Mensagens', value: data?.totalMessages ?? 0, icon: MessageSquare, color: 'bg-pink-500' },
    ];

    const filteredTenants = convData?.tenants.filter(t =>
        t.tenantName.toLowerCase().includes(search.toLowerCase()) ||
        t.slug.toLowerCase().includes(search.toLowerCase())
    ) || [];

    const maxDaily = Math.max(...(convData?.dailyVolume.map(d => d.count) || [1]), 1);

    if (!authed) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-[#2563EB]" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
            <SuperAdminHeader />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-[#2563EB]" />
                    </div>
                ) : (
                    <>
                        <div data-testid="overview-stats" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-8">
                            {stats.map((stat) => (
                                <div key={stat.label} data-testid={`stat-${stat.label}`} className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                    <div className="flex items-center gap-3 mb-3">
                                        <div className={`w-10 h-10 rounded-lg ${stat.color} flex items-center justify-center`}>
                                            <stat.icon className="w-5 h-5 text-white" />
                                        </div>
                                    </div>
                                    <p className="text-2xl font-bold text-gray-900 dark:text-white">{stat.value.toLocaleString('pt-BR')}</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{stat.label}</p>
                                </div>
                            ))}
                        </div>

                        {convData && (
                            <>
                                <div className="flex items-center gap-2 mb-4">
                                    <MessageSquare className="w-5 h-5 text-[#2563EB]" />
                                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">Conversas</h2>
                                </div>

                                <div data-testid="message-stats" className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
                                    <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                        <div className="flex items-center gap-3 mb-3">
                                            <div className="w-10 h-10 rounded-lg bg-blue-500 flex items-center justify-center">
                                                <MessageSquare className="w-5 h-5 text-white" />
                                            </div>
                                        </div>
                                        <p data-testid="text-messages-today" className="text-2xl font-bold text-gray-900 dark:text-white">{convData.global.totalToday.toLocaleString('pt-BR')}</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Mensagens Hoje</p>
                                    </div>
                                    <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                        <div className="flex items-center gap-3 mb-3">
                                            <div className="w-10 h-10 rounded-lg bg-green-500 flex items-center justify-center">
                                                <Calendar className="w-5 h-5 text-white" />
                                            </div>
                                        </div>
                                        <p data-testid="text-messages-week" className="text-2xl font-bold text-gray-900 dark:text-white">{convData.global.totalWeek.toLocaleString('pt-BR')}</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Mensagens Esta Semana</p>
                                    </div>
                                    <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                        <div className="flex items-center gap-3 mb-3">
                                            <div className="w-10 h-10 rounded-lg bg-purple-500 flex items-center justify-center">
                                                <TrendingUp className="w-5 h-5 text-white" />
                                            </div>
                                        </div>
                                        <p data-testid="text-messages-month" className="text-2xl font-bold text-gray-900 dark:text-white">{convData.global.totalMonth.toLocaleString('pt-BR')}</p>
                                        <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Mensagens Este Mês</p>
                                    </div>
                                </div>

                                <div data-testid="volume-chart" className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm p-6 mb-6">
                                    <div className="flex items-center justify-between mb-4">
                                        <div className="flex items-center gap-2">
                                            <BarChart3 className="w-5 h-5 text-gray-500" />
                                            <h3 className="text-base font-semibold text-gray-900 dark:text-white">Volume de Mensagens</h3>
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                data-testid="button-period-7"
                                                onClick={() => setPeriod('7')}
                                                className={`px-3 py-1.5 text-xs rounded-lg font-medium transition-colors ${
                                                    period === '7'
                                                        ? 'bg-[#2563EB] text-white'
                                                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
                                                }`}
                                            >
                                                7 dias
                                            </button>
                                            <button
                                                data-testid="button-period-30"
                                                onClick={() => setPeriod('30')}
                                                className={`px-3 py-1.5 text-xs rounded-lg font-medium transition-colors ${
                                                    period === '30'
                                                        ? 'bg-[#2563EB] text-white'
                                                        : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700'
                                                }`}
                                            >
                                                30 dias
                                            </button>
                                        </div>
                                    </div>
                                    <div className="flex items-end gap-1 h-48">
                                        {convData.dailyVolume.map((d) => {
                                            const height = maxDaily > 0 ? (d.count / maxDaily) * 100 : 0;
                                            const dateObj = new Date(d.date + 'T12:00:00');
                                            const label = dateObj.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
                                            return (
                                                <div key={d.date} className="flex-1 flex flex-col items-center gap-1 group relative">
                                                    <div className="absolute -top-8 bg-gray-900 dark:bg-gray-100 text-white dark:text-gray-900 text-xs px-2 py-1 rounded opacity-0 group-hover:opacity-100 transition-opacity whitespace-nowrap z-10">
                                                        {d.count.toLocaleString('pt-BR')} msgs
                                                    </div>
                                                    <div
                                                        className="w-full bg-[#2563EB] rounded-t-sm min-h-[2px] transition-all hover:bg-[#1d4ed8]"
                                                        style={{ height: `${Math.max(height, 1)}%` }}
                                                    />
                                                    <span className="text-[10px] text-gray-400 truncate w-full text-center">{label}</span>
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div data-testid="tenant-table" className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                                    <div className="p-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                                        <div className="flex items-center gap-2">
                                            <Users className="w-5 h-5 text-gray-500" />
                                            <h3 className="text-base font-semibold text-gray-900 dark:text-white">Mensagens por Empresa</h3>
                                        </div>
                                        <div className="relative">
                                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                            <input
                                                data-testid="input-search-tenant"
                                                type="text"
                                                placeholder="Buscar empresa..."
                                                value={search}
                                                onChange={(e) => setSearch(e.target.value)}
                                                className="pl-9 pr-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                                            />
                                        </div>
                                    </div>
                                    <div className="overflow-x-auto">
                                        <table className="w-full">
                                            <thead>
                                                <tr className="border-b border-gray-200 dark:border-gray-800">
                                                    <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Empresa</th>
                                                    <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Msgs Hoje</th>
                                                    <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Msgs Mês</th>
                                                    <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Total Contatos</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {filteredTenants.length === 0 ? (
                                                    <tr>
                                                        <td colSpan={4} className="text-center py-8 text-gray-400">
                                                            Nenhuma empresa encontrada
                                                        </td>
                                                    </tr>
                                                ) : (
                                                    filteredTenants.map((t) => (
                                                        <tr key={t.tenantId} data-testid={`row-tenant-${t.slug}`} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                                            <td className="px-4 py-3">
                                                                <div>
                                                                    <p className="text-sm font-medium text-gray-900 dark:text-white">{t.tenantName}</p>
                                                                    <p className="text-xs text-gray-400">{t.slug}</p>
                                                                </div>
                                                            </td>
                                                            <td className="px-4 py-3 text-right text-sm text-gray-900 dark:text-white font-medium">
                                                                {t.messagesToday.toLocaleString('pt-BR')}
                                                            </td>
                                                            <td className="px-4 py-3 text-right text-sm text-gray-900 dark:text-white font-medium">
                                                                {t.messagesMonth.toLocaleString('pt-BR')}
                                                            </td>
                                                            <td className="px-4 py-3 text-right text-sm text-gray-900 dark:text-white">
                                                                {t.totalContacts.toLocaleString('pt-BR')}
                                                            </td>
                                                        </tr>
                                                    ))
                                                )}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            </>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
