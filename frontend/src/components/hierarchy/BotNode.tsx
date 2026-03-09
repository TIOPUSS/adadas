'use client';

import { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { Bot, GripVertical, Settings, Zap, Trash2, Edit2, Shield, Globe, Brain } from 'lucide-react';

interface BotData {
    label: string;
    personality?: string;
    status?: 'active' | 'inactive';
    language?: string;
    confidentialityLevel?: string;
    onConfigure?: (id: string) => void;
    onDelete?: (id: string) => void;
    onEdit?: (id: string) => void;
}

function BotNode({ id, data, selected }: NodeProps) {
    const nodeData = data as unknown as BotData;

    const personalityLabels: Record<string, string> = {
        formal: 'Formal',
        empathetic: 'Empático',
        sales: 'Vendedor',
        technical: 'Técnico',
    };

    const personalityColors: Record<string, string> = {
        formal: 'bg-blue-500/20 text-blue-400',
        empathetic: 'bg-pink-500/20 text-pink-400',
        sales: 'bg-blue-500/20 text-blue-400',
        technical: 'bg-cyan-500/20 text-cyan-400',
    };

    const confidentialityIcons: Record<string, string> = {
        low: 'text-gray-400',
        standard: 'text-emerald-400',
        high: 'text-blue-400',
        restricted: 'text-red-400',
    };

    return (
        <div className={`
            relative group min-w-[220px] max-w-[260px] rounded-xl
            bg-gradient-to-br from-violet-500/20 to-purple-600/10
            backdrop-blur-xl border-2 border-violet-500/50
            shadow-lg shadow-violet-500/10
            transition-all duration-200
            ${selected ? 'ring-2 ring-brand-gold ring-offset-2 ring-offset-background shadow-violet-500/20' : ''}
        `}>
            <Handle
                type="target"
                position={Position.Top}
                className="!w-3 !h-3 !bg-violet-500 !border-2 !border-background"
            />

            <div className="px-4 py-3">
                <div className="flex items-center gap-3">
                    <div className="relative p-2 rounded-lg bg-violet-500/30">
                        <Bot className="w-5 h-5 text-violet-400" />
                        <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-background ${nodeData.status === 'active' ? 'bg-emerald-500 animate-pulse' : 'bg-gray-400'}`} />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-[10px] text-foreground/50 font-medium uppercase tracking-wider flex items-center gap-1">
                            <Zap className="w-3 h-3 text-violet-400" />
                            Agente Bot
                        </p>
                        <h3 className="font-bold text-foreground text-sm truncate">{nodeData.label}</h3>
                    </div>
                    <div className="drag-handle cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity">
                        <GripVertical className="w-4 h-4 text-foreground/40" />
                    </div>
                </div>

                <div className="flex items-center gap-1.5 mt-2 flex-wrap">
                    {nodeData.personality && (
                        <span className={`text-[9px] px-1.5 py-0.5 rounded-md font-semibold ${personalityColors[nodeData.personality] || 'bg-violet-500/20 text-violet-300'}`}>
                            <Brain className="w-2.5 h-2.5 inline mr-0.5" />
                            {personalityLabels[nodeData.personality] || nodeData.personality}
                        </span>
                    )}
                    {nodeData.language && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-foreground/10 text-foreground/50 font-medium">
                            <Globe className="w-2.5 h-2.5 inline mr-0.5" />
                            {nodeData.language}
                        </span>
                    )}
                    {nodeData.confidentialityLevel && nodeData.confidentialityLevel !== 'standard' && (
                        <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-foreground/10 font-medium">
                            <Shield className={`w-2.5 h-2.5 inline mr-0.5 ${confidentialityIcons[nodeData.confidentialityLevel] || 'text-foreground/50'}`} />
                        </span>
                    )}
                </div>
            </div>

            <div className="absolute -top-2 -right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                    onClick={() => nodeData.onConfigure?.(id)}
                    className="p-1.5 rounded-full bg-violet-500 text-white hover:bg-violet-600 transition-colors shadow-lg"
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
                className="!w-3 !h-3 !bg-violet-500 !border-2 !border-background"
            />
        </div>
    );
}

export default memo(BotNode);
