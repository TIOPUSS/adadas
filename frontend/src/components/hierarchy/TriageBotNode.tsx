'use client';

import { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { Filter, GripVertical, Settings, Trash2, Edit2, Target, ListChecks, ArrowRightLeft, UserPlus, UserCheck } from 'lucide-react';

interface TriageBotData {
    label: string;
    status?: 'active' | 'inactive';
    objectivePreview?: string;
    questionsCount?: number;
    routesCount?: number;
    newClientRule?: boolean;
    onConfigure?: (id: string) => void;
    onDelete?: (id: string) => void;
    onEdit?: (id: string) => void;
}

function TriageBotNode({ id, data, selected }: NodeProps) {
    const nodeData = data as unknown as TriageBotData;
    const hasNewClientRule = nodeData.newClientRule !== false;

    return (
        <div className={`
            relative group min-w-[220px] max-w-[260px] rounded-xl
            bg-gradient-to-br from-blue-500/20 to-orange-600/10
            backdrop-blur-xl border-2 border-blue-500/50
            shadow-lg shadow-blue-500/10
            transition-all duration-200
            ${selected ? 'ring-2 ring-brand-gold ring-offset-2 ring-offset-background shadow-blue-500/20' : ''}
        `}>
            <Handle
                type="target"
                position={Position.Top}
                className="!w-3 !h-3 !bg-blue-500 !border-2 !border-background"
            />

            <div className="px-4 py-3">
                <div className="flex items-center gap-3">
                    <div className="relative p-2 rounded-lg bg-blue-500/30">
                        <Filter className="w-5 h-5 text-blue-400" />
                        <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-background ${nodeData.status === 'active' ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-[10px] text-foreground/50 font-medium uppercase tracking-wider flex items-center gap-1">
                            <Target className="w-3 h-3 text-blue-400" />
                            Bot Triagem
                        </p>
                        <h3 className="font-bold text-foreground text-sm truncate">{nodeData.label}</h3>
                    </div>
                    <div className="drag-handle cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity">
                        <GripVertical className="w-4 h-4 text-foreground/40" />
                    </div>
                </div>

                {hasNewClientRule && (
                    <div className="mt-2 p-1.5 rounded-lg bg-gradient-to-r from-emerald-500/10 to-blue-500/10 border border-emerald-500/20 flex items-center gap-2">
                        <div className="flex items-center gap-1">
                            <UserPlus className="w-3 h-3 text-emerald-400" />
                            <span className="text-[9px] font-semibold text-emerald-400">Novo</span>
                        </div>
                        <span className="text-[9px] text-foreground/30">|</span>
                        <div className="flex items-center gap-1">
                            <UserCheck className="w-3 h-3 text-blue-400" />
                            <span className="text-[9px] font-semibold text-blue-400">Existente</span>
                            <span className="text-[8px] text-foreground/40 ml-0.5">segue fluxo</span>
                        </div>
                    </div>
                )}

                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                    {nodeData.objectivePreview && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-blue-500/20 text-blue-400 font-medium truncate max-w-[160px]">
                            <Target className="w-2.5 h-2.5 inline mr-0.5" />
                            {nodeData.objectivePreview}
                        </span>
                    )}
                    {(nodeData.questionsCount ?? 0) > 0 && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-foreground/10 text-foreground/50 font-medium">
                            <ListChecks className="w-2.5 h-2.5 inline mr-0.5" />
                            {nodeData.questionsCount} perguntas
                        </span>
                    )}
                    {(nodeData.routesCount ?? 0) > 0 && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-foreground/10 text-foreground/50 font-medium">
                            <ArrowRightLeft className="w-2.5 h-2.5 inline mr-0.5" />
                            {nodeData.routesCount} rotas
                        </span>
                    )}
                </div>
            </div>

            <div className="absolute -top-2 -right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                    onClick={() => nodeData.onConfigure?.(id)}
                    className="p-1.5 rounded-full bg-blue-500 text-white hover:bg-blue-600 transition-colors shadow-lg"
                >
                    <Settings className="w-3 h-3" />
                </button>
                <button
                    onClick={() => nodeData.onEdit?.(id)}
                    className="p-1.5 rounded-full bg-blue-500 text-white hover:bg-blue-600 transition-colors shadow-lg"
                >
                    <Edit2 className="w-3 h-3" />
                </button>
                <button
                    onClick={() => nodeData.onDelete?.(id)}
                    className="p-1.5 rounded-full bg-red-500 text-white hover:bg-red-600 transition-colors shadow-lg"
                >
                    <Trash2 className="w-3 h-3" />
                </button>
            </div>

            <Handle
                type="source"
                position={Position.Bottom}
                className="!w-3 !h-3 !bg-blue-500 !border-2 !border-background"
            />
        </div>
    );
}

export default memo(TriageBotNode);
