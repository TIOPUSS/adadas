'use client';

import React, { useState, useEffect, use, useRef } from 'react';
import Link from 'next/link';
import {
    Building2, ArrowLeft, Loader2, Save, Eye, UserPlus,
    Palette, Settings, BarChart3, Users, MessageSquare, Contact,
    ToggleLeft, ToggleRight, Shield, Calendar, Globe, Image, Moon,
    Hash, FileText, KeyRound, Eye as EyeIcon, EyeOff, Check,
    Brain, CheckCircle, Upload, X, DollarSign, Percent, CreditCard,
    TrendingUp, Zap, Crown, Star, Package, Smartphone, Clock
} from 'lucide-react';
import { superadminFetch, setImpersonating } from '@/lib/superadmin-auth';
import SuperAdminHeader from '@/components/superadmin/SuperAdminHeader';
import AceleraBillingTab from '@/components/superadmin/AceleraBillingTab';
import { clearFeaturesCache } from '@/hooks/useTenantFeatures';
import ConversationBillingTab from '@/components/superadmin/ConversationBillingTab';
import { saveSession, setSessionCookie } from '@/lib/auth';

const FEATURES = [
    { key: 'featureBot', label: 'Bot', icon: Brain, desc: 'Chatbot automático' },
    { key: 'featureCommercial', label: 'Comercial', icon: DollarSign, desc: 'Fluxo de vendas' },
    { key: 'featureFinancial', label: 'Financeiro', icon: CreditCard, desc: 'Gestão financeira' },
    { key: 'featureRag', label: 'RAG', icon: FileText, desc: 'Base de conhecimento' },
    { key: 'featureFlowBuilder', label: 'Flow Builder', icon: Zap, desc: 'Editor de fluxos' },
    { key: 'featureReports', label: 'Relatórios', icon: BarChart3, desc: 'Dashboards e métricas' },
    { key: 'featureSla', label: 'SLA', icon: TrendingUp, desc: 'Controle de SLA' },
    { key: 'featureTeams', label: 'Equipes', icon: Users, desc: 'Gestão de equipes' },
    { key: 'featureBilling', label: 'Billing', icon: Percent, desc: 'Cobrança por conversa/venda' },
    { key: 'featureVehicles', label: 'Veículos', icon: Package, desc: 'Gestão de veículos' },
];

const PLAN_CONFIG: Record<string, { label: string; icon: React.ElementType; color: string; bg: string }> = {
    free: { label: 'Free', icon: Package, color: 'text-gray-600', bg: 'bg-gray-100 dark:bg-gray-800' },
    basic: { label: 'Basic', icon: Star, color: 'text-blue-600', bg: 'bg-blue-50 dark:bg-blue-900/20' },
    pro: { label: 'Pro', icon: Crown, color: 'text-violet-600', bg: 'bg-violet-50 dark:bg-violet-900/20' },
    enterprise: { label: 'Enterprise', icon: Zap, color: 'text-amber-600', bg: 'bg-amber-50 dark:bg-amber-900/20' },
};

type Tab = 'geral' | 'branding' | 'features' | 'plano' | 'stats' | 'admin' | 'acelera' | 'billing' | 'apikeys';

interface TenantData {
    id: string;
    name: string;
    slug: string;
    phone?: string;
    logoUrl?: string;
    status: string;
    notes?: string;
    plan: string;
    createdAt: string;
    primaryColor?: string;
    secondaryColor?: string;
    accentColor?: string;
    darkMode?: boolean;
    faviconUrl?: string;
    loginBgUrl?: string;
    features?: Record<string, boolean>;
    maxUsers?: number;
    maxContacts?: number;
    maxMessages?: number;
    planExpiry?: string;
    billingValuePerConversation?: number;
    billingPercentExisting?: number;
    billingPercentNew?: number;
    billingSetupDone?: boolean;
    admins?: Array<{ id: string; name: string; email: string; role: string }>;
}

interface TenantStats {
    users: number;
    contacts: number;
    messages: number;
    departments: number;
}

const inputCls = "w-full px-4 py-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/30 focus:border-[#2563EB] transition-colors";
const labelCls = "block text-xs font-semibold text-gray-500 dark:text-gray-400 mb-1.5 uppercase tracking-wider";

export default function EditTenantPage({ params }: { params: Promise<{ id: string }> }) {
    const { id } = use(params);
    const [tab, setTab] = useState<Tab>('geral');
    const [tenant, setTenant] = useState<TenantData | null>(null);
    const [stats, setStats] = useState<TenantStats | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [impersonateLoading, setImpersonateLoading] = useState(false);

    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [logoUrl, setLogoUrl] = useState('');
    const [notes, setNotes] = useState('');
    const [tenantType, setTenantType] = useState<'farmacia' | 'rh' | 'geral'>('geral');

    const [primaryColor, setPrimaryColor] = useState('#2563EB');
    const [secondaryColor, setSecondaryColor] = useState('#1e40af');
    const [accentColor, setAccentColor] = useState('#3b82f6');
    const [darkMode, setDarkMode] = useState(false);
    const [faviconUrl, setFaviconUrl] = useState('');
    const [loginBgUrl, setLoginBgUrl] = useState('');

    const [features, setFeatures] = useState<Record<string, boolean>>({});

    const [plan, setPlan] = useState('free');
    const [isTrial, setIsTrial] = useState(false);
    const [trialDays, setTrialDays] = useState(3);
    const [maxUsers, setMaxUsers] = useState(5);
    const [maxContacts, setMaxContacts] = useState(1000);
    const [maxMessages, setMaxMessages] = useState(10000);
    const [planExpiry, setPlanExpiry] = useState('');
    const [billingValuePerConversation, setBillingValuePerConversation] = useState(1.50);
    const [billingPercentExisting, setBillingPercentExisting] = useState(5);
    const [billingPercentNew, setBillingPercentNew] = useState(20);
    const [billingSetupDone, setBillingSetupDone] = useState(false);

    const [adminName, setAdminName] = useState('');
    const [adminEmail, setAdminEmail] = useState('');
    const [adminPassword, setAdminPassword] = useState('');
    const [adminCreating, setAdminCreating] = useState(false);
    const [adminError, setAdminError] = useState('');

    const [keys, setKeys] = useState<any>(null);
    const [keysLoading, setKeysLoading] = useState(false);

    const [logoUploading, setLogoUploading] = useState(false);
    const [logoUploadError, setLogoUploadError] = useState('');
    const logoInputRef = useRef<HTMLInputElement>(null);
    const [keysSaving, setKeysSaving] = useState(false);
    const [showGoogleKey, setShowGoogleKey] = useState(false);
    const [showOpenaiKey, setShowOpenaiKey] = useState(false);
    const [showGroqKey, setShowGroqKey] = useState(false);
    const [editGoogleKey, setEditGoogleKey] = useState('');
    const [editOpenaiKey, setEditOpenaiKey] = useState('');
    const [editGroqKey, setEditGroqKey] = useState('');
    const [editLlmProvider, setEditLlmProvider] = useState('gemini');
    const [editLlmFallback, setEditLlmFallback] = useState('none');
    const [editWaProvider, setEditWaProvider] = useState('baileys');
    const [editPayProvider, setEditPayProvider] = useState('manual');
    const [editPayApiKey, setEditPayApiKey] = useState('');
    const [editPaySecret, setEditPaySecret] = useState('');
    const [editPayWebhookSecret, setEditPayWebhookSecret] = useState('');
    const [editPaySandbox, setEditPaySandbox] = useState(true);
    const [showPayApiKey, setShowPayApiKey] = useState(false);
    const [showPaySecret, setShowPaySecret] = useState(false);
    const [showPayWebhookSecret, setShowPayWebhookSecret] = useState(false);

    useEffect(() => {
        loadTenant();
        loadKeys();
    }, [id]);

    useEffect(() => {
        if (tab === 'stats') loadStats();
    }, [tab, id]);

    const loadTenant = async () => {
        try {
            const res = await superadminFetch(`/api/superadmin/tenants/${id}`);
            if (res.ok) {
                const data = await res.json();
                setTenant(data);
                setName(data.name || '');
                setPhone(data.phone || '');
                setLogoUrl(data.logoUrl || '');
                setNotes(data.notes || '');
                setTenantType(data.tenantType || 'geral');
                setPrimaryColor(data.primaryColor || '#2563EB');
                setSecondaryColor(data.secondaryColor || '#1e40af');
                setAccentColor(data.accentColor || '#3b82f6');
                setDarkMode(data.darkMode || false);
                setFaviconUrl(data.faviconUrl || '');
                setLoginBgUrl(data.loginBgUrl || '');
                setFeatures({
                    featureBot: !!data.featureBot,
                    featureCommercial: !!data.featureCommercial,
                    featureFinancial: !!data.featureFinancial,
                    featureRag: !!data.featureRag,
                    featureFlowBuilder: !!data.featureFlowBuilder,
                    featureReports: !!data.featureReports,
                    featureSla: !!data.featureSla,
                    featureTeams: !!data.featureTeams,
                    featureBilling: !!data.featureBilling,
                });
                setPlan(data.plan || 'free');
                setIsTrial(data.isTrial ?? false);
                setTrialDays(data.trialDays ?? 3);
                setMaxUsers(data.maxUsers || 5);
                setMaxContacts(data.maxContacts || 1000);
                setMaxMessages(data.maxMessagesMonth || data.maxMessages || 10000);
                setPlanExpiry(data.planExpiresAt ? data.planExpiresAt.split('T')[0] : '');
                setBillingValuePerConversation(data.billingValuePerConversation ?? 1.50);
                setBillingPercentExisting(data.billingPercentExisting ?? 5);
                setBillingPercentNew(data.billingPercentNew ?? 20);
                setBillingSetupDone(data.billingSetupDone ?? false);
            }
        } catch {
        } finally {
            setLoading(false);
        }
    };

    const loadStats = async () => {
        try {
            const res = await superadminFetch(`/api/superadmin/tenants/${id}/stats`);
            if (res.ok) setStats(await res.json());
        } catch { }
    };

    const loadKeys = async () => {
        setKeysLoading(true);
        try {
            const res = await superadminFetch(`/api/superadmin/tenants/${id}/keys`);
            if (res.ok) {
                const data = await res.json();
                setKeys(data);
                setEditGoogleKey(data.ai?.googleApiKey || '');
                setEditOpenaiKey(data.ai?.openaiApiKey || '');
                setEditGroqKey(data.ai?.groqApiKey || '');
                setEditLlmProvider(data.ai?.llmProvider || 'gemini');
                setEditLlmFallback(data.ai?.llmFallback || 'none');
                setEditWaProvider(data.whatsapp?.provider || 'baileys');
                setEditPayProvider(data.payment?.provider || 'manual');
                setEditPayApiKey(data.payment?.apiKey || '');
                setEditPaySecret(data.payment?.secret || '');
                setEditPayWebhookSecret(data.payment?.webhookSecret || '');
                setEditPaySandbox(data.payment?.sandbox ?? true);
            }
        } catch { }
        finally { setKeysLoading(false); }
    };

    const handleSaveKeys = async () => {
        setKeysSaving(true);
        setError('');
        setSuccess('');
        try {
            const res = await superadminFetch(`/api/superadmin/tenants/${id}/keys`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    ai: {
                        googleApiKey: editGoogleKey,
                        openaiApiKey: editOpenaiKey,
                        groqApiKey: editGroqKey,
                        llmProvider: editLlmProvider,
                        llmFallback: editLlmFallback === 'none' ? '' : editLlmFallback,
                    },
                    whatsapp: {
                        provider: editWaProvider,
                    },
                    payment: {
                        provider: editPayProvider,
                        apiKey: editPayApiKey,
                        secret: editPaySecret,
                        webhookSecret: editPayWebhookSecret,
                        sandbox: editPaySandbox,
                    },
                }),
            });
            if (res.ok) {
                setSuccess('Chaves salvas com sucesso!');
                setTimeout(() => setSuccess(''), 3000);
                await loadKeys();
            } else {
                const data = await res.json();
                setError(data.error || 'Erro ao salvar');
            }
        } catch {
            setError('Erro de conexão');
        } finally {
            setKeysSaving(false);
        }
    };

    const handleLogoUpload = async (file: File) => {
        setLogoUploading(true);
        setLogoUploadError('');
        try {
            const formData = new FormData();
            formData.append('logo', file);
            const res = await superadminFetch(`/api/superadmin/tenants/${id}/upload-logo`, {
                method: 'POST',
                body: formData,
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao fazer upload');
            setLogoUrl(data.logoUrl);
        } catch (err: any) {
            setLogoUploadError(err.message);
        } finally {
            setLogoUploading(false);
            if (logoInputRef.current) logoInputRef.current.value = '';
        }
    };

    const handleSave = async (e?: React.FormEvent | React.MouseEvent) => {
        if (e) e.preventDefault();
        setSaving(true);
        setError('');
        setSuccess('');
        let method = 'PUT';
        let url = `/api/superadmin/tenants/${id}`;
        let body: Record<string, any> = {};

        if (tab === 'geral') body = { name, phone, logoUrl, notes, tenantType };
        else if (tab === 'branding') body = { primaryColor, secondaryColor, accentColor, darkMode, faviconUrl, loginBgUrl };
        else if (tab === 'features') {
            body = { ...features };
            url = `/api/superadmin/tenants/${id}/features`;
            method = 'PATCH';
        }
        else if (tab === 'plano') body = {
            plan, isTrial, trialDays, maxUsers, maxContacts, maxMessagesMonth: maxMessages,
            planExpiresAt: planExpiry || '',
            billingValuePerConversation, billingPercentExisting, billingPercentNew, billingSetupDone
        };

        try {
            const res = await superadminFetch(url, {
                method,
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (res.ok) {
                setSuccess('Salvo com sucesso!');
                setTimeout(() => setSuccess(''), 3000);
                loadTenant();
            } else {
                const data = await res.json();
                setError(data.error || 'Erro ao salvar');
            }
        } catch {
            setError('Erro de conexão');
        } finally {
            setSaving(false);
        }
    };

    const handleImpersonate = async () => {
        if (!tenant) return;
        setImpersonateLoading(true);
        setError('');
        try {
            const res = await superadminFetch(`/api/superadmin/tenants/${id}/impersonate`, { method: 'POST' });
            if (res.ok) {
                const data = await res.json();
                saveSession({ id: data.user.id, name: data.user.name, role: data.user.role, token: data.token, refreshToken: data.refreshToken });
                setSessionCookie();
                setImpersonating(tenant.slug, tenant.name);
                clearFeaturesCache();
                const { clearBrandingCache } = await import('@/store/useGlobalStore').then(m => m.useGlobalStore.getState());
                clearBrandingCache();
                window.location.href = '/dashboard';
            } else {
                const data = await res.json().catch(() => ({}));
                setError(data.error || 'Erro ao entrar como admin. Verifique se existe um usuário admin criado para este tenant.');
            }
        } catch {
            setError('Erro de conexão ao tentar entrar como admin.');
        } finally {
            setImpersonateLoading(false);
        }
    };

    const handleCreateAdmin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!adminName.trim() || !adminEmail.trim() || !adminPassword.trim()) {
            setAdminError('Preencha todos os campos');
            return;
        }
        setAdminError('');
        setAdminCreating(true);
        try {
            const res = await superadminFetch(`/api/superadmin/tenants/${id}/bootstrap-admin`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: adminName, email: adminEmail, password: adminPassword }),
            });
            if (res.ok) {
                setAdminName('');
                setAdminEmail('');
                setAdminPassword('');
                loadTenant();
            } else {
                const data = await res.json();
                setAdminError(data.error || 'Erro ao criar administrador');
            }
        } catch {
            setAdminError('Erro de conexão');
        } finally {
            setAdminCreating(false);
        }
    };

    const toggleFeature = (key: string) => {
        setFeatures((prev) => ({ ...prev, [key]: !prev[key] }));
    };

    const tabs: { key: Tab; label: string; icon: React.ElementType }[] = [
        { key: 'geral', label: 'Geral', icon: Building2 },
        { key: 'branding', label: 'Branding', icon: Palette },
        { key: 'features', label: 'Features', icon: Settings },
        { key: 'plano', label: 'Plano & Limites', icon: Shield },
        { key: 'stats', label: 'Estatísticas', icon: BarChart3 },
        { key: 'admin', label: 'Admin', icon: Users },
        ...(tenantType === 'farmacia'
            ? [{ key: 'acelera' as Tab, label: 'Acelera Billing', icon: DollarSign }]
            : [{ key: 'billing' as Tab, label: 'Billing', icon: DollarSign }]),
        { key: 'apikeys' as Tab, label: 'API Keys', icon: KeyRound },
    ];

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center">
                <Loader2 className="w-8 h-8 animate-spin text-[#2563EB]" />
            </div>
        );
    }

    if (!tenant) {
        return (
            <div className="min-h-screen bg-gray-50 dark:bg-gray-950 flex items-center justify-center">
                <p className="text-gray-500">Empresa não encontrada</p>
            </div>
        );
    }

    const statusLabel = tenant.status === 'active' ? 'Ativo' : tenant.status === 'blocked' ? 'Bloqueado' : 'Inativo';
    const statusClass = tenant.status === 'active' ? 'bg-green-100 text-green-700 dark:bg-green-500/10 dark:text-green-400' : tenant.status === 'blocked' ? 'bg-red-100 text-red-700 dark:bg-red-500/10 dark:text-red-400' : 'bg-gray-100 text-gray-600 dark:bg-gray-700 dark:text-gray-400';
    const pc = PLAN_CONFIG[plan] || PLAN_CONFIG.free;

    return (
        <div className="min-h-screen bg-gray-50 dark:bg-gray-950">
            <SuperAdminHeader />
            <div className="max-w-4xl mx-auto px-4 py-8">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <Link href="/superadmin/tenants" className="p-2 rounded-lg text-gray-500 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors">
                            <ArrowLeft className="w-5 h-5" />
                        </Link>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-xl font-bold text-gray-900 dark:text-white">{tenant.name}</h1>
                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${statusClass}`}>{statusLabel}</span>
                            </div>
                            <p className="text-sm text-gray-500 dark:text-gray-400 font-mono">{tenant.slug}</p>
                        </div>
                    </div>
                    <button
                        onClick={handleImpersonate}
                        disabled={impersonateLoading}
                        className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-green-600 text-white text-sm font-semibold hover:bg-green-700 disabled:opacity-50 transition-colors"
                    >
                        {impersonateLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Eye className="w-4 h-4" />}
                        Entrar como Admin
                    </button>
                </div>

                <div className="flex flex-wrap gap-1 mb-6 bg-white dark:bg-gray-900 rounded-xl p-1 border border-gray-200 dark:border-gray-800">
                    {tabs.map((t) => (
                        <button
                            key={t.key}
                            onClick={() => { setTab(t.key); setError(''); setSuccess(''); }}
                            className={`flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${tab === t.key ? 'bg-[#2563EB] text-white' : 'text-gray-600 dark:text-gray-400 hover:bg-gray-100 dark:hover:bg-gray-800'}`}
                        >
                            <t.icon className="w-3.5 h-3.5" />
                            {t.label}
                        </button>
                    ))}
                </div>

                {error && <div className="mb-4 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-sm">{error}</div>}
                {success && <div className="mb-4 px-4 py-3 rounded-xl bg-green-50 dark:bg-green-500/10 border border-green-200 dark:border-green-500/20 text-green-700 dark:text-green-400 text-sm flex items-center gap-2"><CheckCircle className="w-4 h-4" />{success}</div>}

                <div className="bg-white dark:bg-gray-900 rounded-xl border border-gray-200 dark:border-gray-800 p-6 shadow-sm">
                    {tab === 'geral' && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className={labelCls}>Nome</label>
                                    <input type="text" value={name} onChange={(e) => setName(e.target.value)} className={inputCls} />
                                </div>
                                <div>
                                    <label className={labelCls}>Telefone</label>
                                    <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className={inputCls} />
                                </div>
                            </div>
                            <div>
                                <label className={labelCls}>Logo da Empresa</label>
                                <input
                                    ref={logoInputRef}
                                    type="file"
                                    accept="image/png,image/jpeg,image/jpg,image/webp,image/svg+xml"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (file) handleLogoUpload(file);
                                    }}
                                />
                                <div className="flex gap-3 items-start">
                                    {logoUrl ? (
                                        <div className="relative shrink-0">
                                            <img
                                                src={logoUrl}
                                                alt="Logo"
                                                className="w-16 h-16 rounded-xl object-contain border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 p-1"
                                                onError={(e) => { (e.target as HTMLImageElement).style.display = 'none'; }}
                                            />
                                            <button
                                                type="button"
                                                onClick={() => setLogoUrl('')}
                                                className="absolute -top-1.5 -right-1.5 w-5 h-5 rounded-full bg-red-500 text-white flex items-center justify-center hover:bg-red-600 transition-colors"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => logoInputRef.current?.click()}
                                            disabled={logoUploading}
                                            className="shrink-0 w-16 h-16 rounded-xl border-2 border-dashed border-gray-300 dark:border-gray-600 flex flex-col items-center justify-center gap-1 hover:border-[#2563EB] hover:bg-blue-50 dark:hover:bg-blue-500/10 transition-colors disabled:opacity-50 cursor-pointer"
                                        >
                                            {logoUploading ? (
                                                <Loader2 className="w-5 h-5 text-blue-500 animate-spin" />
                                            ) : (
                                                <>
                                                    <Upload className="w-4 h-4 text-gray-400" />
                                                    <span className="text-[9px] text-gray-400 font-medium">Upload</span>
                                                </>
                                            )}
                                        </button>
                                    )}
                                    <div className="flex-1 space-y-2">
                                        <input
                                            type="text"
                                            value={logoUrl}
                                            onChange={(e) => setLogoUrl(e.target.value)}
                                            placeholder="Cole a URL ou clique em Upload"
                                            className={inputCls}
                                        />
                                        {logoUrl && (
                                            <button
                                                type="button"
                                                onClick={() => logoInputRef.current?.click()}
                                                disabled={logoUploading}
                                                className="flex items-center gap-1.5 text-xs text-blue-500 hover:text-blue-600 transition-colors disabled:opacity-50"
                                            >
                                                {logoUploading ? <Loader2 className="w-3 h-3 animate-spin" /> : <Upload className="w-3 h-3" />}
                                                {logoUploading ? 'Enviando...' : 'Trocar imagem'}
                                            </button>
                                        )}
                                    </div>
                                </div>
                                {logoUploadError && <p className="text-xs text-red-500 mt-1">{logoUploadError}</p>}
                            </div>
                            <div>
                                <label className={labelCls}>Tipo de Tenant</label>
                                <select value={tenantType} onChange={(e) => setTenantType(e.target.value as any)} className={inputCls}>
                                    <option value="geral">Geral</option>
                                    <option value="farmacia">Farmácia</option>
                                    <option value="rh">RH / Recrutamento</option>
                                </select>
                            </div>
                            <div>
                                <label className={labelCls}>Notas Internas</label>
                                <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} className={`${inputCls} resize-none`} />
                            </div>
                            <div className="flex items-center gap-2 text-xs text-gray-400">
                                <Calendar className="w-3 h-3" />
                                Criado em: {new Date(tenant.createdAt).toLocaleDateString('pt-BR')}
                            </div>
                        </div>
                    )}

                    {tab === 'branding' && (
                        <div className="space-y-6">
                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                <div>
                                    <label className={labelCls}>Cor Primária</label>
                                    <div className="flex items-center gap-3">
                                        <input type="color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer border-0" />
                                        <input type="text" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} className="flex-1 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-mono text-gray-900 dark:text-white" />
                                    </div>
                                </div>
                                <div>
                                    <label className={labelCls}>Cor Secundária</label>
                                    <div className="flex items-center gap-3">
                                        <input type="color" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer border-0" />
                                        <input type="text" value={secondaryColor} onChange={(e) => setSecondaryColor(e.target.value)} className="flex-1 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-mono text-gray-900 dark:text-white" />
                                    </div>
                                </div>
                                <div>
                                    <label className={labelCls}>Cor de Destaque</label>
                                    <div className="flex items-center gap-3">
                                        <input type="color" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="w-10 h-10 rounded-lg cursor-pointer border-0" />
                                        <input type="text" value={accentColor} onChange={(e) => setAccentColor(e.target.value)} className="flex-1 px-3 py-2 rounded-lg bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm font-mono text-gray-900 dark:text-white" />
                                    </div>
                                </div>
                            </div>

                            <div className="flex items-center justify-between py-3 px-4 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                                <div className="flex items-center gap-2">
                                    <Moon className="w-4 h-4 text-gray-500" />
                                    <span className="text-sm text-gray-700 dark:text-gray-300">Modo Escuro</span>
                                </div>
                                <button type="button" onClick={() => setDarkMode(!darkMode)} className={`w-10 h-6 rounded-full transition-colors ${darkMode ? 'bg-[#2563EB]' : 'bg-gray-300 dark:bg-gray-600'} relative`}>
                                    <span className={`block w-4 h-4 rounded-full bg-white shadow-sm transition-transform absolute top-1 ${darkMode ? 'left-5' : 'left-1'}`} />
                                </button>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label className={`${labelCls} flex items-center gap-1`}><Globe className="w-3 h-3" /> URL do Favicon</label>
                                    <input type="text" value={faviconUrl} onChange={(e) => setFaviconUrl(e.target.value)} placeholder="https://..." className={inputCls} />
                                </div>
                                <div>
                                    <label className={`${labelCls} flex items-center gap-1`}><Image className="w-3 h-3" /> URL do BG Login</label>
                                    <input type="text" value={loginBgUrl} onChange={(e) => setLoginBgUrl(e.target.value)} placeholder="https://..." className={inputCls} />
                                </div>
                            </div>

                            <div>
                                <label className={`${labelCls} mb-2`}>Pré-visualização</label>
                                <div className="rounded-xl border border-gray-200 dark:border-gray-700 p-6" style={{ background: `linear-gradient(135deg, ${primaryColor}10, ${secondaryColor}10)` }}>
                                    <div className="flex items-center gap-3 mb-3">
                                        <div className="w-10 h-10 rounded-lg flex items-center justify-center" style={{ backgroundColor: primaryColor }}>
                                            <Building2 className="w-5 h-5 text-white" />
                                        </div>
                                        <div>
                                            <p className="font-semibold text-sm" style={{ color: primaryColor }}>{name || 'Nome da empresa'}</p>
                                            <p className="text-xs text-gray-500">Preview do branding</p>
                                        </div>
                                    </div>
                                    <div className="flex gap-2">
                                        <span className="px-3 py-1 rounded-full text-xs text-white" style={{ backgroundColor: primaryColor }}>Primária</span>
                                        <span className="px-3 py-1 rounded-full text-xs text-white" style={{ backgroundColor: secondaryColor }}>Secundária</span>
                                        <span className="px-3 py-1 rounded-full text-xs text-white" style={{ backgroundColor: accentColor }}>Destaque</span>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {tab === 'features' && (
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                {FEATURES.map((f) => {
                                    const Icon = f.icon;
                                    const active = features[f.key];
                                    return (
                                        <button
                                            key={f.key}
                                            type="button"
                                            onClick={() => toggleFeature(f.key)}
                                            className={`flex items-center gap-3 px-4 py-3.5 rounded-xl border text-left transition-all ${active
                                                ? 'bg-[#2563EB]/5 border-[#2563EB]/30 dark:bg-[#2563EB]/10'
                                                : 'bg-gray-50 dark:bg-gray-800 border-gray-200 dark:border-gray-700'
                                                }`}
                                        >
                                            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${active
                                                ? 'bg-[#2563EB]/10 text-[#2563EB]'
                                                : 'bg-gray-200 dark:bg-gray-700 text-gray-400'
                                                }`}>
                                                <Icon className="w-4.5 h-4.5" />
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className={`text-sm font-semibold ${active ? 'text-[#2563EB]' : 'text-gray-600 dark:text-gray-400'}`}>{f.label}</p>
                                                <p className="text-[11px] text-gray-400 dark:text-gray-500">{f.desc}</p>
                                            </div>
                                            {active ? <ToggleRight className="w-5 h-5 text-[#2563EB] shrink-0" /> : <ToggleLeft className="w-5 h-5 text-gray-300 dark:text-gray-600 shrink-0" />}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                    )}

                    {tab === 'plano' && (
                        <div className="space-y-6">
                            <div className={`flex items-center gap-4 p-4 rounded-xl border ${pc.bg} border-gray-200 dark:border-gray-700`}>
                                <div className={`w-12 h-12 rounded-xl flex items-center justify-center ${pc.bg}`}>
                                    <pc.icon className={`w-6 h-6 ${pc.color}`} />
                                </div>
                                <div className="flex-1">
                                    <p className={`text-lg font-bold ${pc.color}`}>Plano {pc.label}</p>
                                    <p className="text-xs text-gray-500 dark:text-gray-400">
                                        {isTrial ? 'Trial ativo' : ''}{isTrial && planExpiry ? ' — ' : ''}{planExpiry ? `Expira em ${new Date(planExpiry + 'T00:00:00').toLocaleDateString('pt-BR')}` : !isTrial ? 'Sem expiração definida' : ''}
                                    </p>
                                </div>
                                {billingSetupDone && (
                                    <span className="flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-semibold bg-green-100 text-green-700 dark:bg-green-500/10 dark:text-green-400">
                                        <CheckCircle className="w-3 h-3" /> Billing Ativo
                                    </span>
                                )}
                            </div>

                            <div>
                                <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-3 flex items-center gap-2">
                                    <Shield className="w-3.5 h-3.5" /> Configuração do Plano
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                    <div>
                                        <label className={labelCls}>Plano</label>
                                        <select value={plan} onChange={(e) => setPlan(e.target.value)} className={inputCls}>
                                            <option value="free">Free</option>
                                            <option value="basic">Basic</option>
                                            <option value="pro">Pro</option>
                                            <option value="enterprise">Enterprise</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className={`${labelCls} flex items-center gap-1`}><Calendar className="w-3 h-3" /> Expiração do Plano</label>
                                        <input type="date" value={planExpiry} onChange={(e) => setPlanExpiry(e.target.value)} className={inputCls} />
                                    </div>
                                </div>

                                <div className="mt-4 p-4 rounded-xl border" style={{ borderColor: isTrial ? 'rgba(234,179,8,0.4)' : 'rgba(255,255,255,0.1)', background: isTrial ? 'rgba(234,179,8,0.05)' : 'rgba(255,255,255,0.02)' }}>
                                    <div className="flex items-center justify-between mb-3">
                                        <div className="flex items-center gap-2">
                                            <Clock className="w-4 h-4 text-yellow-500" />
                                            <span className="text-sm font-bold text-gray-700 dark:text-gray-200">Modo Trial (Teste Grátis)</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setIsTrial(!isTrial)}
                                            className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${isTrial ? 'bg-yellow-500' : 'bg-gray-300 dark:bg-gray-600'}`}
                                            data-testid="toggle-trial"
                                        >
                                            <span className={`inline-block h-4 w-4 transform rounded-full bg-white transition-transform ${isTrial ? 'translate-x-6' : 'translate-x-1'}`} />
                                        </button>
                                    </div>
                                    {isTrial && (
                                        <div className="space-y-3">
                                            <p className="text-xs text-yellow-600 dark:text-yellow-400">
                                                Quando ativado, o bot para de responder automaticamente ao expirar o trial. A data de expiração é calculada automaticamente ao salvar.
                                            </p>
                                            <div className="flex items-center gap-3">
                                                <label className={`${labelCls} mb-0`}>Dias de trial:</label>
                                                <input
                                                    type="number"
                                                    value={trialDays}
                                                    onChange={(e) => setTrialDays(Number(e.target.value))}
                                                    min={1}
                                                    max={90}
                                                    className={`${inputCls} w-20`}
                                                    data-testid="input-trial-days"
                                                />
                                            </div>
                                            {planExpiry && (
                                                <p className="text-xs text-gray-500 dark:text-gray-400">
                                                    Expira em: <span className="font-semibold text-yellow-600 dark:text-yellow-400">{new Date(planExpiry + 'T00:00:00').toLocaleDateString('pt-BR')}</span>
                                                </p>
                                            )}
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div>
                                <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-3 flex items-center gap-2">
                                    <Users className="w-3.5 h-3.5" /> Limites de Recursos
                                </h3>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className={`${labelCls} flex items-center gap-1`}><Users className="w-3 h-3" /> Máx Usuários</label>
                                        <input type="number" value={maxUsers} onChange={(e) => setMaxUsers(Number(e.target.value))} min={1} className={inputCls} />
                                    </div>
                                    <div>
                                        <label className={`${labelCls} flex items-center gap-1`}><Contact className="w-3 h-3" /> Máx Contatos</label>
                                        <input type="number" value={maxContacts} onChange={(e) => setMaxContacts(Number(e.target.value))} min={1} className={inputCls} />
                                    </div>
                                    <div>
                                        <label className={`${labelCls} flex items-center gap-1`}><MessageSquare className="w-3 h-3" /> Máx Mensagens/Mês</label>
                                        <input type="number" value={maxMessages} onChange={(e) => setMaxMessages(Number(e.target.value))} min={1} className={inputCls} />
                                    </div>
                                </div>
                            </div>

                            <div className="border-t border-gray-200 dark:border-gray-700 pt-6">
                                <h3 className="text-xs font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider mb-1 flex items-center gap-2">
                                    <DollarSign className="w-3.5 h-3.5" /> Cobrança por Conversa
                                </h3>
                                <p className="text-[11px] text-gray-400 dark:text-gray-500 mb-4">
                                    Defina o valor cobrado por conversa e as porcentagens aplicadas sobre contatos existentes e novos.
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                                    <div>
                                        <label className={`${labelCls} flex items-center gap-1`}><DollarSign className="w-3 h-3" /> Valor por Conversa (R$)</label>
                                        <div className="relative">
                                            <span className="absolute left-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">R$</span>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min={0}
                                                value={billingValuePerConversation}
                                                onChange={(e) => setBillingValuePerConversation(Number(e.target.value))}
                                                className={`${inputCls} pl-10`}
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className={`${labelCls} flex items-center gap-1`}><Percent className="w-3 h-3" /> % Contatos Existentes</label>
                                        <div className="relative">
                                            <input
                                                type="number"
                                                step="0.1"
                                                min={0}
                                                max={100}
                                                value={billingPercentExisting}
                                                onChange={(e) => setBillingPercentExisting(Number(e.target.value))}
                                                className={`${inputCls} pr-10`}
                                            />
                                            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">%</span>
                                        </div>
                                    </div>
                                    <div>
                                        <label className={`${labelCls} flex items-center gap-1`}><Percent className="w-3 h-3" /> % Contatos Novos</label>
                                        <div className="relative">
                                            <input
                                                type="number"
                                                step="0.1"
                                                min={0}
                                                max={100}
                                                value={billingPercentNew}
                                                onChange={(e) => setBillingPercentNew(Number(e.target.value))}
                                                className={`${inputCls} pr-10`}
                                            />
                                            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-sm text-gray-400 font-medium">%</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-4 p-3.5 rounded-xl bg-blue-50 dark:bg-blue-900/10 border border-blue-200 dark:border-blue-800/30">
                                    <div className="flex items-start gap-3">
                                        <div className="w-8 h-8 rounded-lg bg-blue-100 dark:bg-blue-900/30 flex items-center justify-center shrink-0 mt-0.5">
                                            <TrendingUp className="w-4 h-4 text-blue-600 dark:text-blue-400" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-xs font-semibold text-blue-700 dark:text-blue-300 mb-1">Resumo da Cobrança</p>
                                            <div className="space-y-0.5 text-[11px] text-blue-600/80 dark:text-blue-400/80">
                                                <p>Conversa com contato existente: <span className="font-semibold text-blue-700 dark:text-blue-300">R$ {billingValuePerConversation.toFixed(2)}</span> + <span className="font-semibold text-blue-700 dark:text-blue-300">{billingPercentExisting}%</span></p>
                                                <p>Conversa com contato novo: <span className="font-semibold text-blue-700 dark:text-blue-300">R$ {billingValuePerConversation.toFixed(2)}</span> + <span className="font-semibold text-blue-700 dark:text-blue-300">{billingPercentNew}%</span></p>
                                            </div>
                                        </div>
                                    </div>
                                </div>

                                <div className="mt-4 flex items-center justify-between py-3 px-4 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                                    <div className="flex items-center gap-2">
                                        <CreditCard className="w-4 h-4 text-gray-500" />
                                        <div>
                                            <span className="text-sm text-gray-700 dark:text-gray-300 font-medium">Billing Configurado</span>
                                            <p className="text-[10px] text-gray-400">Marque quando a cobrança estiver ativa</p>
                                        </div>
                                    </div>
                                    <button type="button" onClick={() => setBillingSetupDone(!billingSetupDone)} className={`w-10 h-6 rounded-full transition-colors ${billingSetupDone ? 'bg-green-500' : 'bg-gray-300 dark:bg-gray-600'} relative`}>
                                        <span className={`block w-4 h-4 rounded-full bg-white shadow-sm transition-transform absolute top-1 ${billingSetupDone ? 'left-5' : 'left-1'}`} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {tab === 'stats' && (
                        <div>
                            {stats ? (
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                                    {[
                                        { icon: Users, color: 'text-blue-500 bg-blue-50 dark:bg-blue-900/20', value: stats.users, label: 'Usuários' },
                                        { icon: Contact, color: 'text-orange-500 bg-orange-50 dark:bg-orange-900/20', value: stats.contacts, label: 'Contatos' },
                                        { icon: MessageSquare, color: 'text-pink-500 bg-pink-50 dark:bg-pink-900/20', value: stats.messages, label: 'Mensagens' },
                                        { icon: Hash, color: 'text-purple-500 bg-purple-50 dark:bg-purple-900/20', value: stats.departments, label: 'Departamentos' },
                                    ].map((s) => (
                                        <div key={s.label} className="rounded-xl p-5 text-center border border-gray-100 dark:border-gray-800">
                                            <div className={`w-10 h-10 rounded-xl ${s.color} flex items-center justify-center mx-auto mb-2`}>
                                                <s.icon className="w-5 h-5" />
                                            </div>
                                            <p className="text-2xl font-bold text-gray-900 dark:text-white">{s.value.toLocaleString('pt-BR')}</p>
                                            <p className="text-xs text-gray-500 dark:text-gray-400 mt-1">{s.label}</p>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="flex items-center justify-center py-10">
                                    <Loader2 className="w-6 h-6 animate-spin text-[#2563EB]" />
                                </div>
                            )}
                        </div>
                    )}

                    {tab === 'admin' && (
                        <div className="space-y-6">
                            <div>
                                <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3 flex items-center gap-2">
                                    <UserPlus className="w-4 h-4" /> Criar Novo Administrador
                                </h3>
                                {adminError && (
                                    <div className="mb-3 px-4 py-3 rounded-xl bg-red-50 dark:bg-red-500/10 border border-red-200 dark:border-red-500/20 text-red-600 dark:text-red-400 text-sm">{adminError}</div>
                                )}
                                <form onSubmit={handleCreateAdmin} className="flex flex-col sm:flex-row gap-3">
                                    <input type="text" value={adminName} onChange={(e) => setAdminName(e.target.value)} placeholder="Nome" className={`flex-1 ${inputCls}`} />
                                    <input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} placeholder="E-mail" className={`flex-1 ${inputCls}`} />
                                    <input type="password" value={adminPassword} onChange={(e) => setAdminPassword(e.target.value)} placeholder="Senha" className={`flex-1 ${inputCls}`} />
                                    <button type="submit" disabled={adminCreating} className="px-6 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1d4ed8] disabled:opacity-50 flex items-center gap-2 transition-colors whitespace-nowrap">
                                        {adminCreating ? <Loader2 className="w-4 h-4 animate-spin" /> : <UserPlus className="w-4 h-4" />}
                                        Criar
                                    </button>
                                </form>
                            </div>

                            {tenant.admins && tenant.admins.length > 0 && (
                                <div>
                                    <h3 className="text-sm font-semibold text-gray-700 dark:text-gray-300 mb-3">Administradores</h3>
                                    <div className="divide-y divide-gray-100 dark:divide-gray-800 rounded-xl border border-gray-200 dark:border-gray-700 overflow-hidden">
                                        {tenant.admins.map((admin) => (
                                            <div key={admin.id} className="flex items-center justify-between px-4 py-3 bg-gray-50 dark:bg-gray-800">
                                                <div>
                                                    <p className="text-sm font-medium text-gray-900 dark:text-white">{admin.name}</p>
                                                    <p className="text-xs text-gray-500 dark:text-gray-400">{admin.email}</p>
                                                </div>
                                                <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-700 dark:bg-blue-500/10 dark:text-blue-400 capitalize">{admin.role}</span>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}
                        </div>
                    )}

                    {tab === 'acelera' && tenantType === 'farmacia' && (
                        <AceleraBillingTab tenantId={id} />
                    )}

                    {tab === 'billing' && tenantType !== 'farmacia' && (
                        <ConversationBillingTab tenantId={id} />
                    )}

                    {tab === 'apikeys' && (
                        <div>
                            <div className="flex items-center gap-3 mb-5 pb-3 border-b border-violet-100 dark:border-violet-900/30">
                                <div className="w-9 h-9 rounded-xl bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center">
                                    <KeyRound className="w-5 h-5 text-violet-600 dark:text-violet-400" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-bold text-gray-900 dark:text-white">Chaves de API — Inteligência Artificial</h2>
                                    <p className="text-[11px] text-gray-400 mt-0.5">Configure os provedores de IA e as chaves para este tenant</p>
                                </div>
                                {keysLoading && <Loader2 className="w-4 h-4 animate-spin text-violet-400 ml-auto" />}
                            </div>

                            <div className="space-y-4">
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <div>
                                        <label className={labelCls}>Provedor Principal</label>
                                        <select value={editLlmProvider} onChange={e => setEditLlmProvider(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500">
                                            <option value="gemini">Google Gemini</option>
                                            <option value="openai">OpenAI GPT</option>
                                            <option value="groq">Groq (Llama)</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className={labelCls}>Fallback</label>
                                        <select value={editLlmFallback} onChange={e => setEditLlmFallback(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500">
                                            <option value="none">Nenhum</option>
                                            <option value="gemini">Google Gemini</option>
                                            <option value="openai">OpenAI GPT</option>
                                            <option value="groq">Groq (Llama)</option>
                                        </select>
                                    </div>
                                </div>

                                {[
                                    { label: 'Google API Key (Gemini)', val: editGoogleKey, set: setEditGoogleKey, show: showGoogleKey, setShow: setShowGoogleKey, has: keys?.ai?.hasGoogleKey, ph: 'AIza...' },
                                    { label: 'OpenAI API Key (GPT)', val: editOpenaiKey, set: setEditOpenaiKey, show: showOpenaiKey, setShow: setShowOpenaiKey, has: keys?.ai?.hasOpenaiKey, ph: 'sk-...' },
                                    { label: 'Groq API Key (Llama)', val: editGroqKey, set: setEditGroqKey, show: showGroqKey, setShow: setShowGroqKey, has: keys?.ai?.hasGroqKey, ph: 'gsk_...' },
                                ].map(f => (
                                    <div key={f.label}>
                                        <div className="flex items-center justify-between mb-1.5">
                                            <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{f.label}</label>
                                            {f.has && <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400 font-medium"><CheckCircle className="w-3 h-3" />Configurada</span>}
                                        </div>
                                        <div className="relative">
                                            <input type={f.show ? 'text' : 'password'} value={f.val} onChange={e => f.set(e.target.value)} placeholder={f.ph} className="w-full px-4 py-3 pr-10 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500" />
                                            <button type="button" onClick={() => f.setShow(!f.show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                                {f.show ? <EyeOff className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                                            </button>
                                        </div>
                                    </div>
                                ))}

                                <button
                                    onClick={handleSaveKeys}
                                    disabled={keysSaving}
                                    className="w-full py-3 rounded-xl bg-violet-600 hover:bg-violet-700 text-white font-semibold text-sm disabled:opacity-50 flex items-center justify-center gap-2 transition-colors shadow-lg shadow-violet-500/20"
                                >
                                    {keysSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
                                    {keysSaving ? 'Salvando...' : 'Salvar Todas as Chaves'}
                                </button>
                            </div>

                            <div className="mt-8 pt-6 border-t border-emerald-100 dark:border-emerald-900/30">
                                <div className="flex items-center gap-3 mb-5 pb-3 border-b border-emerald-100 dark:border-emerald-900/30">
                                    <div className="w-9 h-9 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                                        <Smartphone className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
                                    </div>
                                    <div>
                                        <h2 className="text-sm font-bold text-gray-900 dark:text-white">WhatsApp</h2>
                                        <p className="text-[11px] text-gray-400 mt-0.5">Credenciais gerenciadas pela organização</p>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800/30 text-sm text-amber-700 dark:text-amber-300 flex items-start gap-3">
                                        <Smartphone className="w-5 h-5 shrink-0 mt-0.5" />
                                        <div>
                                            <p className="font-semibold mb-1">Gerenciado pela organização</p>
                                            <p className="text-xs opacity-80">As credenciais do WhatsApp (Meta Cloud API ou Baileys) são configuradas diretamente pelo administrador da organização em Configurações → WhatsApp.</p>
                                        </div>
                                    </div>

                                </div>
                            </div>

                            <div className="mt-8 pt-6 border-t border-amber-100 dark:border-amber-900/30">
                                <div className="flex items-center gap-3 mb-5 pb-3 border-b border-amber-100 dark:border-amber-900/30">
                                    <div className="w-9 h-9 rounded-xl bg-amber-100 dark:bg-amber-900/30 flex items-center justify-center">
                                        <CreditCard className="w-5 h-5 text-amber-600 dark:text-amber-400" />
                                    </div>
                                    <div>
                                        <h2 className="text-sm font-bold text-gray-900 dark:text-white">Chaves de API — Pagamento</h2>
                                        <p className="text-[11px] text-gray-400 mt-0.5">Configure o gateway de pagamento para este tenant</p>
                                    </div>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <label className={labelCls}>Gateway de Pagamento</label>
                                        <select value={editPayProvider} onChange={e => setEditPayProvider(e.target.value)} className="w-full px-3 py-2.5 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500">
                                            <option value="manual">Manual (sem gateway)</option>
                                            <option value="mercadopago">Mercado Pago</option>
                                            <option value="asaas">Asaas</option>
                                        </select>
                                    </div>

                                    {editPayProvider !== 'manual' && (
                                        <>
                                            {[
                                                { label: `API Key (${editPayProvider === 'mercadopago' ? 'Access Token' : 'Token'})`, val: editPayApiKey, set: setEditPayApiKey, show: showPayApiKey, setShow: setShowPayApiKey, has: keys?.payment?.hasApiKey, ph: editPayProvider === 'mercadopago' ? 'APP_USR-...' : '$aact_...' },
                                                { label: 'Secret / Client Secret', val: editPaySecret, set: setEditPaySecret, show: showPaySecret, setShow: setShowPaySecret, has: keys?.payment?.hasSecret, ph: 'secret_...' },
                                                { label: 'Webhook Secret', val: editPayWebhookSecret, set: setEditPayWebhookSecret, show: showPayWebhookSecret, setShow: setShowPayWebhookSecret, has: false, ph: 'whsec_...' },
                                            ].map(f => (
                                                <div key={f.label}>
                                                    <div className="flex items-center justify-between mb-1.5">
                                                        <label className="text-xs font-semibold text-gray-500 dark:text-gray-400 uppercase tracking-wider">{f.label}</label>
                                                        {f.has && <span className="flex items-center gap-1 text-[10px] text-amber-600 dark:text-amber-400 font-medium"><CheckCircle className="w-3 h-3" />Configurada</span>}
                                                    </div>
                                                    <div className="relative">
                                                        <input type={f.show ? 'text' : 'password'} value={f.val} onChange={e => f.set(e.target.value)} placeholder={f.ph} className="w-full px-4 py-3 pr-10 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700 text-sm text-gray-900 dark:text-white font-mono focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-500" />
                                                        <button type="button" onClick={() => f.setShow(!f.show)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600">
                                                            {f.show ? <EyeOff className="w-4 h-4" /> : <EyeIcon className="w-4 h-4" />}
                                                        </button>
                                                    </div>
                                                </div>
                                            ))}

                                            <div className="flex items-center gap-3 p-3 rounded-xl bg-gray-50 dark:bg-gray-800 border border-gray-200 dark:border-gray-700">
                                                <button type="button" onClick={() => setEditPaySandbox(!editPaySandbox)} className="text-amber-500">
                                                    {editPaySandbox ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6 text-gray-400" />}
                                                </button>
                                                <div>
                                                    <span className="text-sm font-medium text-gray-900 dark:text-white">Modo Sandbox</span>
                                                    <p className="text-[11px] text-gray-400">{editPaySandbox ? 'Usando ambiente de testes' : 'Usando ambiente de produção'}</p>
                                                </div>
                                            </div>
                                        </>
                                    )}

                                    {editPayProvider === 'manual' && (
                                        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 text-sm text-amber-700 dark:text-amber-300">
                                            Sem gateway configurado. Os pagamentos serão gerenciados manualmente pelo operador.
                                        </div>
                                    )}

                                    <button
                                        onClick={handleSaveKeys}
                                        disabled={keysSaving}
                                        className="w-full py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white font-semibold text-sm disabled:opacity-50 flex items-center justify-center gap-2 transition-colors shadow-lg shadow-amber-500/20"
                                    >
                                        {keysSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <CreditCard className="w-4 h-4" />}
                                        {keysSaving ? 'Salvando...' : 'Salvar Todas as Chaves'}
                                    </button>
                                </div>
                            </div>
                        </div>
                    )}

                    {tab !== 'stats' && tab !== 'admin' && tab !== 'acelera' && tab !== 'billing' && tab !== 'apikeys' && (
                        <button
                            onClick={handleSave}
                            disabled={saving}
                            className="mt-6 w-full py-3 rounded-xl bg-[#2563EB] text-white font-semibold text-sm hover:bg-[#1d4ed8] disabled:opacity-50 flex items-center justify-center gap-2 transition-colors shadow-lg shadow-[#2563EB]/20"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            {saving ? 'Salvando...' : 'Salvar Alterações'}
                        </button>
                    )}
                </div>

            </div>
        </div>
    );
}
