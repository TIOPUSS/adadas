'use client';

import { useState, useEffect, useCallback } from 'react';
import {
    Download, Copy, CheckCircle, XCircle, AlertTriangle,
    Loader2, Server, Database, RefreshCw, Terminal,
    ExternalLink, Wifi, WifiOff, Monitor
} from 'lucide-react';
import { superadminFetch } from '@/lib/superadmin-auth';

interface TenantFCStatus {
    tenantId: string;
    tenantName: string;
    fcEnabled: boolean;
    fcMode: string | null;
    fcAgentUrl: string | null;
    agentOnline: boolean | null;
    firebirdConnected: boolean | null;
    lastSync: string | null;
    productCount: number;
}

export default function PaginaFCAgent() {
    const [tenants, setTenants] = useState<TenantFCStatus[]>([]);
    const [carregando, setCarregando] = useState(true);
    const [copiado, setCopiado] = useState<string | null>(null);
    const [testando, setTestando] = useState<string | null>(null);

    const baseUrl = typeof window !== 'undefined' ? window.location.origin : '';
    const downloadUrlPS1 = `${baseUrl}/dl/install-fc.ps1`;
    const downloadUrlSH = `${baseUrl}/dl/install-fc.sh`;
    const comandoWindows = `irm ${downloadUrlPS1} | iex`;
    const comandoLinux = `curl -sSL ${downloadUrlSH} | bash`;

    const buscarTenants = useCallback(async () => {
        try {
            const res = await superadminFetch('/api/superadmin/fc-agent/status');
            if (res.ok) {
                const dados = await res.json();
                setTenants(dados.tenants || []);
            }
        } catch {
        } finally {
            setCarregando(false);
        }
    }, []);

    useEffect(() => {
        buscarTenants();
    }, [buscarTenants]);

    const copiar = async (texto: string, id: string) => {
        try {
            await navigator.clipboard.writeText(texto);
            setCopiado(id);
            setTimeout(() => setCopiado(null), 2000);
        } catch {
        }
    };

    const testarConexao = async (tenantId: string) => {
        setTestando(tenantId);
        try {
            const res = await superadminFetch(`/api/superadmin/fc-agent/test/${tenantId}`, { method: 'POST' });
            const dados = await res.json();
            setTenants(prev => prev.map(t =>
                t.tenantId === tenantId
                    ? { ...t, agentOnline: dados.success, firebirdConnected: dados.firebirdConnected ?? null }
                    : t
            ));
        } catch {
        } finally {
            setTestando(null);
        }
    };

    return (
        <div className="space-y-6">
            <div>
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2" data-testid="text-fc-agent-title">
                    <Server className="w-6 h-6 text-blue-500" />
                    FC Agent - Formula Certa
                </h1>
                <p className="text-sm text-gray-500 dark:text-gray-400 mt-1">
                    Agente de conexao com o banco Firebird do Formula Certa. Instale na VM do cliente.
                </p>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700/50 p-6">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-lg bg-blue-500/10 flex items-center justify-center">
                            <Monitor className="w-5 h-5 text-blue-500" />
                        </div>
                        <div>
                            <h2 className="font-semibold text-gray-900 dark:text-white" data-testid="text-windows-install">Instalar no Windows</h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">PowerShell como Administrador</p>
                        </div>
                    </div>

                    <div className="bg-gray-900 rounded-lg p-4 mb-3">
                        <div className="flex items-center justify-between gap-2">
                            <code className="text-green-400 text-sm font-mono break-all" data-testid="text-windows-command">
                                {comandoWindows}
                            </code>
                            <button
                                onClick={() => copiar(comandoWindows, 'win')}
                                className="shrink-0 p-2 rounded-md hover:bg-gray-700 transition-colors"
                                data-testid="button-copy-windows"
                            >
                                {copiado === 'win' ? (
                                    <CheckCircle className="w-4 h-4 text-green-400" />
                                ) : (
                                    <Copy className="w-4 h-4 text-gray-400" />
                                )}
                            </button>
                        </div>
                    </div>

                    <a
                        href={downloadUrlPS1}
                        download
                        className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-sm font-medium transition-colors"
                        data-testid="link-download-ps1"
                    >
                        <Download className="w-4 h-4" />
                        Baixar install-fc.ps1
                    </a>

                    <div className="mt-4 text-xs text-gray-500 dark:text-gray-400 space-y-1">
                        <p className="flex items-center gap-1"><Terminal className="w-3 h-3" /> Abra o PowerShell como Administrador</p>
                        <p className="flex items-center gap-1"><Terminal className="w-3 h-3" /> Cole o comando acima e pressione Enter</p>
                        <p className="flex items-center gap-1"><Terminal className="w-3 h-3" /> O script instala tudo automaticamente</p>
                    </div>
                </div>

                <div className="bg-white dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700/50 p-6">
                    <div className="flex items-center gap-3 mb-4">
                        <div className="w-10 h-10 rounded-lg bg-orange-500/10 flex items-center justify-center">
                            <Terminal className="w-5 h-5 text-orange-500" />
                        </div>
                        <div>
                            <h2 className="font-semibold text-gray-900 dark:text-white" data-testid="text-linux-install">Instalar no Linux</h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Terminal como root ou sudo</p>
                        </div>
                    </div>

                    <div className="bg-gray-900 rounded-lg p-4 mb-3">
                        <div className="flex items-center justify-between gap-2">
                            <code className="text-green-400 text-sm font-mono break-all" data-testid="text-linux-command">
                                {comandoLinux}
                            </code>
                            <button
                                onClick={() => copiar(comandoLinux, 'linux')}
                                className="shrink-0 p-2 rounded-md hover:bg-gray-700 transition-colors"
                                data-testid="button-copy-linux"
                            >
                                {copiado === 'linux' ? (
                                    <CheckCircle className="w-4 h-4 text-green-400" />
                                ) : (
                                    <Copy className="w-4 h-4 text-gray-400" />
                                )}
                            </button>
                        </div>
                    </div>

                    <a
                        href={downloadUrlSH}
                        download
                        className="inline-flex items-center gap-2 px-4 py-2 bg-orange-600 hover:bg-orange-700 text-white rounded-lg text-sm font-medium transition-colors"
                        data-testid="link-download-sh"
                    >
                        <Download className="w-4 h-4" />
                        Baixar install-fc.sh
                    </a>

                    <div className="mt-4 text-xs text-gray-500 dark:text-gray-400 space-y-1">
                        <p className="flex items-center gap-1"><Terminal className="w-3 h-3" /> Acesse a VPS via SSH</p>
                        <p className="flex items-center gap-1"><Terminal className="w-3 h-3" /> Cole o comando acima e pressione Enter</p>
                        <p className="flex items-center gap-1"><Terminal className="w-3 h-3" /> Use PM2 para manter rodando: <code className="bg-gray-800 px-1 rounded">pm2 start /opt/fc-agent/dist/index.js --name fc-agent</code></p>
                    </div>
                </div>
            </div>

            <div className="bg-white dark:bg-gray-800/50 rounded-xl border border-gray-200 dark:border-gray-700/50 p-6">
                <div className="flex items-center justify-between mb-4">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-lg bg-emerald-500/10 flex items-center justify-center">
                            <Database className="w-5 h-5 text-emerald-500" />
                        </div>
                        <div>
                            <h2 className="font-semibold text-gray-900 dark:text-white" data-testid="text-tenants-status">Status por Empresa</h2>
                            <p className="text-xs text-gray-500 dark:text-gray-400">Empresas com Formula Certa configurado</p>
                        </div>
                    </div>
                    <button
                        onClick={() => { setCarregando(true); buscarTenants(); }}
                        disabled={carregando}
                        className="p-2 rounded-lg hover:bg-gray-100 dark:hover:bg-gray-700 transition-colors disabled:opacity-50"
                        data-testid="button-refresh-status"
                    >
                        <RefreshCw className={`w-4 h-4 text-gray-500 ${carregando ? 'animate-spin' : ''}`} />
                    </button>
                </div>

                {carregando ? (
                    <div className="flex items-center justify-center py-8">
                        <Loader2 className="w-6 h-6 animate-spin text-blue-500" />
                    </div>
                ) : tenants.length === 0 ? (
                    <div className="text-center py-8 text-gray-500 dark:text-gray-400">
                        <Server className="w-10 h-10 mx-auto mb-2 opacity-30" />
                        <p className="text-sm">Nenhuma empresa com Formula Certa configurado</p>
                    </div>
                ) : (
                    <div className="space-y-3">
                        {tenants.map((t) => (
                            <div
                                key={t.tenantId}
                                className="flex items-center justify-between p-4 rounded-lg border border-gray-100 dark:border-gray-700/50 bg-gray-50 dark:bg-gray-800/30"
                                data-testid={`card-tenant-fc-${t.tenantId}`}
                            >
                                <div className="flex items-center gap-3 min-w-0">
                                    <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                                        t.agentOnline === true ? 'bg-emerald-500' :
                                        t.agentOnline === false ? 'bg-red-500' :
                                        'bg-gray-300 dark:bg-gray-600'
                                    }`} />
                                    <div className="min-w-0">
                                        <p className="font-medium text-sm text-gray-900 dark:text-white truncate" data-testid={`text-tenant-name-${t.tenantId}`}>
                                            {t.tenantName}
                                        </p>
                                        <div className="flex items-center gap-3 text-xs text-gray-500 dark:text-gray-400 mt-0.5">
                                            <span className="flex items-center gap-1">
                                                {t.fcMode === 'agent' ? <Server className="w-3 h-3" /> :
                                                 t.fcMode === 'firebird' ? <Database className="w-3 h-3" /> :
                                                 <ExternalLink className="w-3 h-3" />}
                                                {t.fcMode || 'N/A'}
                                            </span>
                                            {t.fcAgentUrl && (
                                                <span className="truncate max-w-[200px]">{t.fcAgentUrl}</span>
                                            )}
                                            {t.productCount > 0 && (
                                                <span>{t.productCount} insumos</span>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 shrink-0">
                                    {t.agentOnline === true && (
                                        <span className="inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-900/20 px-2 py-1 rounded-full">
                                            <Wifi className="w-3 h-3" /> Online
                                        </span>
                                    )}
                                    {t.agentOnline === false && (
                                        <span className="inline-flex items-center gap-1 text-xs text-red-600 dark:text-red-400 bg-red-50 dark:bg-red-900/20 px-2 py-1 rounded-full">
                                            <WifiOff className="w-3 h-3" /> Offline
                                        </span>
                                    )}
                                    {!t.fcEnabled && (
                                        <span className="inline-flex items-center gap-1 text-xs text-gray-500 bg-gray-100 dark:bg-gray-700 px-2 py-1 rounded-full">
                                            <AlertTriangle className="w-3 h-3" /> Desativado
                                        </span>
                                    )}
                                    <button
                                        onClick={() => testarConexao(t.tenantId)}
                                        disabled={testando === t.tenantId || !t.fcEnabled}
                                        className="p-1.5 rounded-lg hover:bg-gray-200 dark:hover:bg-gray-600 transition-colors disabled:opacity-40"
                                        title="Testar conexao"
                                        data-testid={`button-test-${t.tenantId}`}
                                    >
                                        {testando === t.tenantId ? (
                                            <Loader2 className="w-4 h-4 animate-spin text-blue-500" />
                                        ) : (
                                            <RefreshCw className="w-4 h-4 text-gray-400" />
                                        )}
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            <div className="bg-blue-50 dark:bg-blue-900/20 border border-blue-200 dark:border-blue-800/50 rounded-xl p-5">
                <h3 className="font-semibold text-blue-800 dark:text-blue-300 text-sm mb-2">Como funciona</h3>
                <ol className="text-sm text-blue-700 dark:text-blue-400 space-y-1.5 list-decimal list-inside">
                    <li>Instale o FC Agent na VM onde o Formula Certa esta instalado (Windows ou Linux)</li>
                    <li>O script configura tudo automaticamente: Node.js, dependencias, conexao Firebird</li>
                    <li>Apos instalar, o Agent roda na porta 3002 e expoe a API de consulta</li>
                    <li>Configure a URL do Agent na empresa (ex: <code className="bg-blue-100 dark:bg-blue-900/40 px-1 rounded">http://IP-DA-VM:3002</code>)</li>
                    <li>O Acelera CRM consulta insumos, precos e estoque diretamente pelo Agent</li>
                </ol>
            </div>
        </div>
    );
}
