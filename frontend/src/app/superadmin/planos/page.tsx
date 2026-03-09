'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
    Loader2, CreditCard, Users, Contact, MessageSquare,
    AlertTriangle, Clock, ShieldCheck, ShieldOff, Search, ChevronUp, ChevronDown
} from 'lucide-react';
import { superadminFetch, isSuperAdminAuthenticated } from '@/lib/superadmin-auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';

interface TenantPlan {
    id: string;
    name: string;
    slug: string;
    plan: string;
    maxUsers: number;
    maxContacts: number;
    maxMessagesMonth: number;
    planExpiresAt: string | null;
    active: boolean;
    blockedAt: string | null;
    blockedReason: string | null;
    status: 'active' | 'inactive' | 'blocked';
    isExpiring: boolean;
    isExpired: boolean;
    usage: {
        users: number;
        contacts: number;
        messagesTotal: number;
        messagesThisMonth: number;
    };
    overLimit: {
        users: boolean;
        contacts: boolean;
        messages: boolean;
        any: boolean;
    };
}

interface PlansOverview {
    summary: {
        totalTenants: number;
        activeCount: number;
        blockedCount: number;
        expiringCount: number;
        overLimitCount: number;
        planDistribution: Record<string, number>;
    };
    tenants: TenantPlan[];
}

type SortField = 'name' | 'plan' | 'status' | 'users' | 'contacts' | 'messages';
type SortDir = 'asc' | 'desc';

const PLAN_COLORS: Record<string, string> = {
    free: 'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300',
    basic: 'bg-blue-100 text-blue-700 dark:bg-blue-900 dark:text-blue-300',
    pro: 'bg-purple-100 text-purple-700 dark:bg-purple-900 dark:text-purple-300',
    enterprise: 'bg-amber-100 text-amber-700 dark:bg-amber-900 dark:text-amber-300',
};

const PLAN_LABELS: Record<string, string> = {
    free: 'Free',
    basic: 'Basic',
    pro: 'Pro',
    enterprise: 'Enterprise',
};

function QuotaBar({ used, max, overLimit }: { used: number; max: number; overLimit: boolean }) {
    const pct = max > 0 ? Math.min((used / max) * 100, 100) : 0;
    const barColor = overLimit ? 'bg-red-500' : pct > 80 ? 'bg-amber-500' : 'bg-green-500';

    return (
        <div className="flex items-center gap-2 min-w-0">
            <div className="flex-1 h-2 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
            </div>
            <span className={`text-xs whitespace-nowrap ${overLimit ? 'text-red-500 font-bold' : 'text-gray-500 dark:text-gray-400'}`}>
                {used.toLocaleString('pt-BR')}/{max.toLocaleString('pt-BR')}
            </span>
        </div>
    );
}

export default function PlanosDashboard() {
    const [data, setData] = useState<PlansOverview | null>(null);
    const [loading, setLoading] = useState(true);
    const [authed, setAuthed] = useState(false);
    const [search, setSearch] = useState('');
    const [filterPlan, setFilterPlan] = useState('');
    const [filterStatus, setFilterStatus] = useState('');
    const [sortField, setSortField] = useState<SortField>('name');
    const [sortDir, setSortDir] = useState<SortDir>('asc');

    useEffect(() => {
        if (!isSuperAdminAuthenticated()) {
            window.location.href = '/superadmin/login';
            return;
        }
        setAuthed(true);
        loadData();
    }, []);

    const loadData = async () => {
        try {
            const res = await superadminFetch('/api/superadmin/plans/overview');
            if (res.ok) {
                const json = await res.json();
                setData(json);
            }
        } catch {
        } finally {
            setLoading(false);
        }
    };

    const toggleSort = (field: SortField) => {
        if (sortField === field) {
            setSortDir(sortDir === 'asc' ? 'desc' : 'asc');
        } else {
            setSortField(field);
            setSortDir('asc');
        }
    };

    const filteredTenants = useMemo(() => {
        if (!data) return [];
        let list = data.tenants;

        if (search) {
            const q = search.toLowerCase();
            list = list.filter(t => t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q));
        }
        if (filterPlan) {
            list = list.filter(t => t.plan === filterPlan);
        }
        if (filterStatus === 'active') list = list.filter(t => t.status === 'active');
        if (filterStatus === 'blocked') list = list.filter(t => t.status === 'blocked');
        if (filterStatus === 'inactive') list = list.filter(t => t.status === 'inactive');
        if (filterStatus === 'expiring') list = list.filter(t => t.isExpiring);
        if (filterStatus === 'overlimit') list = list.filter(t => t.overLimit.any);

        list = [...list].sort((a, b) => {
            let cmp = 0;
            switch (sortField) {
                case 'name': cmp = a.name.localeCompare(b.name); break;
                case 'plan': cmp = a.plan.localeCompare(b.plan); break;
                case 'status': cmp = a.status.localeCompare(b.status); break;
                case 'users': cmp = a.usage.users - b.usage.users; break;
                case 'contacts': cmp = a.usage.contacts - b.usage.contacts; break;
                case 'messages': cmp = a.usage.messagesThisMonth - b.usage.messagesThisMonth; break;
            }
            return sortDir === 'asc' ? cmp : -cmp;
        });

        return list;
    }, [data, search, filterPlan, filterStatus, sortField, sortDir]);

    const SortIcon = ({ field }: { field: SortField }) => {
        if (sortField !== field) return null;
        return sortDir === 'asc' ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />;
    };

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
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white mb-6">Planos e Assinaturas</h1>

                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-[#2563EB]" />
                    </div>
                ) : data ? (
                    <>
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4 mb-6">
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-blue-500 flex items-center justify-center">
                                        <CreditCard className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{data.summary.totalTenants}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Total de Empresas</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-green-500 flex items-center justify-center">
                                        <ShieldCheck className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{data.summary.activeCount}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Ativas</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-red-500 flex items-center justify-center">
                                        <ShieldOff className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{data.summary.blockedCount}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Bloqueadas</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-amber-500 flex items-center justify-center">
                                        <Clock className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{data.summary.expiringCount}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Expirando em 30d</p>
                            </div>
                            <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm">
                                <div className="flex items-center gap-3 mb-3">
                                    <div className="w-10 h-10 rounded-lg bg-orange-500 flex items-center justify-center">
                                        <AlertTriangle className="w-5 h-5 text-white" />
                                    </div>
                                </div>
                                <p className="text-2xl font-bold text-gray-900 dark:text-white">{data.summary.overLimitCount}</p>
                                <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">Acima do Limite</p>
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-900 rounded-xl p-5 border border-gray-200 dark:border-gray-800 shadow-sm mb-6">
                            <h2 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Distribuição por Plano</h2>
                            <div className="flex flex-wrap gap-3">
                                {Object.entries(data.summary.planDistribution).map(([plan, count]) => (
                                    <div key={plan} className={`px-4 py-2 rounded-lg text-sm font-medium ${PLAN_COLORS[plan] || PLAN_COLORS.basic}`}>
                                        {PLAN_LABELS[plan] || plan}: {count}
                                    </div>
                                ))}
                            </div>
                        </div>

                        <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm">
                            <div className="p-4 border-b border-gray-200 dark:border-gray-800 flex flex-wrap gap-3">
                                <div className="relative flex-1 min-w-[200px]">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        type="text"
                                        placeholder="Buscar empresa..."
                                        value={search}
                                        onChange={(e) => setSearch(e.target.value)}
                                        className="w-full pl-9 pr-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                    />
                                </div>
                                <select
                                    value={filterPlan}
                                    onChange={(e) => setFilterPlan(e.target.value)}
                                    className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="">Todos os planos</option>
                                    <option value="free">Free</option>
                                    <option value="basic">Basic</option>
                                    <option value="pro">Pro</option>
                                    <option value="enterprise">Enterprise</option>
                                </select>
                                <select
                                    value={filterStatus}
                                    onChange={(e) => setFilterStatus(e.target.value)}
                                    className="px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500"
                                >
                                    <option value="">Todos os status</option>
                                    <option value="active">Ativas</option>
                                    <option value="blocked">Bloqueadas</option>
                                    <option value="inactive">Inativas</option>
                                    <option value="expiring">Expirando</option>
                                    <option value="overlimit">Acima do limite</option>
                                </select>
                            </div>

                            <div className="overflow-x-auto">
                                <table className="w-full text-sm">
                                    <thead>
                                        <tr className="border-b border-gray-200 dark:border-gray-800 text-left">
                                            <th className="px-4 py-3 font-medium text-gray-500 dark:text-gray-400 cursor-pointer select-none" onClick={() => toggleSort('name')}>
                                                <span className="flex items-center gap-1">Empresa <SortIcon field="name" /></span>
                                            </th>
                                            <th className="px-4 py-3 font-medium text-gray-500 dark:text-gray-400 cursor-pointer select-none" onClick={() => toggleSort('plan')}>
                                                <span className="flex items-center gap-1">Plano <SortIcon field="plan" /></span>
                                            </th>
                                            <th className="px-4 py-3 font-medium text-gray-500 dark:text-gray-400 cursor-pointer select-none" onClick={() => toggleSort('status')}>
                                                <span className="flex items-center gap-1">Status <SortIcon field="status" /></span>
                                            </th>
                                            <th className="px-4 py-3 font-medium text-gray-500 dark:text-gray-400 cursor-pointer select-none min-w-[180px]" onClick={() => toggleSort('users')}>
                                                <span className="flex items-center gap-1"><Users className="w-3.5 h-3.5" /> Usuários <SortIcon field="users" /></span>
                                            </th>
                                            <th className="px-4 py-3 font-medium text-gray-500 dark:text-gray-400 cursor-pointer select-none min-w-[180px]" onClick={() => toggleSort('contacts')}>
                                                <span className="flex items-center gap-1"><Contact className="w-3.5 h-3.5" /> Contatos <SortIcon field="contacts" /></span>
                                            </th>
                                            <th className="px-4 py-3 font-medium text-gray-500 dark:text-gray-400 cursor-pointer select-none min-w-[180px]" onClick={() => toggleSort('messages')}>
                                                <span className="flex items-center gap-1"><MessageSquare className="w-3.5 h-3.5" /> Msgs/Mês <SortIcon field="messages" /></span>
                                            </th>
                                            <th className="px-4 py-3 font-medium text-gray-500 dark:text-gray-400">Expiração</th>
                                        </tr>
                                    </thead>
                                    <tbody>
                                        {filteredTenants.map((t) => (
                                            <tr key={t.id} className={`border-b border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50 ${t.overLimit.any ? 'bg-red-50/50 dark:bg-red-900/10' : ''}`}>
                                                <td className="px-4 py-3">
                                                    <a href={`/superadmin/tenants/${t.id}`} className="font-medium text-gray-900 dark:text-white hover:text-blue-600 dark:hover:text-blue-400">
                                                        {t.name}
                                                    </a>
                                                    <p className="text-xs text-gray-400">{t.slug}</p>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${PLAN_COLORS[t.plan] || PLAN_COLORS.basic}`}>
                                                        {PLAN_LABELS[t.plan] || t.plan}
                                                    </span>
                                                </td>
                                                <td className="px-4 py-3">
                                                    <span className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                                                        t.status === 'active' ? 'bg-green-100 text-green-700 dark:bg-green-900 dark:text-green-300' :
                                                        t.status === 'blocked' ? 'bg-red-100 text-red-700 dark:bg-red-900 dark:text-red-300' :
                                                        'bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300'
                                                    }`}>
                                                        {t.status === 'active' ? 'Ativa' : t.status === 'blocked' ? 'Bloqueada' : 'Inativa'}
                                                    </span>
                                                    {t.isExpiring && <span className="ml-1 text-xs text-amber-500">⏰</span>}
                                                    {t.isExpired && <span className="ml-1 text-xs text-red-500">Expirado</span>}
                                                </td>
                                                <td className="px-4 py-3">
                                                    <QuotaBar used={t.usage.users} max={t.maxUsers} overLimit={t.overLimit.users} />
                                                </td>
                                                <td className="px-4 py-3">
                                                    <QuotaBar used={t.usage.contacts} max={t.maxContacts} overLimit={t.overLimit.contacts} />
                                                </td>
                                                <td className="px-4 py-3">
                                                    <QuotaBar used={t.usage.messagesThisMonth} max={t.maxMessagesMonth} overLimit={t.overLimit.messages} />
                                                </td>
                                                <td className="px-4 py-3 text-xs text-gray-500 dark:text-gray-400">
                                                    {t.planExpiresAt ? new Date(t.planExpiresAt).toLocaleDateString('pt-BR') : '—'}
                                                </td>
                                            </tr>
                                        ))}
                                        {filteredTenants.length === 0 && (
                                            <tr>
                                                <td colSpan={7} className="px-4 py-8 text-center text-gray-400">
                                                    Nenhuma empresa encontrada
                                                </td>
                                            </tr>
                                        )}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </>
                ) : (
                    <p className="text-gray-500">Erro ao carregar dados</p>
                )}
            </div>
        </div>
    );
}
