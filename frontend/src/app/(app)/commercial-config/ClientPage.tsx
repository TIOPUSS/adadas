'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthHeaders, getUserRole } from '@/lib/auth';
import {
    ShoppingCart, Save, Loader2, ToggleLeft, ToggleRight, DollarSign,
    MessageSquare, Camera, Cpu, RefreshCw, FileText, Check, AlertTriangle,
    ChevronDown, ChevronUp, Eye, Package, Receipt, Clock,
    Percent, TrendingUp, Truck, CreditCard, MapPin, Wallet,
    Bell, Send, Globe, Shield, Timer, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface CommercialConfigData {
    id: string;
    enabled: boolean;
    pricingApiUrl: string;
    pricingApiKey: string;
    pricingApiMethod: string;
    marginPercent: number;
    baseManipulationFee: number;
    minimumFormulaPrice: number;
    discountRules: string;
    formulaGreeting: string;
    askFormulaMessage: string;
    askRecipeMessage: string;
    invalidRecipeMessage: string;
    quoteIntroMessage: string;
    quoteFooterMessage: string;
    noFormulaMessage: string;
    visionModel: string;
    commercialLlmProvider: string;
    maxRetries: number;
    defaultDiscountPercent: number;
    loyaltyDiscountPercent: number;
    loyaltyOrderThreshold: number;
    competitorPhrases: string;
    discountOfferMessage: string;
    loyaltyDiscountMessage: string;
    competitorHandoffMessage: string;
    quoteRefusalMessage: string;
    upsellEnabled: boolean;
    upsellTemplates: string;
    upsellMessage: string;
    upsellRefusalMessage: string;
    deliveryEnabled: boolean;
    deliveryAskMessage: string;
    deliveryAddressMessage: string;
    deliveryFeeCuritiba: number;
    deliveryFeeMetro: number;
    freeShippingThreshold: number;
    freeShippingMessage: string;
    deliveryFeeMessage: string;
    pickupAddress: string;
    pickupHours: string;
    pickupMessage: string;
    curitibaCepRanges: string;
    metroCepRanges: string;
    paymentMethods: string;
    pixKey: string;
    pixKeyType: string;
    paymentMessage: string;
    pixConfirmMessage: string;
    orderConfirmMessage: string;
    paymentGatewayProvider: string;
    paymentGatewayApiKey: string;
    paymentGatewaySecret: string;
    paymentGatewaySandbox: boolean;
    paymentWebhookSecret: string;
    paymentLinkExpiry: number;
    paymentFallbackTimeout: number;
    paymentFallbackMessage: string;
    followupEnabled: boolean;
    followup2hMessage: string;
    followup24hMessage: string;
    followup48hMessage: string;
    followup2hDelay: number;
    followup24hDelay: number;
    followup48hDelay: number;
    followupCouponPercent: number;
    postSaleEnabled: boolean;
    thankYouMessage: string;
    shippingEstimateDays: number;
    shippingInfoMessage: string;
    pickupReadyMessage: string;
    externalSyncEnabled: boolean;
    externalSyncApiUrl: string;
    externalSyncApiKey: string;
    trackingUrlTemplate: string;
    fcApiEnabled: boolean;
    fcMode: string;
    fcApiBaseUrl: string;
    fcApiUsername: string;
    fcApiPassword: string;
    fcTenantId: string;
    fcAgentUrl: string;
    fcAgentApiKey: string;
    fcSyncInterval: number;
    fcAutoSyncOrders: boolean;
    fcStatusMapping: string;
    fcLastSyncAt: string;
    fcLastSyncStatus: string;
    fcLastSyncError: string;
}

interface QuoteData {
    id: string;
    status: string;
    totalPrice: number;
    finalPrice: number;
    compounds: string;
    createdAt: string;
    contact: { name: string; pushName: string; remoteJid: string };
    discountPercent: number;
    discountAmount: number;
    discountReason: string;
    isLoyaltyDiscount: boolean;
    upsellItems: string;
    upsellTotal: number;
    deliveryMethod: string;
    deliveryAddress: string;
    deliveryFee: number;
    isFreeShipping: boolean;
    orderTotal: number;
    paymentMethod: string;
    paymentStatus: string;
    orderStatus: string;
    fcOrderId: string;
    fcOrderStatus: string;
}

const VISION_MODELS = [
    { value: 'gemini-2.5-flash', label: 'Gemini 2.5 Flash (Rápido)' },
    { value: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Preciso)' },
    { value: 'gemini-2.0-flash', label: 'Gemini 2.0 Flash' },
];

const LLM_PROVIDERS = [
    { value: 'gemini', label: 'Google Gemini' },
    { value: 'groq', label: 'Groq (Llama)' },
];

const PRICING_METHODS = [
    { value: 'http', label: 'API HTTP' },
    { value: 'manual', label: 'Preço Manual/Estimado' },
];

const PIX_KEY_TYPES = [
    { value: 'cpf', label: 'CPF' },
    { value: 'cnpj', label: 'CNPJ' },
    { value: 'email', label: 'E-mail' },
    { value: 'celular', label: 'Celular' },
    { value: 'aleatoria', label: 'Aleatória' },
];

const GATEWAY_PROVIDERS = [
    { value: 'manual', label: 'Manual (PIX/Boleto manual)' },
    { value: 'asaas', label: 'Asaas' },
    { value: 'mercadopago', label: 'Mercado Pago' },
    { value: 'juno', label: 'Juno' },
];

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
    pending: { label: 'Pendente', color: 'bg-blue-500/15 text-blue-500' },
    accepted: { label: 'Aceito', color: 'bg-green-500/15 text-green-500' },
    rejected: { label: 'Rejeitado', color: 'bg-red-500/15 text-red-500' },
    expired: { label: 'Expirado', color: 'bg-gray-500/15 text-gray-400' },
};

const ORDER_STATUS_LABELS: Record<string, { label: string; color: string }> = {
    '': { label: '-', color: 'bg-gray-500/15 text-gray-400' },
    confirmed: { label: 'Confirmado', color: 'bg-green-500/15 text-green-500' },
    preparing: { label: 'Preparando', color: 'bg-blue-500/15 text-blue-500' },
    shipped: { label: 'Enviado', color: 'bg-purple-500/15 text-purple-500' },
    delivered: { label: 'Entregue', color: 'bg-green-500/15 text-green-500' },
};

const PAYMENT_STATUS_LABELS: Record<string, { label: string; color: string }> = {
    '': { label: '-', color: 'bg-gray-500/15 text-gray-400' },
    awaiting: { label: 'Aguardando', color: 'bg-blue-500/15 text-blue-500' },
    received: { label: 'Recebido', color: 'bg-green-500/15 text-green-500' },
};

export default function CommercialConfigPage() {
    const router = useRouter();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState('');
    const [activeTab, setActiveTab] = useState<'config' | 'messages' | 'quotes'>('config');
    const [config, setConfig] = useState<CommercialConfigData | null>(null);
    const [quotes, setQuotes] = useState<QuoteData[]>([]);
    const [quotesLoading, setQuotesLoading] = useState(false);
    const [expandedSection, setExpandedSection] = useState<string | null>('general');

    const [showNewQuote, setShowNewQuote] = useState(false);
    const [quoteStep, setQuoteStep] = useState<'formula' | 'compounds' | 'pricing' | 'done'>('formula');
    const [formulaText, setFormulaText] = useState('');
    const [extracting, setExtracting] = useState(false);
    const [extractedCompounds, setExtractedCompounds] = useState<{ name: string; concentration: string; quantity: string; unit: string }[]>([]);
    const [pricingResult, setPricingResult] = useState<{ items: any[]; subtotal: number; margin: number; marginAmount: number; finalPrice: number; manipulationCost?: number; baseFixedCost?: number; totalUnits?: number; ingredientPremium?: number; pricingMethod?: string } | null>(null);
    const [pricingLoading, setPricingLoading] = useState(false);
    const [generatingQuote, setGeneratingQuote] = useState(false);
    const [generatedQuote, setGeneratedQuote] = useState<any>(null);
    const [contactSearch, setContactSearch] = useState('');
    const [contactResults, setContactResults] = useState<{ id: string; name: string; pushName: string; remoteJid: string }[]>([]);
    const [selectedContact, setSelectedContact] = useState<{ id: string; name: string } | null>(null);
    const [customerName, setCustomerName] = useState('');
    const [syncingFcId, setSyncingFcId] = useState<string | null>(null);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push('/dashboard');
            return;
        }
        loadConfig();
    }, [router]);

    const loadConfig = useCallback(async () => {
        try {
            const res = await fetch('/api/commercial-config', {
                headers: getAuthHeaders(),
            });
            if (!res.ok) throw new Error('Erro ao carregar configuração');
            const data = await res.json();
            setConfig(data);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, []);

    const loadQuotes = useCallback(async () => {
        setQuotesLoading(true);
        try {
            const res = await fetch('/api/commercial-config/quotes', {
                headers: getAuthHeaders(),
            });
            if (!res.ok) throw new Error('Erro ao carregar orçamentos');
            const data = await res.json();
            setQuotes(Array.isArray(data) ? data : []);
        } catch (err: any) {
            setError(err.message);
            setQuotes([]);
        } finally {
            setQuotesLoading(false);
        }
    }, []);

    useEffect(() => {
        if (activeTab === 'quotes') loadQuotes();
    }, [activeTab, loadQuotes]);

    const handleSave = async () => {
        if (!config) return;
        setSaving(true);
        setError('');
        try {
            const res = await fetch('/api/commercial-config', {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(config),
            });
            if (!res.ok) throw new Error('Erro ao salvar configuração');
            const data = await res.json();
            setConfig(data);
            setSaved(true);
            setTimeout(() => setSaved(false), 3000);
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSaving(false);
        }
    };

    const resetNewQuote = () => {
        setShowNewQuote(false);
        setQuoteStep('formula');
        setFormulaText('');
        setExtractedCompounds([]);
        setPricingResult(null);
        setGeneratedQuote(null);
        setSelectedContact(null);
        setCustomerName('');
        setContactSearch('');
        setContactResults([]);
    };

    const handleExtractCompounds = async () => {
        if (!formulaText.trim()) return;
        setExtracting(true);
        setError('');
        try {
            const res = await fetch('/api/commercial-config/quotes/extract', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ text: formulaText }),
            });
            if (!res.ok) {
                const data = await res.json();
                throw new Error(data.error || 'Erro ao extrair compostos');
            }
            const data = await res.json();
            if (!data.compounds || data.compounds.length === 0) {
                throw new Error('Nenhum composto identificado na fórmula');
            }
            setExtractedCompounds(data.compounds);
            setQuoteStep('compounds');
        } catch (err: any) {
            setError(err.message);
        } finally {
            setExtracting(false);
        }
    };

    const handlePriceCheck = async () => {
        if (extractedCompounds.length === 0) return;
        setPricingLoading(true);
        setError('');
        try {
            const res = await fetch('/api/commercial-config/quotes/price-check', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ compounds: extractedCompounds }),
            });
            if (!res.ok) throw new Error('Erro ao consultar preços');
            const data = await res.json();
            setPricingResult(data);
            setQuoteStep('pricing');
        } catch (err: any) {
            setError(err.message);
        } finally {
            setPricingLoading(false);
        }
    };

    const handleGenerateQuote = async () => {
        setGeneratingQuote(true);
        setError('');
        try {
            const res = await fetch('/api/commercial-config/quotes/generate', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    compounds: extractedCompounds,
                    contactId: selectedContact?.id || null,
                    rawText: formulaText,
                    customerName: customerName || selectedContact?.name || '',
                }),
            });
            if (!res.ok) throw new Error('Erro ao gerar orçamento');
            const data = await res.json();
            setGeneratedQuote(data);
            setQuoteStep('done');
            loadQuotes();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setGeneratingQuote(false);
        }
    };

    const handleContactSearch = async (term: string) => {
        setContactSearch(term);
        if (term.length < 2) { setContactResults([]); return; }
        try {
            const res = await fetch(`/api/commercial-config/quotes/contacts-search?q=${encodeURIComponent(term)}`, {
                headers: getAuthHeaders(),
            });
            if (res.ok) setContactResults(await res.json());
        } catch { }
    };

    const updateCompound = (index: number, field: string, value: string) => {
        setExtractedCompounds(prev => prev.map((c, i) => i === index ? { ...c, [field]: value } : c));
    };

    const removeCompound = (index: number) => {
        setExtractedCompounds(prev => prev.filter((_, i) => i !== index));
    };

    const addCompound = () => {
        setExtractedCompounds(prev => [...prev, { name: '', concentration: '', quantity: '60', unit: 'cápsulas' }]);
    };

    const updateQuoteStatus = async (quoteId: string, status: string) => {
        try {
            const res = await fetch(`/api/commercial-config/quotes/${quoteId}/status`, {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ status }),
            });
            if (!res.ok) throw new Error('Erro ao atualizar status');
            loadQuotes();
        } catch (err: any) {
            setError(err.message);
        }
    };

    const syncToFC = async (quoteId: string) => {
        setSyncingFcId(quoteId);
        setError('');
        try {
            const res = await fetch(`/api/commercial-config/quotes/${quoteId}/sync-fc`, {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao gerar pedido no FC');
            loadQuotes();
        } catch (err: any) {
            setError(err.message);
        } finally {
            setSyncingFcId(null);
        }
    };

    const updateField = (field: keyof CommercialConfigData, value: any) => {
        if (!config) return;
        setConfig({ ...config, [field]: value });
    };

    const toggleSection = (section: string) => {
        setExpandedSection(expandedSection === section ? null : section);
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
                <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2.5 rounded-xl bg-brand-gold/10">
                                <ShoppingCart className="w-6 h-6 text-brand-gold" />
                            </div>
                            <div>
                                <h1 className="text-xl font-bold text-foreground">Fluxo Comercial</h1>
                                <p className="text-sm text-foreground/50">Configurações de venda, OCR de receitas e orçamentos</p>
                            </div>
                        </div>
                        {activeTab !== 'quotes' && (
                            <button
                                onClick={handleSave}
                                disabled={saving}
                                className={cn(
                                    'flex items-center gap-2 px-4 py-2 rounded-xl font-medium text-sm transition-all',
                                    saved
                                        ? 'bg-green-500/15 text-green-500'
                                        : 'bg-brand-gold text-white hover:bg-brand-gold/90'
                                )}
                            >
                                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                                {saving ? 'Salvando...' : saved ? 'Salvo!' : 'Salvar'}
                            </button>
                        )}
                    </div>

                    {error && (
                        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            {error}
                        </div>
                    )}

                    <div className="flex gap-1 mb-6 p-1 rounded-xl bg-foreground/5">
                        {[
                            { id: 'config' as const, label: 'Configurações', icon: Cpu },
                            { id: 'messages' as const, label: 'Mensagens', icon: MessageSquare },
                            { id: 'quotes' as const, label: 'Orçamentos', icon: Receipt },
                        ].map(tab => (
                            <button
                                key={tab.id}
                                onClick={() => setActiveTab(tab.id)}
                                className={cn(
                                    'flex-1 flex items-center justify-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-all',
                                    activeTab === tab.id
                                        ? 'bg-background shadow-sm text-foreground'
                                        : 'text-foreground/50 hover:text-foreground'
                                )}
                            >
                                <tab.icon className="w-4 h-4" />
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {config && activeTab === 'config' && (
                        <div className="space-y-4">
                            <CollapsibleSection
                                title="Geral"
                                icon={Package}
                                expanded={expandedSection === 'general'}
                                onToggle={() => toggleSection('general')}
                            >
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-4 rounded-xl bg-foreground/5">
                                        <div>
                                            <p className="font-medium text-foreground">Fluxo Comercial Ativo</p>
                                            <p className="text-sm text-foreground/50">Habilita o fluxo de vendas automático via WhatsApp</p>
                                        </div>
                                        <button
                                            onClick={() => updateField('enabled', !config.enabled)}
                                            className="transition-colors"
                                        >
                                            {config.enabled ? (
                                                <ToggleRight className="w-10 h-10 text-green-500" />
                                            ) : (
                                                <ToggleLeft className="w-10 h-10 text-foreground/30" />
                                            )}
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-foreground/70 mb-1.5">Modelo de Visão (OCR)</label>
                                            <select
                                                value={config.visionModel}
                                                onChange={e => updateField('visionModel', e.target.value)}
                                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                            >
                                                {VISION_MODELS.map(m => (
                                                    <option key={m.value} value={m.value}>{m.label}</option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-foreground/70 mb-1.5">Provedor LLM Comercial</label>
                                            <select
                                                value={config.commercialLlmProvider}
                                                onChange={e => updateField('commercialLlmProvider', e.target.value)}
                                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                            >
                                                {LLM_PROVIDERS.map(p => (
                                                    <option key={p.value} value={p.value}>{p.label}</option>
                                                ))}
                                            </select>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Máx. Tentativas</label>
                                        <input
                                            type="number"
                                            min={1}
                                            max={5}
                                            value={config.maxRetries}
                                            onChange={e => updateField('maxRetries', parseInt(e.target.value) || 2)}
                                            className="w-32 px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                        />
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                                title="Precificação"
                                icon={DollarSign}
                                expanded={expandedSection === 'pricing'}
                                onToggle={() => toggleSection('pricing')}
                            >
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Método de Consulta de Preços</label>
                                        <select
                                            value={config.pricingApiMethod}
                                            onChange={e => updateField('pricingApiMethod', e.target.value)}
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                        >
                                            {PRICING_METHODS.map(m => (
                                                <option key={m.value} value={m.value}>{m.label}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {config.pricingApiMethod === 'http' && (
                                        <>
                                            <div>
                                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">URL da API de Preços</label>
                                                <input
                                                    type="url"
                                                    value={config.pricingApiUrl}
                                                    onChange={e => updateField('pricingApiUrl', e.target.value)}
                                                    placeholder="https://api.erp.com.br/pricing"
                                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">Chave da API de Preços</label>
                                                <input
                                                    type="password"
                                                    value={config.pricingApiKey}
                                                    onChange={e => updateField('pricingApiKey', e.target.value)}
                                                    placeholder="Chave secreta da API"
                                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                                />
                                            </div>
                                        </>
                                    )}

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Custo Fixo de Manipulação (R$)</label>
                                        <p className="text-xs text-foreground/40 mb-2">Custo fixo por fórmula (laboratório, mão de obra, energia). Baseado em análise de pedidos reais do FC: R$ 29,00 é o valor calibrado.</p>
                                        <div className="flex items-center gap-3">
                                            <span className="text-sm text-foreground/50">R$</span>
                                            <input
                                                type="number"
                                                min={0}
                                                max={500}
                                                step={1}
                                                value={config.baseManipulationFee}
                                                onChange={e => updateField('baseManipulationFee', parseFloat(e.target.value) || 0)}
                                                className="w-32 px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                            />
                                        </div>
                                        <p className="text-xs text-foreground/30 mt-1">+ R$ 0,50 por cápsula/unidade (automático)</p>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Margem sobre Ingredientes (%)</label>
                                        <p className="text-xs text-foreground/40 mb-2">Markup aplicado sobre o custo de matéria-prima (ingredientes ativos do FC)</p>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="range"
                                                min={0}
                                                max={500}
                                                step={5}
                                                value={config.marginPercent}
                                                onChange={e => updateField('marginPercent', parseFloat(e.target.value))}
                                                className="flex-1 accent-brand-gold"
                                            />
                                            <span className="text-sm font-mono text-foreground w-16 text-right">{config.marginPercent}%</span>
                                        </div>
                                    </div>

                                    <div className="p-3 rounded-xl bg-brand-gold/5 border border-brand-gold/10 space-y-2">
                                        <p className="text-xs font-medium text-foreground/70 mb-1">Simulação de preços (Dutasterida 0,5mg):</p>
                                        {[60, 90, 120].map(caps => {
                                            const mp = 0.26 * (caps / 60);
                                            const manip = config.baseManipulationFee + (0.50 * caps);
                                            const markup = mp * (config.marginPercent / 100);
                                            const total = manip + mp + markup;
                                            return (
                                                <div key={caps} className="flex justify-between text-xs text-foreground/50">
                                                    <span>{caps} cápsulas:</span>
                                                    <span>
                                                        R$ {config.baseManipulationFee.toFixed(0)} + {caps}×R$0,50 + MP R${mp.toFixed(2)} + markup R${markup.toFixed(2)} = <strong className="text-brand-gold">R$ {total.toFixed(2)}</strong>
                                                    </span>
                                                </div>
                                            );
                                        })}
                                        <p className="text-[10px] text-foreground/30 mt-1">Preço real FC: 60cap=R$60 | 90cap=R$72 | 120cap=R$90</p>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Regras de Desconto (JSON)</label>
                                        <textarea
                                            value={config.discountRules}
                                            onChange={e => updateField('discountRules', e.target.value)}
                                            placeholder='[{"minTotal": 100, "discountPercent": 5}, {"minTotal": 500, "discountPercent": 10}]'
                                            rows={3}
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30 resize-none"
                                        />
                                        <p className="text-xs text-foreground/40 mt-1">Formato JSON com minTotal e discountPercent</p>
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                                title="Descontos e Retenção"
                                icon={Percent}
                                expanded={expandedSection === 'discounts'}
                                onToggle={() => toggleSection('discounts')}
                            >
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Desconto Padrão (%)</label>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="range"
                                                min={0}
                                                max={50}
                                                step={1}
                                                value={config.defaultDiscountPercent}
                                                onChange={e => updateField('defaultDiscountPercent', parseFloat(e.target.value))}
                                                className="flex-1 accent-brand-gold"
                                            />
                                            <span className="text-sm font-mono text-foreground w-12 text-right">{config.defaultDiscountPercent}%</span>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Desconto Fidelidade (%)</label>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="range"
                                                min={0}
                                                max={50}
                                                step={1}
                                                value={config.loyaltyDiscountPercent}
                                                onChange={e => updateField('loyaltyDiscountPercent', parseFloat(e.target.value))}
                                                className="flex-1 accent-brand-gold"
                                            />
                                            <span className="text-sm font-mono text-foreground w-12 text-right">{config.loyaltyDiscountPercent}%</span>
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Pedidos para ser cliente fiel</label>
                                        <input
                                            type="number"
                                            min={1}
                                            value={config.loyaltyOrderThreshold}
                                            onChange={e => updateField('loyaltyOrderThreshold', parseInt(e.target.value) || 1)}
                                            className="w-32 px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                        />
                                        <p className="text-xs text-foreground/40 mt-1">Número mínimo de pedidos aceitos para o cliente ser considerado fiel</p>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Frases de Concorrência</label>
                                        <textarea
                                            value={config.competitorPhrases}
                                            onChange={e => updateField('competitorPhrases', e.target.value)}
                                            placeholder="preço mais barato, concorrente, outra farmácia"
                                            rows={3}
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30 resize-none"
                                        />
                                        <p className="text-xs text-foreground/40 mt-1">Separadas por vírgula. Se detectadas, transfere para atendimento humano</p>
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                                title="Upsell e Cross-sell"
                                icon={TrendingUp}
                                expanded={expandedSection === 'upsell'}
                                onToggle={() => toggleSection('upsell')}
                            >
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-4 rounded-xl bg-foreground/5">
                                        <div>
                                            <p className="font-medium text-foreground">Sugestão de Produtos Complementares</p>
                                        </div>
                                        <button
                                            onClick={() => updateField('upsellEnabled', !config.upsellEnabled)}
                                            className="transition-colors"
                                        >
                                            {config.upsellEnabled ? (
                                                <ToggleRight className="w-10 h-10 text-green-500" />
                                            ) : (
                                                <ToggleLeft className="w-10 h-10 text-foreground/30" />
                                            )}
                                        </button>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Templates de Upsell</label>
                                        <textarea
                                            value={config.upsellTemplates}
                                            onChange={e => updateField('upsellTemplates', e.target.value)}
                                            placeholder='[{"name":"Vitamina D","price":29.90,"description":"Potencializa a absorção"}]'
                                            rows={4}
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm font-mono focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30 resize-none"
                                        />
                                        <p className="text-xs text-foreground/40 mt-1">JSON: [{'"name":"Vitamina D","price":29.90,"description":"Potencializa a absorção"'}]</p>
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                                title="Logística e Entrega"
                                icon={Truck}
                                expanded={expandedSection === 'delivery'}
                                onToggle={() => toggleSection('delivery')}
                            >
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-4 rounded-xl bg-foreground/5">
                                        <div>
                                            <p className="font-medium text-foreground">Entrega Ativa</p>
                                        </div>
                                        <button
                                            onClick={() => updateField('deliveryEnabled', !config.deliveryEnabled)}
                                            className="transition-colors"
                                        >
                                            {config.deliveryEnabled ? (
                                                <ToggleRight className="w-10 h-10 text-green-500" />
                                            ) : (
                                                <ToggleLeft className="w-10 h-10 text-foreground/30" />
                                            )}
                                        </button>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-foreground/70 mb-1.5">Taxa Curitiba (R$)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min={0}
                                                value={config.deliveryFeeCuritiba}
                                                onChange={e => updateField('deliveryFeeCuritiba', parseFloat(e.target.value) || 0)}
                                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-foreground/70 mb-1.5">Taxa Região Metropolitana (R$)</label>
                                            <input
                                                type="number"
                                                step="0.01"
                                                min={0}
                                                value={config.deliveryFeeMetro}
                                                onChange={e => updateField('deliveryFeeMetro', parseFloat(e.target.value) || 0)}
                                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Frete Grátis acima de (R$)</label>
                                        <input
                                            type="number"
                                            step="0.01"
                                            min={0}
                                            value={config.freeShippingThreshold}
                                            onChange={e => updateField('freeShippingThreshold', parseFloat(e.target.value) || 0)}
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                        />
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-foreground/70 mb-1.5">Faixa CEP Curitiba</label>
                                            <input
                                                type="text"
                                                value={config.curitibaCepRanges}
                                                onChange={e => updateField('curitibaCepRanges', e.target.value)}
                                                placeholder="80000-83999"
                                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-foreground/70 mb-1.5">Faixa CEP Metropolitana</label>
                                            <input
                                                type="text"
                                                value={config.metroCepRanges}
                                                onChange={e => updateField('metroCepRanges', e.target.value)}
                                                placeholder="84000-84999"
                                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Endereço de Retirada</label>
                                        <input
                                            type="text"
                                            value={config.pickupAddress}
                                            onChange={e => updateField('pickupAddress', e.target.value)}
                                            placeholder="Rua Exemplo, 123 - Bairro - Curitiba/PR"
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Horário de Funcionamento</label>
                                        <input
                                            type="text"
                                            value={config.pickupHours}
                                            onChange={e => updateField('pickupHours', e.target.value)}
                                            placeholder="Seg-Sex 8h-18h, Sáb 8h-12h"
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                        />
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                                title="Pagamento"
                                icon={CreditCard}
                                expanded={expandedSection === 'payment'}
                                onToggle={() => toggleSection('payment')}
                            >
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Métodos Aceitos</label>
                                        <input
                                            type="text"
                                            value={config.paymentMethods}
                                            onChange={e => updateField('paymentMethods', e.target.value)}
                                            placeholder="pix,cartao,boleto"
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                        />
                                        <p className="text-xs text-foreground/40 mt-1">Separados por vírgula: pix,cartao,boleto</p>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Chave PIX</label>
                                        <input
                                            type="text"
                                            value={config.pixKey}
                                            onChange={e => updateField('pixKey', e.target.value)}
                                            placeholder="Sua chave PIX"
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Tipo da Chave PIX</label>
                                        <select
                                            value={config.pixKeyType}
                                            onChange={e => updateField('pixKeyType', e.target.value)}
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                        >
                                            {PIX_KEY_TYPES.map(t => (
                                                <option key={t.value} value={t.value}>{t.label}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                                title="Gateway de Pagamento"
                                icon={Shield}
                                expanded={expandedSection === 'gateway'}
                                onToggle={() => toggleSection('gateway')}
                            >
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Provedor</label>
                                        <select
                                            value={config.paymentGatewayProvider || 'manual'}
                                            onChange={e => updateField('paymentGatewayProvider', e.target.value)}
                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                        >
                                            {GATEWAY_PROVIDERS.map(p => (
                                                <option key={p.value} value={p.value}>{p.label}</option>
                                            ))}
                                        </select>
                                    </div>

                                    {config.paymentGatewayProvider && config.paymentGatewayProvider !== 'manual' && (
                                        <>
                                            {config.paymentGatewayProvider === 'mercadopago' && (
                                                <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20">
                                                    <p className="text-xs text-blue-400">
                                                        O Access Token do Mercado Pago ja esta configurado no servidor.
                                                        Deixe o campo API Key vazio para usar automaticamente, ou cole outro token para sobrescrever.
                                                    </p>
                                                </div>
                                            )}
                                            <div>
                                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">
                                                    {config.paymentGatewayProvider === 'mercadopago' ? 'Access Token (opcional)' : 'API Key'}
                                                </label>
                                                <input
                                                    type="password"
                                                    value={config.paymentGatewayApiKey || ''}
                                                    onChange={e => updateField('paymentGatewayApiKey', e.target.value)}
                                                    placeholder={config.paymentGatewayProvider === 'mercadopago' ? 'Usando token do servidor automaticamente' : 'Chave de API do gateway'}
                                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                                />
                                            </div>
                                            {config.paymentGatewayProvider !== 'mercadopago' && (
                                                <div>
                                                    <label className="block text-sm font-medium text-foreground/70 mb-1.5">Secret/Token</label>
                                                    <input
                                                        type="password"
                                                        value={config.paymentGatewaySecret || ''}
                                                        onChange={e => updateField('paymentGatewaySecret', e.target.value)}
                                                        placeholder="Secret ou token do gateway"
                                                        className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                                    />
                                                </div>
                                            )}
                                            <div>
                                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">
                                                    {config.paymentGatewayProvider === 'mercadopago' ? 'Webhook Secret (do painel MP)' : 'Webhook Secret'}
                                                </label>
                                                <input
                                                    type="password"
                                                    value={config.paymentWebhookSecret || ''}
                                                    onChange={e => updateField('paymentWebhookSecret', e.target.value)}
                                                    placeholder={config.paymentGatewayProvider === 'mercadopago' ? 'Secret da assinatura do Mercado Pago (Suas integracoes > Webhooks)' : 'Secret para validacao de webhooks'}
                                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                                />
                                            </div>
                                            <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/5 border border-foreground/10">
                                                <div>
                                                    <p className="text-sm font-medium text-foreground">Modo Sandbox</p>
                                                    <p className="text-xs text-foreground/40">Usar ambiente de testes do gateway</p>
                                                </div>
                                                <button
                                                    onClick={() => updateField('paymentGatewaySandbox', !config.paymentGatewaySandbox)}
                                                    className="text-brand-gold"
                                                >
                                                    {config.paymentGatewaySandbox ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8 text-foreground/30" />}
                                                </button>
                                            </div>
                                        </>
                                    )}

                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-sm font-medium text-foreground/70 mb-1.5">Expiração Link (min)</label>
                                            <input
                                                type="number"
                                                value={config.paymentLinkExpiry || 60}
                                                onChange={e => updateField('paymentLinkExpiry', parseInt(e.target.value))}
                                                min={5}
                                                max={1440}
                                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-foreground/70 mb-1.5">Timeout Fallback (min)</label>
                                            <input
                                                type="number"
                                                value={config.paymentFallbackTimeout || 30}
                                                onChange={e => updateField('paymentFallbackTimeout', parseInt(e.target.value))}
                                                min={5}
                                                max={120}
                                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                                title="Follow-up Automático"
                                icon={Bell}
                                expanded={expandedSection === 'followup'}
                                onToggle={() => toggleSection('followup')}
                            >
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/5 border border-foreground/10">
                                        <div>
                                            <p className="text-sm font-medium text-foreground">Ativar Follow-up</p>
                                            <p className="text-xs text-foreground/40">Lembretes automáticos de pagamento pendente</p>
                                        </div>
                                        <button
                                            onClick={() => updateField('followupEnabled', !config.followupEnabled)}
                                            className="text-brand-gold"
                                        >
                                            {config.followupEnabled ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8 text-foreground/30" />}
                                        </button>
                                    </div>

                                    {config.followupEnabled && (
                                        <>
                                            <div className="grid grid-cols-3 gap-3">
                                                <div>
                                                    <label className="block text-sm font-medium text-foreground/70 mb-1.5">1º Lembrete (min)</label>
                                                    <input
                                                        type="number"
                                                        value={config.followup2hDelay || 120}
                                                        onChange={e => updateField('followup2hDelay', parseInt(e.target.value))}
                                                        min={5}
                                                        className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-sm font-medium text-foreground/70 mb-1.5">2º Lembrete (min)</label>
                                                    <input
                                                        type="number"
                                                        value={config.followup24hDelay || 1440}
                                                        onChange={e => updateField('followup24hDelay', parseInt(e.target.value))}
                                                        min={5}
                                                        className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-sm font-medium text-foreground/70 mb-1.5">3º Lembrete (min)</label>
                                                    <input
                                                        type="number"
                                                        value={config.followup48hDelay || 2880}
                                                        onChange={e => updateField('followup48hDelay', parseInt(e.target.value))}
                                                        min={5}
                                                        className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                                    />
                                                </div>
                                            </div>

                                            <div>
                                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">Cupom no Último Lembrete (%)</label>
                                                <input
                                                    type="number"
                                                    value={config.followupCouponPercent || 0}
                                                    onChange={e => updateField('followupCouponPercent', parseInt(e.target.value))}
                                                    min={0}
                                                    max={50}
                                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                                />
                                                <p className="text-xs text-foreground/40 mt-1">0 para desabilitar cupom automático</p>
                                            </div>
                                        </>
                                    )}
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                                title="Pós-Venda"
                                icon={Send}
                                expanded={expandedSection === 'postsale'}
                                onToggle={() => toggleSection('postsale')}
                            >
                                <div className="space-y-4">
                                    <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/5 border border-foreground/10">
                                        <div>
                                            <p className="text-sm font-medium text-foreground">Ativar Pós-Venda</p>
                                            <p className="text-xs text-foreground/40">Mensagens automáticas após pagamento confirmado</p>
                                        </div>
                                        <button
                                            onClick={() => updateField('postSaleEnabled', !config.postSaleEnabled)}
                                            className="text-brand-gold"
                                        >
                                            {config.postSaleEnabled ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8 text-foreground/30" />}
                                        </button>
                                    </div>

                                    {config.postSaleEnabled && (
                                        <>
                                            <div>
                                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">Prazo Estimado de Entrega (dias)</label>
                                                <input
                                                    type="number"
                                                    value={config.shippingEstimateDays || 5}
                                                    onChange={e => updateField('shippingEstimateDays', parseInt(e.target.value))}
                                                    min={1}
                                                    max={60}
                                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                                />
                                            </div>

                                            <div>
                                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">Template URL de Rastreio</label>
                                                <input
                                                    type="text"
                                                    value={config.trackingUrlTemplate || ''}
                                                    onChange={e => updateField('trackingUrlTemplate', e.target.value)}
                                                    placeholder="https://rastreio.com/track/{{codigo}}"
                                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                                />
                                            </div>

                                            <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/5 border border-foreground/10">
                                                <div>
                                                    <p className="text-sm font-medium text-foreground">Sincronização Externa</p>
                                                    <p className="text-xs text-foreground/40">Enviar pedidos para sistema externo (Fórmula Certa)</p>
                                                </div>
                                                <button
                                                    onClick={() => updateField('externalSyncEnabled', !config.externalSyncEnabled)}
                                                    className="text-brand-gold"
                                                >
                                                    {config.externalSyncEnabled ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8 text-foreground/30" />}
                                                </button>
                                            </div>

                                            {config.externalSyncEnabled && (
                                                <div className="space-y-3">
                                                    <div>
                                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">URL da API Externa</label>
                                                        <input
                                                            type="text"
                                                            value={config.externalSyncApiUrl || ''}
                                                            onChange={e => updateField('externalSyncApiUrl', e.target.value)}
                                                            placeholder="https://api.formulacerta.com/orders"
                                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                                        />
                                                    </div>
                                                    <div>
                                                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">API Key Externa</label>
                                                        <input
                                                            type="password"
                                                            value={config.externalSyncApiKey || ''}
                                                            onChange={e => updateField('externalSyncApiKey', e.target.value)}
                                                            placeholder="Chave de autenticação"
                                                            className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                                        />
                                                    </div>
                                                </div>
                                            )}
                                        </>
                                    )}
                                </div>
                            </CollapsibleSection>

                            <CollapsibleSection
                                title="Integração Fórmula Certa"
                                icon={Globe}
                                expanded={expandedSection === 'fcerta'}
                                onToggle={() => toggleSection('fcerta')}
                            >
                                <FCertaIntegrationSection config={config} updateField={updateField} />
                            </CollapsibleSection>
                        </div>
                    )}

                    {config && activeTab === 'messages' && (
                        <div className="space-y-4">
                            <div className="p-3 rounded-xl bg-brand-gold/10 border border-brand-gold/20 text-sm text-foreground/70 mb-4">
                                <p className="font-medium text-foreground mb-1">💡 Variáveis Dinâmicas</p>
                                <p>Use variáveis como <code className="px-1 py-0.5 rounded bg-foreground/10 text-xs font-mono">{'{{nome_cliente}}'}</code>, <code className="px-1 py-0.5 rounded bg-foreground/10 text-xs font-mono">{'{{valor_com_desconto}}'}</code>, <code className="px-1 py-0.5 rounded bg-foreground/10 text-xs font-mono">{'{{valor_total}}'}</code> para personalizar as mensagens automaticamente.</p>
                            </div>
                            {[
                                { key: 'formulaGreeting' as const, label: 'Saudação Comercial', desc: 'Primeira mensagem ao detectar intenção de compra', icon: '👋' },
                                { key: 'askFormulaMessage' as const, label: 'Perguntar Fórmula', desc: 'Pergunta se o cliente já tem a receita/fórmula', icon: '💊' },
                                { key: 'askRecipeMessage' as const, label: 'Solicitar Receita', desc: 'Pedido para enviar foto ou texto da receita', icon: '📷' },
                                { key: 'invalidRecipeMessage' as const, label: 'Receita Inválida', desc: 'Quando a imagem não é uma receita válida', icon: '⚠️' },
                                { key: 'quoteIntroMessage' as const, label: 'Introdução do Orçamento', desc: 'Mensagem antes de apresentar os preços', icon: '💰' },
                                { key: 'quoteFooterMessage' as const, label: 'Rodapé do Orçamento', desc: 'Mensagem após apresentar os preços', icon: '📝' },
                                { key: 'noFormulaMessage' as const, label: 'Sem Fórmula', desc: 'Quando o cliente não tem a receita ainda', icon: '🔍' },
                                { key: 'quoteRefusalMessage' as const, label: 'Recusa do Orçamento', desc: 'Quando o cliente recusa e queremos saber o motivo. Variáveis: {{nome_cliente}}', icon: '🤔' },
                                { key: 'discountOfferMessage' as const, label: 'Oferta de Desconto', desc: 'Desconto padrão oferecido automaticamente. Variáveis: {{nome_cliente}}, {{percentual_desconto}}, {{valor_com_desconto}}, {{valor_economizado}}', icon: '🏷️' },
                                { key: 'loyaltyDiscountMessage' as const, label: 'Desconto Fidelidade', desc: 'Para clientes recorrentes. Variáveis: {{nome_cliente}}, {{percentual_desconto}}, {{valor_com_desconto}}', icon: '🌟' },
                                { key: 'competitorHandoffMessage' as const, label: 'Transbordo Concorrência', desc: 'Quando cita concorrente, transfere para humano. Variáveis: {{nome_cliente}}', icon: '🤝' },
                                { key: 'upsellMessage' as const, label: 'Sugestão de Upsell', desc: 'Sugestão de produtos complementares. Variáveis: {{nome_cliente}}, {{formula_nome}}, {{sugestoes}}', icon: '📦' },
                                { key: 'upsellRefusalMessage' as const, label: 'Recusa do Upsell', desc: 'Quando o cliente recusa o upsell', icon: '👍' },
                                { key: 'deliveryAskMessage' as const, label: 'Pergunta de Entrega', desc: 'Opções de envio ou retirada', icon: '🚚' },
                                { key: 'deliveryAddressMessage' as const, label: 'Solicitar Endereço', desc: 'Pedido de endereço para entrega', icon: '📍' },
                                { key: 'freeShippingMessage' as const, label: 'Frete Grátis', desc: 'Quando o pedido tem frete grátis. Variáveis: {{nome_cliente}}, {{valor_pedido}}, {{valor_frete}}', icon: '🎉' },
                                { key: 'deliveryFeeMessage' as const, label: 'Taxa de Entrega', desc: 'Mostra taxa e resumo. Variáveis: {{regiao}}, {{valor_frete}}, {{valor_produtos}}, {{valor_total}}', icon: '💲' },
                                { key: 'pickupMessage' as const, label: 'Retirada na Loja', desc: 'Endereço e horário para retirada. Variáveis: {{endereco_retirada}}, {{horario_funcionamento}}', icon: '🏪' },
                                { key: 'paymentMessage' as const, label: 'Opções de Pagamento', desc: 'Apresenta formas de pagamento. Variáveis: {{valor_total}}, {{opcoes_pagamento}}', icon: '💳' },
                                { key: 'pixConfirmMessage' as const, label: 'Confirmação PIX', desc: 'Chave PIX para pagamento. Variáveis: {{tipo_chave}}, {{chave_pix}}, {{valor_total}}', icon: '🔑' },
                                { key: 'orderConfirmMessage' as const, label: 'Pedido Confirmado', desc: 'Confirmação final do pedido. Variáveis: {{nome_cliente}}, {{resumo_pedido}}, {{valor_total}}, {{forma_pagamento}}, {{forma_entrega}}', icon: '✅' },
                                { key: 'paymentFallbackMessage' as const, label: 'Fallback Pagamento', desc: 'Quando o gateway falha. Variáveis: {{nome_cliente}}, {{valor_total}}', icon: '⚠️' },
                                { key: 'followup2hMessage' as const, label: '1º Lembrete (2h)', desc: 'Primeiro lembrete de pagamento. Variáveis: {{nome_cliente}}, {{valor_total}}, {{numero_pedido}}', icon: '⏰' },
                                { key: 'followup24hMessage' as const, label: '2º Lembrete (24h)', desc: 'Segundo lembrete. Variáveis: {{nome_cliente}}, {{valor_total}}, {{numero_pedido}}', icon: '🔔' },
                                { key: 'followup48hMessage' as const, label: '3º Lembrete (48h)', desc: 'Último lembrete com cupom. Variáveis: {{nome_cliente}}, {{valor_total}}, {{percentual_cupom}}, {{valor_com_cupom}}', icon: '🎁' },
                                { key: 'thankYouMessage' as const, label: 'Agradecimento', desc: 'Após pagamento confirmado. Variáveis: {{nome_cliente}}, {{numero_pedido}}, {{valor_total}}', icon: '🙏' },
                                { key: 'shippingInfoMessage' as const, label: 'Info de Envio', desc: 'Dados de entrega pós-venda. Variáveis: {{nome_cliente}}, {{prazo_dias}}, {{link_rastreio}}, {{info_entrega}}', icon: '📦' },
                                { key: 'pickupReadyMessage' as const, label: 'Pronto para Retirada', desc: 'Aviso de pedido pronto. Variáveis: {{nome_cliente}}, {{endereco_retirada}}, {{horario_funcionamento}}', icon: '🏪' },
                            ].map(field => (
                                <div key={field.key} className="p-4 rounded-xl bg-foreground/[0.03] border border-foreground/10">
                                    <div className="flex items-center gap-2 mb-2">
                                        <span className="text-lg">{field.icon}</span>
                                        <div>
                                            <p className="text-sm font-medium text-foreground">{field.label}</p>
                                            <p className="text-xs text-foreground/40">{field.desc}</p>
                                        </div>
                                    </div>
                                    <textarea
                                        value={config[field.key]}
                                        onChange={e => updateField(field.key, e.target.value)}
                                        rows={2}
                                        className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 resize-none"
                                    />
                                </div>
                            ))}
                        </div>
                    )}

                    {activeTab === 'quotes' && (
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <p className="text-sm text-foreground/50">Últimos 50 orçamentos gerados</p>
                                <div className="flex items-center gap-2">
                                    <button
                                        onClick={() => { setShowNewQuote(true); setQuoteStep('formula'); }}
                                        className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-gold text-white text-sm font-medium hover:opacity-90 transition-opacity"
                                    >
                                        <FileText className="w-4 h-4" />
                                        Novo Orçamento
                                    </button>
                                    <button
                                        onClick={loadQuotes}
                                        disabled={quotesLoading}
                                        className="flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm text-foreground/60 hover:text-foreground hover:bg-foreground/5 transition-colors"
                                    >
                                        <RefreshCw className={cn('w-4 h-4', quotesLoading && 'animate-spin')} />
                                        Atualizar
                                    </button>
                                </div>
                            </div>

                            {showNewQuote && (
                                <div className="p-5 rounded-xl bg-foreground/[0.02] border-2 border-brand-gold/30 space-y-5">
                                    <div className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="flex items-center gap-1 text-xs font-medium text-foreground/40">
                                                {['formula', 'compounds', 'pricing', 'done'].map((s, i) => (
                                                    <span key={s} className={cn('flex items-center gap-1', quoteStep === s && 'text-brand-gold font-bold')}>
                                                        {i > 0 && <span className="mx-1">→</span>}
                                                        <span className={cn('w-5 h-5 rounded-full flex items-center justify-center text-[10px] border',
                                                            quoteStep === s ? 'bg-brand-gold text-white border-brand-gold' :
                                                            ['formula', 'compounds', 'pricing', 'done'].indexOf(quoteStep) > i ? 'bg-green-500 text-white border-green-500' :
                                                            'border-foreground/20'
                                                        )}>{i + 1}</span>
                                                        <span className="hidden sm:inline">{s === 'formula' ? 'Fórmula' : s === 'compounds' ? 'Compostos' : s === 'pricing' ? 'Preços' : 'Pronto'}</span>
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                        <button onClick={resetNewQuote} className="text-foreground/30 hover:text-foreground/60 transition-colors">
                                            <X className="w-5 h-5" />
                                        </button>
                                    </div>

                                    {quoteStep === 'formula' && (
                                        <div className="space-y-4">
                                            <div>
                                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">Fórmula / Receita</label>
                                                <textarea
                                                    value={formulaText}
                                                    onChange={e => setFormulaText(e.target.value)}
                                                    placeholder="Cole ou digite a fórmula aqui. Exemplo:&#10;Magnésio quelato 300mg - 60 cápsulas&#10;Vitamina D3 2000UI - 60 cápsulas&#10;Zinco quelato 30mg - 60 cápsulas"
                                                    rows={5}
                                                    className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 resize-none placeholder:text-foreground/25"
                                                />
                                            </div>
                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                                <div>
                                                    <label className="block text-sm font-medium text-foreground/70 mb-1.5">Nome do Cliente (opcional)</label>
                                                    <input
                                                        type="text"
                                                        value={customerName}
                                                        onChange={e => setCustomerName(e.target.value)}
                                                        placeholder="Nome do cliente"
                                                        className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/25"
                                                    />
                                                </div>
                                                <div className="relative">
                                                    <label className="block text-sm font-medium text-foreground/70 mb-1.5">Vincular Contato (opcional)</label>
                                                    <input
                                                        type="text"
                                                        value={selectedContact ? `${selectedContact.name}` : contactSearch}
                                                        onChange={e => {
                                                            if (selectedContact) { setSelectedContact(null); setContactSearch(''); }
                                                            else handleContactSearch(e.target.value);
                                                        }}
                                                        placeholder="Buscar contato por nome..."
                                                        className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/25"
                                                    />
                                                    {selectedContact && (
                                                        <button onClick={() => { setSelectedContact(null); setContactSearch(''); }} className="absolute right-3 top-9 text-foreground/30 hover:text-foreground/60">
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    )}
                                                    {contactResults.length > 0 && !selectedContact && (
                                                        <div className="absolute z-10 w-full mt-1 rounded-xl bg-white dark:bg-gray-900 border border-foreground/10 shadow-lg max-h-40 overflow-y-auto">
                                                            {contactResults.map(c => (
                                                                <button
                                                                    key={c.id}
                                                                    onClick={() => { setSelectedContact({ id: c.id, name: c.pushName || c.name }); setContactResults([]); setContactSearch(''); }}
                                                                    className="w-full text-left px-3 py-2 text-sm hover:bg-foreground/5 transition-colors"
                                                                >
                                                                    <span className="font-medium">{c.pushName || c.name}</span>
                                                                    <span className="text-foreground/30 ml-2 text-xs">{c.remoteJid?.replace('@s.whatsapp.net', '')}</span>
                                                                </button>
                                                            ))}
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                            <button
                                                onClick={handleExtractCompounds}
                                                disabled={extracting || !formulaText.trim()}
                                                className="w-full py-3 rounded-xl bg-brand-gold text-white font-semibold text-sm disabled:opacity-50 flex items-center justify-center gap-2 transition-opacity hover:opacity-90"
                                            >
                                                {extracting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Cpu className="w-4 h-4" />}
                                                {extracting ? 'Analisando fórmula com IA...' : 'Extrair Compostos'}
                                            </button>
                                        </div>
                                    )}

                                    {quoteStep === 'compounds' && (
                                        <div className="space-y-4">
                                            <p className="text-sm text-foreground/60">Revise e ajuste os compostos identificados pela IA:</p>
                                            <div className="space-y-2">
                                                {extractedCompounds.map((c, i) => (
                                                    <div key={i} className="grid grid-cols-12 gap-2 items-center">
                                                        <input
                                                            type="text"
                                                            value={c.name}
                                                            onChange={e => updateCompound(i, 'name', e.target.value)}
                                                            placeholder="Composto"
                                                            className="col-span-4 px-3 py-2 rounded-lg bg-foreground/5 border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-gold/30"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={c.concentration}
                                                            onChange={e => updateCompound(i, 'concentration', e.target.value)}
                                                            placeholder="Conc."
                                                            className="col-span-2 px-3 py-2 rounded-lg bg-foreground/5 border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-gold/30"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={c.quantity}
                                                            onChange={e => updateCompound(i, 'quantity', e.target.value)}
                                                            placeholder="Qtd"
                                                            className="col-span-2 px-3 py-2 rounded-lg bg-foreground/5 border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-gold/30"
                                                        />
                                                        <input
                                                            type="text"
                                                            value={c.unit}
                                                            onChange={e => updateCompound(i, 'unit', e.target.value)}
                                                            placeholder="Unidade"
                                                            className="col-span-3 px-3 py-2 rounded-lg bg-foreground/5 border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-brand-gold/30"
                                                        />
                                                        <button onClick={() => removeCompound(i)} className="col-span-1 text-red-400 hover:text-red-500 flex justify-center">
                                                            <X className="w-4 h-4" />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                            <button onClick={addCompound} className="text-sm text-brand-gold hover:underline">+ Adicionar composto</button>
                                            <div className="flex gap-3">
                                                <button onClick={() => setQuoteStep('formula')} className="flex-1 py-2.5 rounded-xl border border-foreground/10 text-foreground/60 text-sm font-medium hover:bg-foreground/5 transition-colors">
                                                    Voltar
                                                </button>
                                                <button
                                                    onClick={handlePriceCheck}
                                                    disabled={pricingLoading || extractedCompounds.length === 0}
                                                    className="flex-1 py-2.5 rounded-xl bg-brand-gold text-white font-semibold text-sm disabled:opacity-50 flex items-center justify-center gap-2 transition-opacity hover:opacity-90"
                                                >
                                                    {pricingLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <DollarSign className="w-4 h-4" />}
                                                    {pricingLoading ? 'Consultando preços...' : 'Consultar Preços'}
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {quoteStep === 'pricing' && pricingResult && (
                                        <div className="space-y-4">
                                            <table className="w-full text-sm">
                                                <thead>
                                                    <tr className="text-foreground/40 text-xs border-b border-foreground/10">
                                                        <th className="text-left pb-2 pr-2">Composto</th>
                                                        <th className="text-right pb-2 pr-2">Qtd</th>
                                                        <th className="text-right pb-2 pr-2">Unit.</th>
                                                        <th className="text-right pb-2">Total</th>
                                                    </tr>
                                                </thead>
                                                <tbody>
                                                    {pricingResult.items.map((item: any, i: number) => (
                                                        <tr key={i} className="border-b border-foreground/5">
                                                            <td className="py-2 pr-2">
                                                                <span className="font-medium text-foreground">{item.name}</span>
                                                                {item.concentration && <span className="text-foreground/40 ml-1 text-xs">{item.concentration}</span>}
                                                                {item.notes && <p className="text-[11px] text-foreground/30 mt-0.5">{item.notes}</p>}
                                                            </td>
                                                            <td className="py-2 pr-2 text-right text-foreground/60">{item.quantity} {item.unit}</td>
                                                            <td className="py-2 pr-2 text-right text-foreground/60">
                                                                {item.unitPrice > 0 ? `R$ ${item.unitPrice.toFixed(4)}` : '-'}
                                                            </td>
                                                            <td className="py-2 text-right font-medium text-foreground">
                                                                {item.totalPrice > 0 ? `R$ ${item.totalPrice.toFixed(2)}` : 'A consultar'}
                                                            </td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>

                                            <div className="p-4 rounded-xl bg-foreground/5 space-y-2">
                                                {(pricingResult.manipulationCost ?? 0) > 0 && (
                                                    <div className="flex justify-between text-sm text-foreground/60">
                                                        <span>Manipulação (base R${pricingResult.baseFixedCost?.toFixed(0) || '0'} + {pricingResult.totalUnits || 0}un × R$0,50)</span>
                                                        <span>R$ {(pricingResult.manipulationCost ?? 0).toFixed(2)}</span>
                                                    </div>
                                                )}
                                                {(pricingResult.ingredientPremium ?? 0) > 0 && (
                                                    <div className="flex justify-between text-sm text-foreground/60">
                                                        <span>Ingredientes (histórico FC)</span>
                                                        <span>R$ {(pricingResult.ingredientPremium ?? 0).toFixed(2)}</span>
                                                    </div>
                                                )}
                                                {pricingResult.subtotal > 0 && !pricingResult.ingredientPremium && (
                                                    <div className="flex justify-between text-sm text-foreground/60">
                                                        <span>Matéria-prima (catálogo)</span>
                                                        <span>R$ {pricingResult.subtotal.toFixed(2)}</span>
                                                    </div>
                                                )}
                                                <div className="flex justify-between text-base font-bold text-brand-gold pt-2 border-t border-foreground/10">
                                                    <span>Preço Final</span>
                                                    <span>R$ {pricingResult.finalPrice.toFixed(2)}</span>
                                                </div>
                                                {pricingResult.pricingMethod && (
                                                    <p className="text-[11px] text-foreground/30 text-right">
                                                        {pricingResult.pricingMethod === 'historical_fc_orders'
                                                            ? '✓ Preço calibrado com pedidos reais do FC'
                                                            : 'Modelo base (ingrediente não encontrado no histórico)'}
                                                    </p>
                                                )}
                                            </div>

                                            <div className="flex gap-3">
                                                <button onClick={() => setQuoteStep('compounds')} className="flex-1 py-2.5 rounded-xl border border-foreground/10 text-foreground/60 text-sm font-medium hover:bg-foreground/5 transition-colors">
                                                    Voltar
                                                </button>
                                                <button
                                                    onClick={handleGenerateQuote}
                                                    disabled={generatingQuote}
                                                    className="flex-1 py-2.5 rounded-xl bg-green-600 text-white font-semibold text-sm disabled:opacity-50 flex items-center justify-center gap-2 transition-opacity hover:opacity-90"
                                                >
                                                    {generatingQuote ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                                                    {generatingQuote ? 'Gerando...' : 'Gerar Orçamento'}
                                                </button>
                                            </div>
                                        </div>
                                    )}

                                    {quoteStep === 'done' && generatedQuote && (
                                        <div className="text-center space-y-4">
                                            <div className="w-16 h-16 rounded-full bg-green-500/15 flex items-center justify-center mx-auto">
                                                <Check className="w-8 h-8 text-green-500" />
                                            </div>
                                            <div>
                                                <p className="text-lg font-bold text-foreground">Orçamento Gerado!</p>
                                                <p className="text-sm text-foreground/50 mt-1">
                                                    Total: <span className="font-bold text-brand-gold">R$ {generatedQuote.finalPrice?.toFixed(2)}</span>
                                                </p>
                                                <p className="text-xs text-foreground/30 mt-1">
                                                    Válido até {new Date(generatedQuote.validUntil).toLocaleString('pt-BR')}
                                                </p>
                                            </div>
                                            <button
                                                onClick={resetNewQuote}
                                                className="px-6 py-2.5 rounded-xl bg-foreground/10 text-foreground text-sm font-medium hover:bg-foreground/15 transition-colors"
                                            >
                                                Fechar
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}

                            {quotesLoading ? (
                                <div className="flex items-center justify-center py-12">
                                    <Loader2 className="w-6 h-6 animate-spin text-brand-gold" />
                                </div>
                            ) : quotes.length === 0 ? (
                                <div className="text-center py-12 text-foreground/40">
                                    <Receipt className="w-12 h-12 mx-auto mb-3 opacity-30" />
                                    <p className="text-sm">Nenhum orçamento gerado ainda</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {quotes.map(quote => {
                                        let compounds: any[] = [];
                                        try { compounds = JSON.parse(quote.compounds); } catch {}
                                        const statusInfo = STATUS_LABELS[quote.status] || STATUS_LABELS.pending;
                                        const orderStatusInfo = ORDER_STATUS_LABELS[quote.orderStatus || ''] || ORDER_STATUS_LABELS[''];
                                        const paymentStatusInfo = PAYMENT_STATUS_LABELS[quote.paymentStatus || ''] || PAYMENT_STATUS_LABELS[''];

                                        return (
                                            <div key={quote.id} className="p-4 rounded-xl bg-foreground/[0.03] border border-foreground/10">
                                                <div className="flex items-start justify-between mb-3">
                                                    <div>
                                                        <p className="font-medium text-foreground">
                                                            {quote.contact?.pushName || quote.contact?.name || 'Cliente'}
                                                        </p>
                                                        <p className="text-xs text-foreground/40 flex items-center gap-1 mt-0.5">
                                                            <Clock className="w-3 h-3" />
                                                            {new Date(quote.createdAt).toLocaleString('pt-BR')}
                                                        </p>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <span className={cn('px-2.5 py-1 rounded-lg text-xs font-medium', statusInfo.color)}>
                                                            {statusInfo.label}
                                                        </span>
                                                        <span className="text-lg font-bold text-brand-gold">
                                                            R$ {quote.totalPrice?.toFixed(2)}
                                                        </span>
                                                    </div>
                                                </div>

                                                {compounds.length > 0 && (
                                                    <div className="mb-3">
                                                        <table className="w-full text-sm">
                                                            <thead>
                                                                <tr className="text-foreground/40 text-xs">
                                                                    <th className="text-left pb-1">Composto</th>
                                                                    <th className="text-right pb-1">Qtd</th>
                                                                    <th className="text-right pb-1">Preço</th>
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {compounds.map((item: any, i: number) => (
                                                                    <tr key={i} className="border-t border-foreground/5">
                                                                        <td className="py-1 text-foreground">{item.name || item.compound}</td>
                                                                        <td className="py-1 text-right text-foreground/60">{item.quantity} {item.unit}</td>
                                                                        <td className="py-1 text-right text-foreground">R$ {item.price?.toFixed(2)}</td>
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                )}

                                                <div className="space-y-1.5 mb-3">
                                                    {quote.discountPercent > 0 && (
                                                        <p className="text-sm text-green-500">
                                                            Desconto: {quote.discountPercent}% (-R$ {quote.discountAmount?.toFixed(2)})
                                                            {quote.isLoyaltyDiscount && <span className="ml-1 text-xs opacity-70">(Fidelidade)</span>}
                                                        </p>
                                                    )}
                                                    {quote.upsellTotal > 0 && (
                                                        <p className="text-sm text-blue-500">
                                                            Upsell: +R$ {quote.upsellTotal?.toFixed(2)}
                                                        </p>
                                                    )}
                                                    {quote.deliveryMethod && (
                                                        <p className="text-sm text-foreground/60">
                                                            Entrega: {quote.deliveryMethod === 'delivery' ? 'Envio' : 'Retirada'}
                                                            {quote.deliveryFee > 0 && !quote.isFreeShipping && ` (R$ ${quote.deliveryFee?.toFixed(2)})`}
                                                            {quote.isFreeShipping && ' (Frete Grátis)'}
                                                        </p>
                                                    )}
                                                    {quote.orderTotal > 0 && (
                                                        <p className="text-sm font-bold text-foreground">
                                                            Total Final: R$ {quote.orderTotal?.toFixed(2)}
                                                        </p>
                                                    )}
                                                    {quote.paymentMethod && (
                                                        <p className="text-sm text-foreground/60">
                                                            Pagamento: {quote.paymentMethod === 'pix' ? 'PIX' : quote.paymentMethod === 'cartao' ? 'Cartão' : quote.paymentMethod === 'boleto' ? 'Boleto' : quote.paymentMethod}
                                                        </p>
                                                    )}
                                                </div>

                                                <div className="flex items-center gap-2 flex-wrap mb-3">
                                                    {quote.orderStatus && (
                                                        <span className={cn('px-2.5 py-1 rounded-lg text-xs font-medium', orderStatusInfo.color)}>
                                                            Pedido: {orderStatusInfo.label}
                                                        </span>
                                                    )}
                                                    {quote.paymentStatus && (
                                                        <span className={cn('px-2.5 py-1 rounded-lg text-xs font-medium', paymentStatusInfo.color)}>
                                                            Pgto: {paymentStatusInfo.label}
                                                        </span>
                                                    )}
                                                </div>

                                                <div className="flex gap-2 justify-end flex-wrap">
                                                    {quote.status === 'pending' && (
                                                        <>
                                                            <button
                                                                onClick={() => updateQuoteStatus(quote.id, 'accepted')}
                                                                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-green-500/15 text-green-500 hover:bg-green-500/25 transition-colors"
                                                            >
                                                                Aceitar
                                                            </button>
                                                            <button
                                                                onClick={() => updateQuoteStatus(quote.id, 'rejected')}
                                                                className="px-3 py-1.5 rounded-lg text-xs font-medium bg-red-500/15 text-red-500 hover:bg-red-500/25 transition-colors"
                                                            >
                                                                Rejeitar
                                                            </button>
                                                        </>
                                                    )}
                                                    {quote.fcOrderId ? (
                                                        <span className="px-3 py-1.5 rounded-lg text-xs font-medium bg-green-500/15 text-green-500 flex items-center gap-1">
                                                            <Check className="w-3 h-3" />
                                                            FC #{quote.fcOrderId}
                                                        </span>
                                                    ) : (
                                                        <button
                                                            onClick={() => syncToFC(quote.id)}
                                                            disabled={syncingFcId === quote.id}
                                                            className="px-3 py-1.5 rounded-lg text-xs font-medium bg-purple-500/15 text-purple-500 hover:bg-purple-500/25 transition-colors flex items-center gap-1 disabled:opacity-50"
                                                        >
                                                            {syncingFcId === quote.id ? (
                                                                <Loader2 className="w-3 h-3 animate-spin" />
                                                            ) : (
                                                                <Send className="w-3 h-3" />
                                                            )}
                                                            Gerar Pedido no FC
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>
                            )}
                        </div>
                    )}
                </div>
        </div>
    );
}

function FCertaIntegrationSection({ config, updateField }: { config: CommercialConfigData; updateField: (field: keyof CommercialConfigData, value: any) => void }) {
    const [testing, setTesting] = React.useState(false);
    const [testResult, setTestResult] = React.useState<{ success: boolean; message: string; version?: string; authenticated: boolean; tenantValid: boolean; mode?: string } | null>(null);
    const [syncing, setSyncing] = React.useState(false);
    const [syncResult, setSyncResult] = React.useState<{ retried: number; succeeded: number } | null>(null);

    const handleTestConnection = async () => {
        setTesting(true);
        setTestResult(null);
        try {
            const res = await fetch('/api/fcerta/test-connection', {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            const data = await res.json();
            setTestResult(data);
        } catch {
            setTestResult({ success: false, message: 'Erro ao testar conexão', authenticated: false, tenantValid: false });
        } finally {
            setTesting(false);
        }
    };

    const handleRetryFailed = async () => {
        setSyncing(true);
        setSyncResult(null);
        try {
            const res = await fetch('/api/fcerta/retry-failed', {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            const data = await res.json();
            setSyncResult(data);
        } catch {
            setSyncResult({ retried: 0, succeeded: 0 });
        } finally {
            setSyncing(false);
        }
    };

    const fcMode = config.fcMode || 'agent';

    return (
        <div className="space-y-4">
            <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-sm text-foreground/70">
                <p className="font-medium text-foreground mb-1">Integração com Fórmula Certa</p>
                <p>Conecte ao sistema Fórmula Certa para enviar pedidos automaticamente após pagamento e acompanhar o status de produção em tempo real.</p>
            </div>

            <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/5 border border-foreground/10">
                <div>
                    <p className="text-sm font-medium text-foreground">Ativar Integração FC</p>
                    <p className="text-xs text-foreground/40">Sincronizar pedidos pagos com o Fórmula Certa</p>
                </div>
                <button
                    onClick={() => updateField('fcApiEnabled', !config.fcApiEnabled)}
                    className="text-brand-gold"
                >
                    {config.fcApiEnabled ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8 text-foreground/30" />}
                </button>
            </div>

            {config.fcApiEnabled && (
                <div className="space-y-4">
                    <div>
                        <label className="block text-sm font-medium text-foreground/70 mb-1.5">Modo de Conexão</label>
                        <div className="grid grid-cols-2 gap-2">
                            <button
                                onClick={() => updateField('fcMode', 'agent')}
                                className={`p-3 rounded-xl border text-sm text-left transition-all ${fcMode === 'agent' ? 'border-blue-500 bg-blue-500/10 text-foreground' : 'border-foreground/10 bg-foreground/5 text-foreground/50 hover:bg-foreground/10'}`}
                            >
                                <p className="font-medium">Agent Direto (Firebird)</p>
                                <p className="text-xs mt-0.5 opacity-70">Conexão direta ao banco na VM - independente</p>
                            </button>
                            <button
                                onClick={() => updateField('fcMode', 'cloud')}
                                className={`p-3 rounded-xl border text-sm text-left transition-all ${fcMode === 'cloud' ? 'border-blue-500 bg-blue-500/10 text-foreground' : 'border-foreground/10 bg-foreground/5 text-foreground/50 hover:bg-foreground/10'}`}
                            >
                                <p className="font-medium">API Cloud (Fagron)</p>
                                <p className="text-xs mt-0.5 opacity-70">Via API da Fagron Tech - requer credenciais</p>
                            </button>
                        </div>
                    </div>

                    {fcMode === 'agent' && (
                        <div className="space-y-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/10">
                            <p className="text-xs font-medium text-foreground/50 uppercase tracking-wider">Configuração do Agent</p>
                            <div>
                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">URL do Agent</label>
                                <input
                                    type="text"
                                    value={config.fcAgentUrl || ''}
                                    onChange={e => updateField('fcAgentUrl', e.target.value)}
                                    placeholder="https://fc-agent.seudominio.com ou http://IP:3100"
                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                />
                                <p className="text-xs text-foreground/30 mt-1">Endereço do FC Agent instalado na VM do Fórmula Certa</p>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">Chave API do Agent</label>
                                <input
                                    type="password"
                                    value={config.fcAgentApiKey || ''}
                                    onChange={e => updateField('fcAgentApiKey', e.target.value)}
                                    placeholder="Chave configurada no .env do Agent"
                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                />
                            </div>
                        </div>
                    )}

                    {fcMode === 'cloud' && (
                        <div className="space-y-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/10">
                            <p className="text-xs font-medium text-foreground/50 uppercase tracking-wider">Configuração Cloud API</p>
                            <div>
                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">URL da API</label>
                                <input
                                    type="text"
                                    value={config.fcApiBaseUrl || 'https://formulacertaprodv2.fagrontech.com.br'}
                                    onChange={e => updateField('fcApiBaseUrl', e.target.value)}
                                    placeholder="https://formulacertaprodv2.fagrontech.com.br"
                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                />
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-medium text-foreground/70 mb-1.5">Usuário</label>
                                    <input
                                        type="text"
                                        value={config.fcApiUsername || ''}
                                        onChange={e => updateField('fcApiUsername', e.target.value)}
                                        placeholder="Usuário da API"
                                        className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-foreground/70 mb-1.5">Senha</label>
                                    <input
                                        type="password"
                                        value={config.fcApiPassword || ''}
                                        onChange={e => updateField('fcApiPassword', e.target.value)}
                                        placeholder="Senha da API"
                                        className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                    />
                                </div>
                            </div>
                            <div>
                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">Tenant ID (Código FC)</label>
                                <input
                                    type="text"
                                    value={config.fcTenantId || ''}
                                    onChange={e => updateField('fcTenantId', e.target.value)}
                                    placeholder="Código do tenant no Fórmula Certa (ex: 75)"
                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50 placeholder:text-foreground/30"
                                />
                            </div>
                        </div>
                    )}

                    <div className="flex gap-3">
                        <button
                            onClick={handleTestConnection}
                            disabled={testing}
                            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-500/15 text-blue-500 hover:bg-blue-500/25 text-sm font-medium transition-all disabled:opacity-50"
                        >
                            {testing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Globe className="w-4 h-4" />}
                            {testing ? 'Testando...' : 'Testar Conexão'}
                        </button>
                    </div>

                    {testResult && (
                        <div className={`p-3 rounded-xl border text-sm ${testResult.success ? 'bg-green-500/10 border-green-500/20 text-green-600 dark:text-green-400' : 'bg-red-500/10 border-red-500/20 text-red-600 dark:text-red-400'}`}>
                            <p className="font-medium">{testResult.message}</p>
                            <div className="flex gap-4 mt-2 text-xs">
                                {testResult.mode && (
                                    <span className="text-foreground/50">
                                        Modo: {testResult.mode === 'agent' ? 'Agent Direto' : 'Cloud API'}
                                    </span>
                                )}
                                <span className={testResult.version ? 'text-green-500' : 'text-foreground/40'}>
                                    Versão: {testResult.version || 'N/A'}
                                </span>
                                <span className={testResult.authenticated ? 'text-green-500' : 'text-yellow-500'}>
                                    Conexão: {testResult.authenticated ? 'OK' : 'Pendente'}
                                </span>
                                <span className={testResult.tenantValid ? 'text-green-500' : 'text-yellow-500'}>
                                    Banco: {testResult.tenantValid ? 'OK' : 'Pendente'}
                                </span>
                            </div>
                        </div>
                    )}

                    <div className="border-t border-foreground/10 pt-4 mt-4">
                        <p className="text-sm font-medium text-foreground mb-3">Sincronização</p>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/5 border border-foreground/10">
                                <div>
                                    <p className="text-sm font-medium text-foreground">Auto-sincronizar</p>
                                    <p className="text-xs text-foreground/40">Verificar status automaticamente</p>
                                </div>
                                <button
                                    onClick={() => updateField('fcAutoSyncOrders', !config.fcAutoSyncOrders)}
                                    className="text-brand-gold"
                                >
                                    {config.fcAutoSyncOrders ? <ToggleRight className="w-8 h-8" /> : <ToggleLeft className="w-8 h-8 text-foreground/30" />}
                                </button>
                            </div>

                            <div>
                                <label className="block text-sm font-medium text-foreground/70 mb-1.5">Intervalo de Sync (min)</label>
                                <input
                                    type="number"
                                    value={config.fcSyncInterval || 5}
                                    onChange={e => updateField('fcSyncInterval', parseInt(e.target.value))}
                                    min={2}
                                    max={60}
                                    className="w-full px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                                />
                            </div>
                        </div>
                    </div>

                    {config.fcLastSyncAt && (
                        <div className="p-3 rounded-xl bg-foreground/5 border border-foreground/10">
                            <p className="text-xs text-foreground/40 mb-1">Última sincronização</p>
                            <div className="flex items-center gap-3">
                                <span className="text-sm text-foreground">{new Date(config.fcLastSyncAt).toLocaleString('pt-BR')}</span>
                                <span className={`text-xs px-2 py-0.5 rounded-full ${config.fcLastSyncStatus === 'success' || config.fcLastSyncStatus === 'updated' ? 'bg-green-500/15 text-green-500' : config.fcLastSyncStatus === 'error' ? 'bg-red-500/15 text-red-500' : 'bg-gray-500/15 text-gray-500'}`}>
                                    {config.fcLastSyncStatus === 'success' ? 'Sucesso' : config.fcLastSyncStatus === 'updated' ? 'Atualizado' : config.fcLastSyncStatus === 'error' ? 'Erro' : config.fcLastSyncStatus === 'no_changes' ? 'Sem alterações' : config.fcLastSyncStatus || '-'}
                                </span>
                            </div>
                            {config.fcLastSyncError && (
                                <p className="text-xs text-red-400 mt-1">{config.fcLastSyncError}</p>
                            )}
                        </div>
                    )}

                    <div className="flex gap-3">
                        <button
                            onClick={handleRetryFailed}
                            disabled={syncing}
                            className="flex items-center gap-2 px-4 py-2 rounded-xl bg-foreground/5 border border-foreground/10 text-foreground/70 hover:bg-foreground/10 text-sm font-medium transition-all disabled:opacity-50"
                        >
                            {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                            {syncing ? 'Reenviando...' : 'Reenviar Pedidos com Falha'}
                        </button>
                    </div>

                    {syncResult && (
                        <div className="p-3 rounded-xl bg-foreground/5 border border-foreground/10 text-sm">
                            <p className="text-foreground">{syncResult.retried} pedido(s) tentado(s), {syncResult.succeeded} enviado(s) com sucesso</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function CollapsibleSection({ title, icon: Icon, expanded, onToggle, children }: {
    title: string;
    icon: React.ElementType;
    expanded: boolean;
    onToggle: () => void;
    children: React.ReactNode;
}) {
    return (
        <div className="rounded-xl border border-foreground/10 overflow-hidden">
            <button
                onClick={onToggle}
                className="w-full flex items-center justify-between p-4 hover:bg-foreground/[0.02] transition-colors"
            >
                <div className="flex items-center gap-3">
                    <div className="p-2 rounded-lg bg-brand-gold/10">
                        <Icon className="w-4 h-4 text-brand-gold" />
                    </div>
                    <span className="font-medium text-foreground">{title}</span>
                </div>
                {expanded ? <ChevronUp className="w-4 h-4 text-foreground/40" /> : <ChevronDown className="w-4 h-4 text-foreground/40" />}
            </button>
            {expanded && <div className="px-4 pb-4">{children}</div>}
        </div>
    );
}
