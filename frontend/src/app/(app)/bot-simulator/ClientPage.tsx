'use client';
import React, { useState, useRef, useEffect, useCallback } from 'react';
import { getAuthHeaders } from '@/lib/auth';
import {
    Bot, Send, RotateCcw, Play, Loader2, User, ArrowRight,
    Tag, Gauge, Building2, Zap, MessageCircle, Activity,
    ShoppingCart, FileText, Package, CreditCard, Truck, CheckCircle2,
    AlertTriangle, ChevronRight, X
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion, AnimatePresence } from 'framer-motion';

interface ChatMessage {
    id: string;
    role: 'user' | 'bot' | 'system';
    text: string;
    timestamp: Date;
    meta?: {
        intent?: string | null;
        confidence?: number;
        departmentName?: string | null;
        shouldTransfer?: boolean;
        newState?: string;
        quoteId?: string;
    };
}

const STATE_LABELS: Record<string, { label: string; icon: any; color: string }> = {
    'IDLE': { label: 'Início', icon: MessageCircle, color: 'text-gray-400' },
    'GREETING': { label: 'Saudação', icon: MessageCircle, color: 'text-blue-400' },
    'AWAITING_INTENT': { label: 'Aguardando Intenção', icon: Zap, color: 'text-blue-500' },
    'ROUTED': { label: 'Encaminhado', icon: Building2, color: 'text-violet-500' },
    'HUMAN_HANDOFF': { label: 'Atendimento Humano', icon: User, color: 'text-orange-500' },
    'COMMERCIAL_START': { label: 'Início Comercial', icon: ShoppingCart, color: 'text-emerald-500' },
    'ASKING_FORMULA': { label: 'Perguntando Fórmula', icon: FileText, color: 'text-emerald-500' },
    'AWAITING_RECIPE': { label: 'Aguardando Receita', icon: FileText, color: 'text-cyan-500' },
    'VALIDATING_RECIPE': { label: 'Validando Receita', icon: Activity, color: 'text-cyan-500' },
    'EXTRACTING_COMPOUNDS': { label: 'Extraindo Compostos', icon: Activity, color: 'text-cyan-500' },
    'FETCHING_PRICES': { label: 'Buscando Preços', icon: Activity, color: 'text-cyan-500' },
    'PRESENTING_QUOTE': { label: 'Apresentando Orçamento', icon: CreditCard, color: 'text-amber-500' },
    'QUOTE_FOLLOWUP': { label: 'Acompanhamento Orçamento', icon: CreditCard, color: 'text-amber-500' },
    'QUOTE_REVIEW': { label: 'Revisão Orçamento', icon: CreditCard, color: 'text-amber-400' },
    'DISCOUNT_OFFERED': { label: 'Desconto Oferecido', icon: Tag, color: 'text-green-500' },
    'UPSELL_OFFERED': { label: 'Upsell Oferecido', icon: Package, color: 'text-purple-500' },
    'DELIVERY_METHOD': { label: 'Método de Entrega', icon: Truck, color: 'text-blue-500' },
    'DELIVERY_ADDRESS': { label: 'Endereço de Entrega', icon: Truck, color: 'text-blue-500' },
    'DELIVERY_FEE_CONFIRM': { label: 'Confirmação Taxa', icon: Truck, color: 'text-blue-500' },
    'PAYMENT_OPTIONS': { label: 'Opções de Pagamento', icon: CreditCard, color: 'text-indigo-500' },
    'PAYMENT_PENDING': { label: 'Pagamento Pendente', icon: CreditCard, color: 'text-yellow-500' },
    'PAYMENT_LINK_SENT': { label: 'Link de Pagamento Enviado', icon: CreditCard, color: 'text-yellow-400' },
    'PAYMENT_FOLLOWUP': { label: 'Follow-up Pagamento', icon: CreditCard, color: 'text-yellow-400' },
    'ORDER_CONFIRMED': { label: 'Pedido Confirmado', icon: CheckCircle2, color: 'text-green-500' },
    'POST_SALE': { label: 'Pós-Venda', icon: CheckCircle2, color: 'text-green-400' },
    'COMMERCIAL_HANDOFF': { label: 'Transferência Comercial', icon: AlertTriangle, color: 'text-orange-500' },
    'COMPETITOR_HANDOFF': { label: 'Handoff Concorrência', icon: AlertTriangle, color: 'text-red-500' },
};

const PRESET_SCENARIOS = [
    { label: 'Saudação', msg: 'Olá, boa tarde!', icon: MessageCircle },
    { label: 'Quero comprar', msg: 'Quero fazer um orçamento de fórmula', icon: ShoppingCart },
    { label: 'Fórmula texto', msg: 'Preciso de Minoxidil 5% - 100ml e Finasterida 1mg - 60 cápsulas', icon: FileText },
    { label: 'Aceitar orçamento', msg: 'Sim, quero prosseguir com o pedido', icon: CheckCircle2 },
    { label: 'Pedir desconto', msg: 'Achei um pouco caro, tem desconto?', icon: Tag },
    { label: 'Envio', msg: 'Quero receber em casa', icon: Truck },
    { label: 'Endereço', msg: 'Rua das Flores, 123, Centro, Curitiba, PR - 80020-000', icon: Truck },
    { label: 'Confirmar entrega', msg: 'Sim, pode confirmar', icon: CheckCircle2 },
    { label: 'PIX', msg: 'Quero pagar com PIX', icon: CreditCard },
    { label: 'Comprovante', msg: 'Já paguei, envio o comprovante', icon: CreditCard },
    { label: 'Suporte', msg: 'Preciso de ajuda com um problema', icon: AlertTriangle },
    { label: 'FAQ', msg: 'Qual o horário de funcionamento?', icon: MessageCircle },
];

export default function BotSimulatorPage() {
    const [contactId, setContactId] = useState<string | null>(null);
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [starting, setStarting] = useState(false);
    const [started, setStarted] = useState(false);
    const [currentState, setCurrentState] = useState('IDLE');
    const [stateHistory, setStateHistory] = useState<string[]>([]);
    const [showStatePanel, setShowStatePanel] = useState(true);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const inputRef = useRef<HTMLInputElement>(null);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages]);

    const startSimulation = async () => {
        setStarting(true);
        try {
            const res = await fetch('/api/bot-simulator/start', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({}),
            });
            const data = await res.json();
            if (res.ok) {
                setContactId(data.contactId);
                setStarted(true);
                setCurrentState('IDLE');
                setStateHistory(['IDLE']);
                setMessages([{
                    id: 'system-start',
                    role: 'system',
                    text: 'Simulação iniciada. Envie uma mensagem como se fosse um cliente pelo WhatsApp. Use os botões de cenário abaixo para testar rapidamente.',
                    timestamp: new Date(),
                }]);
                setTimeout(() => inputRef.current?.focus(), 100);
            } else {
                setMessages([{
                    id: 'system-error',
                    role: 'system',
                    text: `Erro ao iniciar: ${data.error || 'Erro desconhecido'}`,
                    timestamp: new Date(),
                }]);
            }
        } catch {
            setMessages([{
                id: 'system-error',
                role: 'system',
                text: 'Erro de conexão com o servidor',
                timestamp: new Date(),
            }]);
        } finally {
            setStarting(false);
        }
    };

    const sendMessage = useCallback(async (overrideMessage?: string) => {
        const msgText = (overrideMessage || input).trim();
        if (!msgText || !contactId || sending) return;

        const userMsg: ChatMessage = {
            id: `user-${Date.now()}`,
            role: 'user',
            text: msgText,
            timestamp: new Date(),
        };

        setMessages(prev => [...prev, userMsg]);
        if (!overrideMessage) setInput('');
        setSending(true);

        try {
            const res = await fetch('/api/bot-simulator/message', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ contactId, message: msgText }),
            });
            const data = await res.json();

            if (res.ok) {
                const parts: string[] = data.botMessages || [data.botResponse || 'Sem resposta'];
                const meta = {
                    intent: data.detectedIntent,
                    confidence: data.confidence,
                    departmentName: data.departmentName,
                    shouldTransfer: data.shouldTransfer,
                    newState: data.newState,
                    quoteId: data.quoteId,
                };

                const typingId = 'typing-indicator';

                for (let i = 0; i < parts.length; i++) {
                    if (i === 0) {
                        const readDelay = 1200 + Math.random() * 1000;
                        await new Promise(r => setTimeout(r, readDelay));
                    } else {
                        const thinkPause = 800 + Math.random() * 1500;
                        await new Promise(r => setTimeout(r, thinkPause));
                    }

                    setMessages(prev => {
                        const withoutTyping = prev.filter(m => m.id !== typingId);
                        return [...withoutTyping, {
                            id: typingId,
                            role: 'bot' as const,
                            text: '...',
                            timestamp: new Date(),
                        }];
                    });

                    const charCount = parts[i].length;
                    const typingMs = Math.min(Math.max(charCount * 45, 1500), 5000);
                    const jitter = (Math.random() - 0.5) * 800;
                    await new Promise(r => setTimeout(r, typingMs + jitter));

                    const isLast = i === parts.length - 1;
                    setMessages(prev => {
                        const withoutTyping = prev.filter(m => m.id !== typingId);
                        return [...withoutTyping, {
                            id: `bot-${Date.now()}-${i}`,
                            role: 'bot' as const,
                            text: parts[i],
                            timestamp: new Date(),
                            meta: isLast ? meta : undefined,
                        }];
                    });
                }

                if (data.newState) {
                    setCurrentState(data.newState);
                    setStateHistory(prev => {
                        if (prev[prev.length - 1] !== data.newState) {
                            return [...prev, data.newState];
                        }
                        return prev;
                    });
                }

                if (data.shouldTransfer) {
                    setMessages(prev => [...prev, {
                        id: `system-transfer-${Date.now()}`,
                        role: 'system',
                        text: data.departmentName
                            ? `Transferido para: ${data.departmentName} (intenção: ${data.detectedIntent || 'N/A'})`
                            : `Encaminhado para atendimento humano`,
                        timestamp: new Date(),
                    }]);
                }
            } else {
                setMessages(prev => [...prev, {
                    id: `error-${Date.now()}`,
                    role: 'system',
                    text: `Erro: ${data.error || 'Falha ao processar mensagem'}`,
                    timestamp: new Date(),
                }]);
            }
        } catch {
            setMessages(prev => [...prev.filter(m => m.id !== 'typing-indicator'), {
                id: `error-${Date.now()}`,
                role: 'system',
                text: 'Erro de conexão com o servidor',
                timestamp: new Date(),
            }]);
        } finally {
            setMessages(prev => prev.filter(m => m.id !== 'typing-indicator'));
            setSending(false);
            inputRef.current?.focus();
        }
    }, [input, contactId, sending]);

    const resetSimulation = async () => {
        if (!contactId) return;

        try {
            await fetch('/api/bot-simulator/reset', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ contactId }),
            });
        } catch {}

        setCurrentState('IDLE');
        setStateHistory(['IDLE']);
        setMessages([{
            id: 'system-reset',
            role: 'system',
            text: 'Conversa reiniciada. O bot voltou ao estado inicial.',
            timestamp: new Date(),
        }]);
        inputRef.current?.focus();
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            sendMessage();
        }
    };

    const getStateInfo = (state: string) => {
        return STATE_LABELS[state] || { label: state, icon: Activity, color: 'text-foreground/40' };
    };

    return (
        <div className="flex-1 flex flex-col overflow-hidden bg-background">
            <header className="border-b border-foreground/8 px-4 py-3 flex items-center justify-between shrink-0 bg-background">
                <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-lg bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                        <MessageCircle className="w-4.5 h-4.5" />
                    </div>
                    <div>
                        <h1 className="text-sm font-bold">Simulador do Bot</h1>
                        <p className="text-[11px] text-foreground/40">Teste o fluxo de triagem e venda</p>
                    </div>
                </div>

                <div className="flex items-center gap-2">
                    {started && (
                        <>
                            <button
                                onClick={() => setShowStatePanel(!showStatePanel)}
                                className={cn(
                                    "flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors",
                                    showStatePanel ? "bg-blue-500/10 text-blue-500" : "bg-foreground/5 text-foreground/50 hover:bg-foreground/8"
                                )}
                            >
                                <Activity className="w-3.5 h-3.5" />
                                Estado
                            </button>
                            <button
                                onClick={resetSimulation}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-foreground/5 hover:bg-foreground/8 text-xs font-medium text-foreground/60 transition-colors"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                Reiniciar
                            </button>
                        </>
                    )}
                </div>
            </header>

            <div className="flex-1 overflow-hidden flex">
                {!started ? (
                    <div className="flex-1 flex items-center justify-center p-6">
                        <motion.div
                            initial={{ opacity: 0, y: 20 }}
                            animate={{ opacity: 1, y: 0 }}
                            className="text-center max-w-md"
                        >
                            <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 flex items-center justify-center text-emerald-500 mx-auto mb-5">
                                <Bot className="w-8 h-8" />
                            </div>
                            <h2 className="text-xl font-bold mb-2">Simulador de Conversa</h2>
                            <p className="text-sm text-foreground/50 mb-6 leading-relaxed">
                                Teste o fluxo completo do bot: triagem inteligente, fluxo comercial,
                                orçamento, desconto, entrega e pagamento — tudo como em produção.
                            </p>

                            <div className="grid grid-cols-3 gap-2 mb-6">
                                {[
                                    { icon: Zap, label: 'Triagem IA', desc: 'Classificação de intenção' },
                                    { icon: ShoppingCart, label: 'Fluxo Comercial', desc: 'Orçamento e vendas' },
                                    { icon: CreditCard, label: 'Pagamento', desc: 'PIX, Cartão, Boleto' },
                                ].map((f, i) => (
                                    <div key={i} className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5 text-center">
                                        <f.icon className="w-5 h-5 text-blue-500 mx-auto mb-1.5" />
                                        <p className="text-xs font-medium">{f.label}</p>
                                        <p className="text-[10px] text-foreground/40">{f.desc}</p>
                                    </div>
                                ))}
                            </div>

                            <button
                                onClick={startSimulation}
                                disabled={starting}
                                className={cn(
                                    "px-6 py-3 rounded-xl font-semibold text-white transition-all flex items-center justify-center gap-2 mx-auto text-sm",
                                    starting
                                        ? "bg-emerald-500/60 cursor-not-allowed"
                                        : "bg-emerald-500 hover:bg-emerald-600"
                                )}
                            >
                                {starting ? (
                                    <>
                                        <Loader2 className="w-4 h-4 animate-spin" />
                                        Iniciando...
                                    </>
                                ) : (
                                    <>
                                        <Play className="w-4 h-4" />
                                        Iniciar Simulação
                                    </>
                                )}
                            </button>
                        </motion.div>
                    </div>
                ) : (
                    <>
                        <div className="flex-1 flex flex-col min-w-0">
                            <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                <AnimatePresence initial={false}>
                                    {messages.map((msg) => (
                                        <motion.div
                                            key={msg.id}
                                            initial={{ opacity: 0, y: 8 }}
                                            animate={{ opacity: 1, y: 0 }}
                                            transition={{ duration: 0.15 }}
                                            className={cn(
                                                "flex",
                                                msg.role === 'user' ? 'justify-end' : 'justify-start',
                                                msg.role === 'system' && 'justify-center'
                                            )}
                                        >
                                            {msg.role === 'system' ? (
                                                <div className="px-3 py-1.5 rounded-full bg-foreground/5 text-[11px] text-foreground/40 flex items-center gap-1.5 max-w-lg">
                                                    <ArrowRight className="w-3 h-3 shrink-0" />
                                                    {msg.text}
                                                </div>
                                            ) : (
                                                <div className={cn("max-w-[80%] md:max-w-[65%]")}>
                                                    <div className="flex items-end gap-2">
                                                        {msg.role === 'bot' && (
                                                            <div className="w-7 h-7 rounded-md bg-emerald-500/10 flex items-center justify-center text-emerald-500 shrink-0">
                                                                <Bot className="w-3.5 h-3.5" />
                                                            </div>
                                                        )}
                                                        <div
                                                            className={cn(
                                                                "px-3.5 py-2.5 rounded-2xl text-[13px] leading-relaxed whitespace-pre-wrap",
                                                                msg.role === 'user'
                                                                    ? "bg-blue-600 text-white rounded-br-md"
                                                                    : "bg-foreground/[0.04] border border-foreground/8 rounded-bl-md",
                                                                msg.id === 'typing-indicator' && "animate-pulse"
                                                            )}
                                                        >
                                                            {msg.id === 'typing-indicator' ? (
                                                                <span className="inline-flex gap-1 items-center text-foreground/40">
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: '0ms' }} />
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: '150ms' }} />
                                                                    <span className="w-1.5 h-1.5 rounded-full bg-current animate-bounce" style={{ animationDelay: '300ms' }} />
                                                                </span>
                                                            ) : msg.text}
                                                        </div>
                                                        {msg.role === 'user' && (
                                                            <div className="w-7 h-7 rounded-md bg-blue-500/10 flex items-center justify-center text-blue-500 shrink-0">
                                                                <User className="w-3.5 h-3.5" />
                                                            </div>
                                                        )}
                                                    </div>

                                                    {msg.meta && (msg.meta.intent || msg.meta.newState) && (
                                                        <div className={cn(
                                                            "mt-1 flex flex-wrap gap-1",
                                                            msg.role === 'bot' ? "ml-9" : "mr-9 justify-end"
                                                        )}>
                                                            {msg.meta.newState && (
                                                                <span className={cn(
                                                                    "inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[9px] font-medium",
                                                                    getStateInfo(msg.meta.newState).color,
                                                                    "bg-current/10"
                                                                )}
                                                                style={{ backgroundColor: 'currentColor', opacity: 0.1 }}
                                                                >
                                                                    {(() => {
                                                                        const info = getStateInfo(msg.meta.newState!);
                                                                        const Icon = info.icon;
                                                                        return <Icon className="w-2.5 h-2.5" />;
                                                                    })()}
                                                                    <span style={{ opacity: 1 }}>{getStateInfo(msg.meta.newState).label}</span>
                                                                </span>
                                                            )}
                                                            {msg.meta.intent && msg.meta.intent !== 'COMMERCIAL_FLOW' && (
                                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-500 text-[9px] font-medium">
                                                                    <Tag className="w-2.5 h-2.5" />
                                                                    {msg.meta.intent}
                                                                </span>
                                                            )}
                                                            {msg.meta.confidence !== undefined && msg.meta.confidence > 0 && (
                                                                <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-foreground/5 text-foreground/40 text-[9px] font-medium">
                                                                    <Gauge className="w-2.5 h-2.5" />
                                                                    {Math.round(msg.meta.confidence * 100)}%
                                                                </span>
                                                            )}
                                                        </div>
                                                    )}

                                                    <p className={cn(
                                                        "text-[9px] text-foreground/25 mt-0.5",
                                                        msg.role === 'bot' ? "ml-9" : "mr-9 text-right"
                                                    )}>
                                                        {msg.timestamp.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}
                                                    </p>
                                                </div>
                                            )}
                                        </motion.div>
                                    ))}
                                </AnimatePresence>

                                {sending && (
                                    <motion.div
                                        initial={{ opacity: 0 }}
                                        animate={{ opacity: 1 }}
                                        className="flex justify-start"
                                    >
                                        <div className="flex items-end gap-2">
                                            <div className="w-7 h-7 rounded-md bg-emerald-500/10 flex items-center justify-center text-emerald-500">
                                                <Bot className="w-3.5 h-3.5" />
                                            </div>
                                            <div className="px-3.5 py-2.5 rounded-2xl rounded-bl-md bg-foreground/[0.04] border border-foreground/8">
                                                <div className="flex gap-1">
                                                    <span className="w-1.5 h-1.5 bg-foreground/25 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                                                    <span className="w-1.5 h-1.5 bg-foreground/25 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                                                    <span className="w-1.5 h-1.5 bg-foreground/25 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                                                </div>
                                            </div>
                                        </div>
                                    </motion.div>
                                )}

                                <div ref={messagesEndRef} />
                            </div>

                            <div className="border-t border-foreground/6 px-3 py-2 shrink-0 space-y-2">
                                <div className="flex flex-wrap gap-1">
                                    {PRESET_SCENARIOS.map((scenario, i) => (
                                        <button
                                            key={i}
                                            onClick={() => sendMessage(scenario.msg)}
                                            disabled={sending}
                                            className="flex items-center gap-1 px-2 py-1 rounded-md bg-foreground/[0.03] hover:bg-foreground/[0.06] border border-foreground/6 text-[10px] text-foreground/50 hover:text-foreground/70 transition-colors disabled:opacity-30"
                                        >
                                            <scenario.icon className="w-2.5 h-2.5" />
                                            {scenario.label}
                                        </button>
                                    ))}
                                </div>

                                <div className="flex gap-2">
                                    <input
                                        ref={inputRef}
                                        type="text"
                                        value={input}
                                        onChange={(e) => setInput(e.target.value)}
                                        onKeyDown={handleKeyDown}
                                        placeholder="Digite uma mensagem como cliente..."
                                        disabled={sending}
                                        className="flex-1 px-3 py-2.5 rounded-lg bg-foreground/[0.03] border border-foreground/8 focus:border-emerald-500/40 focus:outline-none text-sm placeholder:text-foreground/25 transition-colors disabled:opacity-50"
                                    />
                                    <button
                                        onClick={() => sendMessage()}
                                        disabled={!input.trim() || sending}
                                        className={cn(
                                            "px-3 py-2.5 rounded-lg transition-all flex items-center gap-2",
                                            input.trim() && !sending
                                                ? "bg-emerald-500 text-white hover:bg-emerald-600"
                                                : "bg-foreground/5 text-foreground/20 cursor-not-allowed"
                                        )}
                                    >
                                        {sending ? (
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                        ) : (
                                            <Send className="w-4 h-4" />
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>

                        {showStatePanel && (
                            <div className="w-64 border-l border-foreground/6 bg-background flex flex-col shrink-0">
                                <div className="flex items-center justify-between px-3 py-2.5 border-b border-foreground/6">
                                    <span className="text-[11px] font-semibold text-foreground/60">Estado do Fluxo</span>
                                    <button
                                        onClick={() => setShowStatePanel(false)}
                                        className="p-1 rounded hover:bg-foreground/5 text-foreground/30"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </div>

                                <div className="p-3 border-b border-foreground/6">
                                    <div className="text-[10px] text-foreground/35 mb-1">Estado Atual</div>
                                    <div className={cn(
                                        "flex items-center gap-2 p-2.5 rounded-lg border",
                                        currentState === 'IDLE' ? "bg-foreground/[0.02] border-foreground/6" : "bg-emerald-500/5 border-emerald-500/15"
                                    )}>
                                        {(() => {
                                            const info = getStateInfo(currentState);
                                            const Icon = info.icon;
                                            return (
                                                <>
                                                    <Icon className={cn("w-4 h-4", info.color)} />
                                                    <div>
                                                        <div className={cn("text-xs font-semibold", info.color)}>{info.label}</div>
                                                        <div className="text-[9px] text-foreground/30 font-mono">{currentState}</div>
                                                    </div>
                                                </>
                                            );
                                        })()}
                                    </div>
                                </div>

                                <div className="flex-1 overflow-y-auto p-3">
                                    <div className="text-[10px] text-foreground/35 mb-2">Histórico de Estados</div>
                                    <div className="space-y-0.5">
                                        {stateHistory.map((state, i) => {
                                            const info = getStateInfo(state);
                                            const Icon = info.icon;
                                            const isLast = i === stateHistory.length - 1;
                                            return (
                                                <div key={i} className="flex items-center gap-2">
                                                    <div className={cn(
                                                        "w-5 h-5 rounded flex items-center justify-center shrink-0",
                                                        isLast ? "bg-emerald-500/10" : "bg-foreground/[0.03]"
                                                    )}>
                                                        <Icon className={cn("w-3 h-3", isLast ? info.color : "text-foreground/25")} />
                                                    </div>
                                                    <span className={cn(
                                                        "text-[10px] truncate",
                                                        isLast ? "font-medium text-foreground/70" : "text-foreground/35"
                                                    )}>
                                                        {info.label}
                                                    </span>
                                                    {i < stateHistory.length - 1 && (
                                                        <ChevronRight className="w-2.5 h-2.5 text-foreground/15 shrink-0 ml-auto" />
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="p-3 border-t border-foreground/6">
                                    <div className="text-[10px] text-foreground/35 mb-1.5">Fluxo do Diagrama</div>
                                    <div className="space-y-1 text-[9px] text-foreground/30">
                                        <div>Mensagem → Classificação</div>
                                        <div>↳ FAQ / Suporte → Humano</div>
                                        <div>↳ Compra → Fórmula → Receita</div>
                                        <div>↳ Orçamento → Desconto → Upsell</div>
                                        <div>↳ Entrega → Pagamento → Confirmação</div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>
        </div>
    );
}
