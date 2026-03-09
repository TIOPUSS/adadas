'use client';
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthHeaders, getUserRole } from '@/lib/auth';
import {
    Bot, Save, RotateCcw, MessageSquare, AlertTriangle, UserX, ArrowRightLeft,
    Brain, Sliders, BookOpen, ShieldCheck, Smile, Building2, Code2, Sparkles,
    Send, Clock, User, Info, Check, Loader2, Eye, X, ChevronDown, ChevronUp,
    Smartphone, Wifi
} from 'lucide-react';
import { cn } from '@/lib/utils';

const PERSONALITIES = [
    { id: 'formal', label: 'Formal', icon: ShieldCheck, desc: 'Profissional e corporativo', color: 'blue' },
    { id: 'empathetic', label: 'Empático', icon: Smile, desc: 'Acolhedor e compreensivo', color: 'pink' },
    { id: 'sales', label: 'Vendedor', icon: Building2, desc: 'Focado em conversão', color: 'green' },
    { id: 'technical', label: 'Técnico', icon: Code2, desc: 'Detalhado e preciso', color: 'purple' },
];

const PERSONA_TEMPLATES: Record<string, string> = {
    formal: 'Você é um assistente virtual profissional e corporativo. Mantenha um tom formal, educado e objetivo. Use linguagem clara e evite gírias. Responda sempre em português brasileiro.',
    empathetic: 'Você é um assistente virtual acolhedor e empático. Demonstre compreensão, use um tom caloroso e mostre interesse genuíno pelo cliente. Pode usar emojis moderadamente. Responda sempre em português brasileiro.',
    sales: 'Você é um consultor virtual focado em resultados. Destaque benefícios, seja proativo em apresentar soluções e mantenha o engajamento do cliente. Use um tom entusiasta e persuasivo. Responda sempre em português brasileiro.',
    technical: 'Você é um assistente técnico especializado. Forneça informações detalhadas, precisas e bem estruturadas. Use termos técnicos quando necessário, mas explique-os de forma acessível. Responda sempre em português brasileiro.',
};

const GREETING_TEMPLATES: Record<string, string> = {
    formal: 'Olá {nome}! Sou o assistente virtual da {empresa}. Em que posso ser útil hoje?',
    empathetic: 'Oi {nome}! 😊 Que bom ter você aqui! Sou o assistente da {empresa}. Como posso te ajudar?',
    sales: 'Olá {nome}! Bem-vindo à {empresa}! 🚀 Sou seu consultor virtual. Vamos encontrar a melhor solução para você?',
    technical: 'Olá {nome}. Sou o assistente técnico da {empresa}. Posso fornecer informações detalhadas sobre nossos serviços. Como posso ajudá-lo?',
};

const TRANSFER_TEMPLATES: Record<string, string> = {
    formal: 'Vou transferir você para o setor de {departamento}. Aguarde um momento, por favor.',
    empathetic: 'Entendo! 😊 Vou te conectar com o time de {departamento} que vai poder te ajudar melhor!',
    sales: 'Excelente! Para garantir o melhor atendimento, vou conectá-lo com nosso especialista em {departamento}!',
    technical: 'Encaminhando para o setor de {departamento} para análise especializada. Aguarde a transferência.',
};

interface BotConfigData {
    id: string;
    enabled: boolean;
    botName: string;
    companyName: string;
    avatarUrl: string;
    personality: string;
    temperature: number;
    greetingMessage: string;
    fallbackMessage: string;
    transferMessage: string;
    offlineMessage: string;
    persona: string;
    businessHoursStart: string;
    businessHoursEnd: string;
    priceHandling: string;
    transferOnDiscount: boolean;
    maxRetries: number;
    confidenceThreshold: number;
    ragEnabled: boolean;
    ragTopK: number;
    ragMinScore: number;
    ragPromptTemplate: string;
}

interface ChatMessage {
    role: 'user' | 'bot';
    text: string;
    intent?: string | null;
    confidence?: number;
}

export default function BotConfigPage() {
    const router = useRouter();
    const [config, setConfig] = useState<BotConfigData | null>(null);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saved, setSaved] = useState(false);
    const [error, setError] = useState('');

    const [activeSection, setActiveSection] = useState<string>('identity');
    const [showPromptPreview, setShowPromptPreview] = useState(false);
    const [promptPreview, setPromptPreview] = useState('');
    const [loadingPrompt, setLoadingPrompt] = useState(false);

    const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
    const [chatInput, setChatInput] = useState('');
    const [chatLoading, setChatLoading] = useState(false);
    const chatEndRef = useRef<HTMLDivElement>(null);

    const [enrichingGreeting, setEnrichingGreeting] = useState(false);
    const [enrichingTransfer, setEnrichingTransfer] = useState(false);

    const [whatsappProvider, setWhatsappProvider] = useState<'meta' | 'baileys'>('baileys');
    const [savingProvider, setSavingProvider] = useState(false);
    const [providerSaved, setProviderSaved] = useState(false);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push('/dashboard');
            return;
        }
        loadConfig();
        loadTenantProvider();
    }, [router]);

    useEffect(() => {
        chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [chatMessages]);

    const loadTenantProvider = async () => {
        try {
            const res = await fetch('/api/tenant', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                if (data.whatsappProvider) {
                    setWhatsappProvider(data.whatsappProvider);
                }
            }
        } catch {}
    };

    const handleProviderChange = async (provider: 'meta' | 'baileys') => {
        if (provider === whatsappProvider) return;
        setSavingProvider(true);
        setProviderSaved(false);
        try {
            const res = await fetch('/api/tenant', {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ whatsappProvider: provider }),
            });
            if (res.ok) {
                setWhatsappProvider(provider);
                setProviderSaved(true);
                setTimeout(() => setProviderSaved(false), 5000);
            } else {
                setError('Erro ao alterar provedor');
            }
        } catch {
            setError('Erro ao alterar provedor');
        }
        setSavingProvider(false);
    };

    const loadConfig = async () => {
        try {
            const res = await fetch('/api/bot-config', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setConfig(data);
            }
        } catch {
            setError('Erro ao carregar configuração');
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        if (!config) return;
        setSaving(true);
        setError('');
        setSaved(false);
        try {
            const res = await fetch('/api/bot-config', {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(config),
            });
            if (res.ok) {
                const data = await res.json();
                setConfig(data);
                setSaved(true);
                setTimeout(() => setSaved(false), 3000);
            } else {
                const err = await res.json();
                setError(err.error || 'Erro ao salvar');
            }
        } catch {
            setError('Erro ao salvar configuração');
        } finally {
            setSaving(false);
        }
    };

    const updateField = (field: keyof BotConfigData, value: any) => {
        if (!config) return;
        setConfig({ ...config, [field]: value });
        setSaved(false);
    };

    const handlePersonalityChange = (personalityId: string) => {
        if (!config) return;
        updateField('personality', personalityId);
        updateField('persona', PERSONA_TEMPLATES[personalityId] || PERSONA_TEMPLATES.formal);
    };

    const handleEnrichGreeting = () => {
        if (!config) return;
        setEnrichingGreeting(true);
        setTimeout(() => {
            const template = GREETING_TEMPLATES[config.personality] || GREETING_TEMPLATES.formal;
            updateField('greetingMessage', template);
            setEnrichingGreeting(false);
        }, 600);
    };

    const handleEnrichTransfer = () => {
        if (!config) return;
        setEnrichingTransfer(true);
        setTimeout(() => {
            const template = TRANSFER_TEMPLATES[config.personality] || TRANSFER_TEMPLATES.formal;
            updateField('transferMessage', template);
            setEnrichingTransfer(false);
        }, 600);
    };

    const loadPromptPreview = async () => {
        setLoadingPrompt(true);
        try {
            const res = await fetch('/api/bot-config/prompt-preview', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setPromptPreview(data.systemPrompt);
            }
        } catch {
            setPromptPreview('Erro ao carregar preview do prompt');
        } finally {
            setLoadingPrompt(false);
        }
        setShowPromptPreview(true);
    };

    const handleChatSend = async () => {
        if (!chatInput.trim() || chatLoading) return;
        const userMsg = chatInput.trim();
        setChatInput('');
        setChatMessages(prev => [...prev, { role: 'user', text: userMsg }]);
        setChatLoading(true);

        try {
            const history = chatMessages.map(m => ({
                role: m.role === 'user' ? 'user' as const : 'assistant' as const,
                content: m.text,
            }));
            const res = await fetch('/api/bot-config/preview', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ message: userMsg, history }),
            });
            if (res.ok) {
                const data = await res.json();
                setChatMessages(prev => [...prev, {
                    role: 'bot',
                    text: data.response,
                    intent: data.intent,
                    confidence: data.confidence,
                }]);
            } else {
                const err = await res.json();
                setChatMessages(prev => [...prev, { role: 'bot', text: `Erro: ${err.error || 'Falha ao processar'}` }]);
            }
        } catch {
            setChatMessages(prev => [...prev, { role: 'bot', text: 'Erro de conexão. Verifique se a API key do LLM está configurada.' }]);
        } finally {
            setChatLoading(false);
        }
    };

    const clearChat = () => {
        setChatMessages([]);
    };

    if (loading) {
        return (
            <div className="flex-1 flex items-center justify-center bg-background">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-brand-gold/30 border-t-brand-gold rounded-full animate-spin" />
                    <p className="text-sm text-foreground/60 font-medium">Carregando configuração...</p>
                </div>
            </div>
        );
    }

    const sections = [
        { id: 'connection', label: 'Conexão', icon: Wifi },
        { id: 'identity', label: 'Identidade', icon: User },
        { id: 'behavior', label: 'Comportamento', icon: Brain },
        { id: 'messages', label: 'Mensagens', icon: MessageSquare },
        { id: 'rules', label: 'Regras', icon: Clock },
        { id: 'ai', label: 'IA & Parâmetros', icon: Sliders },
        { id: 'rag', label: 'Base de Conhecimento', icon: BookOpen },
    ];

    return (
        <div className="flex-1 flex flex-col overflow-hidden pb-16 md:pb-0 bg-background text-foreground">
                <header className="glass-header h-16 flex items-center justify-between px-4 md:px-6 z-40 shrink-0">
                    <div className="flex items-center gap-4">
                        <div className="w-10 h-10 rounded-xl bg-brand-gold/10 flex items-center justify-center">
                            <Bot className="w-5 h-5 text-brand-gold" />
                        </div>
                        <div>
                            <h1 className="font-bold text-lg">Configuração do Agente</h1>
                            <p className="text-xs text-foreground/50">Monte e teste o comportamento do seu assistente virtual</p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        {error && (
                            <span className="px-3 py-1.5 rounded-xl text-xs font-medium bg-red-500/10 text-red-400 border border-red-500/20 hidden md:inline-flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" /> {error}
                            </span>
                        )}
                        <button
                            onClick={loadPromptPreview}
                            className="px-4 py-2 rounded-xl text-sm font-medium bg-foreground/5 hover:bg-foreground/10 transition-all flex items-center gap-2 border border-foreground/10"
                        >
                            <Eye className="w-4 h-4" />
                            <span className="hidden md:inline">Prompt</span>
                        </button>
                        <button
                            onClick={loadConfig}
                            className="px-4 py-2 rounded-xl text-sm font-medium bg-foreground/5 hover:bg-foreground/10 transition-all flex items-center gap-2 border border-foreground/10"
                        >
                            <RotateCcw className="w-4 h-4" />
                        </button>
                        <button
                            onClick={handleSave}
                            disabled={saving}
                            className={cn(
                                "px-5 py-2 rounded-xl text-sm font-bold transition-all duration-200 flex items-center gap-2",
                                !saving
                                    ? "bg-brand-gold text-white hover:bg-brand-gold/90 shadow-lg shadow-brand-gold/20"
                                    : "bg-foreground/10 text-foreground/30 cursor-not-allowed"
                            )}
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : saved ? <Check className="w-4 h-4" /> : <Save className="w-4 h-4" />}
                            {saving ? 'Salvando...' : saved ? 'Salvo!' : 'Salvar'}
                        </button>
                    </div>
                </header>

                <div className="flex-1 flex overflow-hidden">
                    <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-5 custom-scrollbar">
                        <div className="flex gap-2 overflow-x-auto pb-1 md:flex-wrap">
                            {sections.map(s => (
                                <button
                                    key={s.id}
                                    onClick={() => setActiveSection(s.id)}
                                    className={cn(
                                        "flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium whitespace-nowrap transition-all",
                                        activeSection === s.id
                                            ? "bg-brand-gold/15 text-brand-gold border border-brand-gold/30"
                                            : "bg-foreground/5 text-foreground/60 hover:bg-foreground/10 border border-transparent"
                                    )}
                                >
                                    <s.icon className="w-4 h-4" />
                                    {s.label}
                                </button>
                            ))}
                        </div>

                        {activeSection === 'connection' && (
                            <SectionCard title="Conexão WhatsApp" icon={Wifi} subtitle="Escolha como o sistema se conecta ao WhatsApp">
                                <div className="space-y-6">
                                    <div>
                                        <FieldLabel>Provedor de Conexão</FieldLabel>
                                        <p className="text-xs text-foreground/40 mb-4">Selecione o método de conexão com o WhatsApp. A troca requer reconexão na página de chat.</p>
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                            <button
                                                onClick={() => handleProviderChange('baileys')}
                                                disabled={savingProvider}
                                                className={cn(
                                                    "p-5 rounded-xl border transition-all duration-200 text-left",
                                                    whatsappProvider === 'baileys'
                                                        ? "border-brand-gold bg-brand-gold/10 shadow-lg shadow-brand-gold/10"
                                                        : "border-foreground/10 hover:border-foreground/20 hover:bg-foreground/[0.03]"
                                                )}
                                            >
                                                <div className="flex items-center gap-3 mb-2">
                                                    <Smartphone className={cn("w-5 h-5", whatsappProvider === 'baileys' ? "text-brand-gold" : "text-foreground/40")} />
                                                    <span className={cn("text-sm font-semibold", whatsappProvider === 'baileys' ? "text-brand-gold" : "text-foreground/70")}>Baileys (QR Code)</span>
                                                    {whatsappProvider === 'baileys' && <Check className="w-4 h-4 text-brand-gold ml-auto" />}
                                                </div>
                                                <p className="text-xs text-foreground/50">Conecta escaneando QR Code pelo celular. Não precisa de conta Business API. Ideal para a maioria dos casos.</p>
                                            </button>
                                            <button
                                                onClick={() => handleProviderChange('meta')}
                                                disabled={savingProvider}
                                                className={cn(
                                                    "p-5 rounded-xl border transition-all duration-200 text-left",
                                                    whatsappProvider === 'meta'
                                                        ? "border-brand-gold bg-brand-gold/10 shadow-lg shadow-brand-gold/10"
                                                        : "border-foreground/10 hover:border-foreground/20 hover:bg-foreground/[0.03]"
                                                )}
                                            >
                                                <div className="flex items-center gap-3 mb-2">
                                                    <Building2 className={cn("w-5 h-5", whatsappProvider === 'meta' ? "text-brand-gold" : "text-foreground/40")} />
                                                    <span className={cn("text-sm font-semibold", whatsappProvider === 'meta' ? "text-brand-gold" : "text-foreground/70")}>Meta Cloud API</span>
                                                    {whatsappProvider === 'meta' && <Check className="w-4 h-4 text-brand-gold ml-auto" />}
                                                </div>
                                                <p className="text-xs text-foreground/50">Usa a API oficial da Meta. Requer conta WhatsApp Business verificada, Phone Number ID e Access Token.</p>
                                            </button>
                                        </div>
                                    </div>
                                    {savingProvider && (
                                        <div className="flex items-center gap-2 text-sm text-foreground/60">
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            Salvando...
                                        </div>
                                    )}
                                    {providerSaved && (
                                        <div className="flex items-center gap-2 text-sm text-emerald-500">
                                            <Check className="w-4 h-4" />
                                            Provedor alterado! Vá para a página de Chat para reconectar.
                                        </div>
                                    )}
                                    <div className="p-4 rounded-xl bg-foreground/[0.03] border border-foreground/10">
                                        <div className="flex items-start gap-3">
                                            <Info className="w-4 h-4 text-foreground/40 mt-0.5 shrink-0" />
                                            <div className="text-xs text-foreground/50 space-y-1">
                                                <p><strong>Baileys:</strong> Gratuito, conecta via QR Code. Bom para volumes moderados. Suporta mídia e mensagens interativas.</p>
                                                <p><strong>Meta Cloud API:</strong> Oficial, mais estável para alto volume. Suporta templates e janela de 24h. Requer aprovação Meta.</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </SectionCard>
                        )}

                        {activeSection === 'identity' && config && (
                            <SectionCard title="Identidade do Agente" icon={User} subtitle="Defina quem é o seu assistente virtual">
                                <div className="flex items-center justify-between mb-6">
                                    <span className="text-sm font-medium">Bot Ativo</span>
                                    <ToggleSwitch value={config.enabled} onChange={(v) => updateField('enabled', v)} />
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <FieldLabel>Nome do Agente</FieldLabel>
                                        <input
                                            type="text"
                                            value={config.botName}
                                            onChange={e => updateField('botName', e.target.value)}
                                            placeholder="Ex: Assistente Virtual"
                                            className="w-full px-4 py-2.5 rounded-xl glass-input text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/30"
                                        />
                                    </div>
                                    <div>
                                        <FieldLabel>Nome da Empresa</FieldLabel>
                                        <input
                                            type="text"
                                            value={config.companyName}
                                            onChange={e => updateField('companyName', e.target.value)}
                                            placeholder="Ex: Minha Empresa"
                                            className="w-full px-4 py-2.5 rounded-xl glass-input text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/30"
                                        />
                                    </div>
                                </div>
                                <div className="mt-4">
                                    <FieldLabel>Avatar</FieldLabel>
                                    <div className="flex items-center gap-4">
                                        <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-brand-gold/20 to-brand-gold/5 flex items-center justify-center border border-brand-gold/20 overflow-hidden">
                                            {config.avatarUrl ? (
                                                <img src={config.avatarUrl} alt="Avatar" className="w-full h-full rounded-2xl object-cover" />
                                            ) : (
                                                <Bot className="w-8 h-8 text-brand-gold/60" />
                                            )}
                                        </div>
                                        <button
                                            onClick={() => updateField('avatarUrl', `https://ui-avatars.com/api/?name=${encodeURIComponent(config.botName || 'Bot')}&background=E1AB00&color=000&bold=true&size=128`)}
                                            className="px-4 py-2 rounded-xl glass-input text-sm text-foreground/70 hover:text-foreground hover:bg-foreground/5 transition-all flex items-center gap-2"
                                        >
                                            <Sparkles className="w-4 h-4" />
                                            Gerar Avatar
                                        </button>
                                        {config.avatarUrl && (
                                            <button
                                                onClick={() => updateField('avatarUrl', '')}
                                                className="px-3 py-2 rounded-xl text-sm text-foreground/40 hover:text-red-400 transition-all"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </SectionCard>
                        )}

                        {activeSection === 'behavior' && config && (
                            <SectionCard title="Comportamento" icon={Brain} subtitle="Configure a personalidade e tom de resposta">
                                <div>
                                    <FieldLabel>Personalidade</FieldLabel>
                                    <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
                                        {PERSONALITIES.map(p => (
                                            <button
                                                key={p.id}
                                                onClick={() => handlePersonalityChange(p.id)}
                                                className={cn(
                                                    "p-4 rounded-xl border transition-all duration-200 text-left",
                                                    config.personality === p.id
                                                        ? "border-brand-gold bg-brand-gold/10 shadow-lg shadow-brand-gold/10"
                                                        : "border-foreground/10 hover:border-foreground/20 hover:bg-foreground/[0.03]"
                                                )}
                                            >
                                                <p.icon className={cn("w-5 h-5 mb-2", config.personality === p.id ? "text-brand-gold" : "text-foreground/40")} />
                                                <p className={cn("text-sm font-semibold", config.personality === p.id ? "text-brand-gold" : "text-foreground/70")}>{p.label}</p>
                                                <p className="text-[11px] text-foreground/40 mt-1">{p.desc}</p>
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <div className="mt-5">
                                    <FieldLabel>Temperatura</FieldLabel>
                                    <Tooltip text="Controla a criatividade: 0 = conservador, 1 = criativo" />
                                    <div className="flex items-center gap-4 mt-1">
                                        <span className="text-xs text-foreground/40 w-16">Preciso</span>
                                        <input
                                            type="range"
                                            min={0}
                                            max={100}
                                            value={Math.round(config.temperature * 100)}
                                            onChange={e => updateField('temperature', parseInt(e.target.value) / 100)}
                                            className="flex-1 h-2 rounded-full appearance-none bg-foreground/10 accent-brand-gold cursor-pointer"
                                        />
                                        <span className="text-xs text-foreground/40 w-16 text-right">Criativo</span>
                                        <span className="text-sm font-bold text-brand-gold w-12 text-center">{config.temperature.toFixed(2)}</span>
                                    </div>
                                </div>

                                <div className="mt-5">
                                    <FieldLabel>Persona (Prompt do Sistema)</FieldLabel>
                                    <textarea
                                        value={config.persona}
                                        onChange={e => updateField('persona', e.target.value)}
                                        className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm resize-none font-mono"
                                        rows={4}
                                        placeholder="Descreva a personalidade e instruções do bot..."
                                    />
                                    <p className="text-xs text-foreground/40 mt-1">Este texto é enviado como instrução de sistema para a IA a cada interação</p>
                                </div>
                            </SectionCard>
                        )}

                        {activeSection === 'messages' && config && (
                            <SectionCard title="Mensagens Automáticas" icon={MessageSquare} subtitle="Configure as respostas padrão do bot">
                                <div className="space-y-5">
                                    <div>
                                        <div className="flex items-center justify-between">
                                            <FieldLabel icon={<MessageSquare className="w-4 h-4 text-emerald-400" />}>Saudação Inicial</FieldLabel>
                                            <button
                                                onClick={handleEnrichGreeting}
                                                disabled={enrichingGreeting}
                                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-brand-gold/10 text-brand-gold hover:bg-brand-gold/20 transition-all disabled:opacity-50"
                                            >
                                                {enrichingGreeting ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                                                Sugerir
                                            </button>
                                        </div>
                                        <textarea
                                            value={config.greetingMessage}
                                            onChange={e => updateField('greetingMessage', e.target.value)}
                                            className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm resize-none"
                                            rows={3}
                                            placeholder="Olá! Sou o assistente virtual. Como posso ajudar?"
                                        />
                                        <p className="text-xs text-foreground/40 mt-1">Use {'{nome}'} para o nome do contato e {'{empresa}'} para a empresa</p>
                                    </div>

                                    <div>
                                        <FieldLabel icon={<AlertTriangle className="w-4 h-4 text-blue-400" />}>Mensagem de Fallback</FieldLabel>
                                        <textarea
                                            value={config.fallbackMessage}
                                            onChange={e => updateField('fallbackMessage', e.target.value)}
                                            className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm resize-none"
                                            rows={2}
                                            placeholder="Quando o bot não entende a solicitação"
                                        />
                                    </div>

                                    <div>
                                        <div className="flex items-center justify-between">
                                            <FieldLabel icon={<ArrowRightLeft className="w-4 h-4 text-blue-400" />}>Mensagem de Transferência</FieldLabel>
                                            <button
                                                onClick={handleEnrichTransfer}
                                                disabled={enrichingTransfer}
                                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-brand-gold/10 text-brand-gold hover:bg-brand-gold/20 transition-all disabled:opacity-50"
                                            >
                                                {enrichingTransfer ? <Loader2 className="w-3 h-3 animate-spin" /> : <Sparkles className="w-3 h-3" />}
                                                Sugerir
                                            </button>
                                        </div>
                                        <textarea
                                            value={config.transferMessage}
                                            onChange={e => updateField('transferMessage', e.target.value)}
                                            className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm resize-none"
                                            rows={2}
                                            placeholder="Ao transferir para um departamento"
                                        />
                                        <p className="text-xs text-foreground/40 mt-1">Use {'{departamento}'} para o nome do departamento</p>
                                    </div>

                                    <div>
                                        <FieldLabel icon={<UserX className="w-4 h-4 text-red-400" />}>Mensagem Offline</FieldLabel>
                                        <textarea
                                            value={config.offlineMessage}
                                            onChange={e => updateField('offlineMessage', e.target.value)}
                                            className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm resize-none"
                                            rows={2}
                                            placeholder="Quando não há atendentes disponíveis"
                                        />
                                    </div>
                                </div>
                            </SectionCard>
                        )}

                        {activeSection === 'rules' && config && (
                            <SectionCard title="Regras de Atendimento" icon={Clock} subtitle="Horários e regras de negócio">
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <FieldLabel>Horário Início</FieldLabel>
                                        <input
                                            type="time"
                                            value={config.businessHoursStart}
                                            onChange={e => updateField('businessHoursStart', e.target.value)}
                                            className="w-full px-4 py-2.5 rounded-xl glass-input text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/30"
                                        />
                                    </div>
                                    <div>
                                        <FieldLabel>Horário Fim</FieldLabel>
                                        <input
                                            type="time"
                                            value={config.businessHoursEnd}
                                            onChange={e => updateField('businessHoursEnd', e.target.value)}
                                            className="w-full px-4 py-2.5 rounded-xl glass-input text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/30"
                                        />
                                    </div>
                                </div>

                                <div className="mt-5">
                                    <FieldLabel>Tratamento de Valores/Preços</FieldLabel>
                                    <Tooltip text="Instrução de como o bot deve tratar perguntas sobre preço" />
                                    <input
                                        type="text"
                                        value={config.priceHandling}
                                        onChange={e => updateField('priceHandling', e.target.value)}
                                        placeholder="Ex: Nossos planos partem de R$ 500/mês (opcional)"
                                        className="w-full px-4 py-2.5 rounded-xl glass-input text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/30 mt-1"
                                    />
                                </div>

                                {config.priceHandling && (
                                    <div className="mt-4 flex items-center gap-3">
                                        <input
                                            type="checkbox"
                                            checked={config.transferOnDiscount}
                                            onChange={e => updateField('transferOnDiscount', e.target.checked)}
                                            className="w-4 h-4 accent-brand-gold rounded"
                                        />
                                        <span className="text-sm text-foreground/70">Transferir automaticamente quando cliente pedir desconto</span>
                                    </div>
                                )}
                            </SectionCard>
                        )}

                        {activeSection === 'ai' && config && (
                            <SectionCard title="Parâmetros da IA" icon={Sliders} subtitle="Ajuste fino do comportamento inteligente">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                    <div>
                                        <FieldLabel>Tentativas Máximas</FieldLabel>
                                        <input
                                            type="number"
                                            min={1}
                                            max={10}
                                            value={config.maxRetries}
                                            onChange={e => updateField('maxRetries', parseInt(e.target.value) || 2)}
                                            className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm"
                                        />
                                        <p className="text-xs text-foreground/40 mt-1">Quantas vezes o bot tenta entender antes de transferir</p>
                                    </div>

                                    <div>
                                        <FieldLabel>Limiar de Confiança</FieldLabel>
                                        <div className="flex items-center gap-3">
                                            <input
                                                type="range"
                                                min={0}
                                                max={100}
                                                value={Math.round(config.confidenceThreshold * 100)}
                                                onChange={e => updateField('confidenceThreshold', parseInt(e.target.value) / 100)}
                                                className="flex-1 accent-brand-gold"
                                            />
                                            <span className="text-sm font-mono w-12 text-right">{Math.round(config.confidenceThreshold * 100)}%</span>
                                        </div>
                                        <p className="text-xs text-foreground/40 mt-1">Confiança mínima para classificação automática</p>
                                    </div>
                                </div>
                            </SectionCard>
                        )}

                        {activeSection === 'rag' && config && (
                            <SectionCard title="Base de Conhecimento (RAG)" icon={BookOpen} subtitle="O bot responde com base em documentos da empresa">
                                <div className="flex items-center justify-between mb-4">
                                    <span className="text-sm font-medium">RAG Ativo</span>
                                    <ToggleSwitch value={config.ragEnabled} onChange={(v) => updateField('ragEnabled', v)} />
                                </div>

                                {config.ragEnabled && (
                                    <div className="space-y-5">
                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                            <div>
                                                <FieldLabel>Máx. Trechos Retornados</FieldLabel>
                                                <input
                                                    type="number"
                                                    min={1}
                                                    max={20}
                                                    value={config.ragTopK}
                                                    onChange={e => updateField('ragTopK', parseInt(e.target.value) || 5)}
                                                    className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm"
                                                />
                                            </div>
                                            <div>
                                                <FieldLabel>Relevância Mínima</FieldLabel>
                                                <div className="flex items-center gap-3">
                                                    <input
                                                        type="range"
                                                        min={0}
                                                        max={100}
                                                        value={Math.round(config.ragMinScore * 100)}
                                                        onChange={e => updateField('ragMinScore', parseInt(e.target.value) / 100)}
                                                        className="flex-1 accent-brand-gold"
                                                    />
                                                    <span className="text-sm font-mono w-12 text-right">{Math.round(config.ragMinScore * 100)}%</span>
                                                </div>
                                            </div>
                                        </div>

                                        <div>
                                            <FieldLabel>Template do Prompt RAG</FieldLabel>
                                            <textarea
                                                value={config.ragPromptTemplate}
                                                onChange={e => updateField('ragPromptTemplate', e.target.value)}
                                                className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm resize-none font-mono"
                                                rows={4}
                                            />
                                            <p className="text-xs text-foreground/40 mt-1">Use {'{contexto}'} para inserir os trechos encontrados</p>
                                        </div>

                                        <div className="p-3 rounded-xl bg-foreground/3 border border-foreground/5 text-xs text-foreground/50">
                                            <p>Gerencie os documentos na página <a href="/knowledge-base" className="text-brand-gold hover:underline font-medium">Base de Conhecimento</a>.</p>
                                        </div>
                                    </div>
                                )}
                            </SectionCard>
                        )}
                    </div>

                    <div className="w-[380px] border-l border-foreground/10 flex-col hidden lg:flex">
                        <div className="h-14 flex items-center justify-between px-4 border-b border-foreground/10 shrink-0">
                            <div className="flex items-center gap-2">
                                <MessageSquare className="w-4 h-4 text-brand-gold" />
                                <span className="text-sm font-bold">Testar Bot ao Vivo</span>
                            </div>
                            <button onClick={clearChat} className="text-xs text-foreground/40 hover:text-foreground/70 transition-colors flex items-center gap-1">
                                <RotateCcw className="w-3 h-3" />
                                Limpar
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-3 custom-scrollbar">
                            {chatMessages.length === 0 && (
                                <div className="flex flex-col items-center justify-center h-full text-center p-6">
                                    <div className="w-16 h-16 rounded-2xl bg-brand-gold/10 flex items-center justify-center mb-4">
                                        <Bot className="w-8 h-8 text-brand-gold/40" />
                                    </div>
                                    <p className="text-sm text-foreground/40 font-medium">Teste o bot aqui</p>
                                    <p className="text-xs text-foreground/30 mt-1">Envie mensagens e veja como o bot responde com as configurações atuais salvas</p>
                                    <p className="text-[11px] text-blue-400/70 mt-3 bg-blue-500/5 rounded-lg px-3 py-2 border border-blue-500/10">
                                        Salve as configurações antes de testar para usar os valores mais recentes
                                    </p>
                                </div>
                            )}

                            {chatMessages.map((msg, i) => (
                                <div key={i} className={cn("flex", msg.role === 'user' ? 'justify-end' : 'justify-start')}>
                                    <div className={cn(
                                        "max-w-[85%] rounded-2xl px-4 py-2.5 text-sm",
                                        msg.role === 'user'
                                            ? "bg-brand-gold text-white rounded-br-md"
                                            : "bg-foreground/5 border border-foreground/10 rounded-bl-md"
                                    )}>
                                        <p className="whitespace-pre-wrap">{msg.text}</p>
                                        {msg.role === 'bot' && msg.intent && (
                                            <div className="mt-2 pt-2 border-t border-foreground/10 flex items-center gap-2 text-[11px] text-foreground/40">
                                                <span className="px-2 py-0.5 rounded-full bg-brand-gold/10 text-brand-gold font-medium">{msg.intent}</span>
                                                <span>{Math.round((msg.confidence || 0) * 100)}% confiança</span>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}

                            {chatLoading && (
                                <div className="flex justify-start">
                                    <div className="bg-foreground/5 border border-foreground/10 rounded-2xl rounded-bl-md px-4 py-3">
                                        <div className="flex gap-1.5">
                                            <div className="w-2 h-2 rounded-full bg-foreground/30 animate-bounce" style={{ animationDelay: '0ms' }} />
                                            <div className="w-2 h-2 rounded-full bg-foreground/30 animate-bounce" style={{ animationDelay: '150ms' }} />
                                            <div className="w-2 h-2 rounded-full bg-foreground/30 animate-bounce" style={{ animationDelay: '300ms' }} />
                                        </div>
                                    </div>
                                </div>
                            )}
                            <div ref={chatEndRef} />
                        </div>

                        <div className="p-3 border-t border-foreground/10 shrink-0">
                            <div className="flex items-center gap-2">
                                <input
                                    type="text"
                                    value={chatInput}
                                    onChange={e => setChatInput(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && !e.shiftKey && handleChatSend()}
                                    placeholder="Digite uma mensagem de teste..."
                                    className="flex-1 px-4 py-2.5 rounded-xl glass-input text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/30"
                                    disabled={chatLoading}
                                />
                                <button
                                    onClick={handleChatSend}
                                    disabled={chatLoading || !chatInput.trim()}
                                    className="w-10 h-10 rounded-xl bg-brand-gold text-white flex items-center justify-center hover:bg-brand-gold/90 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                                >
                                    <Send className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>
                </div>

            {showPromptPreview && (
                <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4" onClick={() => setShowPromptPreview(false)}>
                    <div className="bg-background rounded-2xl border border-foreground/10 max-w-3xl w-full max-h-[80vh] flex flex-col" onClick={e => e.stopPropagation()}>
                        <div className="flex items-center justify-between p-4 border-b border-foreground/10">
                            <div className="flex items-center gap-2">
                                <Code2 className="w-5 h-5 text-brand-gold" />
                                <span className="font-bold">Prompt do Sistema (Preview)</span>
                            </div>
                            <button onClick={() => setShowPromptPreview(false)} className="p-2 rounded-lg hover:bg-foreground/10 transition-colors">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4">
                            {loadingPrompt ? (
                                <div className="flex items-center justify-center py-10">
                                    <Loader2 className="w-6 h-6 animate-spin text-brand-gold" />
                                </div>
                            ) : (
                                <pre className="text-sm font-mono whitespace-pre-wrap text-foreground/80 leading-relaxed">{promptPreview}</pre>
                            )}
                        </div>
                        <div className="p-3 border-t border-foreground/10 text-xs text-foreground/40 text-center">
                            Este é o prompt completo enviado ao LLM a cada interação com o cliente
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function SectionCard({ title, icon: Icon, subtitle, children }: { title: string; icon: any; subtitle?: string; children: React.ReactNode }) {
    return (
        <div className="glass-card rounded-2xl p-6">
            <div className="flex items-center gap-3 mb-5">
                <div className="w-10 h-10 rounded-xl bg-brand-gold/15 flex items-center justify-center">
                    <Icon className="w-5 h-5 text-brand-gold" />
                </div>
                <div>
                    <h2 className="text-lg font-bold">{title}</h2>
                    {subtitle && <p className="text-sm text-foreground/50">{subtitle}</p>}
                </div>
            </div>
            {children}
        </div>
    );
}

function FieldLabel({ children, icon }: { children: React.ReactNode; icon?: React.ReactNode }) {
    return (
        <label className="block text-sm font-medium mb-2 flex items-center gap-2">
            {icon}
            {children}
        </label>
    );
}

function Tooltip({ text }: { text: string }) {
    return (
        <div className="inline-flex items-center ml-1 group relative">
            <Info className="w-3.5 h-3.5 text-foreground/30 cursor-help" />
            <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 px-3 py-2 rounded-lg bg-foreground text-background text-xs max-w-[220px] opacity-0 invisible group-hover:opacity-100 group-hover:visible transition-all z-50 whitespace-normal">
                {text}
            </div>
        </div>
    );
}

function ToggleSwitch({ value, onChange }: { value: boolean; onChange: (v: boolean) => void }) {
    return (
        <button
            type="button"
            onClick={() => onChange(!value)}
            className={cn(
                "relative inline-flex h-7 w-14 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none",
                value ? 'bg-emerald-500' : 'bg-foreground/20'
            )}
            role="switch"
            aria-checked={value}
        >
            <span className={cn(
                "pointer-events-none inline-block h-6 w-6 rounded-full bg-white shadow-md ring-0 transition-all duration-200 ease-in-out",
                value ? 'ml-7' : 'ml-0'
            )} />
        </button>
    );
}
