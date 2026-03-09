'use client';

import React, { useState, useEffect } from 'react';
import {
    DollarSign, Loader2, Users, TrendingUp,
    Building2, Search, ArrowUpRight, ArrowDownRight
} from 'lucide-react';
import { superadminFetch, isSuperAdminAuthenticated } from '@/lib/superadmin-auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';

interface TenantBilling {
    tenantId: string;
    tenantName: string;
    slug: string;
    tenantType: string;
    billingSetupDone: boolean;
    config: {
        percentExisting: number;
        percentNew: number;
        valuePerConversation: number;
    };
    month: {
        totalDue: number;
        legacyDue: number;
        newDue: number;
        totalSales: number;
        records: number;
    };
    allTime: {
        totalDue: number;
        totalSales: number;
        totalFees: number;
        totalRecords: number;
    };
}

interface BillingOverview {
    summary: {
        totalMonthDue: number;
        totalAllTimeDue: number;
        billingActiveCount: number;
        totalBillingTenants: number;
        currentMonth: number;
        currentYear: number;
    };
    tenants: TenantBilling[];
}

const MONTH_NAMES = [
    'Janeiro', 'Fevereiro', 'Março', 'Abril', 'Maio', 'Junho',
    'Julho', 'Agosto', 'Setembro', 'Outubro', 'Novembro', 'Dezembro'
];

const TYPE_LABELS: Record<string, string> = {
    farmacia: 'Farmácia',
    geral: 'Geral',
    rh: 'RH',
};

function formatCurrency(value: number): string {
    return value.toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

export default function FinanceiroDashboard() {
    const [data, setData] = useState<BillingOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [authed, setAuthed] = useState(false);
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
    }, [authed]);

    const loadData = async () => {
        setLoading(true);
        try {
            const res = await superadminFetch('/api/superadmin/billing/overview');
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

    if (!authed) {
        return (
            <div className="min-h-screen flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-[#2563EB]" />
            </div>
        );
    }

    const monthLabel = data ? `${MONTH_NAMES[data.summary.currentMonth - 1]} ${data.summary.currentYear}` : '';

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
            <SuperAdminHeader />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                <div className="flex items-center justify-between mb-6">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Dashboard Financeiro</h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">Visão consolidada de billing de todos os tenants</p>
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
                                    <div className="w-10 h-10 rounded-lg bg-green-500 flex items-center justify-center">
                                        <DollarSign className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{formatCurrency(data.summary.totalMonthDue)}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Total Devido — {monthLabel}</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-blue-500 flex items-center justify-center">
                                        <TrendingUp className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{formatCurrency(data.summary.totalAllTimeDue)}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Total Acumulado (All-time)</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-purple-500 flex items-center justify-center">
                                        <Building2 className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{data.summary.billingActiveCount} / {data.summary.totalBillingTenants}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Tenants com Billing Ativo / Total</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                            <div className="p-4 border-b border-gray-200 dark:border-gray-800 flex items-center justify-between">
                                <div className="flex items-center gap-2">
                                    <Users className="w-5 h-5 text-gray-500" />
                                    <h2 className="text-lg font-semibold text-gray-900 dark:text-white">Billing por Tenant</h2>
                                </div>
                                <div className="relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        type="text"
                                        placeholder="Buscar tenant..."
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
                                            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Tenant</th>
                                            <th className="text-left px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Tipo</th>
                                            <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Devido (Mês)</th>
                                            <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Legacy</th>
                                            <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Novos</th>
                                            <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Vendas (Mês)</th>
                                            <th className="text-right px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Acumulado</th>
                                            <th className="text-center px-4 py-3 text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Status</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredTenants.length === 0 ? (
                                            <tr>
                                                <td colSpan={8} className="text-center py-8 text-gray-400">
                                                    Nenhum tenant com billing encontrado
                                                </td>
                                            </tr>
                                        ) : (
                                            filteredTenants.map((t) => (
                                                <tr key={t.tenantId} className="border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 transition-colors">
                                                    <td className="px-4 py-3">
                                                        <div>
                                                            <a href={`/superadmin/tenants/${t.tenantId}`} className="text-sm font-medium text-gray-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400">
                                                                {t.tenantName}
                                                            </a>
                                                            <p className="text-xs text-gray-400">{t.slug}</p>
                                                        </div>
                                                    </td>
                                                    <td className="px-4 py-3">
                                                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                                                            t.tenantType === 'farmacia'
                                                                ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                                                                : t.tenantType === 'rh'
                                                                ? 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300'
                                                                : 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300'
                                                        }`}>
                                                            {TYPE_LABELS[t.tenantType] || t.tenantType}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <span className={`text-sm font-semibold ${t.month.totalDue > 0 ? 'text-green-600 dark:text-green-400' : 'text-gray-400'}`}>
                                                            {formatCurrency(t.month.totalDue)}
                                                        </span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {t.month.legacyDue > 0 && <ArrowDownRight className="w-3 h-3 text-amber-500" />}
                                                            <span className="text-sm text-gray-600 dark:text-gray-300">
                                                                {formatCurrency(t.month.legacyDue)}
                                                            </span>
                                                        </div>
                                                        <span className="text-[10px] text-gray-400">{t.config.percentExisting}%</span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <div className="flex items-center justify-end gap-1">
                                                            {t.month.newDue > 0 && <ArrowUpRight className="w-3 h-3 text-green-500" />}
                                                            <span className="text-sm text-gray-600 dark:text-gray-300">
                                                                {formatCurrency(t.month.newDue)}
                                                            </span>
                                                        </div>
                                                        <span className="text-[10px] text-gray-400">{t.config.percentNew}%</span>
                                                    </td>
                                                    <td className="px-4 py-3 text-right text-sm text-gray-600 dark:text-gray-300">
                                                        {formatCurrency(t.month.totalSales)}
                                                    </td>
                                                    <td className="px-4 py-3 text-right">
                                                        <span className="text-sm font-medium text-gray-900 dark:text-white">
                                                            {formatCurrency(t.allTime.totalDue)}
                                                        </span>
                                                        <p className="text-[10px] text-gray-400">{t.allTime.totalRecords} registros</p>
                                                    </td>
                                                    <td className="px-4 py-3 text-center">
                                                        <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                                                            t.billingSetupDone
                                                                ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300'
                                                                : 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300'
                                                        }`}>
                                                            {t.billingSetupDone ? 'Ativo' : 'Pendente'}
                                                        </span>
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
