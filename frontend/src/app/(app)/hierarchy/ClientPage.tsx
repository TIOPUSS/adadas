'use client';
import { useCallback, useState, useRef, useMemo, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
    ReactFlow,
    Controls,
    Background,
    useNodesState,
    useEdgesState,
    addEdge,
    BackgroundVariant,
    Panel,
    MiniMap,
} from '@xyflow/react';
import { getAuthHeaders, getUserRole } from '@/lib/auth';
import type { Connection, Edge, Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import {
    Building2,
    UserCog,
    User,
    Save,
    Plus,
    Network,
    X,
    UserPlus,
    Mail,
    Lock,
    CheckCircle2,
    AlertCircle,
    Info,
    Palette,
    Shield,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import DepartmentNode from '@/components/hierarchy/DepartmentNode';
import AdminNode from '@/components/hierarchy/AdminNode';
import ManagerNode from '@/components/hierarchy/ManagerNode';
import AgentNode from '@/components/hierarchy/AgentNode';

type HierarchyNode = Node<{ label: string; color?: string; status?: string; userId?: string; departmentId?: string; onDelete?: (id: string) => void; onEdit?: (id: string) => void }>;
type HierarchyEdge = Edge;

const departmentColors = ['blue', 'green', 'purple', 'orange', 'pink', 'cyan'];

interface DraggableItem {
    type: string;
    label: string;
    icon: React.ElementType;
    description: string;
}

const draggableItems: DraggableItem[] = [
    { type: 'department', label: 'Departamento', icon: Building2, description: 'Agrupador organizacional' },
    { type: 'admin', label: 'Administrador', icon: Shield, description: 'Acesso total ao sistema' },
    { type: 'manager', label: 'Supervisor', icon: UserCog, description: 'Visão em cascata (vê abaixo)' },
    { type: 'agent', label: 'Analista', icon: User, description: 'Nível operacional (vê só o próprio)' },
];

const initialNodes: HierarchyNode[] = [];
const initialEdges: HierarchyEdge[] = [];

export default function HierarchyPage() {
    const router = useRouter();
    const reactFlowWrapper = useRef<HTMLDivElement>(null);
    const [nodes, setNodes, onNodesChange] = useNodesState(initialNodes);
    const [edges, setEdges, onEdgesChange] = useEdgesState(initialEdges);
    const [reactFlowInstance, setReactFlowInstance] = useState<any>(null);
    const [nodeCounter, setNodeCounter] = useState(1);
    const [editingNode, setEditingNode] = useState<string | null>(null);
    const [editLabel, setEditLabel] = useState('');
    const [showSaveSuccess, setShowSaveSuccess] = useState(false);
    const [saveError, setSaveError] = useState('');
    const [isSaving, setIsSaving] = useState(false);
    const [isAuthorized, setIsAuthorized] = useState(false);
    const [departments, setDepartments] = useState<{ id: string; name: string; color: string }[]>([]);
    const [allUsers, setAllUsers] = useState<any[]>([]);

    const [showMobileComponents, setShowMobileComponents] = useState(false);

    const [showDeptModal, setShowDeptModal] = useState(false);
    const [deptForm, setDeptForm] = useState({ name: '', color: 'blue' });
    const [deptNodeId, setDeptNodeId] = useState<string | null>(null);

    const [showAccountModal, setShowAccountModal] = useState(false);
    const [accountForm, setAccountForm] = useState({ name: '', email: '', password: '', role: 'AGENT', departmentId: '', managerId: '' });
    const [accountNodeInfo, setAccountNodeInfo] = useState<{ type: string; label: string; nodeId: string; departmentName?: string; managerName?: string } | null>(null);
    const [accountSaving, setAccountSaving] = useState(false);
    const [accountError, setAccountError] = useState('');
    const [accountSuccess, setAccountSuccess] = useState(false);
    const [existingUserId, setExistingUserId] = useState<string | null>(null);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push('/dashboard');
        } else {
            setIsAuthorized(true);
            loadHierarchy();
            loadDepartments();
            loadUsers();
        }
    }, [router]);

    const loadDepartments = async () => {
        try {
            const res = await fetch('/api/whatsapp/departments', {
                headers: { ...getAuthHeaders() },
            });
            if (res.ok) {
                const data = await res.json();
                setDepartments(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Error loading departments:', err);
        }
    };

    const loadUsers = async () => {
        try {
            const res = await fetch('/api/admin/users', {
                headers: { ...getAuthHeaders() },
            });
            if (res.ok) {
                const data = await res.json();
                setAllUsers(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Error loading users:', err);
        }
    };

    const loadHierarchy = async () => {
        try {
            const res = await fetch('/api/hierarchy/nodes', {
                headers: { ...getAuthHeaders() },
            });
            if (res.ok) {
                const data = await res.json();
                if (Array.isArray(data) && data.length > 0) {
                    const loadedNodes: HierarchyNode[] = data.map((n: any) => ({
                        id: n.id,
                        type: n.type,
                        position: { x: n.positionX || 0, y: n.positionY || 0 },
                        data: {
                            label: n.label,
                            color: n.color || departmentColors[0],
                            status: n.status || 'online',
                            userId: n.userId || undefined,
                            departmentId: n.departmentId || undefined,
                            onDelete: deleteNode,
                            onEdit: startEditing,
                        },
                    }));

                    const loadedEdges: HierarchyEdge[] = data
                        .filter((n: any) => n.parentId)
                        .map((n: any) => ({
                            id: `e-${n.parentId}-${n.id}`,
                            source: n.parentId,
                            target: n.id,
                            type: 'smoothstep',
                            animated: true,
                        }));

                    setNodes(loadedNodes);
                    setEdges(loadedEdges);
                    return;
                }
            }

            const legacyRes = await fetch('/api/hierarchy', {
                headers: { ...getAuthHeaders() },
            });
            if (legacyRes.ok) {
                const data = await legacyRes.json();
                if (data.nodes && data.nodes.length > 0) {
                    const loadedNodes = data.nodes.map((n: any) => ({
                        id: n.id,
                        type: n.type,
                        position: n.position,
                        data: {
                            label: n.label,
                            color: n.color || departmentColors[0],
                            status: n.status || 'online',
                            onDelete: deleteNode,
                            onEdit: startEditing,
                        },
                    }));
                    setNodes(loadedNodes);
                    if (data.edges) {
                        setEdges(data.edges.map((e: any) => ({
                            ...e,
                            type: 'smoothstep',
                            animated: true,
                        })));
                    }
                }
            }
        } catch (err) {
            console.error('Error loading hierarchy:', err);
        }
    };

    const nodeTypesWithCallbacks = useMemo(() => ({
        department: DepartmentNode,
        admin: AdminNode,
        manager: ManagerNode,
        agent: AgentNode,
    }), []);

    const onConnect = useCallback((params: Connection) => {
        setEdges((eds) => addEdge({
            ...params,
            type: 'smoothstep',
            animated: true,
        }, eds));
    }, [setEdges]);

    const [selectedEdge, setSelectedEdge] = useState<string | null>(null);

    const onEdgeClick = useCallback((_: any, edge: Edge) => {
        setSelectedEdge(edge.id);
    }, []);

    const deleteSelectedEdge = useCallback(() => {
        if (selectedEdge) {
            setEdges((eds) => eds.filter((e) => e.id !== selectedEdge));
            setSelectedEdge(null);
        }
    }, [selectedEdge, setEdges]);

    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            if ((e.key === 'Delete' || e.key === 'Backspace') && selectedEdge && !editingNode) {
                e.preventDefault();
                deleteSelectedEdge();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedEdge, editingNode, deleteSelectedEdge]);

    const onDragOver = useCallback((event: React.DragEvent) => {
        event.preventDefault();
        event.dataTransfer.dropEffect = 'move';
    }, []);

    const onDrop = useCallback((event: React.DragEvent) => {
        event.preventDefault();

        const type = event.dataTransfer.getData('application/reactflow');
        if (!type || !reactFlowInstance) return;

        const position = reactFlowInstance.screenToFlowPosition({
            x: event.clientX,
            y: event.clientY,
        });

        const defaultLabels: Record<string, string> = {
            department: `Departamento ${nodeCounter}`,
            admin: `Administrador ${nodeCounter}`,
            manager: `Supervisor ${nodeCounter}`,
            agent: `Analista ${nodeCounter}`,
        };

        const label = defaultLabels[type] || `Node ${nodeCounter}`;

        const newNode: HierarchyNode = {
            id: `${type}-${Date.now()}`,
            type,
            position,
            data: {
                label,
                color: departmentColors[nodeCounter % departmentColors.length],
                status: 'online',
                onDelete: deleteNode,
                onEdit: startEditing,
            },
        };

        setNodes((nds) => [...nds, newNode]);
        setNodeCounter((c) => c + 1);
    }, [reactFlowInstance, nodeCounter, setNodes]);

    const deleteNode = useCallback((id: string) => {
        setNodes((nds) => nds.filter((node) => node.id !== id));
        setEdges((eds) => eds.filter((edge) => edge.source !== id && edge.target !== id));
    }, [setNodes, setEdges]);

    const startEditing = useCallback((id: string) => {
        const node = nodes.find((n) => n.id === id);
        if (node) {
            setEditingNode(id);
            setEditLabel(node.data.label as string);
        }
    }, [nodes]);

    const saveEdit = useCallback(() => {
        if (editingNode) {
            setNodes((nds) =>
                nds.map((node) =>
                    node.id === editingNode
                        ? { ...node, data: { ...node.data, label: editLabel } }
                        : node
                )
            );
            setEditingNode(null);
            setEditLabel('');
        }
    }, [editingNode, editLabel, setNodes]);

    const onDragStart = (event: React.DragEvent, item: DraggableItem) => {
        event.dataTransfer.setData('application/reactflow', item.type);
        event.dataTransfer.effectAllowed = 'move';
    };

    const findParentNodeId = useCallback((nodeId: string): string | null => {
        const parentEdge = edges.find((e) => e.target === nodeId);
        return parentEdge ? parentEdge.source : null;
    }, [edges]);

    const findAncestorDepartment = useCallback((nodeId: string): { node: any; dept: { id: string; name: string } | null } | null => {
        const visited = new Set<string>();
        const queue = [nodeId];
        while (queue.length > 0) {
            const currentId = queue.shift()!;
            if (visited.has(currentId)) continue;
            visited.add(currentId);

            const currentNode = nodes.find((n) => n.id === currentId);
            if (!currentNode) continue;

            if (currentNode.type === 'department') {
                const label = (currentNode.data?.label as string) || '';
                const labelLower = label.toLowerCase().trim();
                let match = departments.find(
                    (d) => d.name.toLowerCase().trim() === labelLower
                );
                if (!match) {
                    match = departments.find(
                        (d) => labelLower.includes(d.name.toLowerCase()) || d.name.toLowerCase().includes(labelLower)
                    ) || undefined;
                }
                return { node: currentNode, dept: match || null };
            }

            const parentEdges = edges.filter((e) => e.target === currentId);
            for (const edge of parentEdges) {
                if (!visited.has(edge.source)) {
                    queue.push(edge.source);
                }
            }
        }
        return null;
    }, [nodes, edges, departments]);

    const findAncestorManager = useCallback((nodeId: string): { node: any; user: any | null } | null => {
        const visited = new Set<string>();
        const queue: string[] = [];

        const parentEdgesOfStart = edges.filter((e) => e.target === nodeId);
        for (const edge of parentEdgesOfStart) {
            queue.push(edge.source);
        }

        while (queue.length > 0) {
            const currentId = queue.shift()!;
            if (visited.has(currentId)) continue;
            visited.add(currentId);

            const currentNode = nodes.find((n) => n.id === currentId);
            if (!currentNode) continue;

            if (currentNode.type === 'manager') {
                const label = (currentNode.data?.label as string) || '';
                const matchedUser = allUsers.find(
                    (u) => u.name.toLowerCase() === label.toLowerCase()
                );
                if (matchedUser) {
                    return { node: currentNode, user: matchedUser };
                }
                const partialMatch = allUsers.find(
                    (u) => label.toLowerCase().includes(u.name.toLowerCase()) || u.name.toLowerCase().includes(label.toLowerCase())
                );
                if (partialMatch) {
                    return { node: currentNode, user: partialMatch };
                }
                return { node: currentNode, user: null };
            }

            const parentEdges = edges.filter((e) => e.target === currentId);
            for (const edge of parentEdges) {
                if (!visited.has(edge.source)) {
                    queue.push(edge.source);
                }
            }
        }
        return null;
    }, [nodes, edges, allUsers]);

    const onNodeDoubleClick = useCallback((_event: React.MouseEvent, node: any) => {
        const nodeType = node.type;
        const nodeLabel = (node.data?.label as string) || '';

        if (nodeType === 'department') {
            setDeptNodeId(node.id);
            setDeptForm({
                name: nodeLabel,
                color: node.data?.color || 'blue',
            });
            setShowDeptModal(true);
            return;
        }

        let departmentId = '';
        let departmentName = '';
        let managerId = '';
        let managerName = '';

        const ancestorResult = findAncestorDepartment(node.id);
        if (ancestorResult?.dept) {
            departmentId = ancestorResult.dept.id;
            departmentName = ancestorResult.dept.name;
        }

        const managerResult = findAncestorManager(node.id);
        if (managerResult?.user) {
            managerId = managerResult.user.id;
            managerName = managerResult.user.name;
        }

        const derivedRole = nodeType === 'admin' ? 'ADMIN' : nodeType === 'manager' ? 'MANAGER' : 'AGENT';

        const linkedUserId = node.data?.userId || null;
        const linkedUser = linkedUserId ? allUsers.find((u: any) => u.id === linkedUserId) : null;

        setAccountNodeInfo({
            type: nodeType,
            label: nodeLabel,
            nodeId: node.id,
            departmentName,
            managerName,
        });

        if (linkedUser) {
            setExistingUserId(linkedUser.id);
            setAccountForm({
                name: linkedUser.name,
                email: linkedUser.email,
                password: '',
                role: derivedRole,
                departmentId,
                managerId,
            });
        } else {
            setExistingUserId(null);
            setAccountForm({
                name: '',
                email: '',
                password: '',
                role: derivedRole,
                departmentId,
                managerId,
            });
        }

        setAccountError('');
        setAccountSuccess(false);
        setShowAccountModal(true);
    }, [findAncestorDepartment, findAncestorManager, allUsers]);

    const saveDeptForm = useCallback(() => {
        if (!deptNodeId || !deptForm.name.trim()) return;

        setNodes((nds) =>
            nds.map((n) =>
                n.id === deptNodeId
                    ? { ...n, data: { ...n.data, label: deptForm.name.trim(), color: deptForm.color } }
                    : n
            )
        );
        setShowDeptModal(false);
        setDeptNodeId(null);
    }, [deptNodeId, deptForm, setNodes]);

    const saveAccount = async () => {
        if (!accountForm.name || !accountForm.email || (!existingUserId && !accountForm.password)) {
            setAccountError('Preencha nome, email e senha');
            return;
        }
        setAccountSaving(true);
        setAccountError('');
        try {
            const headers: Record<string, string> = {
                'Content-Type': 'application/json',
                ...getAuthHeaders(),
            };
            const body: any = { ...accountForm };
            if (!body.departmentId) body.departmentId = null;
            if (!body.managerId) body.managerId = null;
            if (existingUserId && !body.password) delete body.password;

            const userDeptIds: string[] = [];
            if (body.departmentId) userDeptIds.push(body.departmentId);
            const userId = existingUserId || body.userId;
            if (userId) {
                nodes.forEach((n) => {
                    if (n.data?.userId === userId && n.data?.departmentId) {
                        const dId = n.data.departmentId as string;
                        if (!userDeptIds.includes(dId)) userDeptIds.push(dId);
                    }
                });
            }
            if (userDeptIds.length > 0) {
                body.departmentIds = userDeptIds;
            }

            let res: Response;
            if (existingUserId) {
                res = await fetch(`/api/admin/users/${existingUserId}`, {
                    method: 'PUT',
                    headers,
                    body: JSON.stringify(body),
                });
            } else {
                res = await fetch('/api/admin/users', {
                    method: 'POST',
                    headers,
                    body: JSON.stringify(body),
                });
            }

            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao salvar conta');

            setAccountSuccess(true);
            loadUsers();

            const newUserId = data.id;
            const nodeId = accountNodeInfo?.nodeId;
            if (nodeId) {
                setNodes((nds) =>
                    nds.map((n) =>
                        n.id === nodeId
                            ? { ...n, data: { ...n.data, label: accountForm.name, userId: newUserId } }
                            : n
                    )
                );
            }

            setTimeout(() => {
                setShowAccountModal(false);
                setAccountSuccess(false);
            }, 2000);
        } catch (err: any) {
            setAccountError(err.message);
        }
        setAccountSaving(false);
    };

    const importFromFlowBuilder = async () => {
        try {
            const res = await fetch('/api/flow/graph', {
                headers: { ...getAuthHeaders() },
            });
            if (!res.ok) return;
            const flowData = await res.json();
            const orgNodes = (flowData.nodes || []).filter((n: any) =>
                ['department', 'manager', 'agent'].includes(n.type)
            );
            if (orgNodes.length === 0) {
                setSaveError('Nenhum departamento encontrado no Flow Builder');
                setTimeout(() => setSaveError(''), 3000);
                return;
            }

            const importedNodes: HierarchyNode[] = orgNodes.map((n: any, i: number) => ({
                id: n.id,
                type: n.type,
                position: n.position || { x: (i % 4) * 300, y: Math.floor(i / 4) * 200 },
                data: {
                    label: n.data?.label || n.type,
                    color: n.data?.color || departmentColors[i % departmentColors.length],
                    status: n.data?.status || 'online',
                    userId: n.data?.userId || undefined,
                    departmentId: n.data?.departmentId || undefined,
                    onDelete: deleteNode,
                    onEdit: startEditing,
                },
            }));

            const importedEdges: HierarchyEdge[] = (flowData.edges || [])
                .filter((e: any) => {
                    const orgIds = new Set(orgNodes.map((n: any) => n.id));
                    return orgIds.has(e.source) && orgIds.has(e.target);
                })
                .map((e: any) => ({
                    id: e.id,
                    source: e.source,
                    target: e.target,
                    type: 'smoothstep',
                    animated: true,
                }));

            setNodes(importedNodes);
            setEdges(importedEdges);
            setShowSaveSuccess(true);
            setSaveError('');
            setTimeout(() => setShowSaveSuccess(false), 3000);
        } catch (err) {
            console.error('Error importing from flow builder:', err);
            setSaveError('Erro ao importar do Flow Builder');
            setTimeout(() => setSaveError(''), 3000);
        }
    };

    const saveHierarchy = async () => {
        setIsSaving(true);
        setSaveError('');

        const parentMap = new Map<string, string>();
        for (const e of edges) {
            parentMap.set(e.target, e.source);
        }

        const bulkNodes = nodes.map((n) => ({
            id: n.id,
            type: n.type,
            label: n.data.label as string,
            color: (n.data.color as string) || 'blue',
            status: (n.data.status as string) || 'online',
            parentId: parentMap.get(n.id) || null,
            userId: (n.data.userId as string) || null,
            departmentId: (n.data.departmentId as string) || null,
            positionX: n.position.x,
            positionY: n.position.y,
        }));

        try {
            const res = await fetch('/api/hierarchy/nodes/bulk', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...getAuthHeaders(),
                },
                body: JSON.stringify({ nodes: bulkNodes }),
            });

            if (!res.ok) {
                const errData = await res.json().catch(() => ({}));
                setSaveError(errData.error || `Erro ao salvar (${res.status})`);
                setTimeout(() => setSaveError(''), 5000);
                setIsSaving(false);
                return;
            }

            const graphRes = await fetch('/api/hierarchy', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    ...getAuthHeaders(),
                },
                body: JSON.stringify({
                    nodes: nodes.map((n) => ({
                        id: n.id,
                        type: n.type,
                        label: n.data.label,
                        color: n.data.color,
                        status: n.data.status,
                        position: n.position,
                    })),
                    edges: edges.map((e) => ({
                        id: e.id,
                        source: e.source,
                        target: e.target,
                    })),
                }),
            });

            if (!graphRes.ok) {
                console.warn('Graph config save failed, but nodes were saved');
            }

            setShowSaveSuccess(true);
            loadDepartments();
            loadHierarchy();
            setTimeout(() => setShowSaveSuccess(false), 3000);
        } catch (err) {
            console.error('Error saving hierarchy:', err);
            setSaveError('Erro de conexão ao salvar');
            setTimeout(() => setSaveError(''), 5000);
        } finally {
            setIsSaving(false);
        }
    };

    if (!isAuthorized) {
        return (
            <div className="flex h-screen items-center justify-center bg-background">
                <div className="animate-spin w-8 h-8 border-4 border-brand-gold border-t-transparent rounded-full" />
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col pb-16 md:pb-0 bg-background text-foreground overflow-hidden">
                <header className="glass-header h-14 md:h-16 flex items-center justify-between px-3 md:px-6">
                    <div className="flex items-center gap-2 md:gap-4 min-w-0">
                        <Network className="w-5 h-5 md:w-6 md:h-6 text-brand-gold shrink-0" />
                        <div className="min-w-0">
                            <h1 className="font-bold text-sm md:text-lg truncate">Editor de Hierarquia</h1>
                            <p className="text-[10px] md:text-xs text-foreground/50 hidden sm:block">Arraste os componentes para montar sua estrutura</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-2 md:gap-3 shrink-0">
                        <ThemeToggle />
                        {nodes.length === 0 && (
                            <button
                                onClick={importFromFlowBuilder}
                                className="flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-2 rounded-xl bg-blue-600 text-white font-semibold text-xs md:text-sm hover:bg-blue-700 transition-all hover:scale-105 shadow-lg shadow-blue-600/20"
                            >
                                <Network className="w-4 h-4" />
                                <span className="hidden sm:inline">Importar do Flow Builder</span>
                                <span className="sm:hidden">Importar</span>
                            </button>
                        )}
                        <button
                            onClick={saveHierarchy}
                            disabled={isSaving}
                            className="flex items-center gap-1.5 md:gap-2 px-3 md:px-4 py-2 rounded-xl bg-brand-gold text-white font-semibold text-xs md:text-sm hover:bg-brand-gold/90 transition-all hover:scale-105 shadow-lg shadow-brand-gold/20 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {isSaving ? (
                                <div className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
                            ) : (
                                <Save className="w-4 h-4" />
                            )}
                            <span className="hidden sm:inline">{isSaving ? 'Salvando...' : 'Salvar Hierarquia'}</span>
                            <span className="sm:hidden">{isSaving ? '...' : 'Salvar'}</span>
                        </button>
                    </div>
                </header>
                {saveError && (
                    <div className="mx-4 mt-2 px-4 py-2 bg-red-500/10 border border-red-500/30 text-red-400 rounded-lg text-sm flex items-center gap-2">
                        <AlertCircle className="w-4 h-4 shrink-0" />
                        {saveError}
                    </div>
                )}

                <div className="flex-1 flex">
                    <aside className="hidden md:flex w-72 glass-card m-4 mr-0 rounded-2xl p-4 flex-col gap-4 overflow-hidden">
                        <div>
                            <h2 className="font-bold text-sm mb-1">Componentes</h2>
                            <p className="text-xs text-foreground/50">Arraste para a área de trabalho</p>
                        </div>

                        <div className="flex flex-col gap-3">
                            {draggableItems.map((item) => (
                                <div
                                    key={item.type}
                                    draggable
                                    onDragStart={(e) => onDragStart(e, item)}
                                    className="flex items-center gap-3 p-3 rounded-xl bg-foreground/5 hover:bg-foreground/10 border border-foreground/10 cursor-grab active:cursor-grabbing transition-all hover:scale-[1.02] hover:shadow-lg"
                                >
                                    <div className={`p-2 rounded-lg ${item.type === 'department' ? 'bg-blue-500/20 text-blue-500' :
                                        item.type === 'admin' ? 'bg-violet-500/20 text-violet-500' :
                                            item.type === 'manager' ? 'bg-teal-500/20 text-teal-500' :
                                                'bg-brand-gold/20 text-brand-gold'
                                        }`}>
                                        <item.icon className="w-5 h-5" />
                                    </div>
                                    <div className="flex-1">
                                        <p className="font-semibold text-sm">{item.label}</p>
                                        <p className="text-xs text-foreground/50">{item.description}</p>
                                    </div>
                                    <Plus className="w-4 h-4 text-foreground/30" />
                                </div>
                            ))}
                        </div>

                        <div className="mt-4 p-3 rounded-xl bg-blue-500/5 border border-blue-500/10">
                            <h3 className="font-bold text-xs text-blue-400 mb-2 flex items-center gap-1.5">
                                <Info className="w-3.5 h-3.5" />
                                Como funciona
                            </h3>
                            <div className="text-xs text-foreground/50 space-y-1.5">
                                <p><span className="text-blue-400 font-medium">Departamento</span> — Agrupador. Não tem login.</p>
                                <p><span className="text-teal-400 font-medium">Supervisor</span> — Vê tudo abaixo dele na árvore.</p>
                                <p><span className="text-brand-gold font-medium">Analista</span> — Vê apenas os próprios dados.</p>
                            </div>
                        </div>

                        <div className="mt-auto pt-4 border-t border-foreground/10">
                            <h3 className="font-bold text-sm mb-3">Dicas</h3>
                            <ul className="text-xs text-foreground/60 space-y-2">
                                <li className="flex items-start gap-2">
                                    <span className="text-brand-gold">•</span>
                                    Arraste componentes para criar nós
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-brand-gold">•</span>
                                    Conecte arrastando entre os pontos
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-brand-gold">•</span>
                                    Duplo clique para editar/criar conta
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-brand-gold">•</span>
                                    Estrutura flexível: qualquer nó pode ser filho de qualquer outro
                                </li>
                            </ul>
                        </div>
                    </aside>

                    <button
                        onClick={() => setShowMobileComponents(true)}
                        className="md:hidden fixed bottom-20 right-4 z-40 w-12 h-12 rounded-full bg-brand-gold text-white shadow-lg shadow-brand-gold/30 flex items-center justify-center hover:scale-105 transition-transform"
                    >
                        <Plus className="w-6 h-6" />
                    </button>

                    {showMobileComponents && (
                        <div className="md:hidden fixed inset-0 z-50 flex flex-col justify-end">
                            <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowMobileComponents(false)} />
                            <div className="relative bg-background rounded-t-2xl border-t border-foreground/10 p-4 pb-20 max-h-[70vh] overflow-y-auto animate-in slide-in-from-bottom duration-200">
                                <div className="w-10 h-1 bg-foreground/20 rounded-full mx-auto mb-4" />
                                <div className="flex items-center justify-between mb-4">
                                    <h2 className="font-bold text-base">Adicionar Componente</h2>
                                    <button onClick={() => setShowMobileComponents(false)} className="p-2 rounded-lg hover:bg-foreground/10">
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                                <p className="text-xs text-foreground/50 mb-4">Toque para adicionar ao centro da tela</p>
                                <div className="flex flex-col gap-3">
                                    {draggableItems.map((item) => (
                                        <button
                                            key={item.type}
                                            onClick={() => {
                                                if (reactFlowInstance) {
                                                    const position = reactFlowInstance.screenToFlowPosition({ x: window.innerWidth / 2, y: window.innerHeight / 2 });
                                                    const defaultLabels: Record<string, string> = {
                                                        department: `Departamento ${nodeCounter}`,
                                                        admin: `Administrador ${nodeCounter}`,
                                                        manager: `Supervisor ${nodeCounter}`,
                                                        agent: `Analista ${nodeCounter}`,
                                                    };
                                                    const label = defaultLabels[item.type] || `Node ${nodeCounter}`;
                                                    const newNode: HierarchyNode = {
                                                        id: `${item.type}-${Date.now()}`,
                                                        type: item.type,
                                                        position,
                                                        data: {
                                                            label,
                                                            color: departmentColors[nodeCounter % departmentColors.length],
                                                            status: 'online',
                                                            onDelete: deleteNode,
                                                            onEdit: startEditing,
                                                        },
                                                    };
                                                    setNodes((nds) => nds.concat(newNode));
                                                    setNodeCounter((c) => c + 1);
                                                    setShowMobileComponents(false);
                                                }
                                            }}
                                            className="flex items-center gap-3 p-4 rounded-xl bg-foreground/5 hover:bg-foreground/10 border border-foreground/10 transition-all active:scale-[0.98] text-left"
                                        >
                                            <div className={`p-2.5 rounded-lg ${item.type === 'department' ? 'bg-blue-500/20 text-blue-500' :
                                                item.type === 'admin' ? 'bg-violet-500/20 text-violet-500' :
                                                    item.type === 'manager' ? 'bg-teal-500/20 text-teal-500' :
                                                        'bg-brand-gold/20 text-brand-gold'
                                                }`}>
                                                <item.icon className="w-5 h-5" />
                                            </div>
                                            <div className="flex-1">
                                                <p className="font-semibold text-sm">{item.label}</p>
                                                <p className="text-xs text-foreground/50">{item.description}</p>
                                            </div>
                                            <Plus className="w-5 h-5 text-foreground/30" />
                                        </button>
                                    ))}
                                </div>
                                <div className="mt-4 p-3 rounded-xl bg-blue-500/5 border border-blue-500/10">
                                    <h3 className="font-bold text-xs text-blue-400 mb-2 flex items-center gap-1.5">
                                        <Info className="w-3.5 h-3.5" />
                                        Como funciona
                                    </h3>
                                    <div className="text-xs text-foreground/50 space-y-1.5">
                                        <p><span className="text-blue-400 font-medium">Departamento</span> — Agrupador. Não tem login.</p>
                                        <p><span className="text-violet-400 font-medium">Administrador</span> — Acesso total ao sistema.</p>
                                        <p><span className="text-teal-400 font-medium">Supervisor</span> — Vê tudo abaixo dele na árvore.</p>
                                        <p><span className="text-brand-gold font-medium">Analista</span> — Vê apenas os próprios dados.</p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex-1 m-2 md:m-4 glass-card rounded-2xl overflow-hidden" ref={reactFlowWrapper}>
                        <ReactFlow
                            nodes={nodes.map((n) => ({
                                ...n,
                                data: { ...n.data, onDelete: deleteNode, onEdit: startEditing },
                            }))}
                            edges={edges.map((e) => ({
                                ...e,
                                selected: e.id === selectedEdge,
                                style: e.id === selectedEdge ? { stroke: '#ef4444', strokeWidth: 3 } : undefined,
                            }))}
                            onNodesChange={onNodesChange}
                            onEdgesChange={onEdgesChange}
                            onConnect={onConnect}
                            onEdgeClick={onEdgeClick}
                            onPaneClick={() => setSelectedEdge(null)}
                            nodeTypes={nodeTypesWithCallbacks}
                            onInit={setReactFlowInstance}
                            onDrop={onDrop}
                            onDragOver={onDragOver}
                            onNodeDoubleClick={onNodeDoubleClick}
                            fitView
                            className="bg-transparent"
                            snapToGrid
                            snapGrid={[20, 20]}
                            deleteKeyCode={['Backspace', 'Delete']}
                        >
                            <Background variant={BackgroundVariant.Dots} gap={20} size={1} className="opacity-30" />
                            <Controls className="!bg-background/80 !border-foreground/10 !rounded-xl !shadow-xl" />
                            <MiniMap
                                className="!bg-background/80 !border-foreground/10 !rounded-xl"
                                nodeColor={(n) => {
                                    if (n.type === 'department') return '#3b82f6';
                                    if (n.type === 'admin') return '#8b5cf6';
                                    if (n.type === 'manager') return '#14b8a6';
                                    return '#d4a843';
                                }}
                            />

                            {nodes.length === 0 && (
                                <Panel position="top-center">
                                    <div className="mt-20 text-center text-foreground/40">
                                        <Network className="w-16 h-16 mx-auto mb-4 opacity-20" />
                                        <p className="text-lg font-medium">Área de trabalho vazia</p>
                                        <p className="text-sm mt-1">Arraste os componentes da barra lateral para começar</p>
                                    </div>
                                </Panel>
                            )}
                        </ReactFlow>
                    </div>
                </div>

                {selectedEdge && (
                    <div className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 bg-red-500 text-white px-5 py-2.5 rounded-xl shadow-2xl flex items-center gap-3 z-50 animate-fade-in">
                        <span className="text-sm font-medium">Conexão selecionada</span>
                        <button
                            onClick={deleteSelectedEdge}
                            className="flex items-center gap-1.5 px-3 py-1 bg-white/20 hover:bg-white/30 rounded-lg text-sm font-semibold transition-colors"
                        >
                            <X className="w-4 h-4" />
                            Excluir
                        </button>
                        <button
                            onClick={() => setSelectedEdge(null)}
                            className="px-2 py-1 hover:bg-white/20 rounded-lg transition-colors"
                        >
                            <X className="w-3 h-3" />
                        </button>
                    </div>
                )}

                {showSaveSuccess && (
                    <div className="fixed bottom-6 right-6 bg-emerald-500 text-white px-6 py-3 rounded-xl shadow-2xl flex items-center gap-2 animate-fade-in z-50">
                        <CheckCircle2 className="w-5 h-5" />
                        Hierarquia salva com sucesso!
                    </div>
                )}

                {editingNode && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                        <div className="glass-card p-6 rounded-2xl w-full max-w-96 shadow-2xl">
                            <h3 className="font-bold text-lg mb-4">Renomear Nó</h3>
                            <input
                                type="text"
                                value={editLabel}
                                onChange={(e) => setEditLabel(e.target.value)}
                                onKeyDown={(e) => e.key === 'Enter' && saveEdit()}
                                className="w-full px-4 py-2 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:border-brand-gold text-foreground"
                                autoFocus
                            />
                            <div className="flex justify-end gap-2 mt-4">
                                <button
                                    onClick={() => { setEditingNode(null); setEditLabel(''); }}
                                    className="px-4 py-2 rounded-xl bg-foreground/5 hover:bg-foreground/10 transition-colors text-sm"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={saveEdit}
                                    className="px-4 py-2 rounded-xl bg-brand-gold text-white font-semibold text-sm hover:bg-brand-gold/90"
                                >
                                    Salvar
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {showDeptModal && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                        <div className="glass-card p-4 md:p-6 rounded-2xl w-full max-w-[450px] shadow-2xl max-h-[90vh] overflow-y-auto">
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 rounded-lg bg-blue-500/20">
                                        <Building2 className="w-5 h-5 text-blue-500" />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-lg">Departamento</h3>
                                        <p className="text-xs text-foreground/50">Agrupador organizacional (sem login)</p>
                                    </div>
                                </div>
                                <button onClick={() => setShowDeptModal(false)} className="p-2 rounded-lg hover:bg-foreground/10">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-medium text-foreground/70 mb-1 block">Nome do Departamento</label>
                                    <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus-within:border-brand-gold transition-colors">
                                        <Building2 className="w-4 h-4 text-foreground/40" />
                                        <input
                                            type="text"
                                            value={deptForm.name}
                                            onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                                            placeholder="Ex: Vendas, Financeiro, RH..."
                                            className="flex-1 bg-transparent outline-none text-sm"
                                            autoFocus
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="text-sm font-medium text-foreground/70 mb-2 block flex items-center gap-1.5">
                                        <Palette className="w-4 h-4" />
                                        Cor
                                    </label>
                                    <div className="flex gap-2">
                                        {departmentColors.map((c) => (
                                            <button
                                                key={c}
                                                onClick={() => setDeptForm({ ...deptForm, color: c })}
                                                className={`w-8 h-8 rounded-full border-2 transition-all ${deptForm.color === c ? 'scale-110 border-foreground' : 'border-transparent opacity-60 hover:opacity-100'
                                                    } ${c === 'blue' ? 'bg-blue-500' :
                                                        c === 'green' ? 'bg-emerald-500' :
                                                            c === 'purple' ? 'bg-purple-500' :
                                                                c === 'orange' ? 'bg-orange-500' :
                                                                    c === 'pink' ? 'bg-pink-500' :
                                                                        'bg-cyan-500'
                                                    }`}
                                            />
                                        ))}
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end gap-2 mt-6">
                                <button
                                    onClick={() => setShowDeptModal(false)}
                                    className="px-4 py-2 rounded-xl bg-foreground/5 hover:bg-foreground/10 transition-colors text-sm"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={saveDeptForm}
                                    disabled={!deptForm.name.trim()}
                                    className="px-4 py-2 rounded-xl bg-brand-gold text-white font-semibold text-sm hover:bg-brand-gold/90 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    Salvar
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {showAccountModal && accountNodeInfo && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
                        <div className="glass-card p-4 md:p-6 rounded-2xl w-full max-w-[450px] shadow-2xl max-h-[90vh] overflow-y-auto">
                            <div className="flex items-center justify-between mb-6">
                                <div className="flex items-center gap-3">
                                    <div className={`p-2 rounded-lg ${accountNodeInfo.type === 'manager' ? 'bg-teal-500/20' : 'bg-brand-gold/20'}`}>
                                        {accountNodeInfo.type === 'manager'
                                            ? <UserCog className="w-5 h-5 text-teal-500" />
                                            : <User className="w-5 h-5 text-brand-gold" />
                                        }
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-lg">
                                            {existingUserId ? 'Editar' : 'Criar'} Conta — {accountNodeInfo.type === 'manager' ? 'Supervisor' : 'Analista'}
                                        </h3>
                                        <p className="text-xs text-foreground/50">
                                            {accountNodeInfo.type === 'manager' ? 'Visão em cascata — vê tudo abaixo' : 'Vê apenas os próprios dados'}
                                        </p>
                                    </div>
                                </div>
                                <button onClick={() => setShowAccountModal(false)} className="p-2 rounded-lg hover:bg-foreground/10">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {accountNodeInfo.departmentName && (
                                <div className="mb-4 p-3 rounded-xl bg-blue-500/10 border border-blue-500/20 text-sm">
                                    <span className="text-foreground/50">Departamento:</span>{' '}
                                    <span className="font-medium text-blue-400">{accountNodeInfo.departmentName}</span>
                                </div>
                            )}
                            {accountNodeInfo.managerName && (
                                <div className="mb-4 p-3 rounded-xl bg-teal-500/10 border border-teal-500/20 text-sm">
                                    <span className="text-foreground/50">Superior:</span>{' '}
                                    <span className="font-medium text-teal-400">{accountNodeInfo.managerName}</span>
                                </div>
                            )}

                            <div className="space-y-4">
                                <div>
                                    <label className="text-sm font-medium text-foreground/70 mb-1 block">Nome</label>
                                    <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus-within:border-brand-gold transition-colors">
                                        <UserPlus className="w-4 h-4 text-foreground/40" />
                                        <input
                                            type="text"
                                            value={accountForm.name}
                                            onChange={(e) => setAccountForm({ ...accountForm, name: e.target.value })}
                                            placeholder="Nome completo"
                                            className="flex-1 bg-transparent outline-none text-sm"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="text-sm font-medium text-foreground/70 mb-1 block">Email</label>
                                    <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus-within:border-brand-gold transition-colors">
                                        <Mail className="w-4 h-4 text-foreground/40" />
                                        <input
                                            type="email"
                                            value={accountForm.email}
                                            onChange={(e) => setAccountForm({ ...accountForm, email: e.target.value })}
                                            placeholder="email@empresa.com"
                                            className="flex-1 bg-transparent outline-none text-sm"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label className="text-sm font-medium text-foreground/70 mb-1 block">
                                        Senha {existingUserId && <span className="text-foreground/40">(deixe em branco para manter)</span>}
                                    </label>
                                    <div className="flex items-center gap-2 px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus-within:border-brand-gold transition-colors">
                                        <Lock className="w-4 h-4 text-foreground/40" />
                                        <input
                                            type="password"
                                            value={accountForm.password}
                                            onChange={(e) => setAccountForm({ ...accountForm, password: e.target.value })}
                                            placeholder={existingUserId ? 'Nova senha (opcional)' : 'Senha de acesso'}
                                            className="flex-1 bg-transparent outline-none text-sm"
                                        />
                                    </div>
                                </div>
                            </div>

                            {accountError && (
                                <div className="mt-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-sm text-red-400 flex items-center gap-2">
                                    <AlertCircle className="w-4 h-4" />
                                    {accountError}
                                </div>
                            )}

                            {accountSuccess && (
                                <div className="mt-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-sm text-emerald-400 flex items-center gap-2">
                                    <CheckCircle2 className="w-4 h-4" />
                                    Conta {existingUserId ? 'atualizada' : 'criada'} com sucesso!
                                </div>
                            )}

                            <div className="flex justify-end gap-2 mt-6">
                                <button
                                    onClick={() => setShowAccountModal(false)}
                                    className="px-4 py-2 rounded-xl bg-foreground/5 hover:bg-foreground/10 transition-colors text-sm"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={saveAccount}
                                    disabled={accountSaving || accountSuccess}
                                    className="flex items-center gap-2 px-4 py-2 rounded-xl bg-brand-gold text-white font-semibold text-sm hover:bg-brand-gold/90 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {accountSaving ? (
                                        <div className="w-4 h-4 border-2 border-black border-t-transparent rounded-full animate-spin" />
                                    ) : (
                                        <UserPlus className="w-4 h-4" />
                                    )}
                                    {existingUserId ? 'Atualizar' : 'Criar Conta'}
                                </button>
                            </div>
                        </div>
                    </div>
                )}
            </div>
    );
}
