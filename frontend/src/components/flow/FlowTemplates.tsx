'use client';

import { memo, useState } from 'react';
import type { Node, Edge } from '@xyflow/react';
import {
    X, MessageSquare, ShoppingCart, HelpCircle, Sparkles,
    ArrowRight, Zap, Bot, MousePointerClick, UserCheck,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface FlowTemplate {
    id: string;
    name: string;
    description: string;
    icon: React.ElementType;
    color: string;
    tags: string[];
    buildFlow: () => { nodes: Node[]; edges: Edge[] };
}

function buildWelcomeFlow(): { nodes: Node[]; edges: Edge[] } {
    const ts = Date.now();
    const btnNodeId = `buttons-${ts}`;
    const respOrc = `response-${ts + 1}`;
    const respDuv = `response-${ts + 2}`;
    const handoffId = `handoff-${ts + 3}`;

    return {
        nodes: [
            {
                id: 'tpl-trigger', type: 'flowNode',
                position: { x: 400, y: 50 },
                data: { nodeType: 'trigger', label: 'Nova Mensagem', subtitle: 'Cliente envia mensagem', icon: 'Zap', color: 'emerald' },
            },
            {
                id: 'tpl-bot', type: 'flowNode',
                position: { x: 370, y: 200 },
                data: { nodeType: 'ai-bot', label: 'Assistente Virtual', subtitle: 'Atendimento inteligente', icon: 'Bot', color: 'violet', config: { personality: 'friendly', language: 'pt-BR', confidence: 0.7, ragEnabled: false, greeting: 'Olá! Bem-vindo! Como posso ajudar?' } },
            },
            {
                id: btnNodeId, type: 'flowNode',
                position: { x: 340, y: 400 },
                data: {
                    nodeType: 'buttons', label: 'Menu Principal', subtitle: 'Opções de atendimento', icon: 'MousePointerClick', color: 'purple',
                    config: {
                        headerText: 'Atendimento',
                        bodyText: 'Como posso ajudar você hoje?',
                        footerText: 'Escolha uma opção',
                        buttons: [
                            { id: 'btn-orcamento', label: 'Orçamento', emoji: '💊' },
                            { id: 'btn-duvida', label: 'Dúvida', emoji: '❓' },
                            { id: 'btn-atendente', label: 'Falar com atendente', emoji: '👤' },
                        ],
                    },
                },
            },
            {
                id: respOrc, type: 'flowNode',
                position: { x: 100, y: 620 },
                data: { nodeType: 'response', label: 'Iniciar Orçamento', subtitle: 'Direciona para vendas', icon: 'Reply', color: 'green', config: { message: 'Vou iniciar seu orçamento! Você tem uma receita para enviar?', type: 'text', delay: 1 } },
            },
            {
                id: respDuv, type: 'flowNode',
                position: { x: 380, y: 620 },
                data: { nodeType: 'response', label: 'Responder Dúvida', subtitle: 'Bot responde automaticamente', icon: 'Reply', color: 'green', config: { message: 'Claro! Me conte sua dúvida que vou tentar ajudar.', type: 'text', delay: 1 } },
            },
            {
                id: handoffId, type: 'flowNode',
                position: { x: 660, y: 620 },
                data: { nodeType: 'handoff', label: 'Atendente Humano', subtitle: 'Transferir conversa', icon: 'UserCheck', color: 'red', config: { transferMessage: 'Vou transferir você para um de nossos atendentes. Aguarde um momento!' } },
            },
        ],
        edges: [
            { id: `e-${ts}-1`, source: 'tpl-trigger', target: 'tpl-bot', type: 'custom' },
            { id: `e-${ts}-2`, source: 'tpl-bot', target: btnNodeId, type: 'custom' },
            { id: `e-${ts}-3`, source: btnNodeId, sourceHandle: 'btn-orcamento', target: respOrc, type: 'custom' },
            { id: `e-${ts}-4`, source: btnNodeId, sourceHandle: 'btn-duvida', target: respDuv, type: 'custom' },
            { id: `e-${ts}-5`, source: btnNodeId, sourceHandle: 'btn-atendente', target: handoffId, type: 'custom' },
        ],
    };
}

function buildFaqFlow(): { nodes: Node[]; edges: Edge[] } {
    const ts = Date.now();
    const respHorario = `response-${ts + 1}`;
    const respPrazo = `response-${ts + 2}`;
    const handoffId = `handoff-${ts + 3}`;

    return {
        nodes: [
            {
                id: 'tpl-trigger', type: 'flowNode',
                position: { x: 400, y: 50 },
                data: { nodeType: 'trigger', label: 'Nova Mensagem', subtitle: 'Cliente envia mensagem', icon: 'Zap', color: 'emerald' },
            },
            {
                id: 'tpl-bot', type: 'flowNode',
                position: { x: 370, y: 200 },
                data: { nodeType: 'ai-bot', label: 'Bot FAQ', subtitle: 'Responde dúvidas frequentes', icon: 'Bot', color: 'violet', config: { personality: 'professional', language: 'pt-BR', confidence: 0.75, ragEnabled: true, maxRetries: 3, greeting: 'Olá! Sou o assistente virtual. Posso ajudar com dúvidas sobre nossos produtos e serviços.', fallback: 'Desculpe, não consegui entender. Posso transferir para um atendente?' } },
            },
            {
                id: respHorario, type: 'flowNode',
                position: { x: 200, y: 420 },
                data: { nodeType: 'response', label: 'Horário de Funcionamento', subtitle: 'Resposta automática', icon: 'Reply', color: 'green', config: { message: 'Nosso horário de atendimento é de segunda a sexta, das 8h às 18h, e sábados das 8h às 12h.', type: 'text', delay: 1 } },
            },
            {
                id: respPrazo, type: 'flowNode',
                position: { x: 550, y: 420 },
                data: { nodeType: 'response', label: 'Prazo de Entrega', subtitle: 'Resposta automática', icon: 'Reply', color: 'green', config: { message: 'O prazo de manipulação é de 2 a 5 dias úteis. A entrega depende da sua região.', type: 'text', delay: 1 } },
            },
            {
                id: handoffId, type: 'flowNode',
                position: { x: 370, y: 600 },
                data: { nodeType: 'handoff', label: 'Atendente', subtitle: 'Escalar para humano', icon: 'UserCheck', color: 'red', config: { transferMessage: 'Vou transferir para um especialista que pode ajudar melhor!' } },
            },
        ],
        edges: [
            { id: `e-${ts}-1`, source: 'tpl-trigger', target: 'tpl-bot', type: 'custom' },
        ],
    };
}

function buildSalesFlow(): { nodes: Node[]; edges: Edge[] } {
    const ts = Date.now();
    const imgDetect = `image-detect-${ts + 1}`;
    const btnNode = `buttons-${ts + 2}`;
    const respReceita = `response-${ts + 3}`;

    return {
        nodes: [
            {
                id: 'tpl-trigger', type: 'flowNode',
                position: { x: 400, y: 50 },
                data: { nodeType: 'trigger', label: 'Nova Mensagem', subtitle: 'Cliente envia mensagem', icon: 'Zap', color: 'emerald' },
            },
            {
                id: 'tpl-bot', type: 'flowNode',
                position: { x: 370, y: 200 },
                data: { nodeType: 'ai-bot', label: 'Assistente Comercial', subtitle: 'Identifica intenção de compra', icon: 'Bot', color: 'violet', config: { personality: 'friendly', language: 'pt-BR', confidence: 0.7, ragEnabled: true, greeting: 'Olá! Que bom ter você aqui. Posso ajudar com manipulação de fórmulas, orçamentos e muito mais!' } },
            },
            {
                id: imgDetect, type: 'flowNode',
                position: { x: 200, y: 400 },
                data: { nodeType: 'image-detect', label: 'Detectar Receita', subtitle: 'Gemini Vision analisa imagem', icon: 'Image', color: 'cyan', config: { confidenceThreshold: 0.6, autoRoute: true } },
            },
            {
                id: btnNode, type: 'flowNode',
                position: { x: 520, y: 400 },
                data: {
                    nodeType: 'buttons', label: 'Tipo de Pedido', subtitle: 'Como deseja pedir', icon: 'MousePointerClick', color: 'purple',
                    config: {
                        bodyText: 'Como você gostaria de fazer seu pedido?',
                        buttons: [
                            { id: 'btn-receita', label: 'Enviar receita', emoji: '📋' },
                            { id: 'btn-produto', label: 'Escolher produto', emoji: '💊' },
                            { id: 'btn-orcamento', label: 'Pedir orçamento', emoji: '💰' },
                        ],
                    },
                },
            },
            {
                id: respReceita, type: 'flowNode',
                position: { x: 370, y: 620 },
                data: { nodeType: 'response', label: 'Pedir Receita', subtitle: 'Solicitar foto da receita', icon: 'Reply', color: 'green', config: { message: 'Por favor, envie a foto da sua receita. Vou analisar e preparar seu orçamento!', type: 'text', delay: 1 } },
            },
        ],
        edges: [
            { id: `e-${ts}-1`, source: 'tpl-trigger', target: 'tpl-bot', type: 'custom' },
            { id: `e-${ts}-2`, source: 'tpl-bot', target: btnNode, type: 'custom' },
            { id: `e-${ts}-3`, source: btnNode, sourceHandle: 'btn-receita', target: respReceita, type: 'custom' },
        ],
    };
}

const TEMPLATES: FlowTemplate[] = [
    {
        id: 'welcome',
        name: 'Boas-vindas com Menu',
        description: 'Fluxo inicial que recepciona o cliente e oferece opções via botões interativos para direcionar ao departamento correto.',
        icon: MessageSquare,
        color: 'emerald',
        tags: ['Iniciante', 'Recomendado'],
        buildFlow: buildWelcomeFlow,
    },
    {
        id: 'faq',
        name: 'FAQ Automatizado',
        description: 'Bot inteligente que responde perguntas frequentes automaticamente, com escalação para humano quando necessário.',
        icon: HelpCircle,
        color: 'amber',
        tags: ['Suporte', 'Automação'],
        buildFlow: buildFaqFlow,
    },
    {
        id: 'sales',
        name: 'Fluxo de Vendas',
        description: 'Fluxo completo de vendas com recepção, detecção de receita por imagem, e encaminhamento para o fluxo comercial.',
        icon: ShoppingCart,
        color: 'blue',
        tags: ['Vendas', 'Avançado'],
        buildFlow: buildSalesFlow,
    },
];

const COLOR_MAP: Record<string, { bg: string; border: string; text: string; glow: string; tag: string }> = {
    emerald: { bg: 'bg-emerald-500/10', border: 'border-emerald-500/30', text: 'text-emerald-400', glow: 'hover:shadow-emerald-500/10', tag: 'bg-emerald-500/20 text-emerald-300' },
    amber: { bg: 'bg-amber-500/10', border: 'border-amber-500/30', text: 'text-amber-400', glow: 'hover:shadow-amber-500/10', tag: 'bg-amber-500/20 text-amber-300' },
    blue: { bg: 'bg-blue-500/10', border: 'border-blue-500/30', text: 'text-blue-400', glow: 'hover:shadow-blue-500/10', tag: 'bg-blue-500/20 text-blue-300' },
};

interface FlowTemplatesModalProps {
    open: boolean;
    onClose: () => void;
    onSelect: (template: FlowTemplate) => void;
}

function FlowTemplatesModal({ open, onClose, onSelect }: FlowTemplatesModalProps) {
    const [hoveredId, setHoveredId] = useState<string | null>(null);

    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center">
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />

            <div className="relative w-full max-w-3xl mx-4 bg-background border border-foreground/10 rounded-3xl shadow-2xl overflow-hidden animate-in fade-in zoom-in-95 duration-200">
                <div className="relative px-8 pt-8 pb-6 border-b border-foreground/5">
                    <div className="absolute inset-0 bg-gradient-to-br from-blue-500/5 via-purple-500/5 to-emerald-500/5" />
                    <div className="relative">
                        <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="p-2.5 rounded-xl bg-gradient-to-br from-blue-500/20 to-purple-500/20">
                                    <Sparkles className="w-6 h-6 text-blue-400" />
                                </div>
                                <div>
                                    <h2 className="text-xl font-bold text-foreground">Começar com um template</h2>
                                    <p className="text-sm text-foreground/50 mt-0.5">Escolha um modelo pronto e personalize como quiser</p>
                                </div>
                            </div>
                            <button
                                onClick={onClose}
                                className="p-2 rounded-xl hover:bg-foreground/5 text-foreground/40 hover:text-foreground transition-colors"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                    </div>
                </div>

                <div className="p-8">
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {TEMPLATES.map((tpl) => {
                            const Icon = tpl.icon;
                            const colors = COLOR_MAP[tpl.color] || COLOR_MAP.blue;
                            const isHovered = hoveredId === tpl.id;

                            return (
                                <button
                                    key={tpl.id}
                                    onClick={() => onSelect(tpl)}
                                    onMouseEnter={() => setHoveredId(tpl.id)}
                                    onMouseLeave={() => setHoveredId(null)}
                                    className={cn(
                                        "relative text-left p-5 rounded-2xl border-2 transition-all duration-200 group",
                                        colors.bg, colors.border, colors.glow,
                                        isHovered ? "scale-[1.02] shadow-xl" : "hover:scale-[1.01]"
                                    )}
                                >
                                    <div className="flex items-center gap-3 mb-3">
                                        <div className={cn("p-2 rounded-xl", colors.bg)}>
                                            <Icon className={cn("w-5 h-5", colors.text)} />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h3 className="font-bold text-foreground text-sm">{tpl.name}</h3>
                                            <div className="flex gap-1.5 mt-1">
                                                {tpl.tags.map((tag) => (
                                                    <span key={tag} className={cn("text-[9px] px-1.5 py-0.5 rounded-md font-semibold", colors.tag)}>
                                                        {tag}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    </div>
                                    <p className="text-[12px] text-foreground/50 leading-relaxed line-clamp-3">
                                        {tpl.description}
                                    </p>
                                    <div className="mt-4 flex items-center justify-end">
                                        <span className={cn(
                                            "flex items-center gap-1 text-[11px] font-semibold transition-all",
                                            colors.text,
                                            isHovered ? "translate-x-0 opacity-100" : "-translate-x-1 opacity-60"
                                        )}>
                                            Usar template <ArrowRight className="w-3.5 h-3.5" />
                                        </span>
                                    </div>
                                </button>
                            );
                        })}
                    </div>

                    <div className="mt-6 text-center">
                        <button
                            onClick={onClose}
                            className="text-sm text-foreground/40 hover:text-foreground/60 transition-colors"
                        >
                            Ou comece do zero
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}

export { TEMPLATES };
export default memo(FlowTemplatesModal);
