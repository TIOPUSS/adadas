'use client';
import { useState, useCallback, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import {
    Users,
    ChevronRight,
    ChevronDown,
    Building2,
    UserCog,
    User,
    Shield,
    Search,
    Mail,
    MessageCircle,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { usePresence } from '@/hooks/usePresence';
import { useAuth } from '@/hooks/useAuth';
import { useCachedFetch } from '@/hooks/useCachedFetch';

interface Department {
    id: string;
    name: string;
    color: string;
}

interface Position {
    id: string;
    name: string;
    slug: string;
    level: number;
    visibilityScope: string;
    color: string;
    icon: string;
}

interface ManagerRef {
    id: string;
    name: string;
}

interface UserData {
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
    department?: Department | null;
    departmentId?: string | null;
    position?: Position | null;
    positionId?: string | null;
    manager?: ManagerRef | null;
    managerId?: string | null;
    subordinates?: { id: string; name: string; role: string; status: string; department?: Department | null; position?: Position | null; managerId?: string | null }[];
    _count?: { assignedContacts: number; subordinates: number };
}

interface TreeNode {
    user: UserData;
    children: TreeNode[];
}

const roleColors: Record<string, string> = {
    'ADMIN': 'bg-purple-500/20 text-purple-500 border-purple-500/30',
    'MANAGER': 'bg-teal-500/20 text-teal-500 border-teal-500/30',
    'AGENT': 'bg-brand-gold/20 text-brand-gold border-brand-gold/30',
};

const statusColors: Record<string, string> = {
    'Online': 'bg-emerald-500',
    'Offline': 'bg-gray-400',
    'Busy': 'bg-blue-500',
    'Away': 'bg-orange-400',
};

const roleLabels: Record<string, string> = {
    'ADMIN': 'Administrador',
    'MANAGER': 'Supervisor',
    'AGENT': 'Analista',
};

function UserCard({ user, depth = 0, isOnline }: { user: UserData; depth?: number; isOnline?: boolean }) {
    const online = isOnline ?? user.status === 'Online';
    return (
        <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.02] hover:bg-foreground/[0.05] border border-foreground/5 transition-all group">
            <div className="relative">
                <div className="w-10 h-10 rounded-full bg-gradient-to-br from-brand-gold/20 to-brand-gold/5 flex items-center justify-center border border-brand-gold/20">
                    <span className="text-sm font-bold text-brand-gold">
                        {user.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                    </span>
                </div>
                <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-background ${online ? 'bg-emerald-500' : 'bg-gray-400'}`} />
            </div>
            <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2">
                    <p className="font-semibold text-sm truncate">{user.name}</p>
                    <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${roleColors[user.role] || roleColors.AGENT}`}>
                        {roleLabels[user.role] || user.role}
                    </span>
                </div>
                <div className="flex items-center gap-2 mt-0.5">
                    {user.position && (
                        <span className="text-[10px] text-foreground/40 flex items-center gap-0.5">
                            <UserCog className="w-3 h-3" />
                            {user.position.name}
                        </span>
                    )}
                    {user.department && (
                        <span className="text-[10px] text-foreground/40 flex items-center gap-0.5">
                            <Building2 className="w-3 h-3" />
                            {user.department.name}
                        </span>
                    )}
                    {user.email && (
                        <span className="text-[10px] text-foreground/40 flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition-opacity">
                            <Mail className="w-3 h-3" />
                            {user.email}
                        </span>
                    )}
                </div>
            </div>
            <div className="flex items-center gap-2 text-foreground/30">
                {user._count && user._count.subordinates > 0 && (
                    <span className="text-[10px] flex items-center gap-0.5 bg-foreground/5 px-1.5 py-0.5 rounded-full">
                        <Users className="w-3 h-3" />
                        {user._count.subordinates}
                    </span>
                )}
                {user._count && user._count.assignedContacts > 0 && (
                    <span className="text-[10px] flex items-center gap-0.5 bg-foreground/5 px-1.5 py-0.5 rounded-full">
                        <MessageCircle className="w-3 h-3" />
                        {user._count.assignedContacts}
                    </span>
                )}
            </div>
        </div>
    );
}

function TreeBranch({ node, depth = 0, defaultExpanded = true, isUserOnline }: { node: TreeNode; depth?: number; defaultExpanded?: boolean; isUserOnline: (id: string) => boolean }) {
    const [expanded, setExpanded] = useState(defaultExpanded);
    const hasChildren = node.children.length > 0;

    return (
        <div className={depth > 0 ? 'ml-6 pl-4 border-l-2 border-foreground/5' : ''}>
            <div className="flex items-center gap-1 mb-1.5">
                {hasChildren && (
                    <button
                        onClick={() => setExpanded(!expanded)}
                        className="p-0.5 rounded hover:bg-foreground/10 transition-colors text-foreground/40"
                    >
                        {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronRight className="w-4 h-4" />}
                    </button>
                )}
                {!hasChildren && <div className="w-5" />}
                <div className="flex-1">
                    <UserCard user={node.user} depth={depth} isOnline={isUserOnline(node.user.id)} />
                </div>
            </div>
            {expanded && hasChildren && (
                <div className="space-y-1.5 mt-1">
                    {node.children.map((child) => (
                        <TreeBranch key={child.user.id} node={child} depth={depth + 1} defaultExpanded={depth < 1} isUserOnline={isUserOnline} />
                    ))}
                </div>
            )}
        </div>
    );
}

export default function TeamViewPage() {
    const router = useRouter();
    const auth = useAuth();
    const [search, setSearch] = useState('');
    const [filterRole, setFilterRole] = useState<string>('');
    const [filterDept, setFilterDept] = useState<string>('');
    const [viewMode, setViewMode] = useState<'tree' | 'list'>('tree');
    const { isUserOnline, onlineCount } = usePresence();
    const { data: usersRaw, loading: loadingTeam } = useCachedFetch<UserData[]>('/api/team/members');

    useEffect(() => {
        if (auth?.role === 'AGENT') {
            router.push('/dashboard');
        }
    }, [auth?.role, router]);

    const users = usersRaw || [];
    const loading = loadingTeam && !usersRaw;

    const departments = Array.from(
        new Map(users.filter(u => u.department).map(u => [u.department!.id, u.department!])).values()
    );

    const filteredUsers = users.filter(u => {
        if (search) {
            const q = search.toLowerCase();
            const matchName = u.name.toLowerCase().includes(q);
            const matchEmail = u.email.toLowerCase().includes(q);
            const matchPos = u.position?.name?.toLowerCase().includes(q);
            if (!matchName && !matchEmail && !matchPos) return false;
        }
        if (filterRole && u.role !== filterRole) return false;
        if (filterDept && u.department?.id !== filterDept) return false;
        return true;
    });

    const buildTree = useCallback((): TreeNode[] => {
        const userMap = new Map<string, TreeNode>();
        filteredUsers.forEach(u => {
            userMap.set(u.id, { user: u, children: [] });
        });

        const roots: TreeNode[] = [];

        filteredUsers.forEach(u => {
            const node = userMap.get(u.id)!;
            if (u.managerId && userMap.has(u.managerId)) {
                userMap.get(u.managerId)!.children.push(node);
            } else {
                roots.push(node);
            }
        });

        const sortNodes = (nodes: TreeNode[]) => {
            nodes.sort((a, b) => {
                const roleOrder: Record<string, number> = { ADMIN: 0, MANAGER: 1, AGENT: 2 };
                const ra = roleOrder[a.user.role] ?? 3;
                const rb = roleOrder[b.user.role] ?? 3;
                if (ra !== rb) return ra - rb;
                return a.user.name.localeCompare(b.user.name);
            });
            nodes.forEach(n => sortNodes(n.children));
        };
        sortNodes(roots);

        return roots;
    }, [filteredUsers]);

    const tree = buildTree();

    const stats = {
        total: users.length,
        admins: users.filter(u => u.role === 'ADMIN').length,
        managers: users.filter(u => u.role === 'MANAGER').length,
        agents: users.filter(u => u.role === 'AGENT').length,
        online: users.filter(u => u.status === 'Online').length,
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-brand-gold/30 border-t-brand-gold rounded-full animate-spin" />
                    <p className="text-sm text-foreground/60 font-medium">Carregando equipe...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col overflow-hidden bg-background text-foreground">
                <PageHeader
                    title="Minha Equipe"
                    subtitle={auth?.role === 'ADMIN' ? 'Todos os membros da organização' : 'Seus subordinados diretos e indiretos'}
                    icon={Users}
                    badge={auth?.role}
                    actions={
                        <div className="flex items-center bg-foreground/5 rounded-xl overflow-hidden border border-foreground/10">
                            <button
                                onClick={() => setViewMode('tree')}
                                className={`px-3 py-1.5 text-xs font-medium transition-colors ${viewMode === 'tree' ? 'bg-brand-gold text-white' : 'text-foreground/50 hover:text-foreground'}`}
                            >
                                Hierarquia
                            </button>
                            <button
                                onClick={() => setViewMode('list')}
                                className={`px-3 py-1.5 text-xs font-medium transition-colors ${viewMode === 'list' ? 'bg-brand-gold text-white' : 'text-foreground/50 hover:text-foreground'}`}
                            >
                                Lista
                            </button>
                        </div>
                    }
                />

                <div className="px-4 md:px-8 py-3 md:py-4 flex items-center gap-3 flex-wrap">
                    <div className="flex items-center gap-4 text-xs overflow-x-auto flex-nowrap">
                        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-foreground/5 border border-foreground/10">
                            <Users className="w-3.5 h-3.5 text-foreground/40" />
                            <span className="text-foreground/40">Total:</span>
                            <span className="font-bold">{stats.total}</span>
                        </span>
                        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-purple-500/5 border border-purple-500/10">
                            <Shield className="w-3.5 h-3.5 text-purple-500/60" />
                            <span className="text-purple-500/60">Admin:</span>
                            <span className="font-bold text-purple-500">{stats.admins}</span>
                        </span>
                        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-500/5 border border-teal-500/10">
                            <UserCog className="w-3.5 h-3.5 text-teal-500/60" />
                            <span className="text-teal-500/60">Supervisores:</span>
                            <span className="font-bold text-teal-500">{stats.managers}</span>
                        </span>
                        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-brand-gold/5 border border-brand-gold/10">
                            <User className="w-3.5 h-3.5 text-brand-gold/60" />
                            <span className="text-brand-gold/60">Analistas:</span>
                            <span className="font-bold text-brand-gold">{stats.agents}</span>
                        </span>
                        <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/5 border border-emerald-500/10">
                            <div className="w-2 h-2 rounded-full bg-emerald-500" />
                            <span className="text-emerald-500/60">Online:</span>
                            <span className="font-bold text-emerald-500">{stats.online}</span>
                        </span>
                    </div>
                </div>

                <div className="px-4 md:px-8 pb-3 flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
                    <div className="relative flex-1 max-w-sm">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar por nome, email ou cargo..."
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:ring-2 focus:ring-brand-gold/50 text-sm"
                        />
                    </div>
                    <select
                        value={filterRole}
                        onChange={(e) => setFilterRole(e.target.value)}
                        className="px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                    >
                        <option value="">Todos os cargos</option>
                        <option value="ADMIN">Administrador</option>
                        <option value="MANAGER">Supervisor</option>
                        <option value="AGENT">Analista</option>
                    </select>
                    {departments.length > 0 && (
                        <select
                            value={filterDept}
                            onChange={(e) => setFilterDept(e.target.value)}
                            className="px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
                        >
                            <option value="">Todos os departamentos</option>
                            {departments.map(d => (
                                <option key={d.id} value={d.id}>{d.name}</option>
                            ))}
                        </select>
                    )}
                </div>

                <div className="flex-1 overflow-y-auto px-4 md:px-8 pb-20 md:pb-8">
                    {filteredUsers.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 text-foreground/30">
                            <Users className="w-16 h-16 mb-4 opacity-30" />
                            <p className="text-lg font-medium">Nenhum membro encontrado</p>
                            <p className="text-sm mt-1">Tente ajustar os filtros de busca</p>
                        </div>
                    ) : viewMode === 'tree' ? (
                        <div className="space-y-2">
                            {tree.map((node) => (
                                <TreeBranch key={node.user.id} node={node} defaultExpanded={true} isUserOnline={isUserOnline} />
                            ))}
                        </div>
                    ) : (
                        <div className="space-y-1.5">
                            {filteredUsers.map((u) => (
                                <UserCard key={u.id} user={u} isOnline={isUserOnline(u.id)} />
                            ))}
                        </div>
                    )}
                </div>
        </div>
    );
}
