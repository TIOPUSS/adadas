'use client';

import { memo, useState } from 'react';
import {
    BaseEdge,
    EdgeLabelRenderer,
    getSmoothStepPath,
    type EdgeProps,
} from '@xyflow/react';
import { Trash2 } from 'lucide-react';

interface DeletableEdgeData {
    onDelete?: (edgeId: string) => void;
}

function DeletableEdge({
    id,
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
    style = {},
    markerEnd,
    data,
    selected,
}: EdgeProps) {
    const [hovered, setHovered] = useState(false);
    const edgeData = data as unknown as DeletableEdgeData;

    const [edgePath, labelX, labelY] = getSmoothStepPath({
        sourceX,
        sourceY,
        sourcePosition,
        targetX,
        targetY,
        targetPosition,
    });

    const isActive = selected || hovered;

    return (
        <>
            <path
                d={edgePath}
                fill="none"
                stroke="transparent"
                strokeWidth={20}
                onMouseEnter={() => setHovered(true)}
                onMouseLeave={() => setHovered(false)}
                style={{ cursor: 'pointer' }}
            />
            <BaseEdge
                path={edgePath}
                markerEnd={markerEnd}
                style={{
                    ...style,
                    stroke: isActive ? '#d4a843' : '#6b7280',
                    strokeWidth: isActive ? 2.5 : 1.5,
                    strokeDasharray: isActive ? 'none' : '6 4',
                    animation: isActive ? 'none' : 'dashdraw 0.6s linear infinite',
                    transition: 'stroke 0.2s, stroke-width 0.2s',
                }}
            />
            {isActive && (
                <EdgeLabelRenderer>
                    <div
                        style={{
                            position: 'absolute',
                            transform: `translate(-50%, -50%) translate(${labelX}px,${labelY}px)`,
                            pointerEvents: 'all',
                        }}
                        className="nodrag nopan"
                    >
                        <button
                            onClick={(e) => {
                                e.stopPropagation();
                                edgeData?.onDelete?.(id);
                            }}
                            className="p-1.5 rounded-full bg-red-500 text-white hover:bg-red-600 transition-all shadow-lg shadow-red-500/30 hover:scale-110"
                            title="Excluir conexão"
                        >
                            <Trash2 className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </EdgeLabelRenderer>
            )}
        </>
    );
}

export default memo(DeletableEdge);
