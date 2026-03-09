'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { Target, Plus, Pencil, Trash2, Save, X, ArrowUpDown, Building2, Zap, AlertTriangle, Search } from 'lucide-react';
import { getAuthHeaders, getUserRole } from '@/lib/auth';

interface Department {
    id: string;
    name: string;
    color: string;
}

interface IntentRule {
    id: string;
    intentName: string;
    description: string | null;
    keywords: string;
    departmentId: string;
    department: Department;
    priority: number;
    active: boolean;
    autoAssign: boolean;
}

interface RuleForm {
    intentName: string;
    description: string;
    keywords: string;
    departmentId: string;
    priority: number;
    autoAssign: boolean;
}

const emptyForm: RuleForm = {
    intentName: '',
    description: '',
    keywords: '',
    departmentId: '',
    priority: 0,
    autoAssign: false,
};

const colorMap: Record<string, string> = {
    blue: 'bg-blue-500',
    green: 'bg-emerald-500',
    purple: 'bg-violet-500',
    orange: 'bg-orange-500',
    cyan: 'bg-cyan-500',
    red: 'bg-red-500',
    yellow: 'bg-blue-500',
    pink: 'bg-pink-500',
};

export default function IntentRulesPage() {
    const router = useRouter();
    const [rules, setRules] = useState<IntentRule[]>([]);
    const [departments, setDepartments] = useState<Department[]>([]);
    const [loading, setLoading] = useState(true);
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState<RuleForm>(emptyForm);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState('');
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push('/dashboard');
            return;
        }
        loadData();
    }, [router]);

    const loadData = async () => {
        try {
            const [rulesRes, deptsRes] = await Promise.all([
                fetch('/api/intent-rules', { headers: getAuthHeaders() }),
                fetch('/api/departments/visible', { headers: getAuthHeaders() }),
            ]);
            if (rulesRes.ok) {
                const rulesData = await rulesRes.json();
                setRules(Array.isArray(rulesData) ? rulesData : []);
            }
            if (deptsRes.ok) {
                const deptsData = await deptsRes.json();
                setDepartments(Array.isArray(deptsData) ? deptsData : []);
            }
        } catch {
            setError('Erro ao carregar dados');
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async () => {
        if (!form.intentName || !form.keywords || !form.departmentId) {
            setError('Preencha nome da intenção, palavras-chave e departamento');
            return;
        }
        setSaving(true);
        setError('');
        try {
            const res = await fetch('/api/intent-rules', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            });
            if (res.ok) {
                await loadData();
                setShowForm(false);
                setForm(emptyForm);
            } else {
                const err = await res.json();
                setError(err.error || 'Erro ao criar regra');
            }
        } catch {
            setError('Erro ao criar regra');
        } finally {
            setSaving(false);
        }
    };

    const handleUpdate = async () => {
        if (!editingId) return;
        setSaving(true);
        setError('');
        try {
            const res = await fetch(`/api/intent-rules/${editingId}`, {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            });
            if (res.ok) {
                await loadData();
                setEditingId(null);
                setShowForm(false);
                setForm(emptyForm);
            } else {
                const err = await res.json();
                setError(err.error || 'Erro ao atualizar regra');
            }
        } catch {
            setError('Erro ao atualizar regra');
        } finally {
            setSaving(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Tem certeza que deseja excluir esta regra?')) return;
        try {
            const res = await fetch(`/api/intent-rules/${id}`, {
                method: 'DELETE',
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                await loadData();
            }
        } catch {
            setError('Erro ao excluir regra');
        }
    };

    const handleToggleActive = async (rule: IntentRule) => {
        try {
            await fetch(`/api/intent-rules/${rule.id}`, {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ active: !rule.active }),
            });
            await loadData();
        } catch {
            setError('Erro ao atualizar regra');
        }
    };

    const startEdit = (rule: IntentRule) => {
        setEditingId(rule.id);
        setForm({
            intentName: rule.intentName,
            description: rule.description || '',
            keywords: rule.keywords,
            departmentId: rule.departmentId,
            priority: rule.priority,
            autoAssign: rule.autoAssign,
        });
        setShowForm(true);
        setError('');
    };

    const cancelForm = () => {
        setShowForm(false);
        setEditingId(null);
        setForm(emptyForm);
        setError('');
    };

    const filteredRules = rules.filter(
        (r) =>
            r.intentName.toLowerCase().includes(searchTerm.toLowerCase()) ||
            r.keywords.toLowerCase().includes(searchTerm.toLowerCase()) ||
            r.department?.name?.toLowerCase().includes(searchTerm.toLowerCase())
    );

    if (loading) {
        return (
            <div className="flex-1 flex items-center justify-center bg-background">
                <div className="animate-spin w-8 h-8 border-2 border-brand-gold border-t-transparent rounded-full" />
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto pb-20 md:pb-0 bg-background">
                <PageHeader
                    title="Regras de Intenção"
                    subtitle="Defina como o bot classifica e direciona as conversas"
                    icon={Target}
                />
                <div className="max-w-5xl mx-auto p-6 space-y-6">
                    {error && (
                        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 text-sm flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            {error}
                            <button onClick={() => setError('')} className="ml-auto">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                    )}

                    <div className="flex items-center gap-3 flex-wrap">
                        <div className="relative flex-1 min-w-[200px]">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                placeholder="Buscar regras..."
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none text-sm"
                            />
                        </div>
                        <button
                            onClick={() => {
                                setShowForm(true);
                                setEditingId(null);
                                setForm(emptyForm);
                                setError('');
                            }}
                            className="px-5 py-2.5 rounded-xl bg-brand-gold text-white hover:bg-brand-gold/90 transition-colors text-sm font-medium flex items-center gap-2"
                        >
                            <Plus className="w-4 h-4" />
                            Nova Regra
                        </button>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl bg-brand-gold/15 flex items-center justify-center">
                                <Target className="w-6 h-6 text-brand-gold" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{rules.length}</p>
                                <p className="text-sm text-foreground/50">Total de Regras</p>
                            </div>
                        </div>
                        <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl bg-emerald-500/15 flex items-center justify-center">
                                <Zap className="w-6 h-6 text-emerald-400" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{rules.filter((r) => r.active).length}</p>
                                <p className="text-sm text-foreground/50">Regras Ativas</p>
                            </div>
                        </div>
                        <div className="glass-card rounded-2xl p-5 flex items-center gap-4">
                            <div className="w-12 h-12 rounded-xl bg-blue-500/15 flex items-center justify-center">
                                <Building2 className="w-6 h-6 text-blue-400" />
                            </div>
                            <div>
                                <p className="text-2xl font-bold">{new Set(rules.map((r) => r.departmentId)).size}</p>
                                <p className="text-sm text-foreground/50">Departamentos Mapeados</p>
                            </div>
                        </div>
                    </div>

                    {showForm && (
                        <div className="glass-card rounded-2xl p-6 border-2 border-brand-gold/30">
                            <div className="flex items-center justify-between mb-6">
                                <h3 className="text-lg font-bold flex items-center gap-2">
                                    {editingId ? (
                                        <>
                                            <Pencil className="w-5 h-5 text-brand-gold" />
                                            Editar Regra
                                        </>
                                    ) : (
                                        <>
                                            <Plus className="w-5 h-5 text-brand-gold" />
                                            Nova Regra de Intenção
                                        </>
                                    )}
                                </h3>
                                <button onClick={cancelForm} className="p-2 rounded-lg hover:bg-foreground/5">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div>
                                    <label className="block text-sm font-medium mb-2">Nome da Intenção *</label>
                                    <input
                                        type="text"
                                        value={form.intentName}
                                        onChange={(e) => setForm({ ...form, intentName: e.target.value })}
                                        className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none text-sm"
                                        placeholder="Ex: Recrutamento, Folha de Pagamento"
                                    />
                                </div>

                                <div>
                                    <label className="block text-sm font-medium mb-2">Departamento *</label>
                                    <select
                                        value={form.departmentId}
                                        onChange={(e) => setForm({ ...form, departmentId: e.target.value })}
                                        className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none text-sm"
                                    >
                                        <option value="">Selecione um departamento</option>
                                        {departments.map((d) => (
                                            <option key={d.id} value={d.id}>
                                                {d.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="md:col-span-2">
                                    <label className="block text-sm font-medium mb-2">Descrição</label>
                                    <input
                                        type="text"
                                        value={form.description}
                                        onChange={(e) => setForm({ ...form, description: e.target.value })}
                                        className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none text-sm"
                                        placeholder="Descrição breve da intenção"
                                    />
                                </div>

                                <div className="md:col-span-2">
                                    <label className="block text-sm font-medium mb-2">Palavras-chave *</label>
                                    <textarea
                                        value={form.keywords}
                                        onChange={(e) => setForm({ ...form, keywords: e.target.value })}
                                        className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none text-sm resize-none"
                                        rows={2}
                                        placeholder="Separe por vírgula: vaga, emprego, contratação, processo seletivo"
                                    />
                                    <p className="text-xs text-foreground/40 mt-1">Palavras que ajudam o bot a identificar esta intenção</p>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium mb-2">Prioridade</label>
                                    <input
                                        type="number"
                                        min={0}
                                        max={100}
                                        value={form.priority}
                                        onChange={(e) => setForm({ ...form, priority: parseInt(e.target.value) || 0 })}
                                        className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none text-sm"
                                    />
                                    <p className="text-xs text-foreground/40 mt-1">Maior prioridade = avaliada primeiro</p>
                                </div>

                                <div className="flex items-center gap-3 pt-6">
                                    <button
                                        type="button"
                                        onClick={() => setForm({ ...form, autoAssign: !form.autoAssign })}
                                        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none ${form.autoAssign ? 'bg-emerald-500' : 'bg-foreground/20'}`}
                                        role="switch"
                                        aria-checked={form.autoAssign}
                                    >
                                        <span
                                            className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow-md ring-0 transition-all duration-200 ease-in-out ${form.autoAssign ? 'ml-5' : 'ml-0'}`}
                                        />
                                    </button>
                                    <div>
                                        <p className="text-sm font-medium">Auto-atribuir</p>
                                        <p className="text-xs text-foreground/40">Atribuir automaticamente ao agente disponível</p>
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 mt-6 pt-4 border-t border-foreground/10">
                                <button
                                    onClick={cancelForm}
                                    className="px-5 py-2.5 rounded-xl border border-foreground/10 text-foreground/70 hover:bg-foreground/5 transition-colors text-sm"
                                >
                                    Cancelar
                                </button>
                                <button
                                    onClick={editingId ? handleUpdate : handleCreate}
                                    disabled={saving}
                                    className="px-5 py-2.5 rounded-xl bg-brand-gold text-white hover:bg-brand-gold/90 transition-colors text-sm font-medium flex items-center gap-2 disabled:opacity-50"
                                >
                                    <Save className="w-4 h-4" />
                                    {saving ? 'Salvando...' : editingId ? 'Atualizar' : 'Criar Regra'}
                                </button>
                            </div>
                        </div>
                    )}

                    {filteredRules.length === 0 && !showForm ? (
                        <div className="glass-card rounded-2xl p-12 text-center">
                            <Target className="w-12 h-12 mx-auto text-foreground/20 mb-4" />
                            <h3 className="text-lg font-semibold mb-2">Nenhuma regra configurada</h3>
                            <p className="text-sm text-foreground/50 mb-6">
                                Crie regras de intenção para que o bot saiba como classificar e direcionar as conversas dos clientes.
                            </p>
                            <button
                                onClick={() => {
                                    setShowForm(true);
                                    setForm(emptyForm);
                                }}
                                className="px-5 py-2.5 rounded-xl bg-brand-gold text-white hover:bg-brand-gold/90 transition-colors text-sm font-medium inline-flex items-center gap-2"
                            >
                                <Plus className="w-4 h-4" />
                                Criar Primeira Regra
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-3">
                            {filteredRules.map((rule) => (
                                <div
                                    key={rule.id}
                                    className={`glass-card rounded-2xl p-5 transition-all ${!rule.active ? 'opacity-50' : ''}`}
                                >
                                    <div className="flex items-start gap-4">
                                        <div className="flex items-center gap-3 flex-1 min-w-0">
                                            <div className={`w-3 h-3 rounded-full shrink-0 ${colorMap[rule.department?.color] || 'bg-gray-500'}`} />
                                            <div className="min-w-0 flex-1">
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <h4 className="font-semibold text-sm">{rule.intentName}</h4>
                                                    {rule.autoAssign && (
                                                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[10px] font-medium">
                                                            Auto
                                                        </span>
                                                    )}
                                                    <span className="px-2 py-0.5 rounded-full bg-foreground/5 text-foreground/50 text-[10px] font-medium flex items-center gap-1">
                                                        <ArrowUpDown className="w-3 h-3" />
                                                        {rule.priority}
                                                    </span>
                                                </div>
                                                {rule.description && (
                                                    <p className="text-xs text-foreground/50 mt-1">{rule.description}</p>
                                                )}
                                                <div className="flex flex-wrap gap-1 mt-2">
                                                    {rule.keywords.split(',').map((kw, i) => (
                                                        <span
                                                            key={i}
                                                            className="px-2 py-0.5 rounded-md bg-brand-gold/10 text-brand-gold text-[11px] font-medium"
                                                        >
                                                            {kw.trim()}
                                                        </span>
                                                    ))}
                                                </div>
                                                <p className="text-xs text-foreground/40 mt-2 flex items-center gap-1">
                                                    <Building2 className="w-3 h-3" />
                                                    {rule.department?.name || 'Sem departamento'}
                                                </p>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleActive(rule)}
                                                className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out ${rule.active ? 'bg-emerald-500' : 'bg-foreground/20'}`}
                                                role="switch"
                                                aria-checked={rule.active}
                                            >
                                                <span className={`pointer-events-none inline-block h-4 w-4 rounded-full bg-white shadow-md ring-0 transition-all duration-200 ease-in-out ${rule.active ? 'ml-4' : 'ml-0'}`} />
                                            </button>
                                            <button
                                                onClick={() => startEdit(rule)}
                                                className="p-2 rounded-lg hover:bg-foreground/5 text-foreground/50 hover:text-foreground transition-colors"
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(rule.id)}
                                                className="p-2 rounded-lg hover:bg-red-500/10 text-foreground/50 hover:text-red-400 transition-colors"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
        </div>
    );
}
