'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import {
    Building2, Search, Plus, Edit, Power, Eye, Loader2,
    ChevronLeft, ChevronRight
} from 'lucide-react';
import { superadminFetch, isSuperAdminAuthenticated, setImpersonating } from '@/lib/superadmin-auth';
import { saveSession, setSessionCookie } from '@/lib/auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';
import { clearFeaturesCache } from '@/hooks/useTenantFeatures';

interface Tenant {
    id: string;
    name: string;
    slug: string;
    plan: string;
    active: boolean;
    blockedAt: string | null;
    _count?: { users?: number; contacts?: number };
}

const getTenantStatus = (t: Tenant) =>
    t.blockedAt ? 'blocked' : t.active ? 'active' : 'inactive';

export default function TenantsPage() {
    const [tenants, setTenants] = useState<Tenant[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('all');
    const [planFilter, setPlanFilter] = useState('all');
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [impersonating, setImpersonatingId] = useState<string | null>(null);

    useEffect(() => {
        if (!isSuperAdminAuthenticated()) { window.location.href = '/superadmin/login'; }
    }, []);

    const loadTenants = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ page: String(page), limit: '20' });
            if (search) params.set('search', search);
            if (statusFilter !== 'all') params.set('status', statusFilter);
            if (planFilter !== 'all') params.set('plan', planFilter);
            const res = await superadminFetch(`/api/superadmin/tenants?${params}`);
            if (res.ok) {
                const json = await res.json();
                setTenants(json.tenants || json.data || json);
                setTotalPages(json.totalPages || json.pages || 1);
            }
        } catch {
        } finally {
            setLoading(false);
        }
    }, [page, search, statusFilter, planFilter]);

    useEffect(() => { loadTenants(); }, [loadTenants]);

    const handleToggleStatus = async (tenant: Tenant) => {
        try {
            const res = await superadminFetch(`/api/superadmin/tenants/${tenant.id}/toggle`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({}),
            });
            if (res.ok) {
                loadTenants();
            } else {
                const err = await res.json().catch(() => ({}));
                alert(err.error || 'Erro ao alterar status');
            }
        } catch {
            alert('Erro de conexão ao alterar status');
        }
    };

    const handleImpersonate = async (tenant: Tenant) => {
        setImpersonatingId(tenant.id);
        try {
            const res = await superadminFetch(`/api/superadmin/tenants/${tenant.id}/impersonate`, {
                method: 'POST',
            });
            if (res.ok) {
                const data = await res.json();
                saveSession({ id: data.user.id, name: data.user.name, role: data.user.role, token: data.token, refreshToken: data.refreshToken, tenantSlug: tenant.slug });
                setSessionCookie();
                setImpersonating(tenant.slug, tenant.name);
                clearFeaturesCache();
                const { clearBrandingCache } = await import('@/store/useGlobalStore').then(m => m.useGlobalStore.getState());
                clearBrandingCache();
                window.location.href = '/dashboard';
            }
        } catch {
        } finally {
            setImpersonatingId(null);
        }
    };

    const statusLabel = (s: string) => s === 'active' ? 'Ativo' : s === 'blocked' ? 'Bloqueado' : 'Inativo';
    const statusClass = (s: string) =>
        s === 'active'
            ? 'bg-green-100 text-green-700 dark:bg-green-500/10 dark:text-green-400'
            : s === 'blocked'
                ? 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400'
                : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400';
    const tenantStatus = (t: Tenant) => getTenantStatus(t);

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
            <SuperAdminHeader />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                    <h1 className="text-xl font-bold text-gray-900 dark:text-white">Empresas</h1>
                    <Link href="/superadmin/tenants/new" className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1d4ed8] transition-colors shadow-lg shadow-[#2563EB]/20">
                        <Plus className="w-4 h-4" /> Nova Empresa
                    </Link>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 mb-6">
                    <div className="relative flex-1">
                        <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                        <input type="text" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Buscar por nome ou slug..." className="w-full pl-11 pr-4 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition-all" />
                    </div>
                    <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }} className="px-4 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30">
                        <option value="all">Todos</option>
                        <option value="active">Ativos</option>
                        <option value="inactive">Inativos</option>
                        <option value="blocked">Bloqueados</option>
                    </select>
                    <select value={planFilter} onChange={(e) => { setPlanFilter(e.target.value); setPage(1); }} className="px-4 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30">
                        <option value="all">Todos os Planos</option>
                        <option value="free">Free</option>
                        <option value="basic">Basic</option>
                        <option value="pro">Pro</option>
                        <option value="enterprise">Enterprise</option>
                    </select>
                </div>

                <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
                    {loading ? (
                        <div className="flex items-center justify-center py-20">
                            <Loader2 className="w-8 h-8 animate-spin text-[#2563EB]" />
                        </div>
                    ) : tenants.length === 0 ? (
                        <div className="text-center py-20 text-gray-500 dark:text-gray-400 text-sm">Nenhuma empresa encontrada</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800">
                                        <th className="text-left px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Nome</th>
                                        <th className="text-left px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Slug</th>
                                        <th className="text-left px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Plano</th>
                                        <th className="text-center px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Usuários</th>
                                        <th className="text-center px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Contatos</th>
                                        <th className="text-center px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Status</th>
                                        <th className="text-right px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Ações</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                    {tenants.map((tenant) => (
                                        <tr key={tenant.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors">
                                            <td className="px-6 py-4 font-medium text-gray-900 dark:text-white">{tenant.name}</td>
                                            <td className="px-6 py-4 text-gray-500 dark:text-gray-400 font-mono text-xs">{tenant.slug}</td>
                                            <td className="px-6 py-4"><span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400 capitalize">{tenant.plan}</span></td>
                                            <td className="px-6 py-4 text-center text-gray-600 dark:text-gray-400">{tenant._count?.users ?? 0}</td>
                                            <td className="px-6 py-4 text-center text-gray-600 dark:text-gray-400">{tenant._count?.contacts ?? 0}</td>
                                            <td className="px-6 py-4 text-center"><span className={`px-2 py-1 rounded-full text-xs font-medium ${statusClass(tenantStatus(tenant))}`}>{statusLabel(tenantStatus(tenant))}</span></td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button onClick={() => handleImpersonate(tenant)} disabled={impersonating === tenant.id || tenantStatus(tenant) !== 'active'} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 hover:bg-emerald-100 dark:bg-emerald-500/10 dark:text-emerald-400 dark:hover:bg-emerald-500/20 text-xs font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed" title="Acessar o painel deste cliente">
                                                        {impersonating === tenant.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Eye className="w-3.5 h-3.5" />}
                                                        Acessar
                                                    </button>
                                                    <Link href={`/superadmin/tenants/${tenant.id}`} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gray-50 text-gray-600 hover:bg-gray-100 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 text-xs font-medium transition-colors" title="Editar configurações">
                                                        <Edit className="w-3.5 h-3.5" /> Editar
                                                    </Link>
                                                    <button onClick={() => handleToggleStatus(tenant)} className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800 hover:text-orange-500 transition-colors" title={getTenantStatus(tenant) === 'active' ? 'Desativar' : 'Ativar'}>
                                                        <Power className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    {totalPages > 1 && (
                        <div className="flex items-center justify-between px-6 py-4 border-t border-gray-200 dark:border-gray-800">
                            <p className="text-sm text-gray-500 dark:text-gray-400">Página {page} de {totalPages}</p>
                            <div className="flex gap-2">
                                <button onClick={() => setPage(Math.max(1, page - 1))} disabled={page === 1} className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 transition-colors"><ChevronLeft className="w-4 h-4" /></button>
                                <button onClick={() => setPage(Math.min(totalPages, page + 1))} disabled={page === totalPages} className="p-2 rounded-lg text-gray-500 hover:bg-gray-100 dark:hover:bg-gray-800 disabled:opacity-30 transition-colors"><ChevronRight className="w-4 h-4" /></button>
                            </div>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
