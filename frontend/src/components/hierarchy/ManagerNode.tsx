'use client';

import { memo } from 'react';
import { Handle, Position, NodeProps } from '@xyflow/react';
import { UserCog, GripVertical, Trash2, Edit2 } from 'lucide-react';

interface ManagerData {
    label: string;
    department?: string;
    onDelete?: (id: string) => void;
    onEdit?: (id: string) => void;
}

function ManagerNode({ id, data, selected }: NodeProps) {
    const nodeData = data as unknown as ManagerData;

    return (
        <div className={`
            relative group min-w-[180px] px-4 py-3 rounded-xl
            bg-gradient-to-br from-teal-500/20 to-teal-600/10
            backdrop-blur-xl border-2 border-teal-500/50
            shadow-lg shadow-black/10
            transition-all duration-200
            ${selected ? 'ring-2 ring-brand-gold ring-offset-2 ring-offset-background' : ''}
        `}>
            <Handle
                type="target"
                position={Position.Top}
                className="!w-3 !h-3 !bg-teal-500 !border-2 !border-background"
            />
            
            <div className="flex items-center gap-3">
                <div className="p-2 rounded-lg bg-teal-500/30">
                    <UserCog className="w-5 h-5 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="flex-1">
                    <p className="text-xs text-foreground/50 font-medium uppercase tracking-wide">Supervisor</p>
                    <h3 className="font-bold text-foreground">{nodeData.label}</h3>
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

            <Handle
                type="source"
                position={Position.Bottom}
                className="!w-3 !h-3 !bg-teal-500 !border-2 !border-background"
            />
        </div>
    );
}

export default memo(ManagerNode);
