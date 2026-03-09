'use client';

import { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { MessageCircle, GripVertical, Settings, Trash2, Edit2 } from 'lucide-react';

interface MessageNodeData {
    label: string;
    onConfigure?: (id: string) => void;
    onDelete?: (id: string) => void;
    onEdit?: (id: string) => void;
}

function MessageNode({ id, data, selected }: NodeProps) {
    const nodeData = data as unknown as MessageNodeData;

    return (
        <div className={`
            relative group min-w-[220px] max-w-[260px] rounded-xl
            bg-gradient-to-br from-emerald-500/20 to-green-600/10
            backdrop-blur-xl border-2 border-emerald-500/50
            shadow-lg shadow-emerald-500/10
            transition-all duration-200
            ${selected ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-background shadow-emerald-500/20' : ''}
        `}>
            <div className="px-4 py-3">
                <div className="flex items-center gap-3">
                    <div className="relative p-2 rounded-lg bg-emerald-500/30">
                        <MessageCircle className="w-5 h-5 text-emerald-400" />
                        <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-background bg-emerald-500 animate-pulse" />
                    </div>
                    <div className="flex-1 min-w-0">
                        <p className="text-[10px] text-foreground/50 font-medium uppercase tracking-wider flex items-center gap-1">
                            <MessageCircle className="w-3 h-3 text-emerald-400" />
                            Mensagem de Entrada
                        </p>
                        <h3 className="font-bold text-foreground text-sm truncate">{nodeData.label}</h3>
                    </div>
                    <div className="drag-handle cursor-grab active:cursor-grabbing opacity-0 group-hover:opacity-100 transition-opacity">
                        <GripVertical className="w-4 h-4 text-foreground/40" />
                    </div>
                </div>

                <div className="flex items-center gap-1.5 mt-2">
                    <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-emerald-500/20 text-emerald-400 font-medium">
                        Ponto de entrada
                    </span>
                    <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-foreground/10 text-foreground/50 font-medium">
                        WhatsApp
                    </span>
                </div>
            </div>

            <div className="absolute -top-2 -right-2 flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                <button
                    onClick={() => nodeData.onConfigure?.(id)}
                    className="p-1.5 rounded-full bg-emerald-500 text-white hover:bg-emerald-600 transition-colors shadow-lg"
                >
                    <Settings className="w-3 h-3" />
                </button>
                <button
                    onClick={() => nodeData.onEdit?.(id)}
                    className="p-1.5 rounded-full bg-blue-500 text-white hover:bg-blue-600 transition-colors shadow-lg"
                >
                    <Edit2 className="w-3 h-3" />
                </button>
            </div>

            <Handle
                type="source"
                position={Position.Bottom}
                className="!w-3 !h-3 !bg-emerald-500 !border-2 !border-background"
            />
        </div>
    );
}

export default memo(MessageNode);
