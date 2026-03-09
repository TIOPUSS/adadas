'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    ClipboardList, Loader2,
    ChevronLeft, ChevronRight
} from 'lucide-react';
import { superadminFetch, isSuperAdminAuthenticated } from '@/lib/superadmin-auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';

interface AuditEntry {
    id: string;
    createdAt: string;
    adminName?: string;
    adminEmail?: string;
    action: string;
    tenantName?: string;
    tenantSlug?: string;
    details?: string;
    metadata?: Record<string, unknown>;
}

export default function AuditPage() {
    const [entries, setEntries] = useState<AuditEntry[]>([]);
    const [loading, setLoading] = useState(true);
    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [actionFilter, setActionFilter] = useState('all');
    const [tenantFilter, setTenantFilter] = useState('');

    useEffect(() => {
        if (!isSuperAdminAuthenticated()) { window.location.href = '/superadmin/login'; }
    }, []);

    const loadAudit = useCallback(async () => {
        setLoading(true);
        try {
            const params = new URLSearchParams({ page: String(page), limit: '25' });
            if (actionFilter !== 'all') params.set('action', actionFilter);
            if (tenantFilter) params.set('tenantId', tenantFilter);
            const res = await superadminFetch(`/api/superadmin/audit?${params}`);
            if (res.ok) {
                const json = await res.json();
                setEntries(json.entries || json.data || json.logs || json);
                setTotalPages(json.totalPages || json.pages || 1);
            }
        } catch {
        } finally {
            setLoading(false);
        }
    }, [page, actionFilter, tenantFilter]);

    useEffect(() => { loadAudit(); }, [loadAudit]);

    const formatDate = (dateStr: string) => {
        try {
            return new Date(dateStr).toLocaleString('pt-BR', {
                day: '2-digit', month: '2-digit', year: 'numeric',
                hour: '2-digit', minute: '2-digit',
            });
        } catch {
            return dateStr;
        }
    };

    const actionLabels: Record<string, string> = {
        'tenant.create': 'Criar Empresa',
        'tenant.update': 'Atualizar Empresa',
        'tenant.delete': 'Excluir Empresa',
        'tenant.impersonate': 'Impersonar',
        'admin.login': 'Login',
        'admin.create': 'Criar Admin',
        'admin.bootstrap': 'Bootstrap Admin',
    };

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
            <SuperAdminHeader />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-6">
                    <h1 className="text-xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                        <ClipboardList className="w-5 h-5 text-[#2563EB]" /> Log de Auditoria
                    </h1>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 mb-6">
                    <select value={actionFilter} onChange={(e) => { setActionFilter(e.target.value); setPage(1); }} className="px-4 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30">
                        <option value="all">Todas as ações</option>
                        <option value="tenant.create">Criar Empresa</option>
                        <option value="tenant.update">Atualizar Empresa</option>
                        <option value="tenant.delete">Excluir Empresa</option>
                        <option value="tenant.impersonate">Impersonar</option>
                        <option value="admin.login">Login</option>
                        <option value="admin.create">Criar Admin</option>
                    </select>
                    <input type="text" value={tenantFilter} onChange={(e) => { setTenantFilter(e.target.value); setPage(1); }} placeholder="Filtrar por ID da empresa..." className="flex-1 px-4 py-2.5 rounded-xl bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30" />
                </div>

                <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 shadow-sm overflow-hidden">
                    {loading ? (
                        <div className="flex items-center justify-center py-20">
                            <Loader2 className="w-8 h-8 animate-spin text-[#2563EB]" />
                        </div>
                    ) : entries.length === 0 ? (
                        <div className="text-center py-20 text-gray-500 dark:text-gray-400 text-sm">Nenhum registro de auditoria encontrado</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="bg-gray-50 dark:bg-gray-800/50 border-b border-gray-200 dark:border-gray-800">
                                        <th className="text-left px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Data</th>
                                        <th className="text-left px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Admin</th>
                                        <th className="text-left px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Ação</th>
                                        <th className="text-left px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Empresa</th>
                                        <th className="text-left px-6 py-3 font-semibold text-gray-600 dark:text-gray-400 text-xs uppercase tracking-wider">Detalhes</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                                    {entries.map((entry) => (
                                        <tr key={entry.id} className="hover:bg-gray-50 dark:hover:bg-gray-800/30 transition-colors">
                                            <td className="px-6 py-4 text-gray-600 dark:text-gray-400 whitespace-nowrap text-xs">{formatDate(entry.createdAt)}</td>
                                            <td className="px-6 py-4">
                                                <p className="font-medium text-gray-900 dark:text-white text-sm">{entry.adminName || '—'}</p>
                                                <p className="text-xs text-gray-500 dark:text-gray-400">{entry.adminEmail || ''}</p>
                                            </td>
                                            <td className="px-6 py-4"><span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400">{actionLabels[entry.action] || entry.action}</span></td>
                                            <td className="px-6 py-4 text-gray-600 dark:text-gray-400 text-sm">{entry.tenantName || entry.tenantSlug || '—'}</td>
                                            <td className="px-6 py-4 text-gray-500 dark:text-gray-400 text-xs max-w-xs truncate">{entry.details || (entry.metadata ? JSON.stringify(entry.metadata) : '—')}</td>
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
