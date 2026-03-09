'use client';

import { useState, useEffect, useCallback } from 'react';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';
import { superadminFetch } from '@/lib/superadmin-auth';
import {
    Key, Shield, Eye, EyeOff, Save, TestTube, CheckCircle, XCircle,
    Building2, Loader2, ChevronDown, ChevronUp, Lock, Sparkles, Clock, Globe,
} from 'lucide-react';

interface TenantKeys {
    id: string;
    name: string;
    slug: string;
    active: boolean;
    isTrial: boolean;
    googleApiKey: string | null;
    openaiApiKey: string | null;
    groqApiKey: string | null;
    llmProvider: string;
    llmFallback: string;
    hasGoogleKey: boolean;
    hasOpenaiKey: boolean;
    hasGroqKey: boolean;
}

interface TrialTenant {
    id: string;
    name: string;
    slug: string;
    active: boolean;
    isTrial: boolean;
}

interface GlobalKeys {
    hasGoogleKey: boolean;
    hasOpenaiKey: boolean;
    hasGroqKey: boolean;
    googleApiKey: string | null;
    openaiApiKey: string | null;
    groqApiKey: string | null;
    llmProvider: string;
    llmFallback: string;
}

interface TestResult {
    success: boolean;
    message?: string;
    error?: string;
}

function KeyStatusBadge({ hasKey }: { hasKey: boolean }) {
    return hasKey ? (
        <span data-testid="badge-configured" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-xs font-medium">
            <CheckCircle className="w-3 h-3" /> Configurada
        </span>
    ) : (
        <span data-testid="badge-missing" className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-gray-200 dark:bg-zinc-500/15 text-gray-500 dark:text-zinc-400 text-xs font-medium">
            <XCircle className="w-3 h-3" /> Não configurada
        </span>
    );
}

function KeyField({
    label,
    fieldName,
    currentValue,
    isSecret,
    onChange,
    savedValue,
}: {
    label: string;
    fieldName: string;
    currentValue: string;
    isSecret: boolean;
    onChange: (field: string, value: string) => void;
    savedValue?: string | null;
}) {
    const [visible, setVisible] = useState(false);
    const hasSaved = !!savedValue;

    return (
        <div className="space-y-1.5">
            <label className="text-xs font-medium text-gray-500 dark:text-gray-400 flex items-center gap-1.5">
                {isSecret && <Lock className="w-3 h-3 text-amber-500" />}
                {label}
                {hasSaved && (
                    <span className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold">
                        <CheckCircle className="w-2.5 h-2.5" /> Salvo: {savedValue}
                    </span>
                )}
                {!hasSaved && (
                    <span className="ml-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-gray-200 dark:bg-zinc-500/15 text-gray-500 dark:text-zinc-500 text-[10px]">
                        Não configurado
                    </span>
                )}
            </label>
            <div className="relative">
                <input
                    data-testid={`input-${fieldName}`}
                    type={isSecret && !visible ? 'password' : 'text'}
                    value={currentValue}
                    onChange={(e) => onChange(fieldName, e.target.value)}
                    placeholder={hasSaved ? 'Digite novo valor para substituir...' : 'Cole o valor aqui...'}
                    className="w-full px-3 py-2 pr-10 bg-gray-50 dark:bg-zinc-900/80 border border-gray-300 dark:border-zinc-700/60 rounded-lg text-sm text-gray-900 dark:text-white placeholder:text-gray-400 dark:placeholder:text-zinc-600 focus:outline-none focus:border-blue-500/60 focus:ring-1 focus:ring-blue-500/30 transition-colors font-mono"
                    autoComplete="off"
                />
                {isSecret && (
                    <button
                        data-testid={`toggle-${fieldName}`}
                        type="button"
                        onClick={() => setVisible(!visible)}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-400 dark:text-zinc-500 hover:text-gray-600 dark:hover:text-zinc-300 transition-colors"
                    >
                        {visible ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                )}
            </div>
        </div>
    );
}

function TenantCard({
    tenant,
    onSave,
    onTest,
}: {
    tenant: TenantKeys;
    onSave: (tenantId: string, data: Record<string, string>) => Promise<void>;
    onTest: (tenantId: string, provider: string) => Promise<TestResult>;
}) {
    const [expanded, setExpanded] = useState(false);
    const [fields, setFields] = useState<Record<string, string>>({});
    const [saving, setSaving] = useState(false);
    const [testing, setTesting] = useState<string | null>(null);
    const [testResult, setTestResult] = useState<TestResult | null>(null);
    const [saveResult, setSaveResult] = useState<string | null>(null);

    const hasChanges = Object.keys(fields).length > 0;

    const handleFieldChange = (field: string, value: string) => {
        setFields(prev => {
            const next = { ...prev };
            if (value === '') {
                delete next[field];
            } else {
                next[field] = value;
            }
            return next;
        });
        setSaveResult(null);
    };

    const handleSave = async () => {
        if (!hasChanges) return;
        const onlyNewValues = Object.fromEntries(
            Object.entries(fields).filter(([_, v]) => v !== '')
        );
        if (Object.keys(onlyNewValues).length === 0) return;
        setSaving(true);
        setSaveResult(null);
        try {
            await onSave(tenant.id, onlyNewValues);
            setSaveResult('Chaves salvas e criptografadas com sucesso!');
            setFields({});
        } catch (err: any) {
            setSaveResult(`Erro: ${err.message}`);
        }
        setSaving(false);
    };

    const handleTest = async (provider: string) => {
        setTesting(provider);
        setTestResult(null);
        try {
            const result = await onTest(tenant.id, provider);
            setTestResult(result);
        } catch {
            setTestResult({ success: false, error: 'Falha na conexão' });
        }
        setTesting(null);
    };

    const totalKeys = [tenant.hasGoogleKey, tenant.hasOpenaiKey, tenant.hasGroqKey].filter(Boolean).length;

    return (
        <div data-testid={`tenant-card-${tenant.slug}`} className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl overflow-hidden shadow-sm transition-all">
            <button
                data-testid={`expand-${tenant.slug}`}
                onClick={() => setExpanded(!expanded)}
                className="w-full flex items-center justify-between p-4 hover:bg-gray-50 dark:hover:bg-gray-800/40 transition-colors text-left"
            >
                <div className="flex items-center gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center ${tenant.active ? 'bg-blue-500/15 text-blue-600 dark:text-blue-400' : 'bg-gray-200 dark:bg-zinc-700/50 text-gray-400 dark:text-zinc-500'}`}>
                        <Building2 className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="font-semibold text-gray-900 dark:text-white">{tenant.name}</p>
                        <p className="text-xs text-gray-500 dark:text-zinc-500">{tenant.slug} · LLM: {tenant.llmProvider} · {totalKeys}/3 chaves IA</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="hidden sm:flex items-center gap-2">
                        <KeyStatusBadge hasKey={tenant.hasGoogleKey} />
                        <KeyStatusBadge hasKey={tenant.hasOpenaiKey} />
                    </div>
                    {expanded ? <ChevronUp className="w-5 h-5 text-gray-400 dark:text-zinc-500" /> : <ChevronDown className="w-5 h-5 text-gray-400 dark:text-zinc-500" />}
                </div>
            </button>

            {expanded && (
                <div className="px-4 pb-5 border-t border-gray-200 dark:border-gray-800 space-y-5">
                    <div className="pt-4 flex items-center gap-2 text-xs text-amber-600 dark:text-amber-500/80">
                        <Shield className="w-3.5 h-3.5" />
                        <span>Todas as chaves são criptografadas com AES-256-GCM antes de salvar no banco</span>
                    </div>

                    <div className="space-y-4">
                        <h4 className="text-sm font-semibold text-blue-600 dark:text-blue-400 flex items-center gap-1.5">
                            <Sparkles className="w-4 h-4" /> Chaves de IA
                        </h4>
                        <KeyField label="Google AI (Gemini / Embeddings)" fieldName="googleApiKey" currentValue={fields.googleApiKey ?? ''} isSecret={true} onChange={handleFieldChange} savedValue={tenant.googleApiKey} />
                        <KeyField label="OpenAI" fieldName="openaiApiKey" currentValue={fields.openaiApiKey ?? ''} isSecret={true} onChange={handleFieldChange} savedValue={tenant.openaiApiKey} />
                        <KeyField label="Groq" fieldName="groqApiKey" currentValue={fields.groqApiKey ?? ''} isSecret={true} onChange={handleFieldChange} savedValue={tenant.groqApiKey} />

                        <div className="grid grid-cols-2 gap-3">
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-gray-500 dark:text-gray-400">Provedor LLM Principal</label>
                                <select
                                    data-testid="select-llmProvider"
                                    value={fields.llmProvider ?? tenant.llmProvider}
                                    onChange={(e) => handleFieldChange('llmProvider', e.target.value)}
                                    className="w-full px-3 py-2 bg-gray-50 dark:bg-zinc-900/80 border border-gray-300 dark:border-zinc-700/60 rounded-lg text-sm text-gray-900 dark:text-white focus:outline-none focus:border-blue-500/60"
                                >
                                    <option value="gemini">Gemini (Google)</option>
                                    <option value="openai">OpenAI</option>
                                    <option value="groq">Groq</option>
                                </select>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-medium text-gray-500 dark:text-gray-400">LLM Fallback</label>
                                <select
                                    data-testid="select-llmFallback"
                                    value={fields.llmFallback ?? tenant.llmFallback}
                                    onChange={(e) => handleFieldChange('llmFallback', e.target.value)}
                                    className="w-full px-3 py-2 bg-gray-50 dark:bg-zinc-900/80 border border-gray-300 dark:border-zinc-700/60 rounded-lg text-sm text-gray-900 dark:text-white focus:outline-none focus:border-blue-500/60"
                                >
                                    <option value="openai">OpenAI</option>
                                    <option value="gemini">Gemini (Google)</option>
                                    <option value="groq">Groq</option>
                                </select>
                            </div>
                        </div>
                    </div>

                    <div className="mt-3 flex items-start gap-2 p-3 rounded-xl bg-amber-500/5 border border-amber-500/15">
                        <Shield className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                        <p className="text-xs text-amber-600 dark:text-amber-400">As credenciais do Meta/WhatsApp são gerenciadas diretamente por cada organização em Configurações → WhatsApp.</p>
                    </div>

                    <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pt-4 border-t border-gray-200 dark:border-gray-800">
                        <div className="flex items-center gap-2 flex-wrap">
                            <button
                                data-testid={`test-google-${tenant.slug}`}
                                onClick={() => handleTest('google')}
                                disabled={testing !== null}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-200 dark:hover:bg-zinc-700 disabled:opacity-50 transition-colors"
                            >
                                {testing === 'google' ? <Loader2 className="w-3 h-3 animate-spin" /> : <TestTube className="w-3 h-3" />}
                                Testar Google
                            </button>
                            <button
                                data-testid={`test-openai-${tenant.slug}`}
                                onClick={() => handleTest('openai')}
                                disabled={testing !== null}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-200 dark:hover:bg-zinc-700 disabled:opacity-50 transition-colors"
                            >
                                {testing === 'openai' ? <Loader2 className="w-3 h-3 animate-spin" /> : <TestTube className="w-3 h-3" />}
                                Testar OpenAI
                            </button>
                            <button
                                data-testid={`test-groq-${tenant.slug}`}
                                onClick={() => handleTest('groq')}
                                disabled={testing !== null}
                                className="flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 dark:bg-zinc-800 border border-gray-300 dark:border-zinc-700 rounded-lg text-xs font-medium text-gray-700 dark:text-zinc-300 hover:bg-gray-200 dark:hover:bg-zinc-700 disabled:opacity-50 transition-colors"
                            >
                                {testing === 'groq' ? <Loader2 className="w-3 h-3 animate-spin" /> : <TestTube className="w-3 h-3" />}
                                Testar Groq
                            </button>
                        </div>

                        <button
                            data-testid={`save-keys-${tenant.slug}`}
                            onClick={handleSave}
                            disabled={!hasChanges || saving}
                            className="flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-500 disabled:bg-gray-300 dark:disabled:bg-zinc-700 disabled:text-gray-500 dark:disabled:text-zinc-500 text-white rounded-lg text-sm font-medium transition-colors"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            Salvar Chaves
                        </button>
                    </div>

                    {testResult && (
                        <div data-testid="test-result" className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${testResult.success ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-red-500/10 text-red-600 dark:text-red-400'}`}>
                            {testResult.success ? <CheckCircle className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                            {testResult.message || testResult.error}
                        </div>
                    )}

                    {saveResult && (
                        <div data-testid="save-result" className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${saveResult.startsWith('Erro') ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'}`}>
                            {saveResult.startsWith('Erro') ? <XCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                            {saveResult}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default function ApiKeysPage() {
    const [tenants, setTenants] = useState<TenantKeys[]>([]);
    const [trialTenants, setTrialTenants] = useState<TrialTenant[]>([]);
    const [globalKeys, setGlobalKeys] = useState<GlobalKeys | null>(null);
    const [loading, setLoading] = useState(true);
    const [globalFields, setGlobalFields] = useState<Record<string, string>>({});
    const [globalSaving, setGlobalSaving] = useState(false);
    const [globalSaveResult, setGlobalSaveResult] = useState<string | null>(null);
    const [globalExpanded, setGlobalExpanded] = useState(false);

    const loadTenants = useCallback(async () => {
        try {
            const res = await superadminFetch('/api/superadmin/api-keys');
            if (res.ok) {
                const data = await res.json();
                setTenants(data.tenants || []);
                setTrialTenants(data.trialTenants || []);
                setGlobalKeys(data.globalKeys || null);
            }
        } catch (err) {
            console.error('Failed to load API keys', err);
        }
        setLoading(false);
    }, []);

    useEffect(() => { loadTenants(); }, [loadTenants]);

    const handleGlobalFieldChange = (field: string, value: string) => {
        setGlobalFields(prev => {
            const next = { ...prev };
            if (value === '') delete next[field];
            else next[field] = value;
            return next;
        });
        setGlobalSaveResult(null);
    };

    const handleGlobalSave = async () => {
        const data = Object.fromEntries(Object.entries(globalFields).filter(([_, v]) => v !== ''));
        if (Object.keys(data).length === 0) return;
        setGlobalSaving(true);
        setGlobalSaveResult(null);
        try {
            const res = await superadminFetch('/api/superadmin/api-keys/global-trial', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(data),
            });
            const result = await res.json();
            if (res.ok) {
                setGlobalSaveResult(result.message || 'Chaves globais salvas!');
                setGlobalFields({});
                await loadTenants();
            } else {
                setGlobalSaveResult(`Erro: ${result.error}`);
            }
        } catch {
            setGlobalSaveResult('Erro de conexão');
        }
        setGlobalSaving(false);
    };

    const handleSave = async (tenantId: string, data: Record<string, string>) => {
        const res = await superadminFetch(`/api/superadmin/api-keys/${tenantId}`, {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(data),
        });

        if (!res.ok) {
            const body = await res.json().catch(() => ({}));
            throw new Error(body.error || 'Erro ao salvar');
        }

        await loadTenants();
    };

    const handleTest = async (tenantId: string, provider: string): Promise<TestResult> => {
        const res = await superadminFetch(`/api/superadmin/api-keys/${tenantId}/test-${provider}`, {
            method: 'POST',
        });
        return res.json();
    };

    const totalWithGoogle = tenants.filter(t => t.hasGoogleKey).length;
    const totalWithOpenai = tenants.filter(t => t.hasOpenaiKey).length;
    const totalWithGroq = tenants.filter(t => t.hasGroqKey).length;

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
            <SuperAdminHeader />

            <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
                <div className="flex items-center justify-between">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900 dark:text-white flex items-center gap-2">
                            <Key className="w-6 h-6 text-amber-500" />
                            Chaves de IA
                        </h1>
                        <p className="text-sm text-gray-500 dark:text-zinc-400 mt-1">
                            Gerencie as chaves de IA de cada empresa. Todas as chaves são criptografadas com AES-256-GCM.
                        </p>
                    </div>
                    <div className="hidden md:flex items-center gap-2">
                        <Shield className="w-5 h-5 text-emerald-500" />
                        <span className="text-xs text-emerald-600 dark:text-emerald-500 font-medium">Criptografia de ponta</span>
                    </div>
                </div>

                {globalKeys && (
                    <div data-testid="global-trial-section" className="bg-gradient-to-br from-yellow-500/5 to-amber-500/5 border border-yellow-500/30 rounded-2xl overflow-hidden">
                        <button
                            onClick={() => setGlobalExpanded(!globalExpanded)}
                            className="w-full flex items-center justify-between p-5 hover:bg-yellow-500/5 transition-colors text-left"
                        >
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-lg bg-yellow-500/15 flex items-center justify-center">
                                    <Globe className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold text-gray-900 dark:text-white">Chave Global Trial</h2>
                                    <p className="text-xs text-gray-500 dark:text-zinc-400">Chaves compartilhadas usadas por todos os clientes em trial</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                <div className="hidden sm:flex items-center gap-2">
                                    <KeyStatusBadge hasKey={globalKeys.hasGoogleKey} />
                                    <KeyStatusBadge hasKey={globalKeys.hasGroqKey} />
                                </div>
                                {trialTenants.length > 0 && (
                                    <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-yellow-500/15 text-yellow-700 dark:text-yellow-400 text-xs font-semibold">
                                        <Clock className="w-3.5 h-3.5" />
                                        {trialTenants.length}
                                    </span>
                                )}
                                {globalExpanded ? <ChevronUp className="w-5 h-5 text-yellow-600 dark:text-yellow-400" /> : <ChevronDown className="w-5 h-5 text-yellow-600 dark:text-yellow-400" />}
                            </div>
                        </button>

                        {globalExpanded && (
                            <div className="px-5 pb-5 space-y-4 border-t border-yellow-500/20">
                                <div className="pt-4 space-y-4">
                                    <h4 className="text-sm font-semibold text-yellow-700 dark:text-yellow-400 flex items-center gap-1.5">
                                        <Sparkles className="w-4 h-4" /> Chaves de IA Global (Trial)
                                    </h4>
                                    <KeyField label="Google AI (Gemini / Embeddings)" fieldName="googleApiKey" currentValue={globalFields.googleApiKey ?? ''} isSecret={true} onChange={handleGlobalFieldChange} savedValue={globalKeys.googleApiKey} />
                                    <KeyField label="OpenAI" fieldName="openaiApiKey" currentValue={globalFields.openaiApiKey ?? ''} isSecret={true} onChange={handleGlobalFieldChange} savedValue={globalKeys.openaiApiKey} />
                                    <KeyField label="Groq" fieldName="groqApiKey" currentValue={globalFields.groqApiKey ?? ''} isSecret={true} onChange={handleGlobalFieldChange} savedValue={globalKeys.groqApiKey} />
                                </div>

                                <div className="flex items-center justify-between pt-3 border-t border-yellow-500/15">
                                    <div className="flex items-start gap-2">
                                        <Shield className="w-4 h-4 text-yellow-600 shrink-0 mt-0.5" />
                                        <p className="text-xs text-yellow-700 dark:text-yellow-400">
                                            Estas chaves são usadas automaticamente por todas as contas trial. Quando o cliente vira pagante, configure chaves dedicadas abaixo.
                                        </p>
                                    </div>
                                    <button
                                        data-testid="save-global-keys"
                                        onClick={handleGlobalSave}
                                        disabled={Object.keys(globalFields).length === 0 || globalSaving}
                                        className="flex items-center gap-1.5 px-4 py-2 bg-yellow-600 hover:bg-yellow-500 disabled:bg-gray-300 dark:disabled:bg-zinc-700 disabled:text-gray-500 dark:disabled:text-zinc-500 text-white rounded-lg text-sm font-medium transition-colors shrink-0 ml-4"
                                    >
                                        {globalSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                        Salvar
                                    </button>
                                </div>

                                {globalSaveResult && (
                                    <div className={`flex items-center gap-2 px-3 py-2 rounded-lg text-sm ${globalSaveResult.startsWith('Erro') ? 'bg-red-500/10 text-red-600 dark:text-red-400' : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'}`}>
                                        {globalSaveResult.startsWith('Erro') ? <XCircle className="w-4 h-4" /> : <CheckCircle className="w-4 h-4" />}
                                        {globalSaveResult}
                                    </div>
                                )}

                                {trialTenants.length > 0 && (
                                    <div>
                                        <p className="text-xs font-semibold text-gray-500 dark:text-zinc-400 uppercase tracking-wider mb-2">Empresas usando chave global:</p>
                                        <div className="flex flex-wrap gap-2">
                                            {trialTenants.map(t => (
                                                <span key={t.id} className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/80 dark:bg-zinc-800/80 border border-yellow-500/20 text-sm text-gray-700 dark:text-zinc-300">
                                                    <Clock className="w-3 h-3 text-yellow-500" />
                                                    {t.name}
                                                    <span className="text-[10px] text-yellow-600 dark:text-yellow-500 font-semibold ml-1">TRIAL</span>
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div data-testid="stat-google" className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 flex items-center gap-3 shadow-sm">
                        <div className="w-10 h-10 rounded-lg bg-blue-500/15 flex items-center justify-center">
                            <Sparkles className="w-5 h-5 text-blue-600 dark:text-blue-400" />
                        </div>
                        <div>
                            <p className="text-xl font-bold text-gray-900 dark:text-white">{totalWithGoogle}/{tenants.length}</p>
                            <p className="text-xs text-gray-500 dark:text-zinc-500">Google AI dedicada</p>
                        </div>
                    </div>
                    <div data-testid="stat-openai" className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 flex items-center gap-3 shadow-sm">
                        <div className="w-10 h-10 rounded-lg bg-emerald-500/15 flex items-center justify-center">
                            <Sparkles className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                        </div>
                        <div>
                            <p className="text-xl font-bold text-gray-900 dark:text-white">{totalWithOpenai}/{tenants.length}</p>
                            <p className="text-xs text-gray-500 dark:text-zinc-500">OpenAI dedicada</p>
                        </div>
                    </div>
                    <div data-testid="stat-groq" className="bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-800 rounded-xl p-4 flex items-center gap-3 shadow-sm">
                        <div className="w-10 h-10 rounded-lg bg-amber-500/15 flex items-center justify-center">
                            <Sparkles className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                        </div>
                        <div>
                            <p className="text-xl font-bold text-gray-900 dark:text-white">{totalWithGroq}/{tenants.length}</p>
                            <p className="text-xs text-gray-500 dark:text-zinc-500">Groq dedicada</p>
                        </div>
                    </div>
                </div>

                {tenants.length > 0 && (
                    <div>
                        <h2 className="text-sm font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-3 flex items-center gap-2">
                            <Building2 className="w-4 h-4" /> Chaves Dedicadas por Empresa
                        </h2>
                        <div className="space-y-3">
                            {tenants.map(tenant => (
                                <TenantCard
                                    key={tenant.id}
                                    tenant={tenant}
                                    onSave={handleSave}
                                    onTest={handleTest}
                                />
                            ))}
                        </div>
                    </div>
                )}

                {loading && (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                    </div>
                )}

                {!loading && tenants.length === 0 && trialTenants.length === 0 && (
                    <div className="text-center py-20 text-gray-500 dark:text-zinc-500">
                        <Building2 className="w-12 h-12 mx-auto mb-3 opacity-30" />
                        <p>Nenhuma empresa cadastrada</p>
                    </div>
                )}
            </div>
        </div>
    );
}
