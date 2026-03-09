'use client';

import React, { useState, useRef, useEffect } from 'react';
import type { Node, Edge } from '@xyflow/react';
import { Sparkles, X, Send, Loader2, Check, Layers, GitMerge, Bot, ChevronRight } from 'lucide-react';
import { authFetch } from '@/lib/auth';

interface ChatMessage {
    role: 'user' | 'assistant';
    content: string;
    result?: GeneratedFlow;
}

interface GeneratedFlow {
    nodes: Node[];
    edges: Edge[];
    botConfigs: Record<string, unknown>;
    triageConfigs: Record<string, unknown>;
    summary: string;
}

export interface FlowAIChatProps {
    open: boolean;
    onClose: () => void;
    currentNodes: Node[];
    currentEdges: Edge[];
    onApply: (
        nodes: Node[],
        edges: Edge[],
        botConfigs: Record<string, unknown>,
        triageConfigs: Record<string, unknown>,
        merge: boolean
    ) => void;
}

const EXAMPLE_PROMPTS = [
    'Crie um fluxo de farmácia com triagem por IA, setor de formulação e pagamento',
    'Fluxo de RH com boas-vindas, coleta de currículo e encaminhamento ao recrutador',
    'Atendimento geral com menu de opções: suporte, vendas e informações',
    'Fluxo de farmácia com detecção de receita médica e orçamento automático',
];

function countNodeTypes(nodes: Node[]): string {
    const counts: Record<string, number> = {};
    for (const n of nodes) {
        const type = (n.data as any)?.nodeType || 'unknown';
        counts[type] = (counts[type] || 0) + 1;
    }
    return Object.entries(counts)
        .map(([t, c]) => `${c}× ${t}`)
        .join(', ');
}

export default function FlowAIChat({ open, onClose, currentNodes, currentEdges, onApply }: FlowAIChatProps) {
    const [messages, setMessages] = useState<ChatMessage[]>([]);
    const [input, setInput] = useState('');
    const [loading, setLoading] = useState(false);
    const [history, setHistory] = useState<{ role: 'user' | 'assistant'; content: string }[]>([]);
    const messagesEndRef = useRef<HTMLDivElement>(null);
    const textareaRef = useRef<HTMLTextAreaElement>(null);

    useEffect(() => {
        if (open) {
            setTimeout(() => textareaRef.current?.focus(), 300);
        }
    }, [open]);

    useEffect(() => {
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, [messages, loading]);

    const handleSend = async () => {
        const prompt = input.trim();
        if (!prompt || loading) return;

        setInput('');
        const userMsg: ChatMessage = { role: 'user', content: prompt };
        setMessages(prev => [...prev, userMsg]);
        setLoading(true);

        try {
            const res = await authFetch('/api/flow/ai-generate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    prompt,
                    history,
                    currentGraph: currentNodes.length > 0 || currentEdges.length > 0
                        ? { nodes: currentNodes, edges: currentEdges }
                        : undefined,
                }),
            });

            const data = await res.json();

            if (!res.ok) {
                setMessages(prev => [...prev, {
                    role: 'assistant',
                    content: data.error || 'Erro ao gerar o fluxo. Tente novamente.',
                }]);
                return;
            }

            const result: GeneratedFlow = {
                nodes: data.nodes || [],
                edges: data.edges || [],
                botConfigs: data.botConfigs || {},
                triageConfigs: data.triageConfigs || {},
                summary: data.summary || '',
            };

            setHistory(data.history || [
                ...history,
                { role: 'user', content: prompt },
                { role: 'assistant', content: result.summary },
            ]);

            setMessages(prev => [...prev, {
                role: 'assistant',
                content: result.summary,
                result,
            }]);
        } catch {
            setMessages(prev => [...prev, {
                role: 'assistant',
                content: 'Erro de conexão. Verifique se o backend está rodando.',
            }]);
        } finally {
            setLoading(false);
        }
    };

    const handleKeyDown = (e: React.KeyboardEvent) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    const handleApplyPrompt = (prompt: string) => {
        setInput(prompt);
        textareaRef.current?.focus();
    };

    return (
        <>
            <div
                className={`fixed inset-0 bg-black/20 z-40 transition-opacity duration-300 ${open ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'}`}
                onClick={onClose}
            />

            <div
                className={`fixed right-0 top-0 h-full w-[420px] bg-white dark:bg-gray-900 border-l border-gray-200 dark:border-gray-800 shadow-2xl z-50 flex flex-col transition-transform duration-300 ease-in-out ${open ? 'translate-x-0' : 'translate-x-full'}`}
            >
                <div className="flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-800 bg-gradient-to-r from-violet-600 to-purple-600">
                    <div className="w-8 h-8 rounded-lg bg-white/20 flex items-center justify-center">
                        <Sparkles className="w-4 h-4 text-white" />
                    </div>
                    <div>
                        <p className="text-white font-semibold text-sm">Assistente de Fluxo</p>
                        <p className="text-violet-200 text-[11px]">Descreva e gero fluxos automaticamente</p>
                    </div>
                    <button
                        onClick={onClose}
                        className="ml-auto p-1.5 rounded-lg text-white/70 hover:text-white hover:bg-white/10 transition-colors"
                    >
                        <X className="w-4 h-4" />
                    </button>
                </div>

                <div className="flex-1 overflow-y-auto p-4 space-y-4">
                    {messages.length === 0 && (
                        <div className="space-y-4">
                            <div className="flex gap-3">
                                <div className="w-8 h-8 rounded-full bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center flex-shrink-0">
                                    <Bot className="w-4 h-4 text-violet-600 dark:text-violet-400" />
                                </div>
                                <div className="bg-gray-100 dark:bg-gray-800 rounded-2xl rounded-tl-sm px-4 py-3 text-sm text-gray-700 dark:text-gray-300 max-w-[300px]">
                                    Olá! Descreva o fluxo de atendimento que você quer criar e eu gero tudo automaticamente — nós, conexões e configurações.
                                </div>
                            </div>

                            <div className="ml-11 space-y-2">
                                <p className="text-[11px] text-gray-400 font-medium uppercase tracking-wider">Exemplos</p>
                                {EXAMPLE_PROMPTS.map((p, i) => (
                                    <button
                                        key={i}
                                        onClick={() => handleApplyPrompt(p)}
                                        className="w-full text-left text-xs text-gray-600 dark:text-gray-400 bg-gray-50 dark:bg-gray-800/50 hover:bg-violet-50 dark:hover:bg-violet-900/20 hover:text-violet-700 dark:hover:text-violet-400 border border-gray-200 dark:border-gray-700 hover:border-violet-200 dark:hover:border-violet-700 rounded-lg px-3 py-2 transition-all flex items-center gap-2"
                                    >
                                        <ChevronRight className="w-3 h-3 flex-shrink-0 text-violet-400" />
                                        {p}
                                    </button>
                                ))}
                            </div>
                        </div>
                    )}

                    {messages.map((msg, i) => (
                        <div key={i} className={`flex gap-3 ${msg.role === 'user' ? 'flex-row-reverse' : ''}`}>
                            <div className={`w-7 h-7 rounded-full flex items-center justify-center flex-shrink-0 text-[10px] font-bold ${msg.role === 'user' ? 'bg-blue-500 text-white' : 'bg-violet-100 dark:bg-violet-900/30'}`}>
                                {msg.role === 'user' ? 'EU' : <Bot className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />}
                            </div>

                            <div className={`max-w-[300px] space-y-2 ${msg.role === 'user' ? 'items-end flex flex-col' : ''}`}>
                                <div className={`rounded-2xl px-4 py-3 text-sm ${msg.role === 'user' ? 'bg-blue-500 text-white rounded-tr-sm' : 'bg-gray-100 dark:bg-gray-800 text-gray-700 dark:text-gray-300 rounded-tl-sm'}`}>
                                    {msg.content}
                                </div>

                                {msg.result && (
                                    <div className="bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl p-3 space-y-3 w-full">
                                        <div className="flex items-center gap-2">
                                            <div className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-900/30 flex items-center justify-center">
                                                <Check className="w-3 h-3 text-emerald-600" />
                                            </div>
                                            <span className="text-xs font-semibold text-gray-700 dark:text-gray-300">
                                                {msg.result.nodes.length} nós · {msg.result.edges.length} conexões
                                            </span>
                                        </div>

                                        {msg.result.nodes.length > 0 && (
                                            <p className="text-[11px] text-gray-500 dark:text-gray-400 leading-relaxed">
                                                {countNodeTypes(msg.result.nodes)}
                                            </p>
                                        )}

                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => onApply(msg.result!.nodes, msg.result!.edges, msg.result!.botConfigs, msg.result!.triageConfigs, false)}
                                                className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-xs font-semibold transition-colors"
                                            >
                                                <Layers className="w-3.5 h-3.5" />
                                                Aplicar ao Canvas
                                            </button>
                                            <button
                                                onClick={() => onApply(msg.result!.nodes, msg.result!.edges, msg.result!.botConfigs, msg.result!.triageConfigs, true)}
                                                className="flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-gray-300 dark:border-gray-600 text-gray-600 dark:text-gray-400 hover:bg-gray-50 dark:hover:bg-gray-700 text-xs font-medium transition-colors"
                                                title="Adicionar ao fluxo existente"
                                            >
                                                <GitMerge className="w-3.5 h-3.5" />
                                                Mesclar
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ))}

                    {loading && (
                        <div className="flex gap-3">
                            <div className="w-7 h-7 rounded-full bg-violet-100 dark:bg-violet-900/30 flex items-center justify-center flex-shrink-0">
                                <Bot className="w-3.5 h-3.5 text-violet-600 dark:text-violet-400" />
                            </div>
                            <div className="bg-gray-100 dark:bg-gray-800 rounded-2xl rounded-tl-sm px-4 py-3 flex items-center gap-2">
                                <Loader2 className="w-4 h-4 animate-spin text-violet-500" />
                                <span className="text-sm text-gray-500 dark:text-gray-400">Gerando fluxo...</span>
                            </div>
                        </div>
                    )}

                    <div ref={messagesEndRef} />
                </div>

                <div className="border-t border-gray-200 dark:border-gray-800 p-3">
                    <div className="flex gap-2 items-end">
                        <textarea
                            ref={textareaRef}
                            value={input}
                            onChange={e => setInput(e.target.value)}
                            onKeyDown={handleKeyDown}
                            placeholder="Descreva o fluxo que você quer criar..."
                            rows={2}
                            disabled={loading}
                            className="flex-1 resize-none rounded-xl border border-gray-200 dark:border-gray-700 bg-gray-50 dark:bg-gray-800 px-3 py-2.5 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-500 transition-all disabled:opacity-50"
                        />
                        <button
                            onClick={handleSend}
                            disabled={loading || !input.trim()}
                            className="p-2.5 rounded-xl bg-violet-600 hover:bg-violet-700 text-white transition-colors disabled:opacity-40 disabled:cursor-not-allowed flex-shrink-0"
                        >
                            <Send className="w-4 h-4" />
                        </button>
                    </div>
                    <p className="text-[10px] text-gray-400 mt-2 text-center">Enter para enviar · Shift+Enter para nova linha</p>
                </div>
            </div>
        </>
    );
}
