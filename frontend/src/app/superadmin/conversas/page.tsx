'use client';

import React, { useState, useEffect } from 'react';
import {
    MessageSquare, Loader2, Users, Calendar,
    TrendingUp, BarChart3
} from 'lucide-react';
import { superadminFetch, isSuperAdminAuthenticated } from '@/lib/superadmin-auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';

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

export default function SuperAdminConversas() {
    const [data, setData] = useState<ConversationsData | null>(null);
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

    useEffect(() => {
        if (authed) loadData();
    }, [authed, period]);

    const loadData = async () => {
        setLoading(true);
        try {
            const res = await superadminFetch(`/api/superadmin/conversations/overview?period=${period}`);
            if (res.ok) {
                const json = await res.json();
                setData(json);
            }
        } catch {
        } finally {
            setLoading(false);
        }
    };

    const filteredTenants = data?.tenants.filter(t =>
        t.tenantName.toLowerCase().includes(search.toLowerCase()) ||
        t.slug.toLowerCase().includes(search.toLowerCase())
    ) || [];

    const maxDaily = Math.max(...(data?.dailyVolume.map(d => d.count) || [1]), 1);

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
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard de Conversas</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Métricas de mensagens de todos os tenants</p>
                    </div>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-[#2563EB]" />
                    </div>
                ) : data ? (
                    <>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-blue-500 flex items-center justify-center">
                                        <MessageSquare className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{data.global.totalToday.toLocaleString('pt-BR')}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Mensagens Hoje</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-green-500 flex items-center justify-center">
                                        <Calendar className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{data.global.totalWeek.toLocaleString('pt-BR')}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Mensagens Esta Semana</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-purple-500 flex items-center justify-center">
                                        <TrendingUp className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{data.global.totalMonth.toLocaleString('pt-BR')}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Mensagens Este Mês</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm p-6 mb-8">
                            <div className="flex items-center justify-between mb-4">
                                <div className="flex items-center gap-2">
                                    <BarChart3 className="w-5 h-5 text-gray-500" />
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Volume de Mensagens</h2>
                                </div>
                                <div className="flex gap-2">
                                    <button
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
                                {data.dailyVolume.map((d) => {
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

                        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                            <div className="p-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Users className="w-5 h-5 text-gray-500" />
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Por Tenant</h2>
                                </div>
                                <input
                                    type="text"
                                    placeholder="Buscar tenant..."
                                    value={search}
                                    onChange={(e) => setSearch(e.target.value)}
                                    className="px-3 py-1.5 text-sm rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                                />
                            </div>
                            <div className="overflow-x-auto">
                                <table className="w-full">
                                    <thead>
                                        <tr className="border-b border-gray-200 dark:border-gray-800">
                                            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Tenant</th>
                                            <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Msgs Hoje</th>
                                            <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Msgs Mês</th>
                                            <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Total Contatos</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredTenants.length === 0 ? (
                                            <tr>
                                                <td colSpan={4} className="text-center py-8 text-gray-400">
                                                    Nenhum tenant encontrado
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredTenants.map((t) => (
                                                <tr key={t.tenantId} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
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
                ) : (
                    <div className="text-center py-20 text-gray-400">Erro ao carregar dados</div>
                )}
            </div>
        </div>
    );
}
