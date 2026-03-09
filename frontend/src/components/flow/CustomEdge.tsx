'use client';

import { memo } from 'react';
import {
    BaseEdge,
    EdgeLabelRenderer,
    getSmoothStepPath,
    type EdgeProps,
} from '@xyflow/react';
import { X, Pencil } from 'lucide-react';

function CustomEdge({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    label,
    selected,
    data,
    style = {},
}: EdgeProps) {
    const [edgePath, labelX, labelY] = getSmoothStepPath({
        sourceX,
        sourceY,
        targetX,
        targetY,
        sourcePosition,
        targetPosition,
        borderRadius: 16,
    });

    const edgeData = data as Record<string, any> | undefined;
    const condition = edgeData?.condition || '';
    const displayLabel = condition || (label as string) || '';
    const isEditMode = edgeData?.editMode === true;

    return (
        <>
            <BaseEdge
                id={id}
                path={edgePath}
                style={{
                    ...style,
                    strokeWidth: selected ? 3 : 2,
                    stroke: selected ? '#3b82f6' : (style.stroke || 'rgba(100,116,139,0.4)'),
                    transition: 'stroke 0.2s, stroke-width 0.2s',
                    cursor: 'pointer',
                }}
            />

            <path
                d={edgePath}
                fill="none"
                stroke="transparent"
                strokeWidth={20}
                style={{ cursor: 'pointer' }}
            />

            <EdgeLabelRenderer>
                <div
                    style={{
                        position: 'absolute',
                        transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
                        pointerEvents: 'all',
                    }}
                    className="nodrag nopan"
                >
                    {displayLabel ? (
                        <div
                            className={`
                                group relative flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg
                                text-[11px] font-semibold cursor-pointer transition-all duration-200
                                ${selected
                                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40 shadow-lg shadow-blue-500/10'
                                    : 'bg-background/90 text-foreground/60 border border-foreground/10 hover:border-foreground/20 hover:text-foreground/80'
                                }
                                backdrop-blur-xl
                            `}
                        >
                            <span className="max-w-[120px] truncate">{displayLabel}</span>
                            {isEditMode && selected && (
                                <div className="flex items-center gap-0.5 ml-1">
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            edgeData?.onEdit?.(id);
                                        }}
                                        className="p-0.5 rounded hover:bg-blue-500/30 transition-colors"
                                        title="Editar conexão"
                                    >
                                        <Pencil className="w-3 h-3" />
                                    </button>
                                    <button
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            edgeData?.onDelete?.(id);
                                        }}
                                        className="p-0.5 rounded hover:bg-red-500/30 text-red-400 transition-colors"
                                        title="Excluir conexão"
                                    >
                                        <X className="w-3 h-3" />
                                    </button>
                                </div>
                            )}
                        </div>
                    ) : (
                        <div
                            className={`
                                group relative flex items-center justify-center cursor-pointer transition-all duration-200
                                ${selected
                                    ? 'opacity-100'
                                    : 'opacity-0 hover:opacity-100'
                                }
                            `}
                        >
                            <div className={`
                                flex items-center gap-1 px-2 py-1 rounded-lg backdrop-blur-xl
                                text-[10px] font-medium transition-all duration-200
                                ${selected
                                    ? 'bg-blue-500/20 text-blue-300 border border-blue-500/40'
                                    : 'bg-background/80 text-foreground/40 border border-foreground/10'
                                }
                            `}>
                                {isEditMode ? (
                                    <>
                                        <Pencil className="w-2.5 h-2.5" />
                                        <span>Configurar</span>
                                        {selected && (
                                            <button
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    edgeData?.onDelete?.(id);
                                                }}
                                                className="p-0.5 rounded hover:bg-red-500/30 text-red-400 transition-colors ml-1"
                                                title="Excluir"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                        )}
                                    </>
                                ) : (
                                    <div className="w-2 h-2 rounded-full bg-foreground/20" />
                                )}
                            </div>
                        </div>
                    )}
                </div>
            </EdgeLabelRenderer>
        </>
    );
}

export default memo(CustomEdge);
