'use client';

import { useState, useCallback } from 'react';
import type { Edge, Node } from '@xyflow/react';
import { X, ArrowRight, Trash2, Tag, GitBranch, Zap } from 'lucide-react';
import { cn } from '@/lib/utils';

interface EdgeInspectorProps {
    edge: Edge;
    nodes: Node[];
    onClose: () => void;
    onUpdate: (edgeId: string, updates: Partial<Edge>) => void;
    onDelete: (edgeId: string) => void;
    isEditMode: boolean;
}

const EDGE_STYLES = [
    { id: 'default', label: 'Padrão', color: 'rgba(100,116,139,0.4)', desc: 'Conexão normal' },
    { id: 'success', label: 'Sucesso', color: '#22c55e', desc: 'Caminho positivo' },
    { id: 'error', label: 'Erro', color: '#ef4444', desc: 'Caminho de erro' },
    { id: 'condition', label: 'Condicional', color: '#f59e0b', desc: 'Depende de condição' },
    { id: 'primary', label: 'Principal', color: '#3b82f6', desc: 'Fluxo principal' },
];

export default function EdgeInspector({ edge, nodes, onClose, onUpdate, onDelete, isEditMode }: EdgeInspectorProps) {
    const sourceNode = nodes.find(n => n.id === edge.source);
    const targetNode = nodes.find(n => n.id === edge.target);

    const edgeData = (edge.data || {}) as Record<string, any>;
    const [label, setLabel] = useState<string>((edge.label as string) || '');
    const [condition, setCondition] = useState<string>(edgeData.condition || '');
    const [selectedStyle, setSelectedStyle] = useState<string>(edgeData.styleType || 'default');
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);

    const getNodeLabel = (node: Node | undefined) => {
        if (!node) return 'Desconhecido';
        return (node.data as any)?.label || node.id;
    };

    const getNodeColor = (node: Node | undefined) => {
        if (!node) return 'blue';
        return (node.data as any)?.color || 'blue';
    };

    const getColorClasses = (color: string) => {
        const map: Record<string, { bg: string; text: string; border: string }> = {
            emerald: { bg: 'bg-emerald-500/10', text: 'text-emerald-400', border: 'border-emerald-500/20' },
            violet: { bg: 'bg-violet-500/10', text: 'text-violet-400', border: 'border-violet-500/20' },
            amber: { bg: 'bg-amber-500/10', text: 'text-amber-400', border: 'border-amber-500/20' },
            blue: { bg: 'bg-blue-500/10', text: 'text-blue-400', border: 'border-blue-500/20' },
            cyan: { bg: 'bg-cyan-500/10', text: 'text-cyan-400', border: 'border-cyan-500/20' },
            green: { bg: 'bg-green-500/10', text: 'text-green-400', border: 'border-green-500/20' },
            red: { bg: 'bg-red-500/10', text: 'text-red-400', border: 'border-red-500/20' },
            orange: { bg: 'bg-orange-500/10', text: 'text-orange-400', border: 'border-orange-500/20' },
        };
        return map[color] || map.blue;
    };

    const handleSave = useCallback(() => {
        const styleConfig = EDGE_STYLES.find(s => s.id === selectedStyle);
        onUpdate(edge.id, {
            label: label || undefined,
            style: {
                ...(edge.style || {}),
                stroke: styleConfig?.color || 'rgba(100,116,139,0.4)',
            },
            data: {
                ...edgeData,
                condition,
                styleType: selectedStyle,
            },
        });
    }, [edge.id, edge.style, edgeData, label, condition, selectedStyle, onUpdate]);

    const handleDelete = useCallback(() => {
        onDelete(edge.id);
        onClose();
    }, [edge.id, onDelete, onClose]);

    const sourceColor = getColorClasses(getNodeColor(sourceNode));
    const targetColor = getColorClasses(getNodeColor(targetNode));

    return (
        <div>
            <div className="p-4 border-b border-foreground/5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-blue-500/20">
                            <GitBranch className="w-5 h-5 text-blue-400" />
                        </div>
                        <div>
                            <h3 className="font-bold text-foreground text-sm">Conexão</h3>
                            <span className="text-[9px] px-1.5 py-0.5 rounded-md font-semibold uppercase tracking-wider bg-blue-500/20 text-blue-400">
                                Aresta
                            </span>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-foreground/5 transition-colors">
                        <X className="w-4 h-4 text-foreground/40" />
                    </button>
                </div>
            </div>

            <div className="p-4 space-y-4">
                <div>
                    <p className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider mb-2">Rota</p>
                    <div className="flex items-center gap-2 p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                        <div className={cn("px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border", sourceColor.bg, sourceColor.text, sourceColor.border)}>
                            {getNodeLabel(sourceNode)}
                        </div>
                        <ArrowRight className="w-4 h-4 text-foreground/30 shrink-0" />
                        <div className={cn("px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border", targetColor.bg, targetColor.text, targetColor.border)}>
                            {getNodeLabel(targetNode)}
                        </div>
                    </div>
                </div>

                {isEditMode ? (
                    <>
                        <div>
                            <label className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider mb-1.5 block">
                                <Tag className="w-3 h-3 inline mr-1" />
                                Rótulo da Conexão
                            </label>
                            <input
                                type="text"
                                value={label}
                                onChange={(e) => setLabel(e.target.value)}
                                placeholder="Ex: Sim, Não, Receita válida..."
                                className="w-full px-3 py-2 rounded-lg bg-foreground/5 border border-foreground/10 text-sm text-foreground placeholder:text-foreground/30 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all"
                            />
                            <p className="text-[10px] text-foreground/25 mt-1">Texto que aparece sobre a linha de conexão</p>
                        </div>

                        <div>
                            <label className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider mb-1.5 block">
                                <Zap className="w-3 h-3 inline mr-1" />
                                Condição
                            </label>
                            <textarea
                                value={condition}
                                onChange={(e) => setCondition(e.target.value)}
                                placeholder="Ex: intent === 'compra', hasRecipe === true..."
                                rows={2}
                                className="w-full px-3 py-2 rounded-lg bg-foreground/5 border border-foreground/10 text-sm text-foreground placeholder:text-foreground/30 focus:outline-none focus:border-blue-500/50 focus:ring-1 focus:ring-blue-500/20 transition-all resize-none font-mono text-[12px]"
                            />
                            <p className="text-[10px] text-foreground/25 mt-1">Condição para ativar este caminho (opcional)</p>
                        </div>

                        <div>
                            <p className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider mb-2">
                                Estilo da Conexão
                            </p>
                            <div className="grid grid-cols-1 gap-1.5">
                                {EDGE_STYLES.map((s) => (
                                    <button
                                        key={s.id}
                                        onClick={() => setSelectedStyle(s.id)}
                                        className={cn(
                                            "flex items-center gap-3 p-2.5 rounded-lg border transition-all text-left",
                                            selectedStyle === s.id
                                                ? "border-blue-500/40 bg-blue-500/5"
                                                : "border-foreground/5 bg-foreground/[0.02] hover:border-foreground/10"
                                        )}
                                    >
                                        <div
                                            className="w-8 h-0.5 rounded-full shrink-0"
                                            style={{ background: s.color }}
                                        />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-[11px] font-semibold text-foreground/70">{s.label}</p>
                                            <p className="text-[10px] text-foreground/30">{s.desc}</p>
                                        </div>
                                        {selectedStyle === s.id && (
                                            <div className="w-2 h-2 rounded-full bg-blue-500 shrink-0" />
                                        )}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div className="flex items-center gap-2 pt-2">
                            <button
                                onClick={handleSave}
                                className="flex-1 px-3 py-2 rounded-lg bg-blue-500 text-white text-xs font-semibold hover:bg-blue-600 transition-colors"
                            >
                                Aplicar Alterações
                            </button>
                        </div>

                        <div className="pt-2 border-t border-foreground/5">
                            {!showDeleteConfirm ? (
                                <button
                                    onClick={() => setShowDeleteConfirm(true)}
                                    className="flex items-center gap-2 px-3 py-2 rounded-lg text-red-400 hover:bg-red-500/10 transition-colors text-xs font-medium w-full"
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                    Excluir Conexão
                                </button>
                            ) : (
                                <div className="space-y-2">
                                    <p className="text-[11px] text-foreground/50">Tem certeza que deseja excluir esta conexão?</p>
                                    <div className="flex gap-2">
                                        <button
                                            onClick={handleDelete}
                                            className="flex-1 px-3 py-1.5 rounded-lg bg-red-500 text-white text-xs font-semibold hover:bg-red-600 transition-colors"
                                        >
                                            Sim, Excluir
                                        </button>
                                        <button
                                            onClick={() => setShowDeleteConfirm(false)}
                                            className="flex-1 px-3 py-1.5 rounded-lg bg-foreground/5 text-foreground/60 text-xs font-semibold hover:bg-foreground/10 transition-colors"
                                        >
                                            Cancelar
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        {(edge.label || edgeData.condition) && (
                            <div className="space-y-2">
                                {edge.label && (
                                    <div className="p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                        <p className="text-[9px] text-foreground/30 font-semibold uppercase mb-1">Rótulo</p>
                                        <p className="text-xs text-foreground/60 font-medium">{edge.label as string}</p>
                                    </div>
                                )}
                                {edgeData.condition && (
                                    <div className="p-3 rounded-xl bg-amber-500/5 border border-amber-500/10">
                                        <p className="text-[9px] text-amber-400 font-semibold uppercase mb-1">Condição</p>
                                        <p className="text-[11px] text-foreground/50 font-mono">{edgeData.condition}</p>
                                    </div>
                                )}
                            </div>
                        )}

                        {!edge.label && !edgeData.condition && (
                            <div className="p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                <p className="text-[11px] text-foreground/40 leading-relaxed">
                                    Conexão direta sem condições. Ative o modo de edição para configurar rótulos e condições.
                                </p>
                            </div>
                        )}
                    </>
                )}

                <div className="pt-3 border-t border-foreground/5">
                    <p className="text-[10px] text-foreground/25">
                        ID: <code className="text-foreground/35 font-mono">{edge.id}</code>
                    </p>
                </div>
            </div>
        </div>
    );
}
