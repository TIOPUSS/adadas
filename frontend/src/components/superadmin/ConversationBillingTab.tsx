'use client';

import { useState, useEffect, useCallback } from 'react';
import { MessageSquare, TrendingUp, Users, Loader2, Calendar, UserCheck, UserPlus } from 'lucide-react';
import { superadminFetch } from '@/lib/superadmin-auth';

interface ConversationSummary {
    month: number;
    year: number;
    totalConversations: number;
    existingCount: number;
    newCount: number;
    totalDue: number;
    existingDue: number;
    newDue: number;
    records: any[];
    allTime: {
        totalDue: number;
        totalRecords: number;
    };
}

function formatBRL(value: number) {
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
}

const MONTHS = ['Jan', 'Fev', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Out', 'Nov', 'Dez'];

export default function ConversationBillingTab({ tenantId }: { tenantId: string }) {
    const [data, setData] = useState<ConversationSummary | null>(null);
    const [loading, setLoading] = useState(true);
    const [selectedMonth, setSelectedMonth] = useState(new Date().getMonth() + 1);
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear());

    const fetchData = useCallback(async () => {
        setLoading(true);
        try {
            const res = await superadminFetch(`/api/superadmin/billing/conversations/${tenantId}?month=${selectedMonth}&year=${selectedYear}`);
            if (res.ok) {
                setData(await res.json());
            }
        } catch {}
        setLoading(false);
    }, [tenantId, selectedMonth, selectedYear]);

    useEffect(() => { fetchData(); }, [fetchData]);

    if (loading) {
        return (
            <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
            </div>
        );
    }

    if (!data) {
        return <p className="text-gray-500 text-sm py-8 text-center">Erro ao carregar dados de billing.</p>;
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center gap-3 flex-wrap">
                <Calendar className="w-4 h-4 text-gray-400" />
                <select
                    value={selectedMonth}
                    onChange={(e) => setSelectedMonth(parseInt(e.target.value))}
                    className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm"
                >
                    {MONTHS.map((m, i) => (
                        <option key={i} value={i + 1}>{m}</option>
                    ))}
                </select>
                <select
                    value={selectedYear}
                    onChange={(e) => setSelectedYear(parseInt(e.target.value))}
                    className="px-3 py-2 rounded-lg border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 text-sm"
                >
                    {[2025, 2026, 2027].map(y => (
                        <option key={y} value={y}>{y}</option>
                    ))}
                </select>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-gradient-to-br from-blue-50 to-blue-100 dark:from-blue-900/20 dark:to-blue-800/10 rounded-xl p-4 border border-blue-200 dark:border-blue-800">
                    <div className="flex items-center gap-2 mb-2">
                        <MessageSquare className="w-4 h-4 text-blue-600" />
                        <span className="text-xs font-semibold text-blue-600 uppercase">Conversas do Mês</span>
                    </div>
                    <p className="text-xl font-bold text-blue-900 dark:text-blue-100">{data.totalConversations}</p>
                    <p className="text-xs text-blue-500 mt-1">janelas de 24h</p>
                </div>

                <div className="bg-gradient-to-br from-emerald-50 to-emerald-100 dark:from-emerald-900/20 dark:to-emerald-800/10 rounded-xl p-4 border border-emerald-200 dark:border-emerald-800">
                    <div className="flex items-center gap-2 mb-2">
                        <TrendingUp className="w-4 h-4 text-emerald-600" />
                        <span className="text-xs font-semibold text-emerald-600 uppercase">Total a Cobrar</span>
                    </div>
                    <p className="text-xl font-bold text-emerald-900 dark:text-emerald-100">{formatBRL(data.totalDue)}</p>
                    <p className="text-xs text-emerald-500 mt-1">base + comissão</p>
                </div>

                <div className="bg-gradient-to-br from-amber-50 to-amber-100 dark:from-amber-900/20 dark:to-amber-800/10 rounded-xl p-4 border border-amber-200 dark:border-amber-800">
                    <div className="flex items-center gap-2 mb-2">
                        <UserCheck className="w-4 h-4 text-amber-600" />
                        <span className="text-xs font-semibold text-amber-600 uppercase">Contatos Existentes</span>
                    </div>
                    <p className="text-xl font-bold text-amber-900 dark:text-amber-100">{data.existingCount}</p>
                    <p className="text-xs text-amber-500 mt-1">{formatBRL(data.existingDue)}</p>
                </div>

                <div className="bg-gradient-to-br from-violet-50 to-violet-100 dark:from-violet-900/20 dark:to-violet-800/10 rounded-xl p-4 border border-violet-200 dark:border-violet-800">
                    <div className="flex items-center gap-2 mb-2">
                        <UserPlus className="w-4 h-4 text-violet-600" />
                        <span className="text-xs font-semibold text-violet-600 uppercase">Contatos Novos</span>
                    </div>
                    <p className="text-xl font-bold text-violet-900 dark:text-violet-100">{data.newCount}</p>
                    <p className="text-xs text-violet-500 mt-1">{formatBRL(data.newDue)}</p>
                </div>
            </div>

            <div className="bg-gray-50 dark:bg-gray-800/50 rounded-xl p-4 border border-gray-200 dark:border-gray-700">
                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Acumulado Total</h3>
                <div className="grid grid-cols-2 gap-4 text-center">
                    <div>
                        <p className="text-lg font-bold text-emerald-600">{formatBRL(data.allTime.totalDue)}</p>
                        <p className="text-xs text-gray-500">Total Cobrado</p>
                    </div>
                    <div>
                        <p className="text-lg font-bold text-gray-900 dark:text-white">{data.allTime.totalRecords}</p>
                        <p className="text-xs text-gray-500">Total Conversas</p>
                    </div>
                </div>
            </div>

            {data.records.length > 0 && (
                <div>
                    <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Conversas do Mês</h3>
                    <div className="border border-gray-200 dark:border-gray-700 rounded-xl overflow-hidden max-h-96 overflow-y-auto">
                        <table className="w-full text-sm">
                            <thead className="bg-gray-50 dark:bg-gray-800 sticky top-0">
                                <tr>
                                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">Data</th>
                                    <th className="text-left px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">Tipo Contato</th>
                                    <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">Base</th>
                                    <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">%</th>
                                    <th className="text-right px-4 py-2.5 text-xs font-semibold text-gray-500 uppercase">Total</th>
                                </tr>
                            </thead>
                            <tbody>
                                {data.records.slice(0, 200).map((r: any) => (
                                    <tr key={r.id} className="border-t border-gray-100 dark:border-gray-800 hover:bg-gray-50 dark:hover:bg-gray-800/50">
                                        <td className="px-4 py-2 text-gray-600 dark:text-gray-400">
                                            {new Date(r.calculatedAt).toLocaleDateString('pt-BR')}
                                        </td>
                                        <td className="px-4 py-2">
                                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${
                                                r.contactType === 'existing'
                                                    ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                                                    : 'bg-violet-100 text-violet-700 dark:bg-violet-900/30 dark:text-violet-400'
                                            }`}>
                                                {r.contactType === 'existing' ? (
                                                    <><UserCheck className="w-3 h-3" /> Existente</>
                                                ) : (
                                                    <><UserPlus className="w-3 h-3" /> Novo</>
                                                )}
                                            </span>
                                        </td>
                                        <td className="px-4 py-2 text-right font-mono text-gray-900 dark:text-white">
                                            {formatBRL(r.valuePerConversation)}
                                        </td>
                                        <td className="px-4 py-2 text-right text-gray-500">
                                            {r.contactType === 'existing' ? r.percentExisting : r.percentNew}%
                                        </td>
                                        <td className="px-4 py-2 text-right font-mono font-semibold text-emerald-600">
                                            {formatBRL(r.totalDue)}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                </div>
            )}
        </div>
    );
}
