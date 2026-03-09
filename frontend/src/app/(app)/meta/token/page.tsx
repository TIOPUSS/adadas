"use client"

import { useState, useEffect, useCallback } from 'react';
import { getAuthHeaders } from '@/lib/auth';
import { Shield, RefreshCw, Key, CheckCircle, XCircle, AlertTriangle, Clock, Clipboard } from 'lucide-react';

interface TokenStatus {
    configured: boolean;
    valid: boolean;
    message: string;
    type?: string;
    scopes?: string[];
    expiresAt?: string | null;
    isNeverExpires?: boolean;
    isExpired?: boolean;
    appId?: string;
    user?: string;
    tokenType?: string;
    granularScopes?: any[];
}

export default function MetaTokenPage() {
    const [status, setStatus] = useState<TokenStatus | null>(null);
    const [loading, setLoading] = useState(true);
    const [exchanging, setExchanging] = useState(false);
    const [updating, setUpdating] = useState(false);
    const [newToken, setNewToken] = useState('');
    const [showTokenInput, setShowTokenInput] = useState(false);
    const [result, setResult] = useState<{ type: 'success' | 'error'; message: string } | null>(null);

    const fetchStatus = useCallback(async () => {
        try {
            setLoading(true);
            const res = await fetch('/api/meta/token/status', { headers: getAuthHeaders() });
            if (res.ok) {
                setStatus(await res.json());
            }
        } catch (err) {
            console.error('Erro ao buscar status:', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchStatus();
    }, [fetchStatus]);

    const handleExchange = async () => {
        setExchanging(true);
        setResult(null);
        try {
            const res = await fetch('/api/meta/token/exchange', {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setResult({ type: 'success', message: data.message });
                fetchStatus();
            } else {
                setResult({ type: 'error', message: data.error || 'Erro ao trocar token' });
            }
        } catch (err) {
            setResult({ type: 'error', message: 'Erro de conexão' });
        } finally {
            setExchanging(false);
        }
    };

    const handleUpdate = async () => {
        if (!newToken.trim()) return;
        setUpdating(true);
        setResult(null);
        try {
            const res = await fetch('/api/meta/token/update', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: newToken.trim() }),
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setResult({ type: 'success', message: data.message });
                setNewToken('');
                setShowTokenInput(false);
                fetchStatus();
            } else {
                setResult({ type: 'error', message: data.error || 'Erro ao atualizar token' });
            }
        } catch (err) {
            setResult({ type: 'error', message: 'Erro de conexão' });
        } finally {
            setUpdating(false);
        }
    };

    const getStatusIcon = () => {
        if (!status) return <Clock className="w-8 h-8 text-gray-400" />;
        if (!status.configured) return <XCircle className="w-8 h-8 text-gray-400" />;
        if (status.valid) return <CheckCircle className="w-8 h-8 text-green-500" />;
        if (status.isExpired) return <XCircle className="w-8 h-8 text-red-500" />;
        return <AlertTriangle className="w-8 h-8 text-yellow-500" />;
    };

    const getStatusColor = () => {
        if (!status?.configured) return 'bg-gray-50 border-gray-200 dark:bg-gray-800 dark:border-gray-700';
        if (status.valid) return 'bg-green-50 border-green-200 dark:bg-green-900/20 dark:border-green-800';
        return 'bg-red-50 border-red-200 dark:bg-red-900/20 dark:border-red-800';
    };

    return (
        <div className="p-6 max-w-3xl mx-auto space-y-6">
            <div className="flex items-center gap-3 mb-2">
                <Shield className="w-7 h-7 text-blue-600" />
                <h1 className="text-2xl font-bold text-gray-900 dark:text-white">Token Meta WhatsApp</h1>
            </div>
            <p className="text-gray-500 dark:text-gray-400">
                Gerencie o token de acesso da API Meta WhatsApp Business.
            </p>

            {loading ? (
                <div className="flex items-center justify-center py-12">
                    <RefreshCw className="w-6 h-6 animate-spin text-blue-500" />
                    <span className="ml-3 text-gray-500">Verificando token...</span>
                </div>
            ) : (
                <>
                    <div className={`rounded-xl border p-6 ${getStatusColor()}`}>
                        <div className="flex items-start gap-4">
                            {getStatusIcon()}
                            <div className="flex-1">
                                <h2 className="text-lg font-semibold text-gray-900 dark:text-white">
                                    {!status?.configured
                                        ? 'Token Não Configurado'
                                        : status?.valid
                                            ? 'Token Válido'
                                            : 'Token Inválido ou Expirado'}
                                </h2>
                                <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
                                    {status?.message}
                                </p>

                                {status?.configured && (
                                    <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                                        {status.type && (
                                            <div>
                                                <span className="text-gray-500 dark:text-gray-400">Tipo:</span>{' '}
                                                <span className="font-medium text-gray-900 dark:text-white">{status.type}</span>
                                            </div>
                                        )}
                                        {status.appId && (
                                            <div>
                                                <span className="text-gray-500 dark:text-gray-400">App ID:</span>{' '}
                                                <span className="font-medium text-gray-900 dark:text-white">{status.appId}</span>
                                            </div>
                                        )}
                                        {status.expiresAt && (
                                            <div>
                                                <span className="text-gray-500 dark:text-gray-400">Expira em:</span>{' '}
                                                <span className="font-medium text-gray-900 dark:text-white">
                                                    {new Date(status.expiresAt).toLocaleDateString('pt-BR', {
                                                        day: '2-digit', month: '2-digit', year: 'numeric',
                                                        hour: '2-digit', minute: '2-digit',
                                                    })}
                                                </span>
                                            </div>
                                        )}
                                        {status.isNeverExpires && (
                                            <div>
                                                <span className="text-gray-500 dark:text-gray-400">Expiração:</span>{' '}
                                                <span className="font-medium text-green-600 dark:text-green-400">Nunca expira</span>
                                            </div>
                                        )}
                                        {status.scopes && status.scopes.length > 0 && (
                                            <div className="col-span-full">
                                                <span className="text-gray-500 dark:text-gray-400">Permissões:</span>{' '}
                                                <div className="flex flex-wrap gap-1 mt-1">
                                                    {status.scopes.map((scope) => (
                                                        <span key={scope} className="px-2 py-0.5 bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-300 rounded text-xs">
                                                            {scope}
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {result && (
                        <div className={`rounded-lg border p-4 ${result.type === 'success'
                            ? 'bg-green-50 border-green-200 text-green-800 dark:bg-green-900/20 dark:border-green-800 dark:text-green-300'
                            : 'bg-red-50 border-red-200 text-red-800 dark:bg-red-900/20 dark:border-red-800 dark:text-red-300'
                            }`}>
                            {result.message}
                        </div>
                    )}

                    <div className="space-y-4">
                        <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                            <div className="flex items-center gap-3 mb-3">
                                <RefreshCw className="w-5 h-5 text-blue-600" />
                                <h3 className="font-semibold text-gray-900 dark:text-white">Renovar Token</h3>
                            </div>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                                Troca o token atual por um de longa duração via API Meta (fb_exchange_token).
                                Requer META_APP_ID e META_APP_SECRET configurados.
                            </p>
                            <button
                                onClick={handleExchange}
                                disabled={exchanging || !status?.configured}
                                className="px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
                            >
                                {exchanging ? <RefreshCw className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                                {exchanging ? 'Renovando...' : 'Renovar Token'}
                            </button>
                        </div>

                        <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-5">
                            <div className="flex items-center gap-3 mb-3">
                                <Key className="w-5 h-5 text-amber-600" />
                                <h3 className="font-semibold text-gray-900 dark:text-white">Atualizar Token Manualmente</h3>
                            </div>
                            <p className="text-sm text-gray-500 dark:text-gray-400 mb-4">
                                Cole um novo token obtido do Facebook Business Manager ou da API de System Users.
                                O token será validado e armazenado com criptografia AES-256-GCM.
                            </p>

                            {!showTokenInput ? (
                                <button
                                    onClick={() => setShowTokenInput(true)}
                                    className="px-4 py-2 border border-gray-300 dark:border-gray-600 hover:bg-gray-50 dark:hover:bg-gray-800 text-gray-700 dark:text-gray-200 rounded-lg font-medium transition-colors flex items-center gap-2"
                                >
                                    <Clipboard className="w-4 h-4" />
                                    Inserir Novo Token
                                </button>
                            ) : (
                                <div className="space-y-3">
                                    <textarea
                                        value={newToken}
                                        onChange={(e) => setNewToken(e.target.value)}
                                        placeholder="Cole o token Meta aqui..."
                                        rows={3}
                                        className="w-full px-3 py-2 border border-gray-300 dark:border-gray-600 rounded-lg bg-white dark:bg-gray-800 text-gray-900 dark:text-white text-sm font-mono focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                                    />
                                    <div className="flex gap-2">
                                        <button
                                            onClick={handleUpdate}
                                            disabled={updating || !newToken.trim()}
                                            className="px-4 py-2 bg-amber-600 hover:bg-amber-700 disabled:bg-gray-300 text-white rounded-lg font-medium transition-colors flex items-center gap-2"
                                        >
                                            {updating ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Key className="w-4 h-4" />}
                                            {updating ? 'Salvando...' : 'Salvar Token'}
                                        </button>
                                        <button
                                            onClick={() => { setShowTokenInput(false); setNewToken(''); }}
                                            className="px-4 py-2 text-gray-500 hover:text-gray-700 dark:hover:text-gray-300"
                                        >
                                            Cancelar
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        <button
                            onClick={fetchStatus}
                            disabled={loading}
                            className="text-sm text-blue-600 hover:text-blue-800 dark:text-blue-400 dark:hover:text-blue-300 flex items-center gap-1"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            Atualizar Status
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
