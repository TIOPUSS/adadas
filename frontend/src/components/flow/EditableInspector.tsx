'use client';

import { useState, useCallback, useEffect } from 'react';
import type { Node } from '@xyflow/react';
import {
    X, Save, Trash2, MessageSquare, Bot, GitBranch, Building2,
    UserCheck, ShoppingCart, HelpCircle, FileText, ScanLine,
    Calculator, FileSpreadsheet, MessageCircle, Percent,
    TrendingUp, Truck, CreditCard, CheckCircle, Package,
    ArrowLeftRight, Zap, Brain, Info, Settings, Eye,
    Reply, Timer, Image, Sparkles, Globe, Shield,
    Clock, AlertTriangle, Volume2, Plus, GripVertical,
    MousePointerClick, List, ChevronUp, ChevronDown,
    Smartphone,
} from 'lucide-react';
import { cn } from '@/lib/utils';

const ICONS_MAP: Record<string, React.ElementType> = {
    MessageSquare, Bot, GitBranch, Building2, UserCheck, ShoppingCart,
    HelpCircle, FileText, ScanLine, Calculator, FileSpreadsheet,
    MessageCircle, Percent, TrendingUp, Truck, CreditCard, CheckCircle,
    Package, ArrowLeftRight, Zap, Brain, Info, Settings, Eye,
    Reply, Timer, Image, MousePointerClick, List,
};

const INSPECTOR_STYLES: Record<string, { iconBg: string; iconText: string }> = {
    emerald: { iconBg: 'bg-emerald-500/20', iconText: 'text-emerald-400' },
    violet: { iconBg: 'bg-violet-500/20', iconText: 'text-violet-400' },
    amber: { iconBg: 'bg-amber-500/20', iconText: 'text-amber-400' },
    blue: { iconBg: 'bg-blue-500/20', iconText: 'text-blue-400' },
    cyan: { iconBg: 'bg-cyan-500/20', iconText: 'text-cyan-400' },
    green: { iconBg: 'bg-green-500/20', iconText: 'text-green-400' },
    red: { iconBg: 'bg-red-500/20', iconText: 'text-red-400' },
    orange: { iconBg: 'bg-orange-500/20', iconText: 'text-orange-400' },
    purple: { iconBg: 'bg-purple-500/20', iconText: 'text-purple-400' },
    teal: { iconBg: 'bg-teal-500/20', iconText: 'text-teal-400' },
    indigo: { iconBg: 'bg-indigo-500/20', iconText: 'text-indigo-400' },
};

const NODE_TYPE_LABELS: Record<string, string> = {
    trigger: 'Gatilho',
    'ai-bot': 'Agente IA',
    condition: 'Condição',
    commercial: 'Comercial',
    'commercial-state': 'Estado Comercial',
    department: 'Departamento',
    handoff: 'Transferência',
    response: 'Resposta',
    timer: 'Temporizador',
    'image-detect': 'Detecção de Imagem',
    buttons: 'Botões Interativos',
    'list-menu': 'Lista de Opções',
};

const PERSONALITY_OPTIONS = [
    { value: 'formal', label: 'Formal', desc: 'Tom corporativo e respeitoso', icon: Shield },
    { value: 'friendly', label: 'Amigável', desc: 'Próximo e acolhedor', icon: Sparkles },
    { value: 'professional', label: 'Profissional', desc: 'Direto e eficiente', icon: Globe },
    { value: 'empathetic', label: 'Empático', desc: 'Compreensivo e paciente', icon: Volume2 },
];

const LANGUAGE_OPTIONS = [
    { value: 'pt-BR', label: 'Português (BR)' },
    { value: 'pt-PT', label: 'Português (PT)' },
    { value: 'en', label: 'Inglês' },
    { value: 'es', label: 'Espanhol' },
];

interface EditableInspectorProps {
    node: Node;
    onClose: () => void;
    onUpdate: (nodeId: string, data: Record<string, any>) => void;
    onDelete: (nodeId: string) => void;
    departments: Array<{ id: string; name: string }>;
    isEditable: boolean;
}

function SectionHeader({ icon: Icon, title }: { icon: React.ElementType; title: string }) {
    return (
        <div className="flex items-center gap-2 mb-3">
            <Icon className="w-3.5 h-3.5 text-foreground/30" />
            <p className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider">{title}</p>
        </div>
    );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
    return <label className="text-[11px] text-foreground/50 font-medium block mb-1.5">{children}</label>;
}

function TextInput({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder?: string }) {
    return (
        <input
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            className="w-full px-3 py-2.5 rounded-xl bg-foreground/[0.04] border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/30 placeholder:text-foreground/20 transition-all"
        />
    );
}

function TextArea({ value, onChange, placeholder, rows = 3 }: { value: string; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
    return (
        <textarea
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder={placeholder}
            rows={rows}
            className="w-full px-3 py-2.5 rounded-xl bg-foreground/[0.04] border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/30 placeholder:text-foreground/20 transition-all resize-none"
        />
    );
}

function Toggle({ value, onChange, label }: { value: boolean; onChange: (v: boolean) => void; label: string }) {
    return (
        <div className="flex items-center justify-between py-1">
            <span className="text-[12px] text-foreground/50">{label}</span>
            <button
                onClick={() => onChange(!value)}
                className={cn(
                    "w-11 h-6 rounded-full transition-colors relative shrink-0",
                    value ? "bg-emerald-500" : "bg-foreground/10"
                )}
            >
                <span className={cn(
                    "absolute w-5 h-5 rounded-full bg-white top-0.5 transition-transform shadow-sm",
                    value ? "translate-x-5.5" : "translate-x-0.5"
                )} />
            </button>
        </div>
    );
}

function SelectInput({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: Array<{ value: string; label: string }> }) {
    return (
        <select
            value={value}
            onChange={(e) => onChange(e.target.value)}
            className="w-full px-3 py-2.5 rounded-xl bg-foreground/[0.04] border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-500/30 transition-all"
        >
            {options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
            ))}
        </select>
    );
}

export default function EditableInspector({
    node,
    onClose,
    onUpdate,
    onDelete,
    departments,
    isEditable,
}: EditableInspectorProps) {
    const d = node.data as Record<string, any>;
    const IconComponent = ICONS_MAP[d.icon] || MessageSquare;
    const style = INSPECTOR_STYLES[d.color] || INSPECTOR_STYLES.blue;
    const typeLabel = NODE_TYPE_LABELS[d.nodeType] || d.nodeType;
    const config = d.config || {};

    const [label, setLabel] = useState(d.label || '');
    const [subtitle, setSubtitle] = useState(d.subtitle || '');
    const [intentName, setIntentName] = useState(config.intentName || '');
    const [keywords, setKeywords] = useState(config.keywords || '');
    const [autoAssign, setAutoAssign] = useState(config.autoAssign || false);
    const [departmentId, setDepartmentId] = useState(config.departmentId || '');
    const [personality, setPersonality] = useState(config.personality || 'formal');
    const [language, setLanguage] = useState(config.language || 'pt-BR');
    const [confidence, setConfidence] = useState(config.confidence != null ? config.confidence * 100 : 70);
    const [maxRetries, setMaxRetries] = useState(config.maxRetries || 3);
    const [ragEnabled, setRagEnabled] = useState(config.ragEnabled || false);
    const [greeting, setGreeting] = useState(config.greeting || '');
    const [fallback, setFallback] = useState(config.fallback || '');
    const [transferMessage, setTransferMessage] = useState(config.transferMessage || '');
    const [waitingMessage, setWaitingMessage] = useState(config.waitingMessage || '');
    const [outOfHoursMessage, setOutOfHoursMessage] = useState(config.outOfHoursMessage || '');
    const [responseMessage, setResponseMessage] = useState(config.message || '');
    const [responseType, setResponseType] = useState(config.type || 'text');
    const [delay, setDelay] = useState(config.delay || 0);
    const [delayUnit, setDelayUnit] = useState(config.unit || 'seconds');
    const [visionConfidence, setVisionConfidence] = useState(config.confidenceThreshold != null ? config.confidenceThreshold * 100 : 60);
    const [autoRoute, setAutoRoute] = useState(config.autoRoute !== false);
    const [enableTypingIndicator, setEnableTypingIndicator] = useState(config.enableTypingIndicator !== false);
    const [contextMemory, setContextMemory] = useState(config.contextMemory || 5);
    const [buttons, setButtons] = useState<Array<{ id: string; label: string; emoji: string }>>(config.buttons || []);
    const [buttonMessage, setButtonMessage] = useState(config.bodyText || '');
    const [buttonHeader, setButtonHeader] = useState(config.headerText || '');
    const [buttonFooter, setButtonFooter] = useState(config.footerText || '');
    const [listRows, setListRows] = useState<Array<{ id: string; title: string; description: string }>>(config.rows || []);
    const [listHeader, setListHeader] = useState(config.headerText || '');
    const [listBody, setListBody] = useState(config.bodyText || '');
    const [listButtonLabel, setListButtonLabel] = useState(config.buttonLabel || 'Ver opções');
    const [activeTab, setActiveTab] = useState<'config' | 'messages' | 'advanced'>('config');
    const [dirty, setDirty] = useState(false);

    useEffect(() => {
        setLabel(d.label || '');
        setSubtitle(d.subtitle || '');
        setIntentName(config.intentName || '');
        setKeywords(config.keywords || '');
        setAutoAssign(config.autoAssign || false);
        setDepartmentId(config.departmentId || '');
        setPersonality(config.personality || 'formal');
        setLanguage(config.language || 'pt-BR');
        setConfidence(config.confidence != null ? config.confidence * 100 : 70);
        setMaxRetries(config.maxRetries || 3);
        setRagEnabled(config.ragEnabled || false);
        setGreeting(config.greeting || '');
        setFallback(config.fallback || '');
        setTransferMessage(config.transferMessage || '');
        setWaitingMessage(config.waitingMessage || '');
        setOutOfHoursMessage(config.outOfHoursMessage || '');
        setResponseMessage(config.message || '');
        setResponseType(config.type || 'text');
        setDelay(config.delay || 0);
        setDelayUnit(config.unit || 'seconds');
        setVisionConfidence(config.confidenceThreshold != null ? config.confidenceThreshold * 100 : 60);
        setAutoRoute(config.autoRoute !== false);
        setEnableTypingIndicator(config.enableTypingIndicator !== false);
        setContextMemory(config.contextMemory || 5);
        setButtons(config.buttons || []);
        setButtonMessage(config.bodyText || '');
        setButtonHeader(config.headerText || '');
        setButtonFooter(config.footerText || '');
        setListRows(config.rows || []);
        setListHeader(config.headerText || '');
        setListBody(config.bodyText || '');
        setListButtonLabel(config.buttonLabel || 'Ver opções');
        setActiveTab('config');
        setDirty(false);
    }, [node.id]);

    const markDirty = useCallback(() => setDirty(true), []);

    const handleSave = useCallback(() => {
        const newData: Record<string, any> = { ...d, label, subtitle };

        if (d.nodeType === 'department' || d.nodeType === 'condition') {
            newData.config = { ...config, intentName, keywords, autoAssign, departmentId };
        }
        if (d.nodeType === 'ai-bot') {
            newData.config = {
                ...config,
                personality,
                language,
                confidence: confidence / 100,
                maxRetries,
                ragEnabled,
                greeting,
                fallback,
                transferMessage,
                waitingMessage,
                outOfHoursMessage,
                enableTypingIndicator,
                contextMemory,
            };
        }
        if (d.nodeType === 'response') {
            newData.config = { ...config, message: responseMessage, type: responseType, delay };
        }
        if (d.nodeType === 'timer') {
            newData.config = { ...config, delay, unit: delayUnit };
        }
        if (d.nodeType === 'image-detect') {
            newData.config = { ...config, confidenceThreshold: visionConfidence / 100, autoRoute };
        }
        if (d.nodeType === 'handoff') {
            newData.config = { ...config, transferMessage };
        }
        if (d.nodeType === 'buttons') {
            newData.config = { ...config, buttons, bodyText: buttonMessage, headerText: buttonHeader, footerText: buttonFooter };
        }
        if (d.nodeType === 'list-menu') {
            newData.config = { ...config, rows: listRows, headerText: listHeader, bodyText: listBody, buttonLabel: listButtonLabel };
        }
        onUpdate(node.id, newData);
        setDirty(false);
    }, [node.id, d, label, subtitle, intentName, keywords, autoAssign, departmentId, personality, language, confidence, maxRetries, ragEnabled, greeting, fallback, transferMessage, waitingMessage, outOfHoursMessage, responseMessage, responseType, delay, delayUnit, visionConfidence, autoRoute, enableTypingIndicator, contextMemory, buttons, buttonMessage, buttonHeader, buttonFooter, listRows, listHeader, listBody, listButtonLabel, config, onUpdate]);

    const canEdit = isEditable && !['trigger', 'commercial', 'commercial-state'].includes(d.nodeType);
    const isUserAdded = node.id.startsWith('department-') || node.id.startsWith('handoff-') || node.id.startsWith('intent-rule-') || node.id.startsWith('response-') || node.id.startsWith('timer-') || node.id.startsWith('image-detect-') || node.id.startsWith('menu-') || node.id.startsWith('buttons-') || node.id.startsWith('list-menu-');
    const canDelete = isEditable && isUserAdded && !d.isSystem;
    const hasTabs = canEdit && (d.nodeType === 'ai-bot');

    const tabs = d.nodeType === 'ai-bot' ? [
        { key: 'config' as const, label: 'Personalidade', icon: Sparkles },
        { key: 'messages' as const, label: 'Mensagens', icon: MessageSquare },
        { key: 'advanced' as const, label: 'Avançado', icon: Settings },
    ] : [];

    return (
        <div>
            <div className="p-4 border-b border-foreground/5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className={cn("p-2.5 rounded-xl", style.iconBg)}>
                            <IconComponent className={cn("w-5 h-5", style.iconText)} />
                        </div>
                        <div>
                            <h3 className="font-bold text-foreground text-sm">{d.label}</h3>
                            <span className={cn("text-[9px] px-1.5 py-0.5 rounded-md font-semibold uppercase tracking-wider", style.iconBg, style.iconText)}>
                                {typeLabel}
                            </span>
                        </div>
                    </div>
                    <div className="flex items-center gap-1">
                        {dirty && canEdit && (
                            <button
                                onClick={handleSave}
                                className="p-1.5 rounded-lg bg-blue-500/10 text-blue-400 hover:bg-blue-500/20 transition-colors"
                                title="Salvar alterações"
                            >
                                <Save className="w-4 h-4" />
                            </button>
                        )}
                        {canDelete && (
                            <button
                                onClick={() => onDelete(node.id)}
                                className="p-1.5 rounded-lg hover:bg-red-500/10 text-foreground/30 hover:text-red-400 transition-colors"
                                title="Remover nó"
                            >
                                <Trash2 className="w-4 h-4" />
                            </button>
                        )}
                        <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-foreground/5 transition-colors">
                            <X className="w-4 h-4 text-foreground/40" />
                        </button>
                    </div>
                </div>
                {d.subtitle && !canEdit && (
                    <p className="text-xs text-foreground/50 mt-2">{d.subtitle}</p>
                )}
            </div>

            {hasTabs && (
                <div className="flex border-b border-foreground/5">
                    {tabs.map((tab) => {
                        const TabIcon = tab.icon;
                        return (
                            <button
                                key={tab.key}
                                onClick={() => setActiveTab(tab.key)}
                                className={cn(
                                    "flex-1 flex items-center justify-center gap-1.5 py-2.5 text-[11px] font-medium transition-colors border-b-2",
                                    activeTab === tab.key
                                        ? "text-blue-400 border-blue-400"
                                        : "text-foreground/30 border-transparent hover:text-foreground/50"
                                )}
                            >
                                <TabIcon className="w-3.5 h-3.5" />
                                {tab.label}
                            </button>
                        );
                    })}
                </div>
            )}

            <div className="p-4 space-y-4">
                {canEdit && (
                    <div>
                        <FieldLabel>Nome do Nó</FieldLabel>
                        <TextInput value={label} onChange={(v) => { setLabel(v); markDirty(); }} placeholder="Nome do componente" />
                    </div>
                )}

                {canEdit && d.nodeType === 'ai-bot' && activeTab === 'config' && (
                    <div className="space-y-4">
                        <div>
                            <FieldLabel>Personalidade</FieldLabel>
                            <div className="grid grid-cols-2 gap-2">
                                {PERSONALITY_OPTIONS.map((opt) => {
                                    const OptIcon = opt.icon;
                                    return (
                                        <button
                                            key={opt.value}
                                            onClick={() => { setPersonality(opt.value); markDirty(); }}
                                            className={cn(
                                                "p-2.5 rounded-xl border text-left transition-all",
                                                personality === opt.value
                                                    ? "border-blue-500/40 bg-blue-500/10 ring-1 ring-blue-500/20"
                                                    : "border-foreground/10 bg-foreground/[0.02] hover:bg-foreground/[0.04]"
                                            )}
                                        >
                                            <OptIcon className={cn("w-4 h-4 mb-1", personality === opt.value ? "text-blue-400" : "text-foreground/30")} />
                                            <p className={cn("text-[11px] font-semibold", personality === opt.value ? "text-blue-400" : "text-foreground/60")}>{opt.label}</p>
                                            <p className="text-[9px] text-foreground/30 leading-tight">{opt.desc}</p>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div>
                            <FieldLabel>Idioma do Bot</FieldLabel>
                            <SelectInput value={language} onChange={(v) => { setLanguage(v); markDirty(); }} options={LANGUAGE_OPTIONS} />
                        </div>

                        <div>
                            <FieldLabel>Confiança mínima: {confidence.toFixed(0)}%</FieldLabel>
                            <div className="flex items-center gap-3">
                                <input
                                    type="range" min="30" max="95" value={confidence}
                                    onChange={(e) => { setConfidence(Number(e.target.value)); markDirty(); }}
                                    className="flex-1 accent-blue-500 h-2"
                                />
                                <span className="text-xs font-mono text-foreground/50 w-10 text-right">{confidence.toFixed(0)}%</span>
                            </div>
                            <p className="text-[10px] text-foreground/30 mt-1">
                                {confidence < 50 ? 'Baixa — mais respostas, menos precisas' : confidence < 75 ? 'Média — bom equilíbrio' : 'Alta — menos respostas, mais precisas'}
                            </p>
                        </div>

                        <Toggle value={ragEnabled} onChange={(v) => { setRagEnabled(v); markDirty(); }} label="Base de Conhecimento (RAG)" />
                        <Toggle value={enableTypingIndicator} onChange={(v) => { setEnableTypingIndicator(v); markDirty(); }} label="Indicador de digitação" />
                    </div>
                )}

                {canEdit && d.nodeType === 'ai-bot' && activeTab === 'messages' && (
                    <div className="space-y-4">
                        <div>
                            <FieldLabel>Saudação Inicial</FieldLabel>
                            <TextArea
                                value={greeting}
                                onChange={(v) => { setGreeting(v); markDirty(); }}
                                placeholder="Olá! Sou o assistente virtual. Como posso ajudar?"
                            />
                            <p className="text-[10px] text-foreground/30 mt-1">Primeira mensagem ao iniciar uma conversa</p>
                        </div>

                        <div>
                            <FieldLabel>Mensagem de Fallback</FieldLabel>
                            <TextArea
                                value={fallback}
                                onChange={(v) => { setFallback(v); markDirty(); }}
                                placeholder="Desculpe, não entendi. Pode reformular?"
                            />
                            <p className="text-[10px] text-foreground/30 mt-1">Quando o bot não consegue classificar a intenção</p>
                        </div>

                        <div>
                            <FieldLabel>Mensagem de Transferência</FieldLabel>
                            <TextArea
                                value={transferMessage}
                                onChange={(v) => { setTransferMessage(v); markDirty(); }}
                                placeholder="Vou transferir você para um atendente. Aguarde um momento..."
                            />
                            <p className="text-[10px] text-foreground/30 mt-1">Ao encaminhar para atendente humano</p>
                        </div>

                        <div>
                            <FieldLabel>Mensagem de Espera</FieldLabel>
                            <TextArea
                                value={waitingMessage}
                                onChange={(v) => { setWaitingMessage(v); markDirty(); }}
                                placeholder="Estou processando sua solicitação, aguarde..."
                            />
                        </div>

                        <div>
                            <FieldLabel>Fora do Horário</FieldLabel>
                            <TextArea
                                value={outOfHoursMessage}
                                onChange={(v) => { setOutOfHoursMessage(v); markDirty(); }}
                                placeholder="Nosso horário de atendimento é de seg a sex, das 8h às 18h."
                            />
                        </div>
                    </div>
                )}

                {canEdit && d.nodeType === 'ai-bot' && activeTab === 'advanced' && (
                    <div className="space-y-4">
                        <div>
                            <FieldLabel>Tentativas Máximas</FieldLabel>
                            <div className="flex items-center gap-3">
                                <input
                                    type="range" min="1" max="10" value={maxRetries}
                                    onChange={(e) => { setMaxRetries(Number(e.target.value)); markDirty(); }}
                                    className="flex-1 accent-blue-500 h-2"
                                />
                                <span className="text-xs font-mono text-foreground/50 w-6 text-right">{maxRetries}</span>
                            </div>
                            <p className="text-[10px] text-foreground/30 mt-1">Vezes que o bot repete antes de transferir</p>
                        </div>

                        <div>
                            <FieldLabel>Memória de Contexto (mensagens)</FieldLabel>
                            <div className="flex items-center gap-3">
                                <input
                                    type="range" min="1" max="20" value={contextMemory}
                                    onChange={(e) => { setContextMemory(Number(e.target.value)); markDirty(); }}
                                    className="flex-1 accent-blue-500 h-2"
                                />
                                <span className="text-xs font-mono text-foreground/50 w-6 text-right">{contextMemory}</span>
                            </div>
                            <p className="text-[10px] text-foreground/30 mt-1">Quantidade de mensagens anteriores usadas como contexto</p>
                        </div>

                        <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/10">
                            <p className="text-[10px] text-amber-400 font-medium flex items-center gap-1 mb-1">
                                <AlertTriangle className="w-3 h-3" />
                                Configuração Avançada
                            </p>
                            <p className="text-[10px] text-foreground/40 leading-relaxed">
                                Valores altos de memória podem aumentar o custo de tokens LLM. Recomendado: 3-8 mensagens.
                            </p>
                        </div>
                    </div>
                )}

                {canEdit && d.nodeType === 'department' && (
                    <div className="space-y-4">
                        <SectionHeader icon={Building2} title="Configuração do Departamento" />
                        <div>
                            <FieldLabel>Intenção</FieldLabel>
                            <TextInput value={intentName} onChange={(v) => { setIntentName(v); markDirty(); }} placeholder="Ex: suporte, vendas, financeiro" />
                        </div>
                        <div>
                            <FieldLabel>Palavras-chave</FieldLabel>
                            <TextInput value={keywords} onChange={(v) => { setKeywords(v); markDirty(); }} placeholder="ajuda, problema, dúvida" />
                            <p className="text-[10px] text-foreground/30 mt-1">Separadas por vírgula</p>
                        </div>
                        <div>
                            <FieldLabel>Departamento</FieldLabel>
                            <select
                                value={departmentId}
                                onChange={(e) => { setDepartmentId(e.target.value); markDirty(); }}
                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/[0.04] border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-all"
                            >
                                <option value="">Selecionar departamento...</option>
                                {departments.map((dep) => (
                                    <option key={dep.id} value={dep.id}>{dep.name}</option>
                                ))}
                            </select>
                        </div>
                        <Toggle value={autoAssign} onChange={(v) => { setAutoAssign(v); markDirty(); }} label="Auto-atribuição" />
                    </div>
                )}

                {canEdit && d.nodeType === 'condition' && (
                    <div className="space-y-4">
                        <SectionHeader icon={GitBranch} title="Regra de Intenção" />
                        <div>
                            <FieldLabel>Nome da Intenção</FieldLabel>
                            <TextInput value={intentName} onChange={(v) => { setIntentName(v); markDirty(); }} placeholder="Ex: compra, reclamação, dúvida" />
                        </div>
                        <div>
                            <FieldLabel>Palavras-chave</FieldLabel>
                            <TextArea value={keywords} onChange={(v) => { setKeywords(v); markDirty(); }} placeholder="comprar, preço, quanto custa, orçamento" rows={2} />
                            <p className="text-[10px] text-foreground/30 mt-1">Palavras que ativam esta regra</p>
                        </div>
                        <div>
                            <FieldLabel>Encaminhar para</FieldLabel>
                            <select
                                value={departmentId}
                                onChange={(e) => { setDepartmentId(e.target.value); markDirty(); }}
                                className="w-full px-3 py-2.5 rounded-xl bg-foreground/[0.04] border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-all"
                            >
                                <option value="">Selecionar departamento...</option>
                                {departments.map((dep) => (
                                    <option key={dep.id} value={dep.id}>{dep.name}</option>
                                ))}
                            </select>
                        </div>
                        <Toggle value={autoAssign} onChange={(v) => { setAutoAssign(v); markDirty(); }} label="Auto-atribuição" />
                    </div>
                )}

                {canEdit && d.nodeType === 'response' && (
                    <div className="space-y-4">
                        <SectionHeader icon={Reply} title="Resposta Automática" />
                        <div>
                            <FieldLabel>Tipo de Resposta</FieldLabel>
                            <SelectInput
                                value={responseType}
                                onChange={(v) => { setResponseType(v); markDirty(); }}
                                options={[
                                    { value: 'text', label: 'Texto simples' },
                                ]}
                            />
                            <p className="text-[10px] text-foreground/30 mt-1">Para botões interativos ou listas, use os nós dedicados da paleta.</p>
                        </div>
                        <div>
                            <FieldLabel>Mensagem</FieldLabel>
                            <TextArea
                                value={responseMessage}
                                onChange={(v) => { setResponseMessage(v); markDirty(); }}
                                placeholder="Digite a mensagem que será enviada..."
                                rows={4}
                            />
                            <p className="text-[10px] text-foreground/30 mt-1">Use {'{{nome}}'} para inserir o nome do contato</p>
                        </div>
                        <div>
                            <FieldLabel>Atraso (segundos)</FieldLabel>
                            <div className="flex items-center gap-3">
                                <input
                                    type="range" min="0" max="30" value={delay}
                                    onChange={(e) => { setDelay(Number(e.target.value)); markDirty(); }}
                                    className="flex-1 accent-blue-500 h-2"
                                />
                                <span className="text-xs font-mono text-foreground/50 w-8 text-right">{delay}s</span>
                            </div>
                            <p className="text-[10px] text-foreground/30 mt-1">Tempo antes de enviar (simula digitação)</p>
                        </div>
                    </div>
                )}

                {canEdit && d.nodeType === 'timer' && (
                    <div className="space-y-4">
                        <SectionHeader icon={Clock} title="Temporizador" />
                        <div>
                            <FieldLabel>Tempo de Espera</FieldLabel>
                            <div className="flex gap-2">
                                <input
                                    type="number" min="1" max="999" value={delay}
                                    onChange={(e) => { setDelay(Number(e.target.value)); markDirty(); }}
                                    className="flex-1 px-3 py-2.5 rounded-xl bg-foreground/[0.04] border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-blue-500/30 transition-all"
                                />
                                <SelectInput
                                    value={delayUnit}
                                    onChange={(v) => { setDelayUnit(v); markDirty(); }}
                                    options={[
                                        { value: 'seconds', label: 'Segundos' },
                                        { value: 'minutes', label: 'Minutos' },
                                        { value: 'hours', label: 'Horas' },
                                    ]}
                                />
                            </div>
                        </div>
                        <div className="p-3 rounded-xl bg-orange-500/5 border border-orange-500/10">
                            <p className="text-[10px] text-orange-400 font-medium flex items-center gap-1">
                                <Timer className="w-3 h-3" />
                                O fluxo pausará por {delay} {delayUnit === 'seconds' ? 'segundo(s)' : delayUnit === 'minutes' ? 'minuto(s)' : 'hora(s)'}
                            </p>
                        </div>
                    </div>
                )}

                {canEdit && d.nodeType === 'image-detect' && (
                    <div className="space-y-4">
                        <SectionHeader icon={ScanLine} title="Detecção de Imagem" />
                        <div>
                            <FieldLabel>Confiança mínima: {visionConfidence.toFixed(0)}%</FieldLabel>
                            <div className="flex items-center gap-3">
                                <input
                                    type="range" min="30" max="95" value={visionConfidence}
                                    onChange={(e) => { setVisionConfidence(Number(e.target.value)); markDirty(); }}
                                    className="flex-1 accent-cyan-500 h-2"
                                />
                                <span className="text-xs font-mono text-foreground/50 w-10 text-right">{visionConfidence.toFixed(0)}%</span>
                            </div>
                            <p className="text-[10px] text-foreground/30 mt-1">Confiança do Gemini Vision para classificar como receita</p>
                        </div>
                        <Toggle value={autoRoute} onChange={(v) => { setAutoRoute(v); markDirty(); }} label="Roteamento automático para comercial" />
                        <div className="p-3 rounded-xl bg-cyan-500/5 border border-cyan-500/10">
                            <p className="text-[10px] text-cyan-400 font-medium flex items-center gap-1 mb-1">
                                <ScanLine className="w-3 h-3" />
                                Gemini Vision OCR
                            </p>
                            <p className="text-[10px] text-foreground/40 leading-relaxed">
                                Imagens enviadas são analisadas automaticamente. Receitas identificadas são encaminhadas ao fluxo comercial.
                            </p>
                        </div>
                    </div>
                )}

                {canEdit && d.nodeType === 'buttons' && (
                    <div className="space-y-4">
                        <SectionHeader icon={MousePointerClick} title="Botões Interativos" />
                        <div className="p-3 rounded-xl bg-purple-500/5 border border-purple-500/10">
                            <p className="text-[10px] text-purple-400 font-medium flex items-center gap-1 mb-1">
                                <Smartphone className="w-3 h-3" />
                                WhatsApp Reply Buttons
                            </p>
                            <p className="text-[10px] text-foreground/40 leading-relaxed">
                                Máximo 3 botões. Cada botão pode direcionar para um caminho diferente no fluxo. Conecte a saída de cada botão a um nó específico.
                            </p>
                        </div>

                        <div>
                            <FieldLabel>Cabeçalho (opcional)</FieldLabel>
                            <TextInput value={buttonHeader} onChange={(v) => { setButtonHeader(v); markDirty(); }} placeholder="Título da mensagem" />
                            <p className="text-[10px] text-foreground/30 mt-1">Máx. 60 caracteres</p>
                        </div>

                        <div>
                            <FieldLabel>Mensagem Principal</FieldLabel>
                            <TextArea
                                value={buttonMessage}
                                onChange={(v) => { setButtonMessage(v); markDirty(); }}
                                placeholder="Escolha uma das opções abaixo:"
                                rows={3}
                            />
                            <p className="text-[10px] text-foreground/30 mt-1">Use {'{{nome}}'} para o nome do contato. Máx. 1024 caracteres.</p>
                        </div>

                        <div>
                            <FieldLabel>Rodapé (opcional)</FieldLabel>
                            <TextInput value={buttonFooter} onChange={(v) => { setButtonFooter(v); markDirty(); }} placeholder="Ex: Sua Empresa" />
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <FieldLabel>Botões ({buttons.length}/3)</FieldLabel>
                                {buttons.length < 3 && (
                                    <button
                                        onClick={() => {
                                            const newBtn = { id: `btn-${Date.now()}`, label: '', emoji: '' };
                                            setButtons([...buttons, newBtn]);
                                            markDirty();
                                        }}
                                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-purple-500/10 text-purple-400 text-[10px] font-semibold hover:bg-purple-500/20 transition-colors"
                                    >
                                        <Plus className="w-3 h-3" />
                                        Adicionar
                                    </button>
                                )}
                            </div>
                            <div className="space-y-2">
                                {buttons.map((btn, idx) => (
                                    <div key={btn.id} className="group flex items-center gap-2 p-2.5 rounded-xl bg-foreground/[0.03] border border-foreground/10">
                                        <span className="text-[10px] text-foreground/30 font-bold w-4 shrink-0">{idx + 1}</span>
                                        <input
                                            value={btn.emoji}
                                            onChange={(e) => {
                                                const updated = [...buttons];
                                                updated[idx] = { ...updated[idx], emoji: e.target.value };
                                                setButtons(updated);
                                                markDirty();
                                            }}
                                            placeholder="😊"
                                            className="w-10 px-1.5 py-1.5 rounded-lg bg-foreground/[0.04] border border-foreground/10 text-center text-sm focus:outline-none focus:ring-1 focus:ring-purple-500/30 transition-all"
                                            maxLength={2}
                                        />
                                        <input
                                            value={btn.label}
                                            onChange={(e) => {
                                                const updated = [...buttons];
                                                updated[idx] = { ...updated[idx], label: e.target.value.slice(0, 20) };
                                                setButtons(updated);
                                                markDirty();
                                            }}
                                            placeholder={`Botão ${idx + 1}`}
                                            className="flex-1 px-2.5 py-1.5 rounded-lg bg-foreground/[0.04] border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-purple-500/30 placeholder:text-foreground/20 transition-all"
                                            maxLength={20}
                                        />
                                        <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                            {idx > 0 && (
                                                <button
                                                    onClick={() => {
                                                        const updated = [...buttons];
                                                        [updated[idx - 1], updated[idx]] = [updated[idx], updated[idx - 1]];
                                                        setButtons(updated);
                                                        markDirty();
                                                    }}
                                                    className="p-1 rounded hover:bg-foreground/10 text-foreground/30"
                                                >
                                                    <ChevronUp className="w-3 h-3" />
                                                </button>
                                            )}
                                            {idx < buttons.length - 1 && (
                                                <button
                                                    onClick={() => {
                                                        const updated = [...buttons];
                                                        [updated[idx], updated[idx + 1]] = [updated[idx + 1], updated[idx]];
                                                        setButtons(updated);
                                                        markDirty();
                                                    }}
                                                    className="p-1 rounded hover:bg-foreground/10 text-foreground/30"
                                                >
                                                    <ChevronDown className="w-3 h-3" />
                                                </button>
                                            )}
                                            <button
                                                onClick={() => {
                                                    setButtons(buttons.filter((_, i) => i !== idx));
                                                    markDirty();
                                                }}
                                                className="p-1 rounded hover:bg-red-500/10 text-foreground/30 hover:text-red-400"
                                            >
                                                <Trash2 className="w-3 h-3" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                                {buttons.length === 0 && (
                                    <div className="text-center py-6 text-foreground/20 text-[11px]">
                                        Nenhum botão adicionado. Clique em &quot;Adicionar&quot; para criar.
                                    </div>
                                )}
                            </div>
                            <p className="text-[10px] text-foreground/30 mt-1">Cada botão máx. 20 caracteres. Conecte a saída lateral de cada botão ao próximo nó.</p>
                        </div>

                        {buttons.length > 0 && (
                            <div>
                                <FieldLabel>Prévia no WhatsApp</FieldLabel>
                                <div className="bg-[#0b141a] rounded-2xl p-4 border border-foreground/10">
                                    <div className="bg-[#1f2c34] rounded-xl p-3 max-w-[260px]">
                                        {buttonHeader && (
                                            <p className="text-[13px] text-white/90 font-semibold mb-1">{buttonHeader}</p>
                                        )}
                                        <p className="text-[13px] text-white/80 leading-relaxed">
                                            {buttonMessage || 'Mensagem principal aqui...'}
                                        </p>
                                        {buttonFooter && (
                                            <p className="text-[11px] text-white/40 mt-2">{buttonFooter}</p>
                                        )}
                                        <div className="mt-3 space-y-1.5 border-t border-white/10 pt-3">
                                            {buttons.map((btn) => (
                                                <div
                                                    key={btn.id}
                                                    className="w-full py-2 px-3 rounded-lg bg-[#2a3942] text-center text-[13px] text-[#00a884] font-medium"
                                                >
                                                    {btn.emoji && <span className="mr-1.5">{btn.emoji}</span>}
                                                    {btn.label || 'Botão'}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {canEdit && d.nodeType === 'list-menu' && (
                    <div className="space-y-4">
                        <SectionHeader icon={List} title="Lista de Opções" />
                        <div className="p-3 rounded-xl bg-teal-500/5 border border-teal-500/10">
                            <p className="text-[10px] text-teal-400 font-medium flex items-center gap-1 mb-1">
                                <Smartphone className="w-3 h-3" />
                                WhatsApp Interactive List
                            </p>
                            <p className="text-[10px] text-foreground/40 leading-relaxed">
                                Máximo 10 opções. O cliente seleciona de uma lista expandível. Cada opção pode direcionar para um caminho diferente.
                            </p>
                        </div>

                        <div>
                            <FieldLabel>Cabeçalho</FieldLabel>
                            <TextInput value={listHeader} onChange={(v) => { setListHeader(v); markDirty(); }} placeholder="Selecione um departamento" />
                        </div>

                        <div>
                            <FieldLabel>Mensagem Principal</FieldLabel>
                            <TextArea
                                value={listBody}
                                onChange={(v) => { setListBody(v); markDirty(); }}
                                placeholder="Veja nossas opções de atendimento:"
                                rows={3}
                            />
                        </div>

                        <div>
                            <FieldLabel>Texto do Botão</FieldLabel>
                            <TextInput value={listButtonLabel} onChange={(v) => { setListButtonLabel(v.slice(0, 20)); markDirty(); }} placeholder="Ver opções" />
                            <p className="text-[10px] text-foreground/30 mt-1">Máx. 20 caracteres</p>
                        </div>

                        <div>
                            <div className="flex items-center justify-between mb-2">
                                <FieldLabel>Itens da Lista ({listRows.length}/10)</FieldLabel>
                                {listRows.length < 10 && (
                                    <button
                                        onClick={() => {
                                            const newRow = { id: `row-${Date.now()}`, title: '', description: '' };
                                            setListRows([...listRows, newRow]);
                                            markDirty();
                                        }}
                                        className="flex items-center gap-1 px-2 py-1 rounded-lg bg-teal-500/10 text-teal-400 text-[10px] font-semibold hover:bg-teal-500/20 transition-colors"
                                    >
                                        <Plus className="w-3 h-3" />
                                        Adicionar
                                    </button>
                                )}
                            </div>
                            <div className="space-y-2">
                                {listRows.map((row, idx) => (
                                    <div key={row.id} className="group p-2.5 rounded-xl bg-foreground/[0.03] border border-foreground/10 space-y-1.5">
                                        <div className="flex items-center gap-2">
                                            <span className="text-[10px] text-foreground/30 font-bold w-4 shrink-0">{idx + 1}</span>
                                            <input
                                                value={row.title}
                                                onChange={(e) => {
                                                    const updated = [...listRows];
                                                    updated[idx] = { ...updated[idx], title: e.target.value.slice(0, 24) };
                                                    setListRows(updated);
                                                    markDirty();
                                                }}
                                                placeholder={`Opção ${idx + 1}`}
                                                className="flex-1 px-2.5 py-1.5 rounded-lg bg-foreground/[0.04] border border-foreground/10 text-sm text-foreground focus:outline-none focus:ring-1 focus:ring-teal-500/30 placeholder:text-foreground/20 transition-all"
                                                maxLength={24}
                                            />
                                            <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                                                {idx > 0 && (
                                                    <button
                                                        onClick={() => {
                                                            const updated = [...listRows];
                                                            [updated[idx - 1], updated[idx]] = [updated[idx], updated[idx - 1]];
                                                            setListRows(updated);
                                                            markDirty();
                                                        }}
                                                        className="p-1 rounded hover:bg-foreground/10 text-foreground/30"
                                                    >
                                                        <ChevronUp className="w-3 h-3" />
                                                    </button>
                                                )}
                                                {idx < listRows.length - 1 && (
                                                    <button
                                                        onClick={() => {
                                                            const updated = [...listRows];
                                                            [updated[idx], updated[idx + 1]] = [updated[idx + 1], updated[idx]];
                                                            setListRows(updated);
                                                            markDirty();
                                                        }}
                                                        className="p-1 rounded hover:bg-foreground/10 text-foreground/30"
                                                    >
                                                        <ChevronDown className="w-3 h-3" />
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => {
                                                        setListRows(listRows.filter((_, i) => i !== idx));
                                                        markDirty();
                                                    }}
                                                    className="p-1 rounded hover:bg-red-500/10 text-foreground/30 hover:text-red-400"
                                                >
                                                    <Trash2 className="w-3 h-3" />
                                                </button>
                                            </div>
                                        </div>
                                        <input
                                            value={row.description}
                                            onChange={(e) => {
                                                const updated = [...listRows];
                                                updated[idx] = { ...updated[idx], description: e.target.value.slice(0, 72) };
                                                setListRows(updated);
                                                markDirty();
                                            }}
                                            placeholder="Descrição breve..."
                                            className="w-full ml-6 px-2.5 py-1 rounded-lg bg-foreground/[0.02] border border-foreground/5 text-[11px] text-foreground/50 focus:outline-none focus:ring-1 focus:ring-teal-500/20 placeholder:text-foreground/15 transition-all"
                                            maxLength={72}
                                        />
                                    </div>
                                ))}
                                {listRows.length === 0 && (
                                    <div className="text-center py-6 text-foreground/20 text-[11px]">
                                        Nenhum item adicionado. Clique em &quot;Adicionar&quot; para criar.
                                    </div>
                                )}
                            </div>
                        </div>

                        {listRows.length > 0 && (
                            <div>
                                <FieldLabel>Prévia no WhatsApp</FieldLabel>
                                <div className="bg-[#0b141a] rounded-2xl p-4 border border-foreground/10">
                                    <div className="bg-[#1f2c34] rounded-xl p-3 max-w-[260px]">
                                        {listHeader && (
                                            <p className="text-[13px] text-white/90 font-semibold mb-1">{listHeader}</p>
                                        )}
                                        <p className="text-[13px] text-white/80 leading-relaxed">
                                            {listBody || 'Mensagem principal aqui...'}
                                        </p>
                                        <div className="mt-3 border-t border-white/10 pt-3">
                                            <div className="w-full py-2 px-3 rounded-lg bg-[#2a3942] text-center text-[13px] text-[#00a884] font-medium flex items-center justify-center gap-1.5">
                                                <List className="w-4 h-4" />
                                                {listButtonLabel || 'Ver opções'}
                                            </div>
                                        </div>
                                        <div className="mt-2 space-y-1">
                                            {listRows.slice(0, 3).map((row) => (
                                                <div key={row.id} className="px-3 py-1.5 rounded-lg bg-white/5">
                                                    <p className="text-[11px] text-white/70 font-medium">{row.title || 'Opção'}</p>
                                                    {row.description && (
                                                        <p className="text-[10px] text-white/40">{row.description}</p>
                                                    )}
                                                </div>
                                            ))}
                                            {listRows.length > 3 && (
                                                <p className="text-[10px] text-white/30 text-center">+{listRows.length - 3} mais opções</p>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {canEdit && d.nodeType === 'handoff' && (
                    <div className="space-y-4">
                        <SectionHeader icon={UserCheck} title="Transferência Humana" />
                        <div>
                            <FieldLabel>Mensagem de Transferência</FieldLabel>
                            <TextArea
                                value={transferMessage}
                                onChange={(v) => { setTransferMessage(v); markDirty(); }}
                                placeholder="Vou transferir você para um atendente especializado..."
                            />
                        </div>
                        <div className="p-3 rounded-xl bg-red-500/5 border border-red-500/10">
                            <p className="text-[10px] text-red-400 font-medium flex items-center gap-1">
                                <UserCheck className="w-3 h-3" />
                                Conversa transferida para atendente humano
                            </p>
                        </div>
                    </div>
                )}

                {!canEdit && d.nodeType === 'commercial-state' && (
                    <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/10">
                        <p className="text-[10px] text-blue-400 font-medium flex items-center gap-1">
                            <ShoppingCart className="w-3 h-3" />
                            Estado do fluxo comercial (somente leitura)
                        </p>
                    </div>
                )}

                {!canEdit && d.nodeType === 'trigger' && (
                    <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/10">
                        <p className="text-[11px] text-foreground/50 leading-relaxed">
                            Ponto de entrada — toda mensagem WhatsApp inicia aqui. Não editável.
                        </p>
                    </div>
                )}

                {config.description && (
                    <div className="p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                        <p className="text-[11px] text-foreground/50 leading-relaxed">{config.description}</p>
                    </div>
                )}

                <div className="pt-3 border-t border-foreground/5">
                    <p className="text-[10px] text-foreground/25">
                        ID: <code className="text-foreground/35 font-mono">{node.id}</code>
                    </p>
                </div>
            </div>
        </div>
    );
}
