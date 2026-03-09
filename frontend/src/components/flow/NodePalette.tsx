'use client';

import { memo, useState, useMemo } from 'react';
import {
    Bot, GitBranch, Building2, UserCheck, MessageSquare,
    HelpCircle, ShoppingCart, ScanLine, GripVertical,
    Reply, Timer, Image, MessageCircle, MousePointerClick, List,
    Search, ChevronDown, ChevronRight, X,
} from 'lucide-react';
import { cn } from '@/lib/utils';

export interface PaletteItem {
    type: string;
    nodeType: string;
    label: string;
    icon: string;
    color: string;
    subtitle: string;
    defaultConfig?: Record<string, any>;
}

interface PaletteSection {
    title: string;
    items: PaletteItem[];
}

const PALETTE_SECTIONS: PaletteSection[] = [
    {
        title: 'Triagem & Roteamento',
        items: [
            {
                type: 'intent-rule',
                nodeType: 'condition',
                label: 'Regra de Intenção',
                icon: 'GitBranch',
                color: 'amber',
                subtitle: 'Classificar intenção do cliente',
                defaultConfig: { intentName: '', keywords: '', autoAssign: false },
            },
            {
                type: 'department',
                nodeType: 'department',
                label: 'Departamento',
                icon: 'Building2',
                color: 'blue',
                subtitle: 'Encaminhar para departamento',
                defaultConfig: { intentName: '', keywords: '', autoAssign: false },
            },
            {
                type: 'handoff',
                nodeType: 'handoff',
                label: 'Transferência Humana',
                icon: 'UserCheck',
                color: 'red',
                subtitle: 'Transferir para atendente',
                defaultConfig: {},
            },
        ],
    },
    {
        title: 'Respostas & Mensagens',
        items: [
            {
                type: 'response',
                nodeType: 'response',
                label: 'Resposta Automática',
                icon: 'Reply',
                color: 'green',
                subtitle: 'Enviar mensagem de texto',
                defaultConfig: { message: '', delay: 0, type: 'text' },
            },
            {
                type: 'buttons',
                nodeType: 'buttons',
                label: 'Botões Interativos',
                icon: 'MousePointerClick',
                color: 'purple',
                subtitle: 'Até 3 botões com roteamento',
                defaultConfig: { buttons: [], bodyText: '', headerText: '', footerText: '' },
            },
            {
                type: 'list-menu',
                nodeType: 'list-menu',
                label: 'Lista de Opções',
                icon: 'List',
                color: 'teal',
                subtitle: 'Menu expansível até 10 itens',
                defaultConfig: { rows: [], headerText: '', bodyText: '', buttonLabel: 'Ver opções' },
            },
        ],
    },
    {
        title: 'Avançado',
        items: [
            {
                type: 'timer',
                nodeType: 'timer',
                label: 'Temporizador',
                icon: 'Timer',
                color: 'orange',
                subtitle: 'Aguardar antes de continuar',
                defaultConfig: { delay: 5, unit: 'minutes' },
            },
            {
                type: 'image-detect',
                nodeType: 'image-detect',
                label: 'Detecção de Imagem',
                icon: 'Image',
                color: 'cyan',
                subtitle: 'Analisar imagem via Gemini Vision',
                defaultConfig: { confidenceThreshold: 0.6, autoRoute: true },
            },
        ],
    },
];

const ICONS: Record<string, React.ElementType> = {
    Bot, GitBranch, Building2, UserCheck, MessageSquare,
    HelpCircle, ShoppingCart, ScanLine, Reply, Timer,
    Image, MessageCircle, MousePointerClick, List,
};

const COLOR_ICON: Record<string, string> = {
    amber: 'text-amber-400',
    blue: 'text-blue-400',
    red: 'text-red-400',
    violet: 'text-violet-400',
    green: 'text-green-400',
    cyan: 'text-cyan-400',
    orange: 'text-orange-400',
    teal: 'text-teal-400',
    purple: 'text-purple-400',
};

const COLOR_BG: Record<string, string> = {
    amber: 'bg-amber-500/10',
    blue: 'bg-blue-500/10',
    red: 'bg-red-500/10',
    violet: 'bg-violet-500/10',
    green: 'bg-green-500/10',
    cyan: 'bg-cyan-500/10',
    orange: 'bg-orange-500/10',
    teal: 'bg-teal-500/10',
    purple: 'bg-purple-500/10',
};

function NodePalette({ onAddNode }: { onAddNode: (item: PaletteItem) => void }) {
    const [search, setSearch] = useState('');
    const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

    const filteredSections = useMemo(() => {
        if (!search.trim()) return PALETTE_SECTIONS;
        const q = search.toLowerCase();
        return PALETTE_SECTIONS.map((section) => ({
            ...section,
            items: section.items.filter(
                (item) =>
                    item.label.toLowerCase().includes(q) ||
                    item.subtitle.toLowerCase().includes(q) ||
                    item.type.toLowerCase().includes(q)
            ),
        })).filter((section) => section.items.length > 0);
    }, [search]);

    const totalItems = PALETTE_SECTIONS.reduce((sum, s) => sum + s.items.length, 0);

    return (
        <div className="flex flex-col h-full min-h-0">
            <div className="relative mb-3 shrink-0">
                <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-foreground/30 pointer-events-none" />
                <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={`Buscar ${totalItems} componentes...`}
                    className="w-full pl-8 pr-8 py-2 rounded-lg bg-foreground/[0.03] border border-foreground/8 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-blue-500/30 focus:border-blue-500/30 placeholder:text-foreground/25 transition-all"
                />
                {search && (
                    <button
                        onClick={() => setSearch('')}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:bg-foreground/5 text-foreground/30"
                    >
                        <X className="w-3 h-3" />
                    </button>
                )}
            </div>

            <div className="flex-1 min-h-0 overflow-y-auto overflow-x-hidden palette-scroll">
                <div className="space-y-3">
                    {filteredSections.map((section) => {
                        const isCollapsed = collapsed[section.title] && !search;

                        return (
                            <div key={section.title}>
                                <button
                                    onClick={() => setCollapsed((prev) => ({ ...prev, [section.title]: !prev[section.title] }))}
                                    className="w-full flex items-center justify-between px-0.5 mb-1.5 group"
                                >
                                    <span className="text-[10px] text-foreground/35 font-semibold uppercase tracking-wider group-hover:text-foreground/50 transition-colors">
                                        {section.title}
                                    </span>
                                    <div className="flex items-center gap-1">
                                        <span className="text-[9px] text-foreground/20 tabular-nums">{section.items.length}</span>
                                        {isCollapsed ? (
                                            <ChevronRight className="w-3 h-3 text-foreground/20" />
                                        ) : (
                                            <ChevronDown className="w-3 h-3 text-foreground/20" />
                                        )}
                                    </div>
                                </button>

                                {!isCollapsed && (
                                    <div className="space-y-1">
                                        {section.items.map((item) => {
                                            const Icon = ICONS[item.icon] || MessageSquare;
                                            const iconColor = COLOR_ICON[item.color] || 'text-blue-400';
                                            const bgColor = COLOR_BG[item.color] || 'bg-blue-500/10';

                                            return (
                                                <button
                                                    key={item.type}
                                                    onClick={() => onAddNode(item)}
                                                    draggable
                                                    onDragStart={(e) => {
                                                        e.dataTransfer.setData('application/flownode', JSON.stringify(item));
                                                        e.dataTransfer.effectAllowed = 'move';
                                                    }}
                                                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-lg border border-transparent hover:border-foreground/8 hover:bg-foreground/[0.03] transition-all cursor-grab active:cursor-grabbing group/item"
                                                >
                                                    <div className={cn("p-1.5 rounded-md shrink-0", bgColor)}>
                                                        <Icon className={cn("w-3.5 h-3.5", iconColor)} />
                                                    </div>
                                                    <div className="text-left flex-1 min-w-0">
                                                        <p className="text-[12px] font-medium text-foreground/80 leading-tight">{item.label}</p>
                                                        <p className="text-[10px] text-foreground/35 leading-tight mt-0.5 truncate">{item.subtitle}</p>
                                                    </div>
                                                    <GripVertical className="w-3 h-3 text-foreground/10 group-hover/item:text-foreground/25 shrink-0 transition-colors" />
                                                </button>
                                            );
                                        })}
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {filteredSections.length === 0 && (
                        <div className="text-center py-8">
                            <Search className="w-5 h-5 text-foreground/10 mx-auto mb-2" />
                            <p className="text-[11px] text-foreground/25">Nenhum resultado</p>
                            <button
                                onClick={() => setSearch('')}
                                className="text-[10px] text-blue-400/70 hover:text-blue-400 mt-1 transition-colors"
                            >
                                Limpar busca
                            </button>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}

export default memo(NodePalette);
