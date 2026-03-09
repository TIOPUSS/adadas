'use client';

import { useCallback, useState, useMemo, useEffect, useRef } from 'react';
import { useRouter } from 'next/navigation';
import {
    ReactFlow,
    Controls,
    Background,
    MiniMap,
    Panel,
    useNodesState,
    useEdgesState,
    useReactFlow,
    ReactFlowProvider,
    BackgroundVariant,
    addEdge,
    type Connection,
} from '@xyflow/react';
import type { Node, Edge } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import { getAuthHeaders, getUserRole } from '@/lib/auth';
import {
    Loader2, RefreshCw, Bot, GitBranch, Building2, ShoppingCart,
    CreditCard, Package, MessageSquare, UserCheck, X, ChevronDown,
    ChevronUp, Info, Zap, ScanLine, Calculator, Truck, Percent,
    TrendingUp, FileText, CheckCircle, MessageCircle, HelpCircle,
    FileSpreadsheet, ArrowLeftRight, Settings, Eye, Brain,
    Maximize2, Hash, Edit3, Save, Undo2, Redo2, Plus, PanelLeftOpen,
    PanelLeftClose, Reply, Timer, Image, MousePointerClick, List,
    Sparkles,
} from 'lucide-react';
import FlowNodeComponent from '@/components/flow/FlowNode';
import CustomEdge from '@/components/flow/CustomEdge';
import NodePalette from '@/components/flow/NodePalette';
import type { PaletteItem } from '@/components/flow/NodePalette';
import EditableInspector from '@/components/flow/EditableInspector';
import EdgeInspector from '@/components/flow/EdgeInspector';
import FlowTemplatesModal from '@/components/flow/FlowTemplates';
import type { FlowTemplate } from '@/components/flow/FlowTemplates';
import FlowAIChat from '@/components/flow/FlowAIChat';
import { cn } from '@/lib/utils';

const ICONS_MAP: Record<string, React.ElementType> = {
    MessageSquare, Bot, GitBranch, Building2, UserCheck, ShoppingCart,
    HelpCircle, FileText, ScanLine, Calculator, FileSpreadsheet,
    MessageCircle, Percent, TrendingUp, Truck, CreditCard, CheckCircle,
    Package, ArrowLeftRight, Zap, Brain, Info, Settings, Eye,
    Reply, Timer, Image, MousePointerClick, List,
};

interface FlowMeta {
    botEnabled: boolean;
    commercialEnabled: boolean;
    visionAvailable: boolean;
    imageDetectionEnabled: boolean;
    intentRulesCount: number;
    departmentsCount: number;
}

const NODE_TYPE_INFO: Record<string, { label: string; description: string; color: string }> = {
    trigger: { label: 'Gatilho', description: 'Ponto de entrada do fluxo', color: 'bg-emerald-500' },
    'ai-bot': { label: 'Agente IA', description: 'Bot com inteligência artificial', color: 'bg-violet-500' },
    condition: { label: 'Condição', description: 'Decisão baseada em regras', color: 'bg-amber-500' },
    commercial: { label: 'Comercial', description: 'Fluxo de vendas', color: 'bg-blue-500' },
    'commercial-state': { label: 'Estado Comercial', description: 'Etapa do processo de venda', color: 'bg-blue-400' },
    department: { label: 'Departamento', description: 'Encaminhamento por setor', color: 'bg-blue-500' },
    handoff: { label: 'Transferência', description: 'Passagem para atendente humano', color: 'bg-red-500' },
    response: { label: 'Resposta', description: 'Mensagem automática', color: 'bg-green-500' },
    timer: { label: 'Temporizador', description: 'Pausa no fluxo', color: 'bg-orange-500' },
    'image-detect': { label: 'Detecção Imagem', description: 'Análise visual com IA', color: 'bg-cyan-500' },
    buttons: { label: 'Botões Interativos', description: 'Botões com roteamento por opção', color: 'bg-purple-500' },
    'list-menu': { label: 'Lista de Opções', description: 'Menu expansível com múltiplas opções', color: 'bg-teal-500' },
};

const COMMERCIAL_STATE_DESCRIPTIONS: Record<string, string> = {
    'cs-asking-formula': 'O bot pergunta se o cliente já tem receita ou deseja informar qual produto precisa.',
    'cs-awaiting-recipe': 'O sistema aguarda o envio da receita (foto ou texto).',
    'cs-recipe-ocr': 'A receita é processada pelo Gemini Vision para extrair medicamentos e dosagens.',
    'cs-pricing': 'Busca preços no catálogo interno e API externa de precificação.',
    'cs-presenting-quote': 'O orçamento completo é apresentado ao cliente.',
    'cs-quote-followup': 'Aguarda a resposta do cliente: aceitar, negociar ou recusar.',
    'cs-discount': 'Aplica desconto pré-configurado e reapresenta o orçamento.',
    'cs-upsell': 'Sugere produtos complementares com base no pedido.',
    'cs-delivery': 'O cliente escolhe entre retirada ou entrega.',
    'cs-payment': 'Gera link de pagamento via Mercado Pago ou Asaas.',
    'cs-order-confirmed': 'Pagamento confirmado. Pedido registrado.',
    'cs-post-sale': 'Mensagem de agradecimento e sincronização com Fórmula Certa.',
};

interface HistoryEntry {
    nodes: Node[];
    edges: Edge[];
}

function FlowBuilderInner() {
    const router = useRouter();
    const reactFlowInstance = useReactFlow();
    const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
    const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [meta, setMeta] = useState<FlowMeta | null>(null);
    const [selectedNode, setSelectedNode] = useState<Node | null>(null);
    const [selectedEdge, setSelectedEdge] = useState<Edge | null>(null);
    const [showLegend, setShowLegend] = useState(false);
    const [editMode, setEditMode] = useState(false);
    const [showPalette, setShowPalette] = useState(true);
    const [saving, setSaving] = useState(false);
    const [saveStatus, setSaveStatus] = useState<'idle' | 'saved' | 'error'>('idle');
    const [departments, setDepartments] = useState<Array<{ id: string; name: string }>>([]);
    const [hasChanges, setHasChanges] = useState(false);
    const [showTemplates, setShowTemplates] = useState(false);
    const [aiChatOpen, setAiChatOpen] = useState(false);

    const historyRef = useRef<HistoryEntry[]>([]);
    const historyIndexRef = useRef(-1);
    const skipHistoryRef = useRef(false);

    const nodeTypes = useMemo(() => ({
        flowNode: FlowNodeComponent,
    }), []);

    const edgeTypes = useMemo(() => ({
        custom: CustomEdge,
    }), []);

    const pushHistory = useCallback((n: Node[], e: Edge[]) => {
        if (skipHistoryRef.current) return;
        const newEntry = { nodes: JSON.parse(JSON.stringify(n)), edges: JSON.parse(JSON.stringify(e)) };
        historyRef.current = historyRef.current.slice(0, historyIndexRef.current + 1);
        historyRef.current.push(newEntry);
        if (historyRef.current.length > 50) historyRef.current.shift();
        historyIndexRef.current = historyRef.current.length - 1;
    }, []);

    const undo = useCallback(() => {
        if (historyIndexRef.current <= 0) return;
        historyIndexRef.current--;
        const entry = historyRef.current[historyIndexRef.current];
        skipHistoryRef.current = true;
        setNodes(JSON.parse(JSON.stringify(entry.nodes)));
        setEdges(JSON.parse(JSON.stringify(entry.edges)));
        setHasChanges(true);
        setTimeout(() => { skipHistoryRef.current = false; }, 100);
    }, [setNodes, setEdges]);

    const redo = useCallback(() => {
        if (historyIndexRef.current >= historyRef.current.length - 1) return;
        historyIndexRef.current++;
        const entry = historyRef.current[historyIndexRef.current];
        skipHistoryRef.current = true;
        setNodes(JSON.parse(JSON.stringify(entry.nodes)));
        setEdges(JSON.parse(JSON.stringify(entry.edges)));
        setHasChanges(true);
        setTimeout(() => { skipHistoryRef.current = false; }, 100);
    }, [setNodes, setEdges]);

    const handleEdgeEdit = useCallback((edgeId: string) => {
        const edge = edgesRef.current.find(e => e.id === edgeId);
        if (edge) setSelectedEdge(edge);
    }, []);

    const handleEdgeDeleteFromEdge = useCallback((edgeId: string) => {
        setEdges((eds) => {
            const updated = eds.filter(e => e.id !== edgeId);
            pushHistory(nodesRef.current, updated);
            setHasChanges(true);
            return updated;
        });
        setSelectedEdge(null);
    }, [setEdges, pushHistory]);

    const handleEdgeUpdate = useCallback((edgeId: string, updates: Partial<Edge>) => {
        setEdges((eds) => {
            const updated = eds.map(e => {
                if (e.id !== edgeId) return e;
                return { ...e, ...updates, type: 'custom' };
            });
            pushHistory(nodesRef.current, updated);
            setHasChanges(true);
            const updatedEdge = updated.find(e => e.id === edgeId);
            if (updatedEdge) setSelectedEdge(updatedEdge);
            return updated;
        });
    }, [setEdges, pushHistory]);

    const styleEdges = useCallback((rawEdges: Edge[]) => {
        return rawEdges.map((e: Edge) => ({
            ...e,
            type: 'custom',
        }));
    }, []);

    const loadFlow = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const [flowRes, deptsRes] = await Promise.all([
                fetch('/api/flow/bot-flow', { headers: getAuthHeaders(), cache: 'no-store' }),
                fetch('/api/departments/visible', { headers: getAuthHeaders(), cache: 'no-store' }).catch(() => null),
            ]);
            if (!flowRes.ok) throw new Error('Erro ao carregar fluxo');
            const data = await flowRes.json();
            const styledEdges = styleEdges(data.edges || []);
            setNodes(data.nodes || []);
            setEdges(styledEdges);
            setMeta(data.meta || null);
            pushHistory(data.nodes || [], styledEdges);
            setHasChanges(false);

            if (deptsRes?.ok) {
                const deptsData = await deptsRes.json();
                setDepartments(Array.isArray(deptsData) ? deptsData : deptsData.departments || []);
            }
        } catch (err: any) {
            setError(err.message);
        } finally {
            setLoading(false);
        }
    }, [setNodes, setEdges, styleEdges, pushHistory]);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push('/dashboard');
            return;
        }
        loadFlow();
    }, [router, loadFlow]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if (!editMode) return;
            if ((e.metaKey || e.ctrlKey) && e.key === 'z') {
                e.preventDefault();
                if (e.shiftKey) redo();
                else undo();
            }
            if ((e.metaKey || e.ctrlKey) && e.key === 's') {
                e.preventDefault();
                handleSave();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [editMode, undo, redo]);

    const onNodeClick = useCallback((_: any, node: Node) => {
        setSelectedNode(node);
        setSelectedEdge(null);
    }, []);

    const onEdgeClick = useCallback((_: any, edge: Edge) => {
        setSelectedEdge(edge);
        setSelectedNode(null);
    }, []);

    const onPaneClick = useCallback(() => {
        setSelectedNode(null);
        setSelectedEdge(null);
    }, []);

    const handleFitView = useCallback(() => {
        reactFlowInstance.fitView({ padding: 0.3, duration: 300 });
    }, [reactFlowInstance]);

    const nodesRef = useRef<Node[]>([]);
    const edgesRef = useRef<Edge[]>([]);
    useEffect(() => { nodesRef.current = nodes; }, [nodes]);
    useEffect(() => { edgesRef.current = edges; }, [edges]);

    const onConnect = useCallback((connection: Connection) => {
        if (!editMode) return;
        setEdges((eds) => {
            const newEdges = addEdge({ ...connection, type: 'custom', animated: true }, eds);
            pushHistory(nodesRef.current, newEdges);
            setHasChanges(true);
            return newEdges;
        });
    }, [editMode, setEdges, pushHistory]);

    const onNodesChangeWrapped = useCallback((changes: any) => {
        onNodesChange(changes);
        if (editMode && changes.some((c: any) => c.type === 'position' && c.dragging === false)) {
            setTimeout(() => {
                pushHistory(nodesRef.current, edgesRef.current);
                setHasChanges(true);
            }, 50);
        }
    }, [onNodesChange, editMode, pushHistory]);

    const handleAddNode = useCallback((item: PaletteItem) => {
        const viewport = reactFlowInstance.getViewport();
        const id = `${item.type}-${Date.now()}`;
        const newNode: Node = {
            id,
            type: 'flowNode',
            position: {
                x: (-viewport.x + 400) / viewport.zoom,
                y: (-viewport.y + 300) / viewport.zoom,
            },
            data: {
                nodeType: item.nodeType,
                label: item.label,
                subtitle: item.subtitle,
                icon: item.icon,
                color: item.color,
                config: { ...item.defaultConfig },
            },
        };
        setNodes((nds) => {
            const updated = [...nds, newNode];
            pushHistory(updated, edges);
            setHasChanges(true);
            return updated;
        });
    }, [reactFlowInstance, setNodes, pushHistory, edges]);

    const handleDrop = useCallback((event: React.DragEvent) => {
        event.preventDefault();
        const data = event.dataTransfer.getData('application/flownode');
        if (!data) return;
        const item: PaletteItem = JSON.parse(data);
        const position = reactFlowInstance.screenToFlowPosition({
            x: event.clientX,
            y: event.clientY,
        });
        const id = `${item.type}-${Date.now()}`;
        const newNode: Node = {
            id,
            type: 'flowNode',
            position,
            data: {
                nodeType: item.nodeType,
                label: item.label,
                subtitle: item.subtitle,
                icon: item.icon,
                color: item.color,
                config: { ...item.defaultConfig },
            },
        };
        setNodes((nds) => {
            const updated = [...nds, newNode];
            pushHistory(updated, edges);
            setHasChanges(true);
            return updated;
        });
    }, [reactFlowInstance, setNodes, pushHistory, edges]);

    const handleDragOver = useCallback((event: React.DragEvent) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
    }, []);

    const handleTemplateSelect = useCallback((template: FlowTemplate) => {
        const { nodes: tplNodes, edges: tplEdges } = template.buildFlow();
        setNodes(tplNodes);
        setEdges(tplEdges);
        pushHistory(tplNodes, tplEdges);
        setHasChanges(true);
        setShowTemplates(false);
        setEditMode(true);
        setShowPalette(true);
        setTimeout(() => {
            reactFlowInstance.fitView({ padding: 0.3, duration: 500 });
        }, 100);
    }, [setNodes, setEdges, pushHistory, reactFlowInstance]);

    const handleUpdateNode = useCallback((nodeId: string, newData: Record<string, any>) => {
        setNodes((nds) => {
            const updated = nds.map((n) => n.id === nodeId ? { ...n, data: newData } : n);
            pushHistory(updated, edges);
            setHasChanges(true);
            return updated;
        });
        setSelectedNode((prev) => prev && prev.id === nodeId ? { ...prev, data: newData } : prev);
    }, [setNodes, pushHistory, edges]);

    const handleDeleteNode = useCallback((nodeId: string) => {
        setNodes((nds) => {
            const updated = nds.filter((n) => n.id !== nodeId);
            setEdges((eds) => {
                const updatedEdges = eds.filter((e) => e.source !== nodeId && e.target !== nodeId);
                pushHistory(updated, updatedEdges);
                setHasChanges(true);
                return updatedEdges;
            });
            return updated;
        });
        setSelectedNode(null);
    }, [setNodes, setEdges, pushHistory]);

    const handleSave = useCallback(async () => {
        setSaving(true);
        setSaveStatus('idle');
        try {
            const addedDepts = nodes.filter(
                (n) => (n.data as any).nodeType === 'department' && n.id.startsWith('department-')
            );
            for (const deptNode of addedDepts) {
                const d = deptNode.data as any;
                const config = d.config || {};
                if (config.intentName && config.departmentId) {
                    await fetch('/api/intent-rules', {
                        method: 'POST',
                        headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                        body: JSON.stringify({
                            intentName: config.intentName,
                            keywords: config.keywords || '',
                            departmentId: config.departmentId,
                            autoAssign: config.autoAssign || false,
                            priority: 10,
                            active: true,
                        }),
                    });
                }
            }

            const botNode = nodes.find((n) => (n.data as any).nodeType === 'ai-bot');
            if (botNode) {
                const bc = (botNode.data as any).config || {};
                await fetch('/api/bot-config', {
                    method: 'PUT',
                    headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                        botName: (botNode.data as any).label,
                        personality: bc.personality || 'formal',
                        confidenceThreshold: bc.confidence || 0.7,
                        maxRetries: bc.maxRetries || 3,
                        ragEnabled: bc.ragEnabled || false,
                        greetingMessage: bc.greeting || '',
                        fallbackMessage: bc.fallback || '',
                    }),
                });
            }

            setSaveStatus('saved');
            setHasChanges(false);
            setTimeout(() => setSaveStatus('idle'), 3000);
            await loadFlow();
        } catch (err) {
            setSaveStatus('error');
            setTimeout(() => setSaveStatus('idle'), 3000);
        } finally {
            setSaving(false);
        }
    }, [nodes, loadFlow]);

    const handleAIApply = useCallback((
        newNodes: Node[],
        newEdges: Edge[],
        _botConfigs: Record<string, unknown>,
        _triageConfigs: Record<string, unknown>,
        merge: boolean
    ) => {
        if (merge) {
            setNodes(prev => {
                const existingIds = new Set(prev.map(n => n.id));
                const toAdd = newNodes.filter(n => !existingIds.has(n.id));
                pushHistory([...prev, ...toAdd], [...edges, ...newEdges.filter(e => !edges.find(ex => ex.id === e.id))]);
                return [...prev, ...toAdd];
            });
            setEdges(prev => {
                const existingIds = new Set(prev.map(e => e.id));
                return [...prev, ...newEdges.filter(e => !existingIds.has(e.id))];
            });
        } else {
            pushHistory(nodes, edges);
            setNodes(newNodes);
            setEdges(newEdges);
        }
        setHasChanges(true);
        setTimeout(() => {
            reactFlowInstance.fitView({ padding: 0.15, duration: 400 });
        }, 150);
    }, [nodes, edges, setNodes, setEdges, pushHistory, reactFlowInstance]);

    const edgesWithCallbacks = useMemo(() => {
        return edges.map((e) => ({
            ...e,
            data: {
                ...(e.data || {}),
                editMode,
                onEdit: handleEdgeEdit,
                onDelete: handleEdgeDeleteFromEdge,
            },
        }));
    }, [edges, editMode, handleEdgeEdit, handleEdgeDeleteFromEdge]);

    const statsItems = useMemo(() => {
        if (!meta) return [];
        return [
            { icon: Bot, label: 'Bot IA', value: meta.botEnabled ? 'Ativo' : 'Inativo', color: meta.botEnabled ? 'text-emerald-400' : 'text-red-400' },
            { icon: ScanLine, label: 'Visão', value: meta.imageDetectionEnabled ? 'Ativo' : 'Inativo', color: meta.imageDetectionEnabled ? 'text-cyan-400' : 'text-red-400' },
            { icon: GitBranch, label: 'Regras', value: `${meta.intentRulesCount}`, color: 'text-amber-400' },
            { icon: Building2, label: 'Deptos', value: `${meta.departmentsCount}`, color: 'text-blue-400' },
            { icon: ShoppingCart, label: 'Comercial', value: meta.commercialEnabled ? 'Ativo' : 'Inativo', color: meta.commercialEnabled ? 'text-emerald-400' : 'text-red-400' },
            { icon: Hash, label: 'Nós', value: `${nodes.length}`, color: 'text-foreground/50' },
            { icon: GitBranch, label: 'Conexões', value: `${edges.length}`, color: 'text-foreground/50' },
        ];
    }, [meta, nodes.length, edges.length]);

    if (loading) {
        return (
            <div className="h-screen flex items-center justify-center bg-background">
                <div className="flex flex-col items-center gap-4">
                    <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                    <p className="text-foreground/50 text-sm">Carregando fluxo do bot...</p>
                </div>
            </div>
        );
    }

    if (error) {
        return (
            <div className="h-screen flex items-center justify-center bg-background">
                <div className="flex flex-col items-center gap-4 max-w-md text-center">
                    <div className="p-4 rounded-2xl bg-red-500/10">
                        <MessageSquare className="w-8 h-8 text-red-400" />
                    </div>
                    <p className="text-foreground/70">{error}</p>
                    <button onClick={loadFlow} className="px-4 py-2 rounded-xl bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 transition-colors">
                        Tentar novamente
                    </button>
                </div>
            </div>
        );
    }

    return (
        <div className="h-screen w-full relative bg-background flex">
            {editMode && showPalette && (
                <div className="w-60 h-full border-r border-foreground/6 bg-background flex flex-col z-20 shrink-0">
                    <div className="flex items-center justify-between px-3 py-2.5 border-b border-foreground/6">
                        <span className="text-[12px] font-semibold text-foreground/70">Componentes</span>
                        <button
                            onClick={() => setShowPalette(false)}
                            className="p-1 rounded-md hover:bg-foreground/5 text-foreground/30 transition-colors"
                        >
                            <PanelLeftClose className="w-3.5 h-3.5" />
                        </button>
                    </div>
                    <div className="flex-1 min-h-0 px-2.5 py-2.5">
                        <NodePalette onAddNode={handleAddNode} />
                    </div>
                </div>
            )}

            <div className="flex-1 relative">
                <ReactFlow
                    nodes={nodes}
                    edges={edgesWithCallbacks}
                    onNodesChange={onNodesChangeWrapped}
                    onEdgesChange={onEdgesChange}
                    onNodeClick={onNodeClick}
                    onEdgeClick={onEdgeClick}
                    onPaneClick={onPaneClick}
                    onConnect={editMode ? onConnect : undefined}
                    onDrop={editMode ? handleDrop : undefined}
                    onDragOver={editMode ? handleDragOver : undefined}
                    nodeTypes={nodeTypes}
                    edgeTypes={edgeTypes}
                    fitView
                    fitViewOptions={{ padding: 0.3 }}
                    snapToGrid={editMode}
                    snapGrid={[20, 20]}
                    nodesDraggable={editMode}
                    nodesConnectable={editMode}
                    edgesFocusable={true}
                    elementsSelectable={true}
                    defaultEdgeOptions={{
                        type: 'custom',
                        style: { strokeWidth: 2, stroke: 'rgba(100,116,139,0.4)' },
                    }}
                    proOptions={{ hideAttribution: true }}
                    minZoom={0.1}
                    maxZoom={2}
                    connectionLineStyle={{ strokeWidth: 2, stroke: '#3b82f6' }}
                    deleteKeyCode={editMode ? 'Delete' : null}
                >
                    <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="rgba(100,116,139,0.15)" />
                    <Controls
                        showInteractive={false}
                        className="!bg-background/95 !border !border-foreground/8 !rounded-lg !shadow-sm"
                    />
                    <MiniMap
                        position="bottom-left"
                        nodeColor={(n) => {
                            const d = n.data as Record<string, any>;
                            const c = d?.color || 'blue';
                            const map: Record<string, string> = {
                                emerald: '#10b981', violet: '#8b5cf6', amber: '#f59e0b',
                                blue: '#3b82f6', cyan: '#06b6d4', green: '#22c55e',
                                red: '#ef4444', orange: '#f97316', purple: '#a855f7',
                                teal: '#14b8a6', indigo: '#6366f1',
                            };
                            return map[c] || '#3b82f6';
                        }}
                        maskColor="rgba(0,0,0,0.06)"
                        className="!bg-background/95 !border !border-foreground/8 !rounded-lg"
                    />

                    <Panel position="top-left">
                        <div className="bg-background/95 border border-foreground/8 rounded-xl px-3 py-2 shadow-sm flex items-center gap-1.5">
                            <div className="flex items-center gap-2 pr-2 border-r border-foreground/8">
                                <GitBranch className="w-4 h-4 text-blue-500" />
                                <span className="text-sm font-semibold text-foreground">Fluxo do Bot</span>
                                {editMode && <span className="text-[9px] px-1.5 py-0.5 rounded bg-amber-500/10 text-amber-400 font-semibold">EDIT</span>}
                                {hasChanges && !editMode && <span className="w-1.5 h-1.5 rounded-full bg-amber-400" title="Alterações não salvas" />}
                            </div>

                            <button
                                onClick={() => { setEditMode(!editMode); if (!editMode) setShowPalette(true); }}
                                className={cn(
                                    "p-1.5 rounded-lg transition-colors",
                                    editMode ? "bg-amber-500/10 text-amber-400" : "text-foreground/40 hover:text-foreground hover:bg-foreground/5"
                                )}
                                title={editMode ? "Sair do modo edição" : "Editar"}
                            >
                                <Edit3 className="w-3.5 h-3.5" />
                            </button>

                            {editMode && !showPalette && (
                                <button onClick={() => setShowPalette(true)} className="p-1.5 rounded-lg text-foreground/40 hover:text-foreground hover:bg-foreground/5 transition-colors" title="Componentes">
                                    <PanelLeftOpen className="w-3.5 h-3.5" />
                                </button>
                            )}

                            {editMode && (
                                <button onClick={() => setShowTemplates(true)} className="p-1.5 rounded-lg text-foreground/40 hover:text-blue-400 hover:bg-blue-500/5 transition-colors" title="Templates">
                                    <Sparkles className="w-3.5 h-3.5" />
                                </button>
                            )}

                            <button
                                onClick={() => setAiChatOpen(true)}
                                className="flex items-center gap-1 px-2 py-1 rounded-lg bg-violet-600 hover:bg-violet-700 text-white text-[11px] font-semibold transition-colors"
                                title="Gerar fluxo com IA"
                            >
                                <Sparkles className="w-3 h-3" />
                                IA
                            </button>

                            <div className="w-px h-4 bg-foreground/6 mx-0.5" />

                            <button onClick={loadFlow} className="p-1.5 rounded-lg text-foreground/40 hover:text-foreground hover:bg-foreground/5 transition-colors" title="Recarregar">
                                <RefreshCw className="w-3.5 h-3.5" />
                            </button>
                            <button onClick={handleFitView} className="p-1.5 rounded-lg text-foreground/40 hover:text-foreground hover:bg-foreground/5 transition-colors" title="Ajustar zoom">
                                <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                        </div>
                    </Panel>

                    {editMode && (
                        <Panel position="bottom-center">
                            <div className="bg-background/95 border border-foreground/8 rounded-xl px-2.5 py-1.5 shadow-sm flex items-center gap-1">
                                <button
                                    onClick={undo}
                                    disabled={historyIndexRef.current <= 0}
                                    className="p-1.5 rounded-md hover:bg-foreground/5 text-foreground/35 hover:text-foreground disabled:opacity-20 transition-colors"
                                    title="Desfazer (Ctrl+Z)"
                                >
                                    <Undo2 className="w-3.5 h-3.5" />
                                </button>
                                <button
                                    onClick={redo}
                                    disabled={historyIndexRef.current >= historyRef.current.length - 1}
                                    className="p-1.5 rounded-md hover:bg-foreground/5 text-foreground/35 hover:text-foreground disabled:opacity-20 transition-colors"
                                    title="Refazer (Ctrl+Shift+Z)"
                                >
                                    <Redo2 className="w-3.5 h-3.5" />
                                </button>
                                <div className="w-px h-4 bg-foreground/6 mx-1" />
                                <button
                                    onClick={handleSave}
                                    disabled={saving || !hasChanges}
                                    className={cn(
                                        "px-3 py-1 rounded-lg text-[11px] font-semibold transition-all flex items-center gap-1.5",
                                        hasChanges
                                            ? "bg-blue-500 text-white hover:bg-blue-600 shadow-sm"
                                            : "bg-foreground/4 text-foreground/25"
                                    )}
                                >
                                    {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
                                    {saving ? 'Salvando...' : 'Salvar'}
                                </button>
                                {saveStatus === 'saved' && <span className="text-[10px] text-emerald-400 font-medium ml-1">Salvo</span>}
                                {saveStatus === 'error' && <span className="text-[10px] text-red-400 font-medium ml-1">Erro</span>}
                            </div>
                        </Panel>
                    )}

                    <Panel position="top-right">
                        <div className="flex flex-col gap-1.5 max-w-[380px]">
                            <div className="bg-background/95 border border-foreground/8 rounded-xl px-3 py-2 shadow-sm">
                                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                                    {statsItems.map((item, i) => {
                                        const Icon = item.icon;
                                        return (
                                            <div key={i} className="flex items-center gap-1">
                                                <Icon className={cn("w-3 h-3", item.color)} />
                                                <span className="text-[10px] text-foreground/40">{item.label}</span>
                                                <span className={cn("text-[10px] font-semibold tabular-nums", item.color)}>{item.value}</span>
                                            </div>
                                        );
                                    })}
                                </div>
                            </div>

                            <button
                                onClick={() => setShowLegend(!showLegend)}
                                className="self-end bg-background/95 border border-foreground/8 rounded-lg px-2 py-1 shadow-sm text-[10px] text-foreground/35 hover:text-foreground/60 transition-colors flex items-center gap-1"
                            >
                                <Info className="w-2.5 h-2.5" />
                                Legenda
                                {showLegend ? <ChevronUp className="w-2.5 h-2.5" /> : <ChevronDown className="w-2.5 h-2.5" />}
                            </button>

                            {showLegend && (
                                <div className="bg-background/95 border border-foreground/8 rounded-xl p-2.5 shadow-sm space-y-1">
                                    {Object.entries(NODE_TYPE_INFO).map(([key, info]) => (
                                        <div key={key} className="flex items-center gap-1.5">
                                            <span className={cn("w-2 h-2 rounded-full shrink-0", info.color)} />
                                            <span className="text-[10px] font-medium text-foreground/55">{info.label}</span>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </Panel>

                    {editMode && nodes.length > 0 && (
                        <Panel position="bottom-right">
                            <div className="bg-background/95 border border-foreground/8 rounded-lg px-2.5 py-2 shadow-sm mb-1 mr-1 max-w-[280px]">
                                <p className="text-[9px] text-foreground/25 font-semibold uppercase tracking-wider mb-1">Atalhos</p>
                                <div className="space-y-0.5">
                                    <p className="text-[10px] text-foreground/35 leading-relaxed">Arraste entre pontos para conectar</p>
                                    <p className="text-[10px] text-foreground/35 leading-relaxed">Clique em conexões para configurar</p>
                                    <p className="text-[10px] text-foreground/35 leading-relaxed"><kbd className="font-mono text-[9px] bg-foreground/4 px-1 rounded">Del</kbd> exclui selecionado</p>
                                </div>
                            </div>
                        </Panel>
                    )}

                    {nodes.length === 0 && !loading && (
                        <Panel position="top-center">
                            <div className="bg-background/95 border border-foreground/8 rounded-2xl p-6 shadow-sm text-center max-w-sm mt-20">
                                <div className="mx-auto w-10 h-10 mb-3 flex items-center justify-center rounded-xl bg-blue-500/10">
                                    <Bot className="w-5 h-5 text-blue-400" />
                                </div>
                                <h3 className="text-base font-semibold text-foreground mb-1">Monte seu fluxo</h3>
                                <p className="text-[12px] text-foreground/40 leading-relaxed mb-5">
                                    Crie um fluxo automatizado para atender clientes no WhatsApp.
                                </p>
                                <div className="flex flex-col gap-2">
                                    <button
                                        onClick={() => setShowTemplates(true)}
                                        className="w-full flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-lg bg-blue-500 text-white text-[12px] font-semibold hover:bg-blue-600 transition-colors"
                                    >
                                        <Sparkles className="w-3.5 h-3.5" />
                                        Começar com template
                                    </button>
                                    <button
                                        onClick={() => { setEditMode(true); setShowPalette(true); }}
                                        className="w-full px-4 py-2 rounded-lg border border-foreground/8 text-foreground/50 text-[12px] font-medium hover:bg-foreground/3 transition-colors"
                                    >
                                        Criar do zero
                                    </button>
                                </div>
                            </div>
                        </Panel>
                    )}
                </ReactFlow>
            </div>

            {selectedNode && (
                <div className="absolute top-3 right-3 w-[340px] max-h-[calc(100vh-1.5rem)] overflow-y-auto inspector-scroll bg-background border border-foreground/8 rounded-xl shadow-lg z-50">
                    {editMode ? (
                        <EditableInspector
                            node={selectedNode}
                            onClose={() => setSelectedNode(null)}
                            onUpdate={handleUpdateNode}
                            onDelete={handleDeleteNode}
                            departments={departments}
                            isEditable={editMode}
                        />
                    ) : (
                        <ReadOnlyInspector node={selectedNode} onClose={() => setSelectedNode(null)} />
                    )}
                </div>
            )}

            {selectedEdge && (
                <div className="absolute top-3 right-3 w-[340px] max-h-[calc(100vh-1.5rem)] overflow-y-auto inspector-scroll bg-background border border-foreground/8 rounded-xl shadow-lg z-50">
                    <EdgeInspector
                        edge={selectedEdge}
                        nodes={nodes}
                        onClose={() => setSelectedEdge(null)}
                        onUpdate={handleEdgeUpdate}
                        onDelete={handleEdgeDeleteFromEdge}
                        isEditMode={editMode}
                    />
                </div>
            )}

            <FlowTemplatesModal
                open={showTemplates}
                onClose={() => setShowTemplates(false)}
                onSelect={handleTemplateSelect}
            />

            <FlowAIChat
                open={aiChatOpen}
                onClose={() => setAiChatOpen(false)}
                currentNodes={nodes}
                currentEdges={edges}
                onApply={handleAIApply}
            />
        </div>
    );
}

export default function FlowBuilderPage() {
    return (
        <ReactFlowProvider>
            <FlowBuilderInner />
        </ReactFlowProvider>
    );
}

function ReadOnlyInspector({ node, onClose }: { node: Node; onClose: () => void }) {
    const d = node.data as Record<string, any>;
    const IconComponent = ICONS_MAP[d.icon] || MessageSquare;
    const typeInfo = NODE_TYPE_INFO[d.nodeType] || { label: d.nodeType, description: '', color: 'bg-blue-500' };
    const config = d.config || {};
    const style = (() => {
        const map: Record<string, { iconBg: string; iconText: string; accentBg: string; accentBorder: string }> = {
            emerald: { iconBg: 'bg-emerald-500/20', iconText: 'text-emerald-400', accentBg: 'bg-emerald-500/5', accentBorder: 'border-emerald-500/10' },
            violet: { iconBg: 'bg-violet-500/20', iconText: 'text-violet-400', accentBg: 'bg-violet-500/5', accentBorder: 'border-violet-500/10' },
            amber: { iconBg: 'bg-amber-500/20', iconText: 'text-amber-400', accentBg: 'bg-amber-500/5', accentBorder: 'border-amber-500/10' },
            blue: { iconBg: 'bg-blue-500/20', iconText: 'text-blue-400', accentBg: 'bg-blue-500/5', accentBorder: 'border-blue-500/10' },
            cyan: { iconBg: 'bg-cyan-500/20', iconText: 'text-cyan-400', accentBg: 'bg-cyan-500/5', accentBorder: 'border-cyan-500/10' },
            green: { iconBg: 'bg-green-500/20', iconText: 'text-green-400', accentBg: 'bg-green-500/5', accentBorder: 'border-green-500/10' },
            red: { iconBg: 'bg-red-500/20', iconText: 'text-red-400', accentBg: 'bg-red-500/5', accentBorder: 'border-red-500/10' },
            orange: { iconBg: 'bg-orange-500/20', iconText: 'text-orange-400', accentBg: 'bg-orange-500/5', accentBorder: 'border-orange-500/10' },
            purple: { iconBg: 'bg-purple-500/20', iconText: 'text-purple-400', accentBg: 'bg-purple-500/5', accentBorder: 'border-purple-500/10' },
            teal: { iconBg: 'bg-teal-500/20', iconText: 'text-teal-400', accentBg: 'bg-teal-500/5', accentBorder: 'border-teal-500/10' },
            indigo: { iconBg: 'bg-indigo-500/20', iconText: 'text-indigo-400', accentBg: 'bg-indigo-500/5', accentBorder: 'border-indigo-500/10' },
        };
        return map[d.color] || map.blue;
    })();
    const stateDescription = COMMERCIAL_STATE_DESCRIPTIONS[node.id];

    const PERSONALITY_LABELS: Record<string, string> = {
        formal: 'Formal', friendly: 'Amigável', professional: 'Profissional', empathetic: 'Empático',
    };

    return (
        <div>
            <div className="p-4 border-b border-foreground/5">
                <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className={cn("p-2.5 rounded-xl", style.iconBg)}>
                            <IconComponent className={cn("w-5 h-5", style.iconText)} />
                        </div>
                        <div>
                            <h3 className="font-bold text-foreground text-sm">{d.label}</h3>
                            <div className="flex items-center gap-2 mt-0.5">
                                <span className={cn("text-[9px] px-1.5 py-0.5 rounded-md font-semibold uppercase tracking-wider", style.iconBg, style.iconText)}>
                                    {typeInfo.label}
                                </span>
                                {d.active === false && (
                                    <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-red-500/10 text-red-400 font-semibold">Inativo</span>
                                )}
                            </div>
                        </div>
                    </div>
                    <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-foreground/5 transition-colors">
                        <X className="w-4 h-4 text-foreground/40" />
                    </button>
                </div>
                {d.subtitle && (
                    <p className="text-xs text-foreground/50 mt-2.5 leading-relaxed">{d.subtitle}</p>
                )}
            </div>

            <div className="p-4 space-y-3">
                {config.description && (
                    <div className={cn("p-3 rounded-xl border", style.accentBg, style.accentBorder)}>
                        <p className="text-[11px] text-foreground/60 leading-relaxed">{config.description}</p>
                    </div>
                )}

                {d.nodeType === 'trigger' && (
                    <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/10">
                        <p className="text-[10px] text-emerald-400 font-medium mb-1.5">Ponto de Entrada</p>
                        <p className="text-[11px] text-foreground/50 leading-relaxed">
                            Toda mensagem recebida via WhatsApp inicia o fluxo a partir deste ponto.
                        </p>
                    </div>
                )}

                {d.nodeType === 'ai-bot' && config && (
                    <>
                        <div className="space-y-2">
                            <p className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider">Configuração</p>
                            <div className="space-y-1.5 p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                <ConfigItem label="Personalidade" value={PERSONALITY_LABELS[config.personality] || config.personality} />
                                <ConfigItem label="Idioma" value={config.language || 'pt-BR'} />
                                <ConfigItem label="Confiança mín." value={config.confidence != null ? `${(config.confidence * 100).toFixed(0)}%` : undefined} />
                                <ConfigItem label="Tentativas máx." value={config.maxRetries} />
                                <ConfigItem label="Base de Conhecimento" value={config.ragEnabled ? 'Ativo' : 'Inativo'} />
                                <ConfigItem label="Indicador de digitação" value={config.enableTypingIndicator !== false ? 'Sim' : 'Não'} />
                                <ConfigItem label="Memória de contexto" value={config.contextMemory ? `${config.contextMemory} msgs` : undefined} />
                            </div>
                        </div>
                        {(config.greeting || config.fallback || config.transferMessage || config.waitingMessage || config.outOfHoursMessage) && (
                            <div className="space-y-2">
                                <p className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider">Mensagens Configuradas</p>
                                {config.greeting && (
                                    <div className="p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                        <p className="text-[9px] text-foreground/30 font-semibold uppercase mb-1">Saudação</p>
                                        <p className="text-[11px] text-foreground/60 leading-relaxed italic">&ldquo;{config.greeting}&rdquo;</p>
                                    </div>
                                )}
                                {config.fallback && (
                                    <div className="p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                        <p className="text-[9px] text-foreground/30 font-semibold uppercase mb-1">Fallback</p>
                                        <p className="text-[11px] text-foreground/60 leading-relaxed italic">&ldquo;{config.fallback}&rdquo;</p>
                                    </div>
                                )}
                                {config.transferMessage && (
                                    <div className="p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                        <p className="text-[9px] text-foreground/30 font-semibold uppercase mb-1">Transferência</p>
                                        <p className="text-[11px] text-foreground/60 leading-relaxed italic">&ldquo;{config.transferMessage}&rdquo;</p>
                                    </div>
                                )}
                                {config.waitingMessage && (
                                    <div className="p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                        <p className="text-[9px] text-foreground/30 font-semibold uppercase mb-1">Espera</p>
                                        <p className="text-[11px] text-foreground/60 leading-relaxed italic">&ldquo;{config.waitingMessage}&rdquo;</p>
                                    </div>
                                )}
                                {config.outOfHoursMessage && (
                                    <div className="p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                        <p className="text-[9px] text-foreground/30 font-semibold uppercase mb-1">Fora do Horário</p>
                                        <p className="text-[11px] text-foreground/60 leading-relaxed italic">&ldquo;{config.outOfHoursMessage}&rdquo;</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}

                {d.nodeType === 'condition' && config.rules && (
                    <div>
                        <p className="text-[10px] text-foreground/40 font-semibold uppercase mb-2 tracking-wider">
                            Regras de Intenção ({config.rules.length})
                        </p>
                        <div className="space-y-1.5">
                            {config.rules.map((rule: any, idx: number) => (
                                <div key={rule.id || idx} className="p-2.5 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                    <div className="flex items-center justify-between">
                                        <span className="text-xs font-semibold text-foreground/70">{rule.name}</span>
                                        {rule.autoAssign && (
                                            <span className="text-[9px] px-1.5 py-0.5 rounded-md bg-emerald-500/10 text-emerald-400 font-medium">Auto</span>
                                        )}
                                    </div>
                                    {rule.department && (
                                        <p className="text-[10px] text-foreground/40 mt-1 flex items-center gap-1">
                                            <Building2 className="w-2.5 h-2.5" /> {rule.department}
                                        </p>
                                    )}
                                    {rule.keywords && (
                                        <p className="text-[10px] text-foreground/30 mt-0.5 line-clamp-2">{rule.keywords}</p>
                                    )}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {d.nodeType === 'department' && config && (
                    <div className="space-y-2">
                        <p className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider">Departamento</p>
                        <div className="space-y-1.5 p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                            <ConfigItem label="Intenção" value={config.intentName} />
                            {config.keywords && <ConfigItem label="Palavras-chave" value={config.keywords} />}
                            <ConfigItem label="Auto-atribuição" value={config.autoAssign ? 'Sim' : 'Não'} />
                        </div>
                    </div>
                )}

                {d.nodeType === 'commercial' && (
                    <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/10">
                        <p className="text-[10px] text-blue-400 font-semibold mb-1.5 flex items-center gap-1">
                            <ShoppingCart className="w-3 h-3" />
                            Fluxo Comercial
                        </p>
                        <p className="text-[11px] text-foreground/50 leading-relaxed">
                            Máquina de estados com 12 etapas: receita, OCR, precificação, pagamento e pós-venda.
                        </p>
                    </div>
                )}

                {d.nodeType === 'commercial-state' && (
                    <div className="p-3 rounded-xl bg-blue-500/5 border border-blue-500/10">
                        <p className="text-[10px] text-blue-400 font-medium flex items-center gap-1 mb-1">
                            <ShoppingCart className="w-3 h-3" />
                            Estado do Fluxo Comercial
                        </p>
                        {stateDescription && (
                            <p className="text-[11px] text-foreground/50 leading-relaxed">{stateDescription}</p>
                        )}
                    </div>
                )}

                {d.nodeType === 'handoff' && (
                    <div className="p-3 rounded-xl bg-red-500/5 border border-red-500/10">
                        <p className="text-[10px] text-red-400 font-semibold mb-1 flex items-center gap-1">
                            <UserCheck className="w-3 h-3" />
                            Transferência para Humano
                        </p>
                        <p className="text-[11px] text-foreground/50 leading-relaxed">
                            Conversa transferida para atendente humano (fallback ou recusa do cliente).
                        </p>
                        {config.transferMessage && (
                            <p className="text-[11px] text-foreground/40 mt-2 italic">&ldquo;{config.transferMessage}&rdquo;</p>
                        )}
                    </div>
                )}

                {d.nodeType === 'response' && (
                    <div className="space-y-2">
                        <p className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider">Resposta Automática</p>
                        <div className="space-y-1.5 p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                            <ConfigItem label="Tipo" value="Texto" />
                            {config.delay > 0 && <ConfigItem label="Atraso" value={`${config.delay}s`} />}
                        </div>
                        {config.message && (
                            <div className="p-3 rounded-xl bg-green-500/5 border border-green-500/10">
                                <p className="text-[11px] text-foreground/50 leading-relaxed italic">&ldquo;{config.message}&rdquo;</p>
                            </div>
                        )}
                    </div>
                )}

                {d.nodeType === 'buttons' && (
                    <div className="space-y-2">
                        <p className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider">Botões Interativos</p>
                        {config.bodyText && (
                            <div className="p-3 rounded-xl bg-purple-500/5 border border-purple-500/10">
                                <p className="text-[11px] text-foreground/50 leading-relaxed italic">&ldquo;{config.bodyText}&rdquo;</p>
                            </div>
                        )}
                        {Array.isArray(config.buttons) && config.buttons.length > 0 && (
                            <div className="space-y-1.5">
                                {config.buttons.map((btn: any, idx: number) => (
                                    <div key={btn.id || idx} className="flex items-center gap-2 p-2.5 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                                        {btn.emoji && <span className="text-sm">{btn.emoji}</span>}
                                        <span className="text-[12px] text-foreground/70 font-medium">{btn.label || `Botão ${idx + 1}`}</span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {d.nodeType === 'list-menu' && (
                    <div className="space-y-2">
                        <p className="text-[10px] text-foreground/40 font-semibold uppercase tracking-wider">Lista de Opções</p>
                        {config.bodyText && (
                            <div className="p-3 rounded-xl bg-teal-500/5 border border-teal-500/10">
                                <p className="text-[11px] text-foreground/50 leading-relaxed italic">&ldquo;{config.bodyText}&rdquo;</p>
                            </div>
                        )}
                        <div className="space-y-1.5 p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                            <ConfigItem label="Botão" value={config.buttonLabel || 'Ver opções'} />
                            <ConfigItem label="Itens" value={Array.isArray(config.rows) ? `${config.rows.length} opções` : '0'} />
                        </div>
                        {Array.isArray(config.rows) && config.rows.length > 0 && (
                            <div className="space-y-1">
                                {config.rows.map((row: any, idx: number) => (
                                    <div key={row.id || idx} className="p-2 rounded-lg bg-foreground/[0.02] border border-foreground/5">
                                        <p className="text-[11px] text-foreground/60 font-medium">{row.title || `Opção ${idx + 1}`}</p>
                                        {row.description && <p className="text-[10px] text-foreground/30">{row.description}</p>}
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                )}

                {d.nodeType === 'timer' && (
                    <div className="p-3 rounded-xl bg-orange-500/5 border border-orange-500/10">
                        <p className="text-[10px] text-orange-400 font-semibold mb-1 flex items-center gap-1">
                            <Timer className="w-3 h-3" />
                            Temporizador
                        </p>
                        <p className="text-[11px] text-foreground/50 leading-relaxed">
                            Pausa de {config.delay || 0} {config.unit === 'minutes' ? 'minuto(s)' : config.unit === 'hours' ? 'hora(s)' : 'segundo(s)'}
                        </p>
                    </div>
                )}

                {d.nodeType === 'image-detect' && (
                    <div className="space-y-2">
                        <div className="p-3 rounded-xl bg-cyan-500/5 border border-cyan-500/10">
                            <p className="text-[10px] text-cyan-400 font-semibold mb-1 flex items-center gap-1">
                                <ScanLine className="w-3 h-3" />
                                Gemini Vision OCR
                            </p>
                            <p className="text-[11px] text-foreground/50 leading-relaxed">
                                Analisa imagens para identificar receitas farmacêuticas.
                            </p>
                        </div>
                        <div className="space-y-1.5 p-3 rounded-xl bg-foreground/[0.02] border border-foreground/5">
                            <ConfigItem label="Confiança mín." value={config.confidenceThreshold != null ? `${(config.confidenceThreshold * 100).toFixed(0)}%` : '60%'} />
                            <ConfigItem label="Roteamento automático" value={config.autoRoute !== false ? 'Sim' : 'Não'} />
                        </div>
                    </div>
                )}

                <div className="pt-3 border-t border-foreground/5">
                    <p className="text-[10px] text-foreground/25">
                        ID: <code className="text-foreground/35 font-mono">{node.id}</code>
                    </p>
                </div>
            </div>
        </div>
    );
}

function ConfigItem({ label, value }: { label: string; value: any }) {
    if (value === undefined || value === null) return null;
    return (
        <div className="flex items-center justify-between">
            <span className="text-[11px] text-foreground/40">{label}</span>
            <span className="text-[11px] font-medium text-foreground/70">{String(value)}</span>
        </div>
    );
}
