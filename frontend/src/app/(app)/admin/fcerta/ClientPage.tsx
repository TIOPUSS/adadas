'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthHeaders, getUserRole } from '@/lib/auth';
import {
    FlaskConical, Save, Loader2, CheckCircle2, XCircle, ToggleLeft, ToggleRight,
    RefreshCw, AlertTriangle, Clock, Package, RotateCcw, ChevronDown, ChevronUp,
    Wifi, WifiOff, Activity,
} from 'lucide-react';

interface FCConfig {
    fcApiEnabled: boolean;
    fcMode: string;
    fcApiBaseUrl: string;
    fcApiUsername: string;
    fcTenantId: string;
    fcAgentUrl: string;
    fcAgentApiKey: string;
    fcSyncInterval: number;
    fcAutoSyncOrders: boolean;
    fcLastSyncAt: string | null;
    fcLastSyncStatus: string;
    fcLastSyncError: string;
}

interface PendingQuote {
    id: string;
    orderTotal: number | null;
    orderStatus: string;
    fcSyncError: string | null;
    createdAt: string;
    contact: { name: string | null; pushName: string | null };
}

interface SyncedOrder {
    id: string;
    fcOrderId: string;
    fcOrderStatus: string;
    fcSyncedAt: string | null;
    fcSyncError: string | null;
    orderTotal: number | null;
    orderStatus: string;
    paymentStatus: string;
    createdAt: string;
    contact: { name: string | null; pushName: string | null; remoteJid: string | null };
}

interface TestResult {
    success: boolean;
    message: string;
    authenticated?: boolean;
    tenantValid?: boolean;
}

const DEFAULT_CONFIG: FCConfig = {
    fcApiEnabled: false,
    fcMode: 'agent',
    fcApiBaseUrl: 'https://formulacertaprodv2.fagrontech.com.br',
    fcApiUsername: '',
    fcTenantId: '',
    fcAgentUrl: '',
    fcAgentApiKey: '',
    fcSyncInterval: 5,
    fcAutoSyncOrders: true,
    fcLastSyncAt: null,
    fcLastSyncStatus: '',
    fcLastSyncError: '',
};

function fmtDate(d: string | null) {
    if (!d) return '—';
    return new Date(d).toLocaleString('pt-BR');
}

function contactName(c: { name: string | null; pushName: string | null }) {
    return c.pushName || c.name || 'Cliente';
}

function fmtMoney(v: number | null) {
    if (v == null) return '—';
    return `R$ ${v.toFixed(2)}`;
}

function statusBadge(status: string) {
    const map: Record<string, string> = {
        confirmed: 'bg-green-500/15 text-green-400',
        pending: 'bg-yellow-500/15 text-yellow-400',
        cancelled: 'bg-red-500/15 text-red-400',
        synced: 'bg-blue-500/15 text-blue-400',
        failed: 'bg-red-500/15 text-red-400',
        '': 'bg-foreground/10 text-foreground/50',
    };
    return map[status] || 'bg-foreground/10 text-foreground/50';
}

export default function FormulaCertaPage() {
    const router = useRouter();
    const [role, setRole] = useState('');
    const [config, setConfig] = useState<FCConfig>(DEFAULT_CONFIG);
    const [password, setPassword] = useState('');
    const [agentKey, setAgentKey] = useState('');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saveOk, setSaveOk] = useState(false);
    const [testResult, setTestResult] = useState<TestResult | null>(null);
    const [testing, setTesting] = useState(false);
    const [pending, setPending] = useState<PendingQuote[]>([]);
    const [orders, setOrders] = useState<SyncedOrder[]>([]);
    const [syncing, setSyncing] = useState<string | null>(null);
    const [retrying, setRetrying] = useState(false);
    const [checkingStatus, setCheckingStatus] = useState(false);
    const [showOrders, setShowOrders] = useState(false);
    const [error, setError] = useState('');

    useEffect(() => {
        const r = getUserRole() || '';
        setRole(r);
        if (r !== 'ADMIN') { router.replace('/dashboard'); return; }
        loadAll();
    }, []);

    const loadAll = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [cfgRes, pendRes, ordRes] = await Promise.all([
                fetch('/api/fcerta/config', { headers: getAuthHeaders() }),
                fetch('/api/fcerta/pending-sync', { headers: getAuthHeaders() }),
                fetch('/api/fcerta/orders', { headers: getAuthHeaders() }),
            ]);
            if (cfgRes.ok) setConfig(await cfgRes.json());
            if (pendRes.ok) setPending(await pendRes.json());
            if (ordRes.ok) setOrders(await ordRes.json());
        } catch {
            setError('Erro ao carregar dados. Verifique a conexão.');
        } finally {
            setLoading(false);
        }
    }, []);

    const handleSave = async () => {
        setSaving(true);
        setSaveOk(false);
        setError('');
        try {
            const body: any = { ...config };
            if (password) body.fcApiPassword = password;
            if (agentKey) body.fcAgentApiKey = agentKey;
            const res = await fetch('/api/fcerta/config', {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (!res.ok) throw new Error((await res.json()).error || 'Erro ao salvar');
            setPassword('');
            setAgentKey('');
            setSaveOk(true);
            setTimeout(() => setSaveOk(false), 3000);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setSaving(false);
        }
    };

    const handleTest = async () => {
        setTesting(true);
        setTestResult(null);
        try {
            const res = await fetch('/api/fcerta/test-connection', {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            setTestResult(await res.json());
        } catch {
            setTestResult({ success: false, message: 'Erro de rede ao testar conexão' });
        } finally {
            setTesting(false);
        }
    };

    const handleSyncOne = async (quoteId: string) => {
        setSyncing(quoteId);
        try {
            await fetch(`/api/fcerta/sync-order/${quoteId}`, {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            await loadAll();
        } catch {
            setError('Erro ao sincronizar pedido');
        } finally {
            setSyncing(null);
        }
    };

    const handleRetryAll = async () => {
        setRetrying(true);
        try {
            await fetch('/api/fcerta/retry-failed', { method: 'POST', headers: getAuthHeaders() });
            await loadAll();
        } catch {
            setError('Erro ao retentar sincronizações');
        } finally {
            setRetrying(false);
        }
    };

    const handleCheckStatus = async () => {
        setCheckingStatus(true);
        try {
            await fetch('/api/fcerta/check-status', { method: 'POST', headers: getAuthHeaders() });
            await loadAll();
        } catch {
            setError('Erro ao verificar status');
        } finally {
            setCheckingStatus(false);
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="w-8 h-8 animate-spin text-foreground/30" />
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto p-6 space-y-6">
            <div className="flex items-center gap-3 mb-2">
                <div className="w-10 h-10 rounded-xl bg-green-500/15 flex items-center justify-center">
                    <FlaskConical className="w-5 h-5 text-green-400" />
                </div>
                <div>
                    <h1 className="text-xl font-bold">Fórmula Certa</h1>
                    <p className="text-sm text-foreground/50">Integração com o ERP Fórmula Certa / Fagron</p>
                </div>
                <button onClick={loadAll} className="ml-auto p-2 rounded-lg hover:bg-foreground/5 text-foreground/40 hover:text-foreground/70 transition-colors">
                    <RefreshCw className="w-4 h-4" />
                </button>
            </div>

            {error && (
                <div className="flex items-center gap-2 p-3 rounded-lg bg-red-500/10 border border-red-500/20 text-red-400 text-sm">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    {error}
                </div>
            )}

            {/* Seção 1 — Configuração */}
            <div className="rounded-xl border border-foreground/10 bg-foreground/2 overflow-hidden">
                <div className="px-5 py-4 border-b border-foreground/8 flex items-center justify-between">
                    <span className="font-semibold text-sm">Configuração e Conexão</span>
                    <button
                        onClick={() => setConfig(prev => ({ ...prev, fcApiEnabled: !prev.fcApiEnabled }))}
                        className="flex items-center gap-2 text-sm"
                    >
                        {config.fcApiEnabled
                            ? <><ToggleRight className="w-5 h-5 text-green-400" /><span className="text-green-400">Habilitado</span></>
                            : <><ToggleLeft className="w-5 h-5 text-foreground/40" /><span className="text-foreground/40">Desabilitado</span></>}
                    </button>
                </div>

                <div className="p-5 space-y-4">
                    {/* Modo */}
                    <div className="grid grid-cols-2 gap-3">
                        {(['agent', 'cloud'] as const).map(mode => (
                            <button
                                key={mode}
                                onClick={() => setConfig(prev => ({ ...prev, fcMode: mode }))}
                                className={`p-3 rounded-lg border text-sm font-medium text-left transition-colors ${config.fcMode === mode ? 'border-blue-500/50 bg-blue-500/10 text-blue-400' : 'border-foreground/10 hover:border-foreground/20 text-foreground/60'}`}
                            >
                                <div className="font-semibold capitalize">{mode === 'agent' ? 'Agent (Local)' : 'Cloud (Fagron)'}</div>
                                <div className="text-xs text-foreground/40 mt-0.5">
                                    {mode === 'agent' ? 'Conecta ao servidor local da farmácia via FC Agent' : 'Conecta à API Fagron na nuvem'}
                                </div>
                            </button>
                        ))}
                    </div>

                    {config.fcMode === 'agent' ? (
                        <div className="space-y-3">
                            <div>
                                <label className="text-xs text-foreground/50 mb-1 block">URL do FC Agent</label>
                                <input
                                    type="text"
                                    value={config.fcAgentUrl}
                                    onChange={e => setConfig(prev => ({ ...prev, fcAgentUrl: e.target.value }))}
                                    placeholder="https://seu-tunnel.trycloudflare.com"
                                    className="w-full px-3 py-2 rounded-lg bg-background border border-foreground/10 text-sm focus:outline-none focus:border-blue-500/50"
                                />
                            </div>
                            <div>
                                <label className="text-xs text-foreground/50 mb-1 block">API Key do Agent</label>
                                <input
                                    type="password"
                                    value={agentKey}
                                    onChange={e => setAgentKey(e.target.value)}
                                    placeholder="Nova chave (deixe em branco para manter)"
                                    className="w-full px-3 py-2 rounded-lg bg-background border border-foreground/10 text-sm focus:outline-none focus:border-blue-500/50"
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            <div>
                                <label className="text-xs text-foreground/50 mb-1 block">URL Base da API</label>
                                <input
                                    type="text"
                                    value={config.fcApiBaseUrl}
                                    onChange={e => setConfig(prev => ({ ...prev, fcApiBaseUrl: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-lg bg-background border border-foreground/10 text-sm focus:outline-none focus:border-blue-500/50"
                                />
                            </div>
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="text-xs text-foreground/50 mb-1 block">Usuário</label>
                                    <input
                                        type="text"
                                        value={config.fcApiUsername}
                                        onChange={e => setConfig(prev => ({ ...prev, fcApiUsername: e.target.value }))}
                                        className="w-full px-3 py-2 rounded-lg bg-background border border-foreground/10 text-sm focus:outline-none focus:border-blue-500/50"
                                    />
                                </div>
                                <div>
                                    <label className="text-xs text-foreground/50 mb-1 block">Senha</label>
                                    <input
                                        type="password"
                                        value={password}
                                        onChange={e => setPassword(e.target.value)}
                                        placeholder="Nova senha (deixe em branco para manter)"
                                        className="w-full px-3 py-2 rounded-lg bg-background border border-foreground/10 text-sm focus:outline-none focus:border-blue-500/50"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="text-xs text-foreground/50 mb-1 block">Tenant ID no FC</label>
                                <input
                                    type="text"
                                    value={config.fcTenantId}
                                    onChange={e => setConfig(prev => ({ ...prev, fcTenantId: e.target.value }))}
                                    className="w-full px-3 py-2 rounded-lg bg-background border border-foreground/10 text-sm focus:outline-none focus:border-blue-500/50"
                                />
                            </div>
                        </div>
                    )}

                    {/* Sync settings */}
                    <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                            <label className="text-xs text-foreground/50 mb-1 block">Intervalo de polling</label>
                            <select
                                value={config.fcSyncInterval}
                                onChange={e => setConfig(prev => ({ ...prev, fcSyncInterval: Number(e.target.value) }))}
                                className="w-full px-3 py-2 rounded-lg bg-background border border-foreground/10 text-sm focus:outline-none"
                            >
                                {[5, 10, 15, 30, 60].map(v => <option key={v} value={v}>{v} min</option>)}
                            </select>
                        </div>
                        <div className="flex items-end">
                            <button
                                onClick={() => setConfig(prev => ({ ...prev, fcAutoSyncOrders: !prev.fcAutoSyncOrders }))}
                                className="flex items-center gap-2 text-sm p-2 rounded-lg border border-foreground/10 w-full justify-center"
                            >
                                {config.fcAutoSyncOrders
                                    ? <><ToggleRight className="w-4 h-4 text-green-400" /><span className="text-green-400">Auto-sync ativo</span></>
                                    : <><ToggleLeft className="w-4 h-4 text-foreground/40" /><span className="text-foreground/40">Auto-sync inativo</span></>}
                            </button>
                        </div>
                    </div>

                    {/* Ações */}
                    <div className="flex gap-3 pt-1">
                        <button
                            onClick={handleTest}
                            disabled={testing}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg border border-foreground/15 hover:border-foreground/30 text-sm font-medium transition-colors disabled:opacity-50"
                        >
                            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Wifi className="w-4 h-4" />}
                            Testar Conexão
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={saving}
                            className="flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium transition-colors disabled:opacity-50 ml-auto"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saveOk ? <CheckCircle2 className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                            {saveOk ? 'Salvo!' : 'Salvar'}
                        </button>
                    </div>

                    {testResult && (
                        <div className={`flex items-start gap-2 p-3 rounded-lg text-sm ${testResult.success ? 'bg-green-500/10 border border-green-500/20 text-green-400' : 'bg-red-500/10 border border-red-500/20 text-red-400'}`}>
                            {testResult.success ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" /> : <WifiOff className="w-4 h-4 shrink-0 mt-0.5" />}
                            <div>
                                <div className="font-medium">{testResult.success ? 'Conexão estabelecida' : 'Falha na conexão'}</div>
                                <div className="text-xs opacity-80 mt-0.5">{testResult.message}</div>
                            </div>
                        </div>
                    )}
                </div>
            </div>

            {/* Seção 2 — Status da Última Sync */}
            <div className="rounded-xl border border-foreground/10 bg-foreground/2 p-5">
                <div className="flex items-center justify-between mb-4">
                    <span className="font-semibold text-sm flex items-center gap-2"><Activity className="w-4 h-4 text-foreground/40" />Status da Última Sincronização</span>
                    <button
                        onClick={handleCheckStatus}
                        disabled={checkingStatus}
                        className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg border border-foreground/10 hover:border-foreground/25 transition-colors disabled:opacity-50"
                    >
                        {checkingStatus ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                        Verificar status no FC
                    </button>
                </div>
                <div className="grid grid-cols-3 gap-4">
                    <div className="rounded-lg bg-foreground/5 p-3">
                        <div className="text-xs text-foreground/40 mb-1 flex items-center gap-1"><Clock className="w-3 h-3" />Última sync</div>
                        <div className="text-sm font-medium">{fmtDate(config.fcLastSyncAt)}</div>
                    </div>
                    <div className="rounded-lg bg-foreground/5 p-3">
                        <div className="text-xs text-foreground/40 mb-1">Status</div>
                        <span className={`inline-flex items-center gap-1 text-xs px-2 py-0.5 rounded-full font-medium ${statusBadge(config.fcLastSyncStatus)}`}>
                            {config.fcLastSyncStatus === 'success' ? <CheckCircle2 className="w-3 h-3" /> : config.fcLastSyncStatus ? <XCircle className="w-3 h-3" /> : null}
                            {config.fcLastSyncStatus || 'Nunca sincronizado'}
                        </span>
                    </div>
                    <div className="rounded-lg bg-foreground/5 p-3">
                        <div className="text-xs text-foreground/40 mb-1">Erro</div>
                        <div className="text-xs text-red-400 truncate">{config.fcLastSyncError || '—'}</div>
                    </div>
                </div>
            </div>

            {/* Seção 3 — Pedidos Pendentes */}
            <div className="rounded-xl border border-foreground/10 bg-foreground/2 overflow-hidden">
                <div className="px-5 py-4 border-b border-foreground/8 flex items-center justify-between">
                    <span className="font-semibold text-sm flex items-center gap-2">
                        <Package className="w-4 h-4 text-foreground/40" />
                        Pedidos Pendentes de Sync
                        {pending.length > 0 && <span className="ml-1 px-1.5 py-0.5 rounded-full bg-red-500/15 text-red-400 text-xs font-bold">{pending.length}</span>}
                    </span>
                    {pending.length > 0 && (
                        <button
                            onClick={handleRetryAll}
                            disabled={retrying}
                            className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-orange-500/15 hover:bg-orange-500/25 text-orange-400 transition-colors disabled:opacity-50"
                        >
                            {retrying ? <Loader2 className="w-3 h-3 animate-spin" /> : <RotateCcw className="w-3 h-3" />}
                            Retentar todos
                        </button>
                    )}
                </div>

                {pending.length === 0 ? (
                    <div className="p-8 text-center text-sm text-foreground/30">
                        <CheckCircle2 className="w-8 h-8 mx-auto mb-2 opacity-30" />
                        Nenhum pedido pendente de sincronização
                    </div>
                ) : (
                    <div className="divide-y divide-foreground/5">
                        {pending.map(q => (
                            <div key={q.id} className="flex items-center gap-4 px-5 py-3">
                                <div className="flex-1 min-w-0">
                                    <div className="text-sm font-medium truncate">{contactName(q.contact)}</div>
                                    <div className="text-xs text-foreground/40">{fmtDate(q.createdAt)}</div>
                                    {q.fcSyncError && <div className="text-xs text-red-400 truncate mt-0.5">{q.fcSyncError}</div>}
                                </div>
                                <div className="text-sm font-medium text-right shrink-0">{fmtMoney(q.orderTotal)}</div>
                                <button
                                    onClick={() => handleSyncOne(q.id)}
                                    disabled={syncing === q.id}
                                    className="flex items-center gap-1.5 text-xs px-3 py-1.5 rounded-lg bg-blue-500/15 hover:bg-blue-500/25 text-blue-400 transition-colors disabled:opacity-50 shrink-0"
                                >
                                    {syncing === q.id ? <Loader2 className="w-3 h-3 animate-spin" /> : <RefreshCw className="w-3 h-3" />}
                                    Sincronizar
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* Seção 4 — Histórico */}
            <div className="rounded-xl border border-foreground/10 bg-foreground/2 overflow-hidden">
                <button
                    className="w-full px-5 py-4 border-b border-foreground/8 flex items-center justify-between text-left"
                    onClick={() => setShowOrders(v => !v)}
                >
                    <span className="font-semibold text-sm flex items-center gap-2">
                        <Activity className="w-4 h-4 text-foreground/40" />
                        Histórico de Sincronizações
                        {orders.length > 0 && <span className="text-xs text-foreground/40 font-normal">({orders.length} pedidos)</span>}
                    </span>
                    {showOrders ? <ChevronUp className="w-4 h-4 text-foreground/30" /> : <ChevronDown className="w-4 h-4 text-foreground/30" />}
                </button>

                {showOrders && (
                    orders.length === 0 ? (
                        <div className="p-8 text-center text-sm text-foreground/30">Nenhum pedido sincronizado ainda</div>
                    ) : (
                        <div className="overflow-x-auto">
                            <table className="w-full text-sm">
                                <thead>
                                    <tr className="border-b border-foreground/8">
                                        <th className="text-left px-5 py-3 text-xs text-foreground/40 font-medium">Cliente</th>
                                        <th className="text-left px-4 py-3 text-xs text-foreground/40 font-medium">FC Order ID</th>
                                        <th className="text-right px-4 py-3 text-xs text-foreground/40 font-medium">Valor</th>
                                        <th className="text-left px-4 py-3 text-xs text-foreground/40 font-medium">Status FC</th>
                                        <th className="text-left px-4 py-3 text-xs text-foreground/40 font-medium">Sincronizado em</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-foreground/5">
                                    {orders.map(o => (
                                        <tr key={o.id} className="hover:bg-foreground/2">
                                            <td className="px-5 py-3">
                                                <div className="font-medium truncate max-w-[140px]">{contactName(o.contact)}</div>
                                                <div className="text-xs text-foreground/40">{fmtDate(o.createdAt)}</div>
                                            </td>
                                            <td className="px-4 py-3">
                                                <span className="font-mono text-xs bg-foreground/8 px-1.5 py-0.5 rounded">{o.fcOrderId || '—'}</span>
                                            </td>
                                            <td className="px-4 py-3 text-right font-medium">{fmtMoney(o.orderTotal)}</td>
                                            <td className="px-4 py-3">
                                                <span className={`inline-block text-xs px-2 py-0.5 rounded-full ${statusBadge(o.fcOrderStatus)}`}>
                                                    {o.fcOrderStatus || 'synced'}
                                                </span>
                                                {o.fcSyncError && <div className="text-xs text-red-400 truncate max-w-[160px] mt-0.5">{o.fcSyncError}</div>}
                                            </td>
                                            <td className="px-4 py-3 text-xs text-foreground/50">{fmtDate(o.fcSyncedAt)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )
                )}
            </div>
        </div>
    );
}
