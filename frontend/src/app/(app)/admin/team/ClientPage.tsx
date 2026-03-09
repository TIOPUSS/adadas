'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
    Users,
    Plus,
    Search,
    Pencil,
    Trash2,
    X,
    Shield,
    Building2,
    Star,
} from 'lucide-react';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import { getAuthHeaders, getUserRole } from '@/lib/auth';
interface Department {
    id: string;
    name: string;
    color: string;
}

interface UserDepartmentEntry {
    id: string;
    departmentId: string;
    isPrimary: boolean;
    department: Department;
}

interface UserData {
    id: string;
    name: string;
    email: string;
    role: string;
    status: string;
    department?: Department | null;
    departmentId?: string | null;
    userDepartments?: UserDepartmentEntry[];
    manager?: { id: string; name: string } | null;
    managerId?: string | null;
    _count?: { assignedContacts: number };
}

const roleColors: Record<string, string> = {
    'ADMIN': 'bg-purple-500/20 text-purple-500 border-purple-500/30',
    'MANAGER': 'bg-teal-500/20 text-teal-500 border-teal-500/30',
    'AGENT': 'bg-brand-gold/20 text-brand-gold border-brand-gold/30',
};

const roleLabels: Record<string, string> = {
    'ADMIN': 'Administrador',
    'MANAGER': 'Supervisor',
    'AGENT': 'Analista',
};

export default function TeamPage() {
    const router = useRouter();
    const [isAuthorized, setIsAuthorized] = useState(false);
    const [users, setUsers] = useState<UserData[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [filterRole, setFilterRole] = useState<string>('all');
    const [filterDept, setFilterDept] = useState<string>('all');

    const [showUserModal, setShowUserModal] = useState(false);
    const [showDeptModal, setShowDeptModal] = useState(false);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState<string | null>(null);
    const [editingUser, setEditingUser] = useState<UserData | null>(null);

    const [userForm, setUserForm] = useState({ name: '', email: '', password: '', role: 'AGENT', departmentIds: [] as string[], managerId: '' });
    const [deptForm, setDeptForm] = useState({ name: '', color: 'blue' });
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [activeTab, setActiveTab] = useState<'users' | 'departments'>('users');

    const getHeaders = useCallback(() => {
        return {
            'Content-Type': 'application/json',
            ...getAuthHeaders(),
        };
    }, []);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push('/dashboard');
        } else {
            setIsAuthorized(true);
            loadData();
        }
    }, [router]);

    const loadData = async () => {
        const headers = { ...getAuthHeaders() };

        try {
            const [usersRes, deptsRes] = await Promise.all([
                fetch('/api/admin/users', { headers }),
                fetch('/api/whatsapp/departments', { headers }),
            ]);

            if (usersRes.ok) {
                const data = await usersRes.json();
                setUsers(Array.isArray(data) ? data : []);
            }
            if (deptsRes.ok) {
                const data = await deptsRes.json();
                setDepartments(Array.isArray(data) ? data : []);
            }
        } catch (err) {
            console.error('Failed to load admin data:', err);
        }
    };

    const getUserDeptIds = (u: UserData): string[] => {
        if (u.userDepartments && u.userDepartments.length > 0) {
            return u.userDepartments.map(ud => ud.departmentId);
        }
        return u.departmentId ? [u.departmentId] : [];
    };

    const saveUser = async () => {
        setSaving(true);
        setError('');
        try {
            const headers = getHeaders();
            const url = editingUser ? `/api/admin/users/${editingUser.id}` : '/api/admin/users';
            const method = editingUser ? 'PUT' : 'POST';
            const body: any = {
                name: userForm.name,
                email: userForm.email,
                role: userForm.role,
                departmentIds: userForm.departmentIds,
                departmentId: userForm.departmentIds[0] || null,
                managerId: userForm.managerId || null,
            };
            if (userForm.password) body.password = userForm.password;
            if (!editingUser && !body.password) {
                setError('Senha obrigatória');
                setSaving(false);
                return;
            }

            const res = await fetch(url, { method, headers, body: JSON.stringify(body) });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao salvar');

            await loadData();
            setShowUserModal(false);
            setEditingUser(null);
            setUserForm({ name: '', email: '', password: '', role: 'AGENT', departmentIds: [], managerId: '' });
        } catch (err: any) {
            setError(err.message);
        }
        setSaving(false);
    };

    const deleteUser = async (id: string) => {
        const headers = getHeaders();
        await fetch(`/api/admin/users/${id}`, { method: 'DELETE', headers });
        setShowDeleteConfirm(null);
        await loadData();
    };

    const saveDept = async () => {
        setSaving(true);
        setError('');
        try {
            const headers = getHeaders();
            const res = await fetch('/api/admin/departments', {
                method: 'POST',
                headers,
                body: JSON.stringify(deptForm),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao salvar');

            await loadData();
            setShowDeptModal(false);
            setDeptForm({ name: '', color: 'blue' });
        } catch (err: any) {
            setError(err.message);
        }
        setSaving(false);
    };

    const deleteDept = async (id: string) => {
        const headers = getHeaders();
        await fetch(`/api/admin/departments/${id}`, { method: 'DELETE', headers });
        await loadData();
    };

    const openEditUser = (user: UserData) => {
        setEditingUser(user);
        const deptIds = getUserDeptIds(user);
        setUserForm({
            name: user.name,
            email: user.email,
            password: '',
            role: user.role,
            departmentIds: deptIds,
            managerId: user.managerId || '',
        });
        setShowUserModal(true);
        setError('');
    };

    const openNewUser = () => {
        setEditingUser(null);
        setUserForm({ name: '', email: '', password: '', role: 'AGENT', departmentIds: [], managerId: '' });
        setShowUserModal(true);
        setError('');
    };

    const toggleDepartment = (deptId: string) => {
        setUserForm(prev => {
            const current = prev.departmentIds;
            if (current.includes(deptId)) {
                return { ...prev, departmentIds: current.filter(id => id !== deptId) };
            } else {
                return { ...prev, departmentIds: [...current, deptId] };
            }
        });
    };

    const filteredUsers = users.filter((u) => {
        const matchSearch = u.name.toLowerCase().includes(searchQuery.toLowerCase()) || u.email.toLowerCase().includes(searchQuery.toLowerCase());
        const matchRole = filterRole === 'all' || u.role === filterRole;
        const uDeptIds = getUserDeptIds(u);
        const matchDept = filterDept === 'all' || uDeptIds.includes(filterDept);
        return matchSearch && matchRole && matchDept;
    });

    const managers = users.filter(u => u.role === 'ADMIN' || u.role === 'MANAGER');

    const getDeptUsersCount = (deptId: string): number => {
        return users.filter(u => getUserDeptIds(u).includes(deptId)).length;
    };

    const getDeptUsers = (deptId: string): UserData[] => {
        return users.filter(u => getUserDeptIds(u).includes(deptId));
    };

    if (!isAuthorized) {
        return (
            <div className="flex h-screen items-center justify-center bg-background">
                <div className="animate-spin w-8 h-8 border-4 border-brand-gold border-t-transparent rounded-full" />
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col overflow-hidden bg-background text-foreground">
                <header className="glass-header h-16 flex items-center justify-between px-4 md:px-6">
                    <div className="flex items-center gap-4">
                        <Users className="w-6 h-6 text-brand-gold" />
                        <div>
                            <h1 className="font-bold text-lg">Gerenciar Equipe</h1>
                            <p className="text-xs text-foreground/50">Contas e departamentos</p>
                        </div>
                    </div>
                    <div className="flex items-center gap-3">
                        <ThemeToggle />
                    </div>
                </header>

                <div className="flex-1 overflow-auto p-4 md:p-6 pb-20 md:pb-6">
                    <div className="flex gap-2 mb-6">
                        {(['users', 'departments'] as const).map((tab) => (
                            <button
                                key={tab}
                                onClick={() => setActiveTab(tab)}
                                className={`px-4 py-2 rounded-xl text-sm font-medium transition-all ${activeTab === tab ? 'bg-brand-gold text-white shadow-lg shadow-brand-gold/20' : 'glass-card hover:bg-foreground/5'}`}
                            >
                                {tab === 'users' ? 'Usuarios' : 'Departamentos'}
                                <span className="ml-2 px-2 py-0.5 rounded-full text-xs bg-foreground/10">
                                    {tab === 'users' ? users.length : departments.length}
                                </span>
                            </button>
                        ))}
                    </div>

                    {activeTab === 'users' && (
                        <div>
                            <div className="flex gap-3 mb-4 flex-wrap">
                                <div className="flex-1 min-w-[200px] relative">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
                                    <input
                                        type="text"
                                        placeholder="Buscar usuarios..."
                                        value={searchQuery}
                                        onChange={(e) => setSearchQuery(e.target.value)}
                                        className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:ring-2 focus:ring-brand-gold text-sm"
                                    />
                                </div>
                                <select
                                    value={filterRole}
                                    onChange={(e) => setFilterRole(e.target.value)}
                                    className="px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold"
                                >
                                    <option value="all">Todas as funcoes</option>
                                    <option value="ADMIN">Administrador</option>
                                    <option value="MANAGER">Supervisor</option>
                                    <option value="AGENT">Analista</option>
                                </select>
                                <select
                                    value={filterDept}
                                    onChange={(e) => setFilterDept(e.target.value)}
                                    className="px-3 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-brand-gold"
                                >
                                    <option value="all">Todos os dept.</option>
                                    {departments.map((d) => (
                                        <option key={d.id} value={d.id}>{d.name}</option>
                                    ))}
                                </select>
                                <button
                                    onClick={openNewUser}
                                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-gold text-white font-semibold text-sm hover:bg-brand-gold/90 transition-all hover:scale-105 shadow-lg shadow-brand-gold/20"
                                >
                                    <Plus className="w-4 h-4" />
                                    Nova Conta
                                </button>
                            </div>

                            <div className="grid gap-3">
                                {filteredUsers.map((u) => {
                                    const uDepts = u.userDepartments && u.userDepartments.length > 0
                                        ? u.userDepartments
                                        : (u.department ? [{ id: '', departmentId: u.departmentId || '', isPrimary: true, department: u.department }] : []);

                                    return (
                                        <div key={u.id} className="glass-card rounded-xl p-4 flex items-center gap-4 hover:bg-foreground/[0.03] transition-colors">
                                            <div className="w-10 h-10 rounded-full bg-brand-gold/20 flex items-center justify-center text-brand-gold font-bold text-sm">
                                                {u.name.charAt(0).toUpperCase()}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-semibold text-sm truncate">{u.name}</p>
                                                <p className="text-xs text-foreground/50 truncate">{u.email}</p>
                                            </div>
                                            <span className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${roleColors[u.role] || 'bg-gray-500/20 text-gray-500'}`}>
                                                {roleLabels[u.role] || u.role}
                                            </span>
                                            <div className="hidden sm:flex items-center gap-1.5 flex-wrap max-w-[300px]">
                                                {uDepts.map((ud) => (
                                                    <span
                                                        key={ud.departmentId}
                                                        className={`px-2 py-0.5 rounded-lg text-xs border inline-flex items-center gap-1 ${
                                                            ud.isPrimary
                                                                ? 'bg-blue-500/15 text-blue-400 border-blue-500/25'
                                                                : 'bg-foreground/5 text-foreground/60 border-foreground/10'
                                                        }`}
                                                    >
                                                        <Building2 className="w-3 h-3" />
                                                        {ud.department.name}
                                                        {ud.isPrimary && uDepts.length > 1 && <Star className="w-2.5 h-2.5 fill-current" />}
                                                    </span>
                                                ))}
                                            </div>
                                            {u.manager && (
                                                <span className="px-2.5 py-1 rounded-lg text-xs bg-teal-500/10 text-teal-400 border border-teal-500/20 hidden lg:inline">
                                                    &#8593; {u.manager.name}
                                                </span>
                                            )}
                                            <span className={`w-2 h-2 rounded-full ${u.status === 'Online' ? 'bg-emerald-500' : 'bg-foreground/20'}`} />
                                            <div className="flex gap-1">
                                                <button onClick={() => openEditUser(u)} className="p-2 rounded-lg hover:bg-foreground/5 text-foreground/50 hover:text-foreground transition-colors">
                                                    <Pencil className="w-4 h-4" />
                                                </button>
                                                <button onClick={() => setShowDeleteConfirm(u.id)} className="p-2 rounded-lg hover:bg-red-500/10 text-foreground/50 hover:text-red-500 transition-colors">
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                                {filteredUsers.length === 0 && (
                                    <div className="text-center py-12 text-foreground/40">
                                        <Users className="w-12 h-12 mx-auto mb-3 opacity-40" />
                                        <p className="font-medium">Nenhum usuario encontrado</p>
                                        <p className="text-sm mt-1">Clique em &quot;Nova Conta&quot; para criar</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}

                    {activeTab === 'departments' && (
                        <div>
                            <div className="flex justify-between items-center mb-4">
                                <p className="text-sm text-foreground/60">Gerencie os departamentos da organizacao</p>
                                <button
                                    onClick={() => { setDeptForm({ name: '', color: 'blue' }); setShowDeptModal(true); setError(''); }}
                                    className="flex items-center gap-2 px-4 py-2.5 rounded-xl bg-brand-gold text-white font-semibold text-sm hover:bg-brand-gold/90 transition-all hover:scale-105 shadow-lg shadow-brand-gold/20"
                                >
                                    <Plus className="w-4 h-4" />
                                    Novo Departamento
                                </button>
                            </div>

                            <div className="grid gap-3">
                                {departments.map((dept) => {
                                    const deptUsers = getDeptUsers(dept.id);
                                    return (
                                        <div key={dept.id} className="glass-card rounded-xl p-4 flex items-center gap-4 hover:bg-foreground/[0.03] transition-colors">
                                            <div className="w-10 h-10 rounded-xl bg-blue-500/20 flex items-center justify-center">
                                                <Building2 className="w-5 h-5 text-blue-500" />
                                            </div>
                                            <div className="flex-1">
                                                <p className="font-semibold text-sm">{dept.name}</p>
                                                <p className="text-xs text-foreground/50">{deptUsers.length} membros</p>
                                            </div>
                                            <div className="flex -space-x-2">
                                                {deptUsers.slice(0, 4).map((u) => (
                                                    <div key={u.id} className="w-7 h-7 rounded-full bg-foreground/10 border-2 border-background flex items-center justify-center text-xs font-bold">
                                                        {u.name.charAt(0)}
                                                    </div>
                                                ))}
                                                {deptUsers.length > 4 && (
                                                    <div className="w-7 h-7 rounded-full bg-foreground/5 border-2 border-background flex items-center justify-center text-xs">
                                                        +{deptUsers.length - 4}
                                                    </div>
                                                )}
                                            </div>
                                            <button onClick={() => deleteDept(dept.id)} className="p-2 rounded-lg hover:bg-red-500/10 text-foreground/50 hover:text-red-500 transition-colors">
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    );
                                })}
                                {departments.length === 0 && (
                                    <div className="text-center py-12 text-foreground/40">
                                        <Building2 className="w-12 h-12 mx-auto mb-3 opacity-40" />
                                        <p className="font-medium">Nenhum departamento</p>
                                        <p className="text-sm mt-1">Crie departamentos na hierarquia ou aqui manualmente</p>
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                </div>

            {showUserModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
                    <div className="glass-card rounded-2xl p-6 w-[480px] max-h-[90vh] overflow-auto">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-lg font-bold">{editingUser ? 'Editar Conta' : 'Nova Conta'}</h2>
                            <button onClick={() => setShowUserModal(false)} className="p-1 rounded-lg hover:bg-foreground/5">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {error && (
                            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm">{error}</div>
                        )}

                        <div className="space-y-4">
                            <div>
                                <label className="text-xs font-medium text-foreground/60 mb-1.5 block">Nome</label>
                                <input
                                    type="text"
                                    value={userForm.name}
                                    onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                                    className="w-full px-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:ring-2 focus:ring-brand-gold text-sm"
                                    placeholder="Nome completo"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground/60 mb-1.5 block">Email</label>
                                <input
                                    type="email"
                                    value={userForm.email}
                                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                                    className="w-full px-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:ring-2 focus:ring-brand-gold text-sm"
                                    placeholder="email@exemplo.com"
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground/60 mb-1.5 block">
                                    Senha {editingUser && <span className="text-foreground/40">(deixe vazio para manter)</span>}
                                </label>
                                <input
                                    type="password"
                                    value={userForm.password}
                                    onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                                    className="w-full px-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:ring-2 focus:ring-brand-gold text-sm"
                                    placeholder={editingUser ? '••••••••' : 'Senha'}
                                />
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground/60 mb-1.5 block">Funcao</label>
                                <select
                                    value={userForm.role}
                                    onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                                    className="w-full px-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:ring-2 focus:ring-brand-gold text-sm"
                                >
                                    <option value="ADMIN">Administrador</option>
                                    <option value="MANAGER">Supervisor</option>
                                    <option value="AGENT">Analista</option>
                                </select>
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground/60 mb-1.5 block">
                                    Departamentos
                                    {userForm.departmentIds.length > 0 && (
                                        <span className="ml-2 text-foreground/40">({userForm.departmentIds.length} selecionado{userForm.departmentIds.length > 1 ? 's' : ''})</span>
                                    )}
                                </label>
                                <div className="rounded-xl bg-foreground/5 border border-foreground/10 p-2 max-h-[180px] overflow-auto space-y-1">
                                    {departments.length === 0 && (
                                        <p className="text-xs text-foreground/40 text-center py-2">Nenhum departamento cadastrado</p>
                                    )}
                                    {departments.map((d) => {
                                        const isSelected = userForm.departmentIds.includes(d.id);
                                        const isPrimary = userForm.departmentIds[0] === d.id;
                                        return (
                                            <button
                                                key={d.id}
                                                type="button"
                                                onClick={() => toggleDepartment(d.id)}
                                                className={`w-full flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-all text-left ${
                                                    isSelected
                                                        ? 'bg-blue-500/15 text-blue-400 border border-blue-500/25'
                                                        : 'hover:bg-foreground/5 text-foreground/70 border border-transparent'
                                                }`}
                                            >
                                                <div className={`w-4 h-4 rounded border-2 flex items-center justify-center ${
                                                    isSelected ? 'border-blue-400 bg-blue-400' : 'border-foreground/30'
                                                }`}>
                                                    {isSelected && <span className="text-white text-[10px] font-bold">&#10003;</span>}
                                                </div>
                                                <Building2 className="w-3.5 h-3.5" />
                                                <span className="flex-1">{d.name}</span>
                                                {isPrimary && isSelected && (
                                                    <span className="px-1.5 py-0.5 rounded text-[10px] bg-blue-500/20 text-blue-300 flex items-center gap-0.5">
                                                        <Star className="w-2.5 h-2.5 fill-current" />
                                                        Principal
                                                    </span>
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                                <p className="text-[11px] text-foreground/40 mt-1">O primeiro departamento selecionado sera o principal</p>
                            </div>
                            <div>
                                <label className="text-xs font-medium text-foreground/60 mb-1.5 block">Superior</label>
                                <select
                                    value={userForm.managerId}
                                    onChange={(e) => setUserForm({ ...userForm, managerId: e.target.value })}
                                    className="w-full px-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:ring-2 focus:ring-brand-gold text-sm"
                                >
                                    <option value="">Nenhum</option>
                                    {managers.map((u) => (
                                        <option key={u.id} value={u.id}>
                                            {u.name} ({roleLabels[u.role]}) {u.department ? `- ${u.department.name}` : ''}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex gap-3 mt-6">
                            <button
                                onClick={() => setShowUserModal(false)}
                                className="flex-1 px-4 py-2.5 rounded-xl border border-foreground/20 hover:bg-foreground/5 transition-colors text-sm"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={saveUser}
                                disabled={saving || !userForm.name || !userForm.email || (!editingUser && !userForm.password)}
                                className="flex-1 px-4 py-2.5 rounded-xl bg-brand-gold text-white font-semibold text-sm hover:bg-brand-gold/90 transition-colors disabled:opacity-50"
                            >
                                {saving ? 'Salvando...' : editingUser ? 'Atualizar' : 'Criar Conta'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showDeptModal && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
                    <div className="glass-card rounded-2xl p-6 w-[400px]">
                        <div className="flex items-center justify-between mb-6">
                            <h2 className="text-lg font-bold">Novo Departamento</h2>
                            <button onClick={() => setShowDeptModal(false)} className="p-1 rounded-lg hover:bg-foreground/5">
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        {error && (
                            <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-500 text-sm">{error}</div>
                        )}

                        <div>
                            <label className="text-xs font-medium text-foreground/60 mb-1.5 block">Nome</label>
                            <input
                                type="text"
                                value={deptForm.name}
                                onChange={(e) => setDeptForm({ ...deptForm, name: e.target.value })}
                                className="w-full px-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:ring-2 focus:ring-brand-gold text-sm"
                                placeholder="Nome do departamento"
                            />
                        </div>

                        <div className="flex gap-3 mt-6">
                            <button
                                onClick={() => setShowDeptModal(false)}
                                className="flex-1 px-4 py-2.5 rounded-xl border border-foreground/20 hover:bg-foreground/5 transition-colors text-sm"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={saveDept}
                                disabled={saving || !deptForm.name}
                                className="flex-1 px-4 py-2.5 rounded-xl bg-brand-gold text-white font-semibold text-sm hover:bg-brand-gold/90 transition-colors disabled:opacity-50"
                            >
                                {saving ? 'Salvando...' : 'Criar'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showDeleteConfirm && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50">
                    <div className="glass-card rounded-2xl p-6 w-[380px]">
                        <div className="text-center">
                            <div className="w-12 h-12 rounded-full bg-red-500/20 flex items-center justify-center mx-auto mb-4">
                                <Trash2 className="w-6 h-6 text-red-500" />
                            </div>
                            <h3 className="font-bold text-lg mb-2">Excluir Conta?</h3>
                            <p className="text-sm text-foreground/60 mb-6">Esta acao nao pode ser desfeita. Todos os chats atribuidos serao desvinculados.</p>
                        </div>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowDeleteConfirm(null)}
                                className="flex-1 px-4 py-2.5 rounded-xl border border-foreground/20 hover:bg-foreground/5 transition-colors text-sm"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={() => deleteUser(showDeleteConfirm)}
                                className="flex-1 px-4 py-2.5 rounded-xl bg-red-500 text-white font-semibold text-sm hover:bg-red-600 transition-colors"
                            >
                                Excluir
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
