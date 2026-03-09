"use client"

import { useState, useEffect, useCallback } from 'react';
import {
    X,
    HeadphonesIcon,
    Bot,
    AlertCircle,
    Loader2,
    RefreshCw,
    MessageSquare,
    Send,
} from 'lucide-react';
import { getAuthHeaders } from '@/lib/auth';
import { cn } from '@/lib/utils';

interface ChatContextPanelProps {
    contactId: string;
    onClose: () => void;
    onReturnToBot: (contactId: string, closingMessage?: string) => void;
}

interface ContextData {
    contact: {
        id: string;
        name: string;
        remoteJid: string;
        isBotActive: boolean;
        conversationState: string;
        detectedIntent: string | null;
        assignedUser: { id: string; name: string } | null;
        department: { id: string; name: string } | null;
    };
    conversationContext: {
        handoffReason: string | null;
        detectedIntent: string | null;
    };
}

const stateLabels: Record<string, string> = {
    IDLE: 'Inativo',
    GREETING: 'Saudação',
    AWAITING_INTENT: 'Aguardando Intenção',
    INTENT_DETECTED: 'Intenção Detectada',
    HUMAN_HANDOFF: 'Suporte Humano',
    QUEUED: 'Na Fila',
    TRANSFERRING: 'Transferindo',
    RESOLVED: 'Resolvido',
    CLOSED: 'Encerrado',
    BOT_ACTIVE: 'Bot Ativo',
    COMMERCIAL_FLOW: 'Fluxo Comercial',
};

const stateColors: Record<string, string> = {
    IDLE: 'bg-foreground/10 text-foreground/50',
    GREETING: 'bg-blue-500/10 text-blue-500',
    AWAITING_INTENT: 'bg-blue-500/10 text-blue-500',
    INTENT_DETECTED: 'bg-emerald-500/10 text-emerald-500',
    HUMAN_HANDOFF: 'bg-red-500/10 text-red-500',
    QUEUED: 'bg-amber-500/10 text-amber-500',
    TRANSFERRING: 'bg-purple-500/10 text-purple-500',
    RESOLVED: 'bg-green-500/10 text-green-500',
    CLOSED: 'bg-foreground/10 text-foreground/40',
    BOT_ACTIVE: 'bg-cyan-500/10 text-cyan-500',
    COMMERCIAL_FLOW: 'bg-orange-500/10 text-orange-500',
};

export function ChatContextPanel({ contactId, onClose, onReturnToBot }: ChatContextPanelProps) {
    const [data, setData] = useState<ContextData | null>(null);
    const [loading, setLoading] = useState(true);
    const [showReturnModal, setShowReturnModal] = useState(false);
    const [closingMessage, setClosingMessage] = useState('');
    const [returning, setReturning] = useState(false);

    const fetchContext = useCallback(async () => {
        try {
            const res = await fetch(`/api/contacts/${contactId}/context`, {
                cache: 'no-store',
                headers: { ...getAuthHeaders() },
            });
            if (res.ok) {
                const json = await res.json();
                setData(json);
            }
        } catch (err: any) {
            console.error('Failed to fetch context:', err);
        } finally {
            setLoading(false);
        }
    }, [contactId]);

    useEffect(() => {
        setLoading(true);
        fetchContext();
    }, [fetchContext]);

    const handleReturnToBot = async () => {
        setReturning(true);
        await onReturnToBot(contactId, closingMessage || undefined);
        setShowReturnModal(false);
        setClosingMessage('');
        setReturning(false);
        fetchContext();
    };

    if (loading) {
        return (
            <div className="w-[320px] border-l border-foreground/10 bg-background flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-foreground/30" />
            </div>
        );
    }

    if (!data) {
        return (
            <div className="w-[320px] border-l border-foreground/10 bg-background flex items-center justify-center p-4">
                <p className="text-sm text-foreground/40 text-center">Não foi possível carregar contexto</p>
            </div>
        );
    }

    const { contact, conversationContext } = data;

    return (
        <div className="w-[320px] border-l border-foreground/10 bg-background flex flex-col h-full">
            <div className="flex items-center justify-between p-4 border-b border-foreground/10">
                <div className="flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-foreground/50" />
                    <h3 className="text-sm font-semibold">Contexto do Atendimento</h3>
                </div>
                <div className="flex items-center gap-1">
                    <button onClick={fetchContext} className="p-1.5 rounded-lg hover:bg-foreground/5 text-foreground/40 hover:text-foreground transition-colors" title="Atualizar">
                        <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-foreground/5 text-foreground/40 hover:text-foreground transition-colors">
                        <X className="w-4 h-4" />
                    </button>
                </div>
            </div>

            <div className="flex-1 overflow-y-auto p-4 space-y-4">
                <div className="space-y-2">
                    <div className="flex items-center justify-between">
                        <span className="text-[10px] font-semibold text-foreground/40 uppercase tracking-wider">Estado da Conversa</span>
                        <span className={cn("inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold", stateColors[contact.conversationState] || 'bg-foreground/10 text-foreground/50')}>
                            {stateLabels[contact.conversationState] || contact.conversationState}
                        </span>
                    </div>

                    <div className="flex items-center gap-2">
                        <Bot className={cn("w-3.5 h-3.5", contact.isBotActive ? "text-emerald-500" : "text-foreground/30")} />
                        <span className="text-xs text-foreground/60">
                            Bot {contact.isBotActive ? 'ativo' : 'inativo'}
                        </span>
                    </div>

                    {contact.assignedUser && (
                        <div className="flex items-center gap-2">
                            <HeadphonesIcon className="w-3.5 h-3.5 text-blue-500" />
                            <span className="text-xs text-foreground/60">
                                Analista: <span className="font-medium text-foreground">{contact.assignedUser.name}</span>
                            </span>
                        </div>
                    )}

                    {contact.department && (
                        <div className="text-xs text-foreground/50">
                            Departamento: {contact.department.name}
                        </div>
                    )}

                    {(contact.detectedIntent || conversationContext?.detectedIntent) && (
                        <div className="rounded-xl bg-emerald-500/5 border border-emerald-500/10 p-3">
                            <span className="text-[10px] font-bold text-emerald-500 uppercase tracking-wider">Intenção Detectada</span>
                            <p className="text-xs text-foreground/70 mt-1">{contact.detectedIntent || conversationContext?.detectedIntent}</p>
                        </div>
                    )}
                </div>

                {conversationContext?.handoffReason && (
                    <div className="rounded-xl bg-red-500/5 border border-red-500/10 p-3">
                        <div className="flex items-center gap-1.5 mb-1">
                            <AlertCircle className="w-3.5 h-3.5 text-red-500" />
                            <span className="text-[10px] font-bold text-red-500 uppercase tracking-wider">Motivo do Suporte</span>
                        </div>
                        <p className="text-xs text-foreground/70">{conversationContext.handoffReason}</p>
                    </div>
                )}

                {!conversationContext?.handoffReason && !contact.detectedIntent && (
                    <div className="text-center py-6 text-foreground/30">
                        <MessageSquare className="w-8 h-8 mx-auto mb-2 opacity-40" />
                        <p className="text-xs">Nenhum histórico de atendimento</p>
                    </div>
                )}
            </div>

            {contact.conversationState === 'HUMAN_HANDOFF' && !contact.isBotActive && (
                <div className="border-t border-foreground/10 p-4">
                    {!showReturnModal ? (
                        <button
                            onClick={() => setShowReturnModal(true)}
                            className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-600 transition-colors"
                        >
                            <Bot className="w-4 h-4" />
                            Encerrar e Retornar ao Bot
                        </button>
                    ) : (
                        <div className="space-y-2">
                            <p className="text-xs text-foreground/60">Mensagem de encerramento (opcional):</p>
                            <textarea
                                value={closingMessage}
                                onChange={(e) => setClosingMessage(e.target.value)}
                                placeholder="Ex: Obrigado pelo contato! O assistente continuará atendendo você."
                                className="w-full px-3 py-2 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 resize-none"
                                rows={2}
                            />
                            <div className="flex gap-2">
                                <button
                                    onClick={handleReturnToBot}
                                    disabled={returning}
                                    className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 text-white text-xs font-medium hover:bg-emerald-600 transition-colors disabled:opacity-50"
                                >
                                    {returning ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                                    Confirmar
                                </button>
                                <button
                                    onClick={() => { setShowReturnModal(false); setClosingMessage(''); }}
                                    className="px-3 py-2 rounded-xl bg-foreground/5 text-foreground/60 text-xs font-medium hover:bg-foreground/10 transition-colors"
                                >
                                    Cancelar
                                </button>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
