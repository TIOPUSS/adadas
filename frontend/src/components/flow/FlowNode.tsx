'use client';

import { memo } from 'react';
import { Handle, Position, type NodeProps } from '@xyflow/react';
import {
    MessageSquare, Bot, GitBranch, Building2, UserCheck, ShoppingCart,
    HelpCircle, FileText, ScanLine, Calculator, FileSpreadsheet,
    MessageCircle, Percent, TrendingUp, Truck, CreditCard, CheckCircle,
    Package, ArrowLeftRight, Zap, Brain, Timer, Reply, Image,
    MousePointerClick, List,
} from 'lucide-react';

const ICONS: Record<string, React.ElementType> = {
    MessageSquare, Bot, GitBranch, Building2, UserCheck, ShoppingCart,
    HelpCircle, FileText, ScanLine, Calculator, FileSpreadsheet,
    MessageCircle, Percent, TrendingUp, Truck, CreditCard, CheckCircle,
    Package, ArrowLeftRight, Zap, Brain, Timer, Reply, Image,
    MousePointerClick, List,
};

const HANDLE_COLORS: Record<string, string> = {
    emerald: '#10b981', violet: '#8b5cf6', amber: '#f59e0b',
    blue: '#3b82f6', cyan: '#06b6d4', green: '#22c55e',
    red: '#ef4444', orange: '#f97316', purple: '#a855f7',
    teal: '#14b8a6', indigo: '#6366f1',
};

const COLORS: Record<string, { bg: string; border: string; borderSelected: string; icon: string }> = {
    emerald: { bg: 'bg-background', border: 'border-emerald-500/25', borderSelected: 'border-emerald-400', icon: 'text-emerald-400 bg-emerald-500/15' },
    violet: { bg: 'bg-background', border: 'border-violet-500/25', borderSelected: 'border-violet-400', icon: 'text-violet-400 bg-violet-500/15' },
    amber: { bg: 'bg-background', border: 'border-amber-500/25', borderSelected: 'border-amber-400', icon: 'text-amber-400 bg-amber-500/15' },
    blue: { bg: 'bg-background', border: 'border-blue-500/25', borderSelected: 'border-blue-400', icon: 'text-blue-400 bg-blue-500/15' },
    cyan: { bg: 'bg-background', border: 'border-cyan-500/25', borderSelected: 'border-cyan-400', icon: 'text-cyan-400 bg-cyan-500/15' },
    green: { bg: 'bg-background', border: 'border-green-500/25', borderSelected: 'border-green-400', icon: 'text-green-400 bg-green-500/15' },
    red: { bg: 'bg-background', border: 'border-red-500/25', borderSelected: 'border-red-400', icon: 'text-red-400 bg-red-500/15' },
    orange: { bg: 'bg-background', border: 'border-orange-500/25', borderSelected: 'border-orange-400', icon: 'text-orange-400 bg-orange-500/15' },
    purple: { bg: 'bg-background', border: 'border-purple-500/25', borderSelected: 'border-purple-400', icon: 'text-purple-400 bg-purple-500/15' },
    teal: { bg: 'bg-background', border: 'border-teal-500/25', borderSelected: 'border-teal-400', icon: 'text-teal-400 bg-teal-500/15' },
    indigo: { bg: 'bg-background', border: 'border-indigo-500/25', borderSelected: 'border-indigo-400', icon: 'text-indigo-400 bg-indigo-500/15' },
};

const TYPE_LABELS: Record<string, string> = {
    trigger: 'Gatilho',
    'ai-bot': 'Agente IA',
    condition: 'Condição',
    commercial: 'Comercial',
    'commercial-state': 'Estado',
    department: 'Departamento',
    handoff: 'Transferência',
    response: 'Resposta',
    timer: 'Temporizador',
    'image-detect': 'Detecção Imagem',
    buttons: 'Botões',
    'list-menu': 'Lista',
};

function FlowNodeComponent({ data, selected }: NodeProps) {
    const d = data as Record<string, any>;
    const color = COLORS[d.color] || COLORS.blue;
    const IconComponent = ICONS[d.icon] || MessageSquare;
    const typeLabel = TYPE_LABELS[d.nodeType] || d.nodeType;
    const isActive = d.active !== false;
    const handleColor = HANDLE_COLORS[d.color] || '#3b82f6';
    const config = d.config || {};

    const hasButtons = d.nodeType === 'buttons' && Array.isArray(config.buttons) && config.buttons.length > 0;
    const hasListRows = d.nodeType === 'list-menu' && Array.isArray(config.rows) && config.rows.length > 0;
    const dynamicOutputs = hasButtons ? config.buttons : hasListRows ? config.rows : null;

    return (
        <div
            className={`
                relative group w-[240px] rounded-xl
                ${color.bg} border
                ${selected ? `${color.borderSelected} shadow-lg ring-1 ring-blue-400/20` : color.border}
                ${!isActive ? 'opacity-40' : ''}
                transition-all duration-150
            `}
            style={{ boxShadow: selected ? undefined : '0 1px 3px rgba(0,0,0,0.06)' }}
        >
            <Handle
                type="target"
                position={Position.Top}
                className="!w-2 !h-2 !border-[1.5px] !border-background !-top-[4px]"
                style={{ background: handleColor }}
            />

            <div className="px-3.5 py-3">
                <div className="flex items-center gap-2.5">
                    <div className={`p-1.5 rounded-lg ${color.icon} shrink-0`}>
                        <IconComponent className="w-4 h-4" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                            <span className="text-[9px] text-foreground/30 font-semibold uppercase tracking-wider leading-none">
                                {typeLabel}
                            </span>
                        </div>
                        <h3 className="font-semibold text-foreground text-[13px] truncate leading-tight">{d.label}</h3>
                    </div>
                </div>
                {d.subtitle && (
                    <p className="text-[10px] text-foreground/40 mt-1.5 leading-snug line-clamp-2 pl-[34px]">{d.subtitle}</p>
                )}

                {dynamicOutputs && (
                    <div className="mt-2.5 space-y-0.5 border-t border-foreground/6 pt-2">
                        {dynamicOutputs.map((item: any, idx: number) => (
                            <div
                                key={item.id || idx}
                                className="relative flex items-center gap-1.5 px-2 py-1 rounded-md bg-foreground/[0.02] text-[10px]"
                            >
                                {item.emoji && <span className="text-xs leading-none">{item.emoji}</span>}
                                <span className="text-foreground/60 font-medium truncate flex-1">
                                    {item.label || item.title || `Opção ${idx + 1}`}
                                </span>
                                <Handle
                                    type="source"
                                    position={Position.Right}
                                    id={item.id || `btn-${idx}`}
                                    className="!w-2 !h-2 !border-[1.5px] !border-background !right-[-12px]"
                                    style={{ background: handleColor, position: 'absolute', top: '50%', transform: 'translateY(-50%)' }}
                                />
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {!dynamicOutputs && (
                <Handle
                    type="source"
                    position={Position.Bottom}
                    className="!w-2 !h-2 !border-[1.5px] !border-background !-bottom-[4px]"
                    style={{ background: handleColor }}
                />
            )}

            {dynamicOutputs && (
                <Handle
                    type="source"
                    position={Position.Bottom}
                    id="default"
                    className="!w-2 !h-2 !border-[1.5px] !border-background !-bottom-[4px] !opacity-40"
                    style={{ background: handleColor }}
                />
            )}
        </div>
    );
}

export default memo(FlowNodeComponent);
