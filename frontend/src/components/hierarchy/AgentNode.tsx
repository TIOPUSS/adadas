'use client';

import { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { User, GripVertical, Trash2, Edit2 } from 'lucide-react';

interface AgentData {
    label: string;
    status?: 'online' | 'offline' | 'busy';
    onDelete?: (id: string) => void;
    onEdit?: (id: string) => void;
}

function AgentNode({ id, data, selected }: NodeProps) {
    const nodeData = data as unknown as AgentData;
    const statusColors = {
        online: 'bg-emerald-500',
        offline: 'bg-gray-400',
        busy: 'bg-blue-500',
    };

    return (
        <div className={`
            relative group min-w-[160px] px-4 py-3 rounded-xl
            bg-gradient-to-br from-brand-gold/20 to-blue-600/10
            backdrop-blur-xl border-2 border-brand-gold/50
            shadow-lg shadow-black/10
            transition-all duration-200
            ${selected ? 'ring-2 ring-brand-gold ring-offset-2 ring-offset-background' : ''}
        `}>
            <Handle
                type="target"
                position={Position.Top}
                className="!w-3 !h-3 !bg-brand-gold !border-2 !border-background"
            />
            
            <div className="flex items-center gap-3">
                <div className="relative p-2 rounded-lg bg-brand-gold/30">
                    <User className="w-5 h-5 text-brand-gold" />
                    <span className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-background ${statusColors[nodeData.status || 'offline']}`} />
                </div>
                <div className="flex-1">
                    <p className="text-xs text-foreground/50 font-medium uppercase tracking-wide">Analista</p>
                    <h3 className="font-bold text-foreground text-sm">{nodeData.label}</h3>
                </div>
                <div className="drag-handle cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity">
                    <GripVertical className="w-4 h-4 text-foreground/40" />
                </div>
            </div>

            <div className="absolute -top-2 -right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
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
        </div>
    );
}

export default memo(AgentNode);
