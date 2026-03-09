'use client';

import { useState, useEffect, useCallback } from 'react';
import {
    RefreshCw, Database, Server, HardDrive, MessageSquare,
    CheckCircle, XCircle, AlertTriangle, Clock, Building2,
    Loader2, Wifi, WifiOff, Shield, Cpu, Activity
} from 'lucide-react';
import { superadminFetch } from '@/lib/superadmin-auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';

interface SaudeDoSistema {
    status: string;
    timestamp: string;
    uptime: number;
    database: string;
    tenants: { active: number; blocked: number; total: number };
    messages24h: number;
    topTenants24h: { tenantId: string; tenantName: string; messageCount: number }[];
    messageQueue: {
        ready: boolean;
        inbound: { queued: number; active: number; failed: number };
        outbound: { queued: number; active: number; failed: number };
        dedupCacheSize: number;
    };
    memory: { rss: number; heapUsed: number; heapTotal: number };
    disk: { files: number; totalBytes: number; totalMB: string } | null;
}

function formatarTempo(segundos: number): string {
    const dias = Math.floor(segundos / 86400);
    const horas = Math.floor((segundos % 86400) / 3600);
    const minutos = Math.floor((segundos % 3600) / 60);
    const segs = Math.floor(segundos % 60);
    if (dias > 0) return `${dias} dia${dias > 1 ? 's' : ''}, ${horas}h ${minutos}min`;
    if (horas > 0) return `${horas}h ${minutos}min`;
    if (minutos > 0) return `${minutos}min ${segs}s`;
    return `${segs}s`;
}

function Indicador({ ok, aviso, label }: { ok: boolean; aviso?: boolean; label: string }) {
    const cor = ok
        ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'
        : aviso
            ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
            : 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300';
    const Icone = ok ? CheckCircle : aviso ? AlertTriangle : XCircle;
    return (
        <span data-testid={`indicador-${label.toLowerCase().replace(/\s/g, '-')}`} className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-semibold ${cor}`}>
            <Icone className="w-3.5 h-3.5" />
            {label}
        </span>
    );
}

function BarraProgresso({ valor, maximo, label, unidade, corAlerta }: { valor: number; maximo: number; label: string; unidade: string; corAlerta?: number }) {
    const porcentagem = Math.min((valor / maximo) * 100, 100);
    const emAlerta = corAlerta !== undefined && valor >= corAlerta;
    return (
        <div>
            <div className="flex justify-between text-sm mb-1.5">
                <span className="text-gray-600 dark:text-gray-400">{label}</span>
                <span className={`font-semibold ${emAlerta ? 'text-amber-600 dark:text-amber-400' : 'text-gray-900 dark:text-white'}`}>
                    {valor} {unidade} <span className="font-normal text-gray-400">/ {maximo} {unidade}</span>
                </span>
            </div>
            <div className="h-2.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden">
                <div
                    className={`h-full rounded-full transition-all duration-500 ${emAlerta ? 'bg-amber-500' : porcentagem > 80 ? 'bg-amber-500' : 'bg-blue-500'}`}
                    style={{ width: `${Math.max(porcentagem, 1)}%` }}
                />
            </div>
        </div>
    );
}

export default function PaginaSistema() {
    const [saude, setSaude] = useState<SaudeDoSistema | null>(null);
    const [carregando, setCarregando] = useState(true);
    const [erro, setErro] = useState<string | null>(null);
    const [ultimaAtualizacao, setUltimaAtualizacao] = useState<Date | null>(null);
    const [atualizando, setAtualizando] = useState(false);

    const buscarSaude = useCallback(async (manual = false) => {
        if (manual) setAtualizando(true);
        try {
            const res = await superadminFetch('/api/superadmin/system/health');
            if (!res.ok) throw new Error('Falha ao buscar dados');
            const dados = await res.json();
            setSaude(dados);
            setUltimaAtualizacao(new Date());
            setErro(null);
        } catch (err: any) {
            setErro(err.message);
        } finally {
            setCarregando(false);
            setAtualizando(false);
        }
    }, []);

    useEffect(() => {
        buscarSaude();
        const intervalo = setInterval(() => buscarSaude(), 30_000);
        return () => clearInterval(intervalo);
    }, [buscarSaude]);

    if (carregando) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
                <SuperAdminHeader />
                <div className="flex items-center justify-center py-32">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                </div>
            </div>
        );
    }

    if (erro || !saude) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
                <SuperAdminHeader />
                <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
                    <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl p-6 text-center">
                        <XCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
                        <p className="text-red-700 dark:text-red-300 font-semibold">Erro ao carregar dados do sistema</p>
                        <p className="text-red-600 dark:text-red-400 text-sm mt-1">{erro}</p>
                        <button onClick={() => buscarSaude(true)} className="mt-4 px-4 py-2 bg-red-600 hover:bg-red-700 text-white rounded-lg text-sm">
                            Tentar novamente
                        </button>
                    </div>
                </div>
            </div>
        );
    }

    const bancoOk = saude.database === 'connected';
    const filaOk = saude.messageQueue.ready;
    const sistemaOk = saude.status === 'ok';
    const memoriaUsadaPct = Math.round((saude.memory.heapUsed / saude.memory.heapTotal) * 100);
    const temFalhas = saude.messageQueue.inbound.failed > 0 || saude.messageQueue.outbound.failed > 0;
    const msgsNaFila = saude.messageQueue.inbound.queued + saude.messageQueue.outbound.queued;
    const msgsAtivas = saude.messageQueue.inbound.active + saude.messageQueue.outbound.active;

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
            <SuperAdminHeader />
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">

                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                            <Activity className="w-6 h-6 text-blue-500" />
                            Saúde do Sistema
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-gray-400 mt-0.5">
                            Atualiza automaticamente a cada 30 segundos
                            {ultimaAtualizacao && ` — Última: ${ultimaAtualizacao.toLocaleTimeString('pt-BR')}`}
                        </p>
                    </div>
                    <button
                        data-testid="button-atualizar"
                        onClick={() => buscarSaude(true)}
                        disabled={atualizando}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-50 text-white rounded-lg text-sm font-medium transition-colors"
                    >
                        <RefreshCw className={`w-4 h-4 ${atualizando ? 'animate-spin' : ''}`} />
                        Atualizar
                    </button>
                </div>

                <div data-testid="barra-status" className="flex flex-wrap gap-3 bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-4">
                    <Indicador ok={bancoOk} label={bancoOk ? 'Banco de Dados OK' : 'Banco de Dados com Erro'} />
                    <Indicador ok={filaOk} label={filaOk ? 'Fila de Mensagens OK' : 'Fila de Mensagens Offline'} />
                    <Indicador ok={sistemaOk} label={sistemaOk ? 'Sistema Operacional' : 'Sistema com Problemas'} />
                    {temFalhas && <Indicador ok={false} aviso label={`${saude.messageQueue.inbound.failed + saude.messageQueue.outbound.failed} mensagens com falha`} />}
                    <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium bg-gray-100 text-gray-700 dark:bg-gray-800 dark:text-gray-300">
                        <Clock className="w-3.5 h-3.5" />
                        Ligado há {formatarTempo(saude.uptime)}
                    </span>
                </div>

                <div data-testid="cards-resumo" className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5">
                        <div className="flex items-center gap-2 mb-2">
                            <Building2 className="w-4 h-4 text-green-500" />
                            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Empresas Ativas</span>
                        </div>
                        <p data-testid="text-empresas-ativas" className="text-3xl font-bold text-gray-900 dark:text-white">{saude.tenants.active}</p>
                        {saude.tenants.blocked > 0 && (
                            <p className="text-xs text-red-500 mt-1">{saude.tenants.blocked} bloqueada{saude.tenants.blocked > 1 ? 's' : ''}</p>
                        )}
                    </div>
                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5">
                        <div className="flex items-center gap-2 mb-2">
                            <MessageSquare className="w-4 h-4 text-blue-500" />
                            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Mensagens (24h)</span>
                        </div>
                        <p data-testid="text-msgs-24h" className="text-3xl font-bold text-gray-900 dark:text-white">{saude.messages24h.toLocaleString('pt-BR')}</p>
                    </div>
                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5">
                        <div className="flex items-center gap-2 mb-2">
                            <Cpu className="w-4 h-4 text-purple-500" />
                            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Uso de Memória</span>
                        </div>
                        <p data-testid="text-memoria" className="text-3xl font-bold text-gray-900 dark:text-white">{memoriaUsadaPct}%</p>
                        <p className="text-xs text-gray-500 mt-1">{saude.memory.heapUsed} MB de {saude.memory.heapTotal} MB</p>
                    </div>
                    <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5">
                        <div className="flex items-center gap-2 mb-2">
                            <Clock className="w-4 h-4 text-cyan-500" />
                            <span className="text-xs font-medium text-gray-500 dark:text-gray-400 uppercase">Tempo Ligado</span>
                        </div>
                        <p data-testid="text-uptime" className="text-3xl font-bold text-gray-900 dark:text-white">{formatarTempo(saude.uptime)}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div data-testid="card-memoria" className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5 space-y-4">
                        <div className="flex items-center gap-2">
                            <Server className="w-5 h-5 text-blue-500" />
                            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Recursos do Servidor</h2>
                        </div>
                        <BarraProgresso
                            label="Memória em uso"
                            valor={saude.memory.heapUsed}
                            maximo={saude.memory.heapTotal}
                            unidade="MB"
                            corAlerta={saude.memory.heapTotal * 0.85}
                        />
                        <BarraProgresso
                            label="Memória total alocada"
                            valor={saude.memory.rss}
                            maximo={512}
                            unidade="MB"
                            corAlerta={400}
                        />
                        <div className="pt-2 border-t border-gray-100 dark:border-gray-800">
                            <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
                                <Database className="w-3.5 h-3.5" />
                                <span>Banco de dados: <strong className={bancoOk ? 'text-emerald-600 dark:text-emerald-400' : 'text-red-600'}>{bancoOk ? 'Conectado' : 'Desconectado'}</strong></span>
                            </div>
                        </div>
                    </div>

                    <div data-testid="card-fila" className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5">
                        <div className="flex items-center justify-between mb-4">
                            <div className="flex items-center gap-2">
                                <MessageSquare className="w-5 h-5 text-emerald-500" />
                                <h2 className="text-base font-semibold text-gray-900 dark:text-white">Fila de Mensagens</h2>
                            </div>
                            <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs font-medium ${filaOk ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-300' : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-300'}`}>
                                {filaOk ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                                {filaOk ? 'Online' : 'Offline'}
                            </span>
                        </div>
                        {filaOk ? (
                            <div className="space-y-3">
                                <div className="grid grid-cols-3 gap-3">
                                    <div className="text-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                        <p className="text-xl font-bold text-gray-900 dark:text-white">{msgsNaFila}</p>
                                        <p className="text-xs text-gray-500 mt-0.5">Aguardando</p>
                                    </div>
                                    <div className="text-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                        <p className="text-xl font-bold text-blue-600 dark:text-blue-400">{msgsAtivas}</p>
                                        <p className="text-xs text-gray-500 mt-0.5">Processando</p>
                                    </div>
                                    <div className="text-center p-3 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                        <p className={`text-xl font-bold ${temFalhas ? 'text-red-600 dark:text-red-400' : 'text-gray-900 dark:text-white'}`}>
                                            {saude.messageQueue.inbound.failed + saude.messageQueue.outbound.failed}
                                        </p>
                                        <p className="text-xs text-gray-500 mt-0.5">Com falha</p>
                                    </div>
                                </div>
                                <div className="pt-3 border-t border-gray-100 dark:border-gray-800 space-y-2">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-gray-600 dark:text-gray-400">Recebidas (entrada)</span>
                                        <span className="text-gray-900 dark:text-white font-medium">
                                            {saude.messageQueue.inbound.queued} na fila, {saude.messageQueue.inbound.active} ativa{saude.messageQueue.inbound.active !== 1 ? 's' : ''}
                                        </span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-gray-600 dark:text-gray-400">Enviadas (saída)</span>
                                        <span className="text-gray-900 dark:text-white font-medium">
                                            {saude.messageQueue.outbound.queued} na fila, {saude.messageQueue.outbound.active} ativa{saude.messageQueue.outbound.active !== 1 ? 's' : ''}
                                        </span>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                                <WifiOff className="w-8 h-8 mb-2" />
                                <p className="text-sm">A fila de mensagens não está disponível</p>
                            </div>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div data-testid="card-top-empresas" className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5">
                        <div className="flex items-center gap-2 mb-4">
                            <Building2 className="w-5 h-5 text-amber-500" />
                            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Empresas Mais Ativas (24h)</h2>
                        </div>
                        {saude.topTenants24h.length === 0 ? (
                            <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                                <MessageSquare className="w-8 h-8 mb-2 opacity-30" />
                                <p className="text-sm">Nenhuma mensagem nas últimas 24 horas</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {saude.topTenants24h.map((t, i) => {
                                    const maxMsgs = saude.topTenants24h[0]?.messageCount || 1;
                                    const pct = (t.messageCount / maxMsgs) * 100;
                                    return (
                                        <div key={t.tenantId} data-testid={`row-top-${i}`}>
                                            <div className="flex items-center justify-between mb-1">
                                                <div className="flex items-center gap-2">
                                                    <span className="w-5 h-5 rounded-full bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 text-xs flex items-center justify-center font-bold">
                                                        {i + 1}
                                                    </span>
                                                    <span className="text-sm text-gray-700 dark:text-gray-200 truncate">{t.tenantName}</span>
                                                </div>
                                                <span className="text-sm font-semibold text-gray-900 dark:text-white">{t.messageCount.toLocaleString('pt-BR')} msgs</span>
                                            </div>
                                            <div className="h-1.5 bg-gray-100 dark:bg-gray-700 rounded-full overflow-hidden ml-7">
                                                <div className="h-full bg-blue-500 rounded-full" style={{ width: `${pct}%` }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    <div data-testid="card-armazenamento" className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-5">
                        <div className="flex items-center gap-2 mb-4">
                            <HardDrive className="w-5 h-5 text-indigo-500" />
                            <h2 className="text-base font-semibold text-gray-900 dark:text-white">Armazenamento de Arquivos</h2>
                        </div>
                        {saude.disk ? (
                            <div className="space-y-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="text-center p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                        <p className="text-2xl font-bold text-gray-900 dark:text-white">{saude.disk.files.toLocaleString('pt-BR')}</p>
                                        <p className="text-xs text-gray-500 mt-1">Arquivos salvos</p>
                                    </div>
                                    <div className="text-center p-4 bg-gray-50 dark:bg-gray-800 rounded-lg">
                                        <p className={`text-2xl font-bold ${parseFloat(saude.disk.totalMB) > 500 ? 'text-amber-600' : 'text-gray-900 dark:text-white'}`}>
                                            {saude.disk.totalMB} MB
                                        </p>
                                        <p className="text-xs text-gray-500 mt-1">Espaço utilizado</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2 text-xs text-gray-500 dark:text-gray-400 bg-gray-50 dark:bg-gray-800 rounded-lg p-3">
                                    <Shield className="w-3.5 h-3.5 flex-shrink-0" />
                                    <span>Limpeza automática diária — arquivos de mídia com mais de 7 dias são removidos automaticamente.</span>
                                </div>
                            </div>
                        ) : (
                            <div className="flex flex-col items-center justify-center py-8 text-gray-400">
                                <HardDrive className="w-8 h-8 mb-2 opacity-30" />
                                <p className="text-sm">Dados de armazenamento não disponíveis</p>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
}
