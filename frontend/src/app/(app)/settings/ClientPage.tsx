'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthHeaders, getUserRole } from '@/lib/auth';
import {
    Settings, Save, Loader2, Check, AlertTriangle, Key, Brain,
    CreditCard, Eye, EyeOff, TestTube, Shield, Zap, ChevronDown, ChevronUp,
    Info, CheckCircle2, XCircle, ToggleLeft, ToggleRight, Lock,
    Smartphone, Wifi, WifiOff, QrCode, RefreshCw, Copy, BarChart3, Users, Contact, MessageSquare, Calendar,
    ImagePlus, Trash2, Image,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface AISettings {
    googleApiKey: string;
    openaiApiKey: string;
    groqApiKey: string;
    llmProvider: string;
    llmFallback: string;
    hasGoogleKey: boolean;
    hasOpenaiKey: boolean;
    hasGroqKey: boolean;
}

interface WhatsAppSettings {
    provider: string;
    metaAccessToken: string;
    metaPhoneId: string;
    metaWabaId: string;
    metaVerifyToken: string;
    metaAppSecret: string;
    hasAccessToken: boolean;
    hasAppSecret: boolean;
    hasVerifyToken: boolean;
}

interface PaymentSettings {
    provider: string;
    apiKey: string;
    secret: string;
    webhookSecret: string;
    sandbox: boolean;
    hasApiKey: boolean;
    hasSecret: boolean;
}

interface SettingsData {
    ai: AISettings;
    whatsapp: WhatsAppSettings;
    payment: PaymentSettings;
    timezone: string;
}

const TIMEZONES = [
    { value: 'America/Sao_Paulo', label: 'Brasília (UTC-3)' },
    { value: 'America/Manaus', label: 'Manaus (UTC-4)' },
    { value: 'America/Belem', label: 'Belém (UTC-3)' },
    { value: 'America/Fortaleza', label: 'Fortaleza (UTC-3)' },
    { value: 'America/Recife', label: 'Recife (UTC-3)' },
    { value: 'America/Cuiaba', label: 'Cuiabá (UTC-4)' },
    { value: 'America/Campo_Grande', label: 'Campo Grande (UTC-4)' },
    { value: 'America/Porto_Velho', label: 'Porto Velho (UTC-4)' },
    { value: 'America/Rio_Branco', label: 'Rio Branco (UTC-5)' },
    { value: 'UTC', label: 'UTC' },
];

interface TestResult {
    success: boolean;
    message: string;
    provider: string;
}

interface PlanUsage {
    plan: string;
    planExpiresAt?: string;
    limits: { maxUsers: number; maxContacts: number; maxMessagesMonth: number };
    usage: { users: number; contacts: number; messagesThisMonth: number };
}

const LLM_PROVIDERS = [
    { value: 'gemini', label: 'Google Gemini', desc: 'Recomendado. Melhor custo-benefício.' },
    { value: 'openai', label: 'OpenAI GPT', desc: 'Alta qualidade, custo maior.' },
    { value: 'groq', label: 'Groq (Llama)', desc: 'Rápido, menor custo.' },
];

const GATEWAY_PROVIDERS = [
    { value: 'manual', label: 'Manual (sem gateway)' },
    { value: 'mercadopago', label: 'Mercado Pago' },
    { value: 'asaas', label: 'Asaas' },
];

export default function SystemSettingsPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState('');
    const [settings, setSettings] = useState<SettingsData | null>(null);
    const [expandedSection, setExpandedSection] = useState<string>('ai');

    const [showGoogleKey, setShowGoogleKey] = useState(false);
    const [showOpenaiKey, setShowOpenaiKey] = useState(false);
    const [showGroqKey, setShowGroqKey] = useState(false);
    const [showPayApiKey, setShowPayApiKey] = useState(false);
    const [showPaySecret, setShowPaySecret] = useState(false);
    const [showWebhookSecret, setShowWebhookSecret] = useState(false);

    const [editGoogleKey, setEditGoogleKey] = useState('');
    const [editOpenaiKey, setEditOpenaiKey] = useState('');
    const [editGroqKey, setEditGroqKey] = useState('');
    const [editPayApiKey, setEditPayApiKey] = useState('');
    const [editPaySecret, setEditPaySecret] = useState('');
    const [editWebhookSecret, setEditWebhookSecret] = useState('');
    const [editTimezone, setEditTimezone] = useState('America/Sao_Paulo');

    const [showMetaToken, setShowMetaToken] = useState(false);
    const [showMetaVerify, setShowMetaVerify] = useState(false);
    const [showMetaSecret, setShowMetaSecret] = useState(false);
    const [editMetaToken, setEditMetaToken] = useState('');
    const [editMetaPhoneId, setEditMetaPhoneId] = useState('');
    const [editMetaWabaId, setEditMetaWabaId] = useState('');
    const [editMetaVerify, setEditMetaVerify] = useState('');
    const [editMetaSecret, setEditMetaSecret] = useState('');

    const [testingProvider, setTestingProvider] = useState<string | null>(null);
    const [testResults, setTestResults] = useState<Record<string, TestResult>>({});

    const [waStatus, setWaStatus] = useState<any>(null);
    const [waLoading, setWaLoading] = useState(true);
    const [waConnecting, setWaConnecting] = useState(false);
    const [waDisconnecting, setWaDisconnecting] = useState(false);
    const [waConfirmDisconnect, setWaConfirmDisconnect] = useState(false);
    const [waError, setWaError] = useState('');
    const [tenantId, setTenantId] = useState('');
    const [copiedWebhook, setCopiedWebhook] = useState(false);

    const [planUsage, setPlanUsage] = useState<PlanUsage | null>(null);

    const [sessions, setSessions] = useState<Array<{ id: string; deviceInfo: string; ipAddress: string; createdAt: string; lastUsedAt: string | null; expiresAt: string }>>([]);
    const [sessionsLoading, setSessionsLoading] = useState(false);
    const [revokingSession, setRevokingSession] = useState<string | null>(null);
    const [revokeAllLoading, setRevokeAllLoading] = useState(false);

    const [logoUploading, setLogoUploading] = useState(false);
    const [sidebarLogoUploading, setSidebarLogoUploading] = useState(false);
    const [currentLogoUrl, setCurrentLogoUrl] = useState<string | null>(null);
    const [currentSidebarLogoUrl, setCurrentSidebarLogoUrl] = useState<string | null>(null);
    const [logoError, setLogoError] = useState('');

    const loadWhatsAppStatus = useCallback(async () => {
        try {
            const res = await fetch('/api/whatsapp/status', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setWaStatus(data);
                setWaError('');
            } else if (res.status === 404) {
                setWaStatus({ provider: 'nenhum', configured: false, instance: { state: 'close' } });
            } else {
                setWaError('Não foi possível carregar o status do WhatsApp');
            }
        } catch {
            setWaError('Erro de conexão ao verificar status do WhatsApp');
        } finally {
            setWaLoading(false);
        }
    }, []);

    const loadTenantId = useCallback(async () => {
        try {
            const res = await fetch('/api/auth/me', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setTenantId(data.tenantId || '');
            }
        } catch { }
    }, []);

    const loadPlanUsage = useCallback(async () => {
        try {
            const res = await fetch('/api/tenant/features', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setPlanUsage(data);
            }
        } catch { }
    }, []);

    const loadSessions = useCallback(async () => {
        setSessionsLoading(true);
        try {
            const res = await fetch('/api/auth/sessions', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setSessions(data);
            }
        } catch { }
        finally { setSessionsLoading(false); }
    }, []);

    const revokeSession = async (sessionId: string) => {
        setRevokingSession(sessionId);
        try {
            await fetch(`/api/auth/sessions/${sessionId}`, { method: 'DELETE', headers: getAuthHeaders() });
            setSessions(s => s.filter(x => x.id !== sessionId));
        } catch { }
        finally { setRevokingSession(null); }
    };

    const loadBranding = useCallback(async () => {
        try {
            const res = await fetch('/api/tenant/my-branding', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setCurrentLogoUrl(data.logoUrl || null);
                setCurrentSidebarLogoUrl(data.sidebarLogoUrl || null);
            }
        } catch { }
    }, []);

    const uploadLogo = async (file: File, type: 'main' | 'sidebar') => {
        const endpoint = type === 'main' ? '/api/tenant/upload-logo' : '/api/tenant/upload-sidebar-logo';
        if (type === 'main') setLogoUploading(true);
        else setSidebarLogoUploading(true);
        setLogoError('');
        try {
            const formData = new FormData();
            formData.append('logo', file);
            const res = await fetch(endpoint, {
                method: 'POST',
                headers: getAuthHeaders(),
                body: formData,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao fazer upload');
            if (type === 'main') setCurrentLogoUrl(data.logoUrl);
            else setCurrentSidebarLogoUrl(data.sidebarLogoUrl);
        } catch (err: any) {
            setLogoError(err.message);
        } finally {
            if (type === 'main') setLogoUploading(false);
            else setSidebarLogoUploading(false);
        }
    };

    const removeSidebarLogo = async () => {
        try {
            await fetch('/api/tenant/upload-sidebar-logo', { method: 'DELETE', headers: getAuthHeaders() });
            setCurrentSidebarLogoUrl(null);
        } catch { }
    };

    const revokeAllSessions = async () => {
        setRevokeAllLoading(true);
        try {
            const currentToken = typeof window !== 'undefined' ? localStorage.getItem('refreshToken') || '' : '';
            await fetch('/api/auth/sessions', {
                method: 'DELETE',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ currentToken }),
            });
            await loadSessions();
        } catch { }
        finally { setRevokeAllLoading(false); }
    };

    const handleWhatsAppConnect = async () => {
        setWaConnecting(true);
        setWaError('');
        try {
            const res = await fetch('/api/whatsapp/connect', { headers: getAuthHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || 'Erro ao conectar WhatsApp');
            }
            const pollInterval = setInterval(async () => {
                await loadWhatsAppStatus();
            }, 3000);
            setTimeout(() => clearInterval(pollInterval), 120000);
            await loadWhatsAppStatus();
        } catch (err: any) {
            setWaError(err.message);
        } finally {
            setWaConnecting(false);
        }
    };

    const handleWhatsAppDisconnect = async () => {
        setWaDisconnecting(true);
        setWaConfirmDisconnect(false);
        setWaError('');
        try {
            const res = await fetch('/api/whatsapp/reset', { headers: getAuthHeaders() });
            if (!res.ok) {
                const data = await res.json().catch(() => ({}));
                throw new Error(data.error || 'Erro ao desconectar WhatsApp');
            }
            await new Promise(r => setTimeout(r, 1500));
            await loadWhatsAppStatus();
        } catch (err: any) {
            setWaError(err.message);
        } finally {
            setWaDisconnecting(false);
        }
    };

    const loadSettings = useCallback(async () => {
        try {
            const res = await fetch('/api/tenant/settings', { headers: getAuthHeaders() });
            if (!res.ok) throw new Error('Erro ao carregar configura ções');
            const data: SettingsData = await res.json();
            setSettings(data);
            setEditGoogleKey(data.ai.googleApiKey);
            setEditOpenaiKey(data.ai.openaiApiKey);
            setEditGroqKey(data.ai.groqApiKey);
            if (data.whatsapp) {
                setEditMetaToken(data.whatsapp.metaAccessToken || '');
                setEditMetaPhoneId(data.whatsapp.metaPhoneId || '');
                setEditMetaWabaId(data.whatsapp.metaWabaId || '');
                setEditMetaVerify(data.whatsapp.metaVerifyToken || '');
                setEditMetaSecret(data.whatsapp.metaAppSecret || '');
            }
            setEditPayApiKey(data.payment.apiKey);
            setEditPaySecret(data.payment.secret);
            setEditWebhookSecret(data.payment.webhookSecret);
            setEditTimezone(data.timezone || 'America/Sao_Paulo');
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push('/dashboard');
            return;
        }
        loadSettings();
        loadWhatsAppStatus();
        loadTenantId();
        loadPlanUsage();
        loadBranding();
    }, [router, loadWhatsAppStatus, loadTenantId, loadSettings, loadPlanUsage, loadBranding]);

    const handleSave = async () => {
        if (!settings) return;
        setSaving(true);
        setError('');
        try {
            const payload: any = {
                ai: { llmProvider: settings.ai.llmProvider, llmFallback: settings.ai.llmFallback },
                whatsapp: { provider: settings.whatsapp?.provider || 'baileys' },
                payment: { provider: settings.payment.provider, sandbox: settings.payment.sandbox },
                timezone: editTimezone,
            };
            if (editGoogleKey !== settings.ai.googleApiKey) payload.ai.googleApiKey = editGoogleKey;
            if (editOpenaiKey !== settings.ai.openaiApiKey) payload.ai.openaiApiKey = editOpenaiKey;
            if (editGroqKey !== settings.ai.groqApiKey) payload.ai.groqApiKey = editGroqKey;
            if (settings.whatsapp) {
                if (editMetaToken !== (settings.whatsapp.metaAccessToken || '')) payload.whatsapp.metaAccessToken = editMetaToken;
                if (editMetaPhoneId !== (settings.whatsapp.metaPhoneId || '')) payload.whatsapp.metaPhoneId = editMetaPhoneId;
                if (editMetaWabaId !== (settings.whatsapp.metaWabaId || '')) payload.whatsapp.metaWabaId = editMetaWabaId;
                if (editMetaVerify !== (settings.whatsapp.metaVerifyToken || '')) payload.whatsapp.metaVerifyToken = editMetaVerify;
                if (editMetaSecret !== (settings.whatsapp.metaAppSecret || '')) payload.whatsapp.metaAppSecret = editMetaSecret;
            }
            if (editPayApiKey !== settings.payment.apiKey) payload.payment.apiKey = editPayApiKey;
            if (editPaySecret !== settings.payment.secret) payload.payment.secret = editPaySecret;
            if (editWebhookSecret !== settings.payment.webhookSecret) payload.payment.webhookSecret = editWebhookSecret;

            const res = await fetch('/api/tenant/settings', {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(payload),
            });
            if (!res.ok) throw new Error('Erro ao salvar configurações');
            const data: SettingsData = await res.json();
            setSettings(data);
            setEditGoogleKey(data.ai.googleApiKey);
            setEditOpenaiKey(data.ai.openaiApiKey);
            setEditGroqKey(data.ai.groqApiKey);
            if (data.whatsapp) {
                setEditMetaToken(data.whatsapp.metaAccessToken || '');
                setEditMetaPhoneId(data.whatsapp.metaPhoneId || '');
                setEditMetaWabaId(data.whatsapp.metaWabaId || '');
                setEditMetaVerify(data.whatsapp.metaVerifyToken || '');
                setEditMetaSecret(data.whatsapp.metaAppSecret || '');
            }
            setEditPayApiKey(data.payment.apiKey);
            setEditPaySecret(data.payment.secret);
            setEditWebhookSecret(data.payment.webhookSecret);
            setEditTimezone(data.timezone || 'America/Sao_Paulo');
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const handleTestAI = async (provider: string) => {
        setTestingProvider(provider);
        try {
            const res = await fetch('/api/tenant/settings/test-ai', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ provider }),
            });
            const result = await res.json();
            setTestResults(prev => ({ ...prev, [provider]: result }));
        } catch {
            setTestResults(prev => ({ ...prev, [provider]: { success: false, message: 'Erro de conexão', provider } }));
        } finally {
            setTestingProvider(null);
        }
    };

    const toggleSection = (section: string) => {
        setExpandedSection(expandedSection === section ? '' : section);
    };

    if (loading) {
        return (
            <div className="flex-1 flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-brand-gold" />
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto pb-20 md:pb-0 bg-background">
            <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6">
                {/* Header */}
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-brand-gold/10">
                            <Settings className="w-6 h-6 text-brand-gold" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-foreground">Configurações do Sistema</h1>
                            <p className="text-sm text-foreground/50">Chaves de API, provedores de IA e gateway de pagamento</p>
                        </div>
                    </div>
                    <button
                        onClick={handleSave}
                        disabled={saving}
                        className={cn(
                            'flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition-all',
                            saved ? 'bg-green-500/15 text-green-500' : 'bg-brand-gold text-white hover:bg-brand-gold/90'
                        )}
                    >
                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                        {saving ? 'Salvando...' : saved ? 'Salvo!' : 'Salvar'}
                    </button>
                </div>

                {error && (
                    <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm flex items-center gap-2">
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        {error}
                    </div>
                )}

                <div className="space-y-4">
                    {/* ─── Plano e Uso Section ─── */}
                    {planUsage && (
                        <div className="rounded-2xl border border-foreground/10 overflow-hidden">
                            <button onClick={() => toggleSection('plano')} className="w-full flex items-center justify-between p-5 hover:bg-foreground/[0.02] transition-colors">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-lg bg-blue-500/10"><BarChart3 className="w-5 h-5 text-blue-500" /></div>
                                    <div className="text-left">
                                        <h2 className="font-semibold text-foreground">Plano e Uso</h2>
                                        <p className="text-xs text-foreground/50">Limites do plano e consumo atual</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-3">
                                    <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-blue-500/10 text-blue-500 uppercase">{planUsage.plan || 'free'}</span>
                                    {expandedSection === 'plano' ? <ChevronUp className="w-5 h-5 text-foreground/30" /> : <ChevronDown className="w-5 h-5 text-foreground/30" />}
                                </div>
                            </button>
                            {expandedSection === 'plano' && (
                                <div className="px-5 pb-5 space-y-5 border-t border-foreground/5">
                                    <div className="pt-5 space-y-4">
                                        <div>
                                            <label className="block text-sm font-medium text-foreground/70 mb-2">Fuso Horário (Timezone)</label>
                                            <div className="relative group">
                                                <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none transition-colors group-focus-within:text-brand-gold text-foreground/30">
                                                    <Calendar className="w-4 h-4" />
                                                </div>
                                                <select
                                                    value={editTimezone}
                                                    onChange={(e) => setEditTimezone(e.target.value)}
                                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-foreground/[0.03] border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none text-sm transition-all"
                                                >
                                                    {TIMEZONES.map(tz => (
                                                        <option key={tz.value} value={tz.value}>{tz.label}</option>
                                                    ))}
                                                </select>
                                            </div>
                                            <p className="mt-1.5 text-[10px] text-foreground/40 italic">Ajusta o horário comercial e agendamentos para sua região.</p>
                                        </div>
                                    </div>
                                    {planUsage.planExpiresAt && (
                                        <div className="pt-5 flex items-center gap-2 text-sm text-foreground/60">
                                            <Calendar className="w-4 h-4" />
                                            Plano válido até: <span className="font-medium text-foreground">{new Date(planUsage.planExpiresAt).toLocaleDateString('pt-BR')}</span>
                                        </div>
                                    )}
                                    <div className="pt-5 grid gap-4">
                                        {[
                                            {
                                                icon: Users,
                                                label: 'Usuários',
                                                used: planUsage.usage.users,
                                                max: planUsage.limits.maxUsers,
                                                color: 'bg-purple-500',
                                            },
                                            {
                                                icon: Contact,
                                                label: 'Contatos',
                                                used: planUsage.usage.contacts,
                                                max: planUsage.limits.maxContacts,
                                                color: 'bg-orange-500',
                                            },
                                            {
                                                icon: MessageSquare,
                                                label: 'Mensagens este mês',
                                                used: planUsage.usage.messagesThisMonth,
                                                max: planUsage.limits.maxMessagesMonth,
                                                color: 'bg-green-500',
                                            },
                                        ].map(({ icon: Icon, label, used, max, color }) => {
                                            const pct = Math.min(100, Math.round((used / max) * 100));
                                            const isHigh = pct >= 80;
                                            return (
                                                <div key={label} className="p-4 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                    <div className="flex items-center justify-between mb-2">
                                                        <div className="flex items-center gap-2 text-sm font-medium text-foreground">
                                                            <Icon className="w-4 h-4 text-foreground/50" />
                                                            {label}
                                                        </div>
                                                        <span className={cn("text-sm font-semibold", isHigh ? "text-red-500" : "text-foreground")}>
                                                            {used.toLocaleString('pt-BR')} / {max.toLocaleString('pt-BR')}
                                                        </span>
                                                    </div>
                                                    <div className="h-2 rounded-full bg-foreground/10 overflow-hidden">
                                                        <div
                                                            className={cn("h-full rounded-full transition-all", isHigh ? "bg-red-500" : color)}
                                                            style={{ width: `${pct}%` }}
                                                        />
                                                    </div>
                                                    <p className="text-xs text-foreground/40 mt-1">{pct}% utilizado</p>
                                                </div>
                                            );
                                        })}
                                    </div>
                                    <div className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5 text-xs text-foreground/50 flex items-start gap-2">
                                        <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                        Para aumentar os limites do seu plano, entre em contato com o suporte.
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {/* ─── Logo / Identidade Visual Section ─── */}
                    <div className="rounded-2xl border border-foreground/10 overflow-hidden">
                        <button onClick={() => toggleSection('logo')} className="w-full flex items-center justify-between p-5 hover:bg-foreground/[0.02] transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-emerald-500/10"><Image className="w-5 h-5 text-emerald-500" /></div>
                                <div className="text-left">
                                    <h2 className="font-semibold text-foreground">Identidade Visual</h2>
                                    <p className="text-xs text-foreground/50">Logos exibidas no login e na barra lateral</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                {(currentLogoUrl || currentSidebarLogoUrl) && (
                                    <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/10 text-emerald-500">Logo ativo</span>
                                )}
                                {expandedSection === 'logo' ? <ChevronUp className="w-5 h-5 text-foreground/30" /> : <ChevronDown className="w-5 h-5 text-foreground/30" />}
                            </div>
                        </button>
                        {expandedSection === 'logo' && (
                            <div className="px-5 pb-5 border-t border-foreground/5">
                                {logoError && (
                                    <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm flex items-center gap-2">
                                        <AlertTriangle className="w-4 h-4 shrink-0" />{logoError}
                                    </div>
                                )}
                                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                                    {/* Logo Principal */}
                                    <div className="space-y-3">
                                        <div>
                                            <p className="text-sm font-semibold text-foreground">Logo Principal</p>
                                            <p className="text-xs text-foreground/50 mt-0.5">Aparece na tela de login e como fallback na sidebar</p>
                                        </div>
                                        <div className="flex items-center justify-center h-28 rounded-xl bg-foreground/[0.03] border-2 border-dashed border-foreground/10 relative overflow-hidden group">
                                            {currentLogoUrl ? (
                                                <img
                                                    src={currentLogoUrl}
                                                    alt="Logo principal"
                                                    className="max-h-24 max-w-full object-contain p-2"
                                                />
                                            ) : (
                                                <div className="flex flex-col items-center gap-1.5 text-foreground/30">
                                                    <ImagePlus className="w-8 h-8" />
                                                    <span className="text-xs">Nenhuma logo</span>
                                                </div>
                                            )}
                                        </div>
                                        <label className={cn(
                                            'flex items-center justify-center gap-2 w-full py-2.5 rounded-xl text-sm font-medium cursor-pointer transition-all',
                                            'border border-foreground/10 hover:bg-foreground/[0.04] text-foreground/70',
                                            logoUploading && 'opacity-50 pointer-events-none'
                                        )}>
                                            {logoUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                                            {logoUploading ? 'Enviando...' : 'Selecionar arquivo'}
                                            <input
                                                type="file"
                                                accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                                className="hidden"
                                                disabled={logoUploading}
                                                onChange={(e) => {
                                                    const file = e.target.files?.[0];
                                                    if (file) uploadLogo(file, 'main');
                                                    e.target.value = '';
                                                }}
                                            />
                                        </label>
                                        <p className="text-[10px] text-foreground/35">PNG, JPG, WEBP ou SVG — máx. 5 MB</p>
                                    </div>

                                    {/* Logo da Sidebar */}
                                    <div className="space-y-3">
                                        <div>
                                            <p className="text-sm font-semibold text-foreground">Logo da Sidebar</p>
                                            <p className="text-xs text-foreground/50 mt-0.5">Exclusiva para a barra lateral (opcional — usa a principal se vazia)</p>
                                        </div>
                                        <div className="flex items-center justify-center h-28 rounded-xl bg-foreground/[0.03] border-2 border-dashed border-foreground/10 relative overflow-hidden">
                                            {currentSidebarLogoUrl ? (
                                                <img
                                                    src={currentSidebarLogoUrl}
                                                    alt="Logo sidebar"
                                                    className="max-h-24 max-w-full object-contain p-2"
                                                />
                                            ) : currentLogoUrl ? (
                                                <div className="flex flex-col items-center gap-1.5 text-foreground/30">
                                                    <img src={currentLogoUrl} alt="Usando principal" className="max-h-16 max-w-full object-contain opacity-40" />
                                                    <span className="text-[10px]">Usando logo principal</span>
                                                </div>
                                            ) : (
                                                <div className="flex flex-col items-center gap-1.5 text-foreground/30">
                                                    <ImagePlus className="w-8 h-8" />
                                                    <span className="text-xs">Nenhuma logo</span>
                                                </div>
                                            )}
                                        </div>
                                        <div className="flex gap-2">
                                            <label className={cn(
                                                'flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-medium cursor-pointer transition-all',
                                                'border border-foreground/10 hover:bg-foreground/[0.04] text-foreground/70',
                                                sidebarLogoUploading && 'opacity-50 pointer-events-none'
                                            )}>
                                                {sidebarLogoUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImagePlus className="w-4 h-4" />}
                                                {sidebarLogoUploading ? 'Enviando...' : 'Selecionar'}
                                                <input
                                                    type="file"
                                                    accept="image/png,image/jpeg,image/webp,image/svg+xml"
                                                    className="hidden"
                                                    disabled={sidebarLogoUploading}
                                                    onChange={(e) => {
                                                        const file = e.target.files?.[0];
                                                        if (file) uploadLogo(file, 'sidebar');
                                                        e.target.value = '';
                                                    }}
                                                />
                                            </label>
                                            {currentSidebarLogoUrl && (
                                                <button
                                                    onClick={removeSidebarLogo}
                                                    className="px-3 py-2.5 rounded-xl border border-red-500/20 text-red-500 hover:bg-red-500/10 transition-all"
                                                    title="Remover logo da sidebar"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                        <p className="text-[10px] text-foreground/35">PNG, JPG, WEBP ou SVG — máx. 5 MB</p>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ─── AI Section ─── */}
                    <div className="rounded-2xl border border-foreground/10 overflow-hidden">
                        <button onClick={() => toggleSection('ai')} className="w-full flex items-center justify-between p-5 hover:bg-foreground/[0.02] transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-violet-500/10"><Brain className="w-5 h-5 text-violet-500" /></div>
                                <div className="text-left">
                                    <h2 className="font-semibold text-foreground">Inteligência Artificial</h2>
                                    <p className="text-xs text-foreground/50">Chaves de API dos provedores de IA (Gemini, OpenAI, Groq)</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                {settings && (
                                    <div className="flex gap-1.5">
                                        <StatusDot active={settings.ai.hasGoogleKey} label="Gemini" />
                                        <StatusDot active={settings.ai.hasOpenaiKey} label="OpenAI" />
                                        <StatusDot active={settings.ai.hasGroqKey} label="Groq" />
                                    </div>
                                )}
                                {expandedSection === 'ai' ? <ChevronUp className="w-5 h-5 text-foreground/30" /> : <ChevronDown className="w-5 h-5 text-foreground/30" />}
                            </div>
                        </button>
                        {expandedSection === 'ai' && settings && (
                            <div className="px-5 pb-5 border-t border-foreground/5">
                                <div className="mt-5 flex items-start gap-4 p-5 rounded-2xl bg-violet-500/5 border border-violet-500/15">
                                    <div className="p-2 rounded-lg bg-violet-500/10 shrink-0">
                                        <Lock className="w-5 h-5 text-violet-500" />
                                    </div>
                                    <div>
                                        <p className="font-semibold text-foreground text-sm mb-1">Gerenciado pelo Administrador do Sistema</p>
                                        <p className="text-xs text-foreground/55 leading-relaxed">As chaves de API de inteligência artificial (Gemini, OpenAI, Groq) são configuradas centralmente pelo administrador da plataforma. Para solicitar alterações ou atualizar as chaves, entre em contato com o suporte.</p>
                                        <div className="mt-3 flex flex-wrap gap-2">
                                            {[
                                                { label: 'Gemini', active: settings.ai.hasGoogleKey },
                                                { label: 'OpenAI', active: settings.ai.hasOpenaiKey },
                                                { label: 'Groq', active: settings.ai.hasGroqKey },
                                            ].map(k => (
                                                <span key={k.label} className={cn('flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium', k.active ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400' : 'bg-foreground/5 text-foreground/40')}>
                                                    {k.active ? <CheckCircle2 className="w-3 h-3" /> : <XCircle className="w-3 h-3" />}
                                                    {k.label}
                                                </span>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* ─── Payment Section ─── */}
                    <div className="rounded-2xl border border-foreground/10 overflow-hidden">
                        <button onClick={() => toggleSection('payment')} className="w-full flex items-center justify-between p-5 hover:bg-foreground/[0.02] transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-green-500/10"><CreditCard className="w-5 h-5 text-green-500" /></div>
                                <div className="text-left">
                                    <h2 className="font-semibold text-foreground">Gateway de Pagamento</h2>
                                    <p className="text-xs text-foreground/50">Mercado Pago, Asaas ou pagamento manual</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                {settings && (
                                    <span className={cn("px-2.5 py-1 rounded-lg text-xs font-medium", settings.payment.provider !== 'manual' ? "bg-green-500/10 text-green-500" : "bg-foreground/5 text-foreground/40")}>
                                        {GATEWAY_PROVIDERS.find(p => p.value === settings.payment.provider)?.label || 'Manual'}
                                    </span>
                                )}
                                {expandedSection === 'payment' ? <ChevronUp className="w-5 h-5 text-foreground/30" /> : <ChevronDown className="w-5 h-5 text-foreground/30" />}
                            </div>
                        </button>
                        {expandedSection === 'payment' && settings && (
                            <div className="px-5 pb-5 border-t border-foreground/5 space-y-4 mt-5">
                                <div>
                                    <label className="block text-sm font-medium text-foreground/70 mb-2">Gateway de Pagamento</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {GATEWAY_PROVIDERS.map(gw => (
                                            <button key={gw.value} type="button"
                                                onClick={() => setSettings({ ...settings, payment: { ...settings.payment, provider: gw.value } })}
                                                className={cn('flex flex-col items-center gap-1 p-3 rounded-xl border text-center transition-all text-xs font-medium',
                                                    settings.payment.provider === gw.value
                                                        ? 'border-green-500 bg-green-500/5 ring-1 ring-green-500/30 text-green-600 dark:text-green-400'
                                                        : 'border-foreground/10 hover:border-foreground/20 text-foreground/60'
                                                )}>
                                                {settings.payment.provider === gw.value && <CheckCircle2 className="w-3.5 h-3.5" />}
                                                {gw.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                {settings.payment.provider !== 'manual' && (
                                    <div className="space-y-3">
                                        <div className="flex items-center justify-between px-4 py-3 rounded-xl bg-foreground/[0.03] border border-foreground/8">
                                            <div>
                                                <p className="text-sm font-medium text-foreground">Modo Sandbox (Teste)</p>
                                                <p className="text-xs text-foreground/50">Ative para transações de teste sem cobranças reais</p>
                                            </div>
                                            <button type="button" onClick={() => setSettings({ ...settings, payment: { ...settings.payment, sandbox: !settings.payment.sandbox } })}
                                                className={cn('w-10 h-6 rounded-full transition-colors relative', settings.payment.sandbox ? 'bg-amber-500' : 'bg-foreground/20')}>
                                                <span className={cn('block w-4 h-4 rounded-full bg-white shadow-sm transition-transform absolute top-1', settings.payment.sandbox ? 'left-5' : 'left-1')} />
                                            </button>
                                        </div>
                                        <ApiKeyField
                                            label={settings.payment.provider === 'mercadopago' ? 'Access Token' : 'API Key'}
                                            value={editPayApiKey} onChange={setEditPayApiKey}
                                            show={showPayApiKey} onToggleShow={() => setShowPayApiKey(!showPayApiKey)}
                                            hasKey={settings.payment.hasApiKey}
                                            placeholder={settings.payment.provider === 'mercadopago' ? 'APP_USR-...' : 'API Key'}
                                            helpText={settings.payment.provider === 'mercadopago' ? 'Access Token do Mercado Pago. Encontrado em Credenciais no painel.' : 'Chave de API do Asaas.'}
                                        />
                                        <ApiKeyField
                                            label={settings.payment.provider === 'mercadopago' ? 'Client Secret' : 'Secret Key'}
                                            value={editPaySecret} onChange={setEditPaySecret}
                                            show={showPaySecret} onToggleShow={() => setShowPaySecret(!showPaySecret)}
                                            hasKey={settings.payment.hasSecret}
                                            placeholder="Secret..."
                                        />
                                        <ApiKeyField
                                            label="Webhook Secret"
                                            value={editWebhookSecret} onChange={setEditWebhookSecret}
                                            show={showWebhookSecret} onToggleShow={() => setShowWebhookSecret(!showWebhookSecret)}
                                            hasKey={false}
                                            placeholder="Chave para validar eventos do webhook"
                                        />
                                    </div>
                                )}
                                <button onClick={handleSave} disabled={saving}
                                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-green-600 hover:bg-green-700 text-white text-sm font-semibold transition-colors disabled:opacity-50">
                                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                    {saving ? 'Salvando...' : 'Salvar'}
                                </button>
                            </div>
                        )}
                    </div>

                    {/* ─── WhatsApp Section ─── */}
                    <div className="rounded-2xl border border-foreground/10 overflow-hidden">
                        <button onClick={() => toggleSection('whatsapp')} className="w-full flex items-center justify-between p-5 hover:bg-foreground/[0.02] transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-emerald-500/10"><Smartphone className="w-5 h-5 text-emerald-500" /></div>
                                <div className="text-left">
                                    <h2 className="font-semibold text-foreground">WhatsApp</h2>
                                    <p className="text-xs text-foreground/50">Provedor de conexão e configuração</p>
                                </div>
                            </div>
                            <div className="flex items-center gap-3">
                                {waStatus && (
                                    <span className={cn("flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium", waStatus.instance?.state === 'open' ? "bg-green-500/10 text-green-500" : waStatus.instance?.state === 'connecting' ? "bg-amber-500/10 text-amber-500" : "bg-red-500/10 text-red-400")}>
                                        {waStatus.instance?.state === 'open' ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                                        {waStatus.instance?.state === 'open' ? 'Conectado' : waStatus.instance?.state === 'connecting' ? 'Conectando...' : 'Desconectado'}
                                    </span>
                                )}
                                {expandedSection === 'whatsapp' ? <ChevronUp className="w-5 h-5 text-foreground/30" /> : <ChevronDown className="w-5 h-5 text-foreground/30" />}
                            </div>
                        </button>

                        {expandedSection === 'whatsapp' && (
                            <div className="px-5 pb-5 space-y-4 border-t border-foreground/5">
                                {/* Status cards */}
                                {waLoading ? (
                                    <div className="pt-5 flex justify-center py-8"><Loader2 className="w-6 h-6 animate-spin text-foreground/30" /></div>
                                ) : (
                                    <div className="pt-5 grid grid-cols-1 md:grid-cols-3 gap-4">
                                        <div className="p-4 rounded-xl bg-foreground/[0.03] border border-foreground/8">
                                            <p className="text-xs text-foreground/50 mb-1">Status</p>
                                            <div className="flex items-center gap-2">
                                                <span className={cn("w-2.5 h-2.5 rounded-full", waStatus?.instance?.state === 'open' ? "bg-green-500 animate-pulse" : "bg-red-400")} />
                                                <span className="font-medium text-sm text-foreground">{waStatus?.instance?.state === 'open' ? 'Online' : waStatus?.instance?.state === 'connecting' ? 'Conectando' : 'Offline'}</span>
                                            </div>
                                        </div>
                                        <div className="p-4 rounded-xl bg-foreground/[0.03] border border-foreground/8">
                                            <p className="text-xs text-foreground/50 mb-1">Provedor</p>
                                            <p className="font-medium text-sm text-foreground capitalize">{settings?.whatsapp?.provider || waStatus?.provider || 'N/A'}</p>
                                        </div>
                                        <div className="p-4 rounded-xl bg-foreground/[0.03] border border-foreground/8">
                                            <p className="text-xs text-foreground/50 mb-1">Configurado</p>
                                            <p className="font-medium text-sm text-foreground">{waStatus?.configured ? 'Sim' : 'Pendente'}</p>
                                        </div>
                                    </div>
                                )}

                                {/* ─ Provider selector ─ */}
                                {settings?.whatsapp && (
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-2">Provedor WhatsApp</label>
                                        <div className="grid grid-cols-2 gap-3">
                                            {[
                                                { value: 'baileys', label: 'Baileys (QR Code)', desc: 'Conecte via QR Code. Não requer conta Business API.', icon: '📱' },
                                                { value: 'meta', label: 'Meta Business API', desc: 'Integração oficial via API do Meta. Requer conta aprovada.', icon: '🔷' },
                                            ].map(opt => (
                                                <button
                                                    key={opt.value}
                                                    type="button"
                                                    onClick={() => setSettings({ ...settings, whatsapp: { ...settings.whatsapp, provider: opt.value } })}
                                                    className={cn(
                                                        'flex flex-col gap-1 p-4 rounded-xl border text-left transition-all',
                                                        settings.whatsapp.provider === opt.value
                                                            ? 'border-emerald-500 bg-emerald-500/5 ring-1 ring-emerald-500/30'
                                                            : 'border-foreground/10 hover:border-foreground/20 hover:bg-foreground/[0.02]'
                                                    )}
                                                >
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-lg">{opt.icon}</span>
                                                        <span className={cn('text-sm font-semibold', settings.whatsapp.provider === opt.value ? 'text-emerald-600 dark:text-emerald-400' : 'text-foreground')}>{opt.label}</span>
                                                        {settings.whatsapp.provider === opt.value && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 ml-auto" />}
                                                    </div>
                                                    <p className="text-xs text-foreground/50">{opt.desc}</p>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* ─ Baileys: QR / connect ─ */}
                                {settings?.whatsapp?.provider !== 'meta' && !waLoading && waStatus?.instance?.state !== 'open' && (
                                    <div className="space-y-3">
                                        {waStatus?.qrcode?.base64 && (
                                            <div className="flex flex-col items-center gap-3 p-6 rounded-xl bg-white dark:bg-foreground/5 border border-foreground/10">
                                                <QrCode className="w-5 h-5 text-foreground/40" />
                                                <p className="text-sm text-foreground/60">Escaneie o QR Code com o WhatsApp</p>
                                                <img src={waStatus.qrcode.base64} alt="QR Code WhatsApp" className="w-64 h-64 rounded-xl" />
                                                <p className="text-xs text-foreground/40">O QR Code expira em 60 segundos</p>
                                            </div>
                                        )}
                                        <div className="flex gap-3">
                                            <button onClick={handleWhatsAppConnect} disabled={waConnecting} className="flex-1 flex items-center justify-center gap-2 py-3 rounded-xl font-medium text-sm bg-emerald-500 text-white hover:bg-emerald-600 transition-all disabled:opacity-50">
                                                {waConnecting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Smartphone className="w-4 h-4" />}
                                                {waConnecting ? 'Conectando...' : 'Conectar WhatsApp'}
                                            </button>
                                            <button onClick={loadWhatsAppStatus} className="px-4 py-3 rounded-xl font-medium text-sm bg-foreground/5 hover:bg-foreground/10 border border-foreground/10 transition-all">
                                                <RefreshCw className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                )}

                                {/* ─ Connected state ─ */}
                                {!waLoading && waStatus?.instance?.state === 'open' && (
                                    <div className="space-y-3">
                                        <div className="p-4 rounded-xl bg-green-500/5 border border-green-500/10">
                                            <div className="flex items-center justify-between">
                                                <div>
                                                    <div className="flex items-center gap-2 text-green-600 dark:text-green-400 text-sm font-medium">
                                                        <CheckCircle2 className="w-4 h-4" />
                                                        WhatsApp conectado e funcionando
                                                    </div>
                                                    <p className="text-xs text-foreground/50 mt-1">Mensagens estão sendo recebidas e processadas automaticamente.</p>
                                                </div>
                                                {!waConfirmDisconnect && (
                                                    <button
                                                        onClick={() => setWaConfirmDisconnect(true)}
                                                        disabled={waDisconnecting}
                                                        className="ml-4 shrink-0 flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-red-400 border border-red-500/20 hover:bg-red-500/10 transition-colors disabled:opacity-50"
                                                    >
                                                        <WifiOff className="w-3.5 h-3.5" />
                                                        Desconectar número
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {waConfirmDisconnect && (
                                            <div className="p-4 rounded-xl bg-red-500/5 border border-red-500/20 space-y-3">
                                                <p className="text-sm text-red-400 font-medium">Tem certeza que deseja desconectar o número?</p>
                                                <p className="text-xs text-foreground/50">O WhatsApp será desconectado imediatamente. Será necessário escanear o QR Code novamente para reconectar.</p>
                                                <div className="flex gap-2">
                                                    <button
                                                        onClick={handleWhatsAppDisconnect}
                                                        disabled={waDisconnecting}
                                                        className="flex items-center gap-2 px-4 py-2 rounded-lg bg-red-500 hover:bg-red-600 text-white text-sm font-medium transition-colors disabled:opacity-50"
                                                    >
                                                        {waDisconnecting ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <WifiOff className="w-3.5 h-3.5" />}
                                                        {waDisconnecting ? 'Desconectando...' : 'Sim, desconectar'}
                                                    </button>
                                                    <button
                                                        onClick={() => setWaConfirmDisconnect(false)}
                                                        disabled={waDisconnecting}
                                                        className="px-4 py-2 rounded-lg border border-foreground/10 text-sm font-medium hover:bg-foreground/5 transition-colors disabled:opacity-50"
                                                    >
                                                        Cancelar
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}

                                {waError && (
                                    <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm flex items-center gap-2">
                                        <AlertTriangle className="w-4 h-4 shrink-0" />
                                        {waError}
                                    </div>
                                )}

                                {/* ─ Meta: credential fields ─ */}
                                {settings?.whatsapp?.provider === 'meta' && (
                                    <div className="space-y-4 pt-2">
                                        <div className="flex items-center gap-2 pb-1">
                                            <div className="h-px flex-1 bg-foreground/10" />
                                            <span className="text-xs font-medium text-foreground/40 uppercase tracking-wider">Credenciais Meta Business API</span>
                                            <div className="h-px flex-1 bg-foreground/10" />
                                        </div>
                                        <ApiKeyField label="Access Token" value={editMetaToken} onChange={setEditMetaToken} show={showMetaToken} onToggleShow={() => setShowMetaToken(!showMetaToken)} hasKey={settings.whatsapp.hasAccessToken} placeholder="EAAG..." helpText="Token de acesso permanente da API do WhatsApp Business." helpUrl="https://developers.facebook.com/docs/whatsapp/business-management-api/get-started" />
                                        <div className="p-4 rounded-xl bg-foreground/[0.02] border border-foreground/8 space-y-2">
                                            <div className="flex items-center gap-2">
                                                <Key className="w-3.5 h-3.5 text-foreground/40" />
                                                <label className="text-sm font-medium text-foreground/80">Phone Number ID</label>
                                                {editMetaPhoneId && <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />}
                                            </div>
                                            <input type="text" value={editMetaPhoneId} onChange={e => setEditMetaPhoneId(e.target.value)} placeholder="123456789012345" className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/20" />
                                            <p className="text-xs text-foreground/40">ID do número de telefone no WhatsApp Business.</p>
                                        </div>
                                        <div className="p-4 rounded-xl bg-foreground/[0.02] border border-foreground/8 space-y-2">
                                            <div className="flex items-center gap-2">
                                                <Key className="w-3.5 h-3.5 text-foreground/40" />
                                                <label className="text-sm font-medium text-foreground/80">WABA ID</label>
                                                {editMetaWabaId && <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />}
                                            </div>
                                            <input type="text" value={editMetaWabaId} onChange={e => setEditMetaWabaId(e.target.value)} placeholder="123456789012345" className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/20" />
                                            <p className="text-xs text-foreground/40">WhatsApp Business Account ID.</p>
                                        </div>
                                        <ApiKeyField label="Verify Token" value={editMetaVerify} onChange={setEditMetaVerify} show={showMetaVerify} onToggleShow={() => setShowMetaVerify(!showMetaVerify)} hasKey={settings.whatsapp.hasVerifyToken} placeholder="seu_token_de_verificacao" helpText="Token de verificação definido por você ao configurar o webhook no Meta." />
                                        <ApiKeyField label="App Secret" value={editMetaSecret} onChange={setEditMetaSecret} show={showMetaSecret} onToggleShow={() => setShowMetaSecret(!showMetaSecret)} hasKey={settings.whatsapp.hasAppSecret} placeholder="abc123def456..." helpText="App Secret do aplicativo Meta. Usado para validar assinaturas de webhook." />
                                        {tenantId && (
                                            <div className="p-4 rounded-xl bg-blue-500/5 border border-blue-500/10">
                                                <div className="flex items-start gap-3">
                                                    <Info className="w-4 h-4 text-blue-400 mt-0.5 shrink-0" />
                                                    <div className="text-xs text-foreground/60 space-y-1.5">
                                                        <p><strong>Webhook URL para configurar no Meta:</strong></p>
                                                        <code className="block p-2 rounded-lg bg-foreground/5 text-foreground/70 break-all">{typeof window !== 'undefined' ? window.location.origin : 'https://seu-dominio.com'}/whatsapp/webhook</code>
                                                        <p>Use o Verify Token definido acima. Inscreva-se no campo: <strong>messages</strong></p>
                                                    </div>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    {/* ─── Segurança e Sessões ─── */}
                    <div className="rounded-2xl border border-foreground/10 overflow-hidden">
                        <button
                            onClick={() => {
                                toggleSection('seguranca');
                                if (expandedSection !== 'seguranca') loadSessions();
                            }}
                            className="w-full flex items-center justify-between p-5 hover:bg-foreground/[0.02] transition-colors"
                        >
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-blue-500/10"><Shield className="w-5 h-5 text-blue-500" /></div>
                                <div className="text-left">
                                    <h2 className="font-semibold text-foreground">Segurança e Sessões</h2>
                                    <p className="text-xs text-foreground/50">Gerencie sessões ativas em seus dispositivos</p>
                                </div>
                            </div>
                            {expandedSection === 'seguranca' ? <ChevronUp className="w-5 h-5 text-foreground/30" /> : <ChevronDown className="w-5 h-5 text-foreground/30" />}
                        </button>
                        {expandedSection === 'seguranca' && (
                            <div className="px-5 pb-5 border-t border-foreground/5 space-y-4 pt-5">
                                <div className="flex items-center justify-between">
                                    <p className="text-sm text-foreground/70">Sessões ativas ({sessions.length})</p>
                                    {sessions.length > 1 && (
                                        <button
                                            onClick={revokeAllSessions}
                                            disabled={revokeAllLoading}
                                            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/10 text-red-500 hover:bg-red-500/20 transition-colors disabled:opacity-50"
                                        >
                                            {revokeAllLoading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Lock className="w-3 h-3" />}
                                            Encerrar outras sessões
                                        </button>
                                    )}
                                </div>
                                {sessionsLoading ? (
                                    <div className="flex justify-center py-6"><Loader2 className="w-5 h-5 animate-spin text-foreground/30" /></div>
                                ) : sessions.length === 0 ? (
                                    <p className="text-sm text-foreground/40 text-center py-4">Nenhuma sessão ativa encontrada</p>
                                ) : (
                                    <div className="space-y-2">
                                        {sessions.map((session) => (
                                            <div key={session.id} className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.02] border border-foreground/8">
                                                <div className="p-2 rounded-lg bg-foreground/5">
                                                    {session.deviceInfo === 'Mobile' ? <Smartphone className="w-4 h-4 text-foreground/40" /> : <Shield className="w-4 h-4 text-foreground/40" />}
                                                </div>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium text-foreground">{session.deviceInfo || 'Dispositivo desconhecido'}</p>
                                                    <p className="text-xs text-foreground/40">
                                                        IP: {session.ipAddress || 'desconhecido'} · Criada {new Date(session.createdAt).toLocaleDateString('pt-BR')}
                                                        {session.lastUsedAt && ` · Último uso ${new Date(session.lastUsedAt).toLocaleDateString('pt-BR')}`}
                                                    </p>
                                                </div>
                                                <button
                                                    onClick={() => revokeSession(session.id)}
                                                    disabled={revokingSession === session.id}
                                                    className="p-1.5 rounded-lg hover:bg-red-500/10 text-foreground/30 hover:text-red-500 transition-colors disabled:opacity-50"
                                                    title="Encerrar sessão"
                                                >
                                                    {revokingSession === session.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}
                                <p className="text-xs text-foreground/30">
                                    As sessões expiram automaticamente após 7 dias de inatividade.
                                </p>
                            </div>
                        )}
                    </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

function StatusDot({ active, label }: { active: boolean; label: string }) {
    return (
        <span className={cn("hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-medium", active ? "bg-green-500/10 text-green-500" : "bg-foreground/5 text-foreground/30")}>
            <span className={cn("w-1.5 h-1.5 rounded-full", active ? "bg-green-500" : "bg-foreground/20")} />
            {label}
        </span>
    );
}

function ApiKeyField({
    label, value, onChange, show, onToggleShow, hasKey, placeholder, helpText, helpUrl,
    testResult, testing, onTest,
}: {
    label: string;
    value: string;
    onChange: (v: string) => void;
    show: boolean;
    onToggleShow: () => void;
    hasKey: boolean;
    placeholder?: string;
    helpText?: string;
    helpUrl?: string;
    testResult?: TestResult;
    testing?: boolean;
    onTest?: () => void;
}) {
    return (
        <div className="p-4 rounded-xl bg-foreground/[0.02] border border-foreground/8 space-y-2">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                    <Key className="w-3.5 h-3.5 text-foreground/40" />
                    <label className="text-sm font-medium text-foreground/80">{label}</label>
                    {hasKey && <CheckCircle2 className="w-3.5 h-3.5 text-green-500" />}
                </div>
                <div className="flex items-center gap-2">
                    {onTest && (
                        <button
                            onClick={onTest}
                            disabled={testing || !hasKey}
                            className="flex items-center gap-1 px-2 py-1 rounded-lg text-xs bg-foreground/5 hover:bg-foreground/10 text-foreground/60 disabled:opacity-40 transition-colors"
                        >
                            {testing ? <Loader2 className="w-3 h-3 animate-spin" /> : <TestTube className="w-3 h-3" />}
                            {testing ? 'Testando...' : 'Testar'}
                        </button>
                    )}
                </div>
            </div>
            <div className="flex gap-2">
                <input
                    type={show ? 'text' : 'password'}
                    value={value}
                    onChange={e => onChange(e.target.value)}
                    placeholder={placeholder}
                    className="flex-1 px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/20"
                />
                <button onClick={onToggleShow} className="p-2.5 rounded-xl bg-foreground/5 hover:bg-foreground/10 border border-foreground/10 transition-colors">
                    {show ? <EyeOff className="w-4 h-4 text-foreground/50" /> : <Eye className="w-4 h-4 text-foreground/50" />}
                </button>
            </div>
            {helpText && (
                <p className="text-xs text-foreground/40">
                    {helpText}
                    {helpUrl && (
                        <> — <a href={helpUrl} target="_blank" rel="noopener noreferrer" className="text-blue-400 underline">Ver documentação</a></>
                    )}
                </p>
            )}
            {testResult && (
                <div className={cn("flex items-center gap-1.5 text-xs font-medium", testResult.success ? "text-green-500" : "text-red-400")}>
                    {testResult.success ? <CheckCircle2 className="w-3.5 h-3.5" /> : <XCircle className="w-3.5 h-3.5" />}
                    {testResult.message}
                </div>
            )}
        </div>
    );
}
