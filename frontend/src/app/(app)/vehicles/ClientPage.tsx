'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthHeaders, getUserRole, getLoginUrl } from '@/lib/auth';
import {
    Car, Plus, Pencil, Trash2, Save, X, Loader2,
    Search, DollarSign, CircleDot, AlertTriangle, ChevronDown, ChevronUp,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Vehicle {
    id: string;
    title: string;
    description: string;
    price: number;
    status: string;
    createdAt: string;
    updatedAt: string;
}

const STATUS_OPTIONS = [
    { value: 'disponivel', label: 'Disponível', color: 'text-emerald-600 dark:text-emerald-400 bg-emerald-500/10' },
    { value: 'reservado', label: 'Reservado', color: 'text-amber-600 dark:text-amber-400 bg-amber-500/10' },
    { value: 'vendido', label: 'Vendido', color: 'text-blue-600 dark:text-blue-400 bg-blue-500/10' },
    { value: 'indisponivel', label: 'Indisponível', color: 'text-red-600 dark:text-red-400 bg-red-500/10' },
];

const getStatusStyle = (status: string) => STATUS_OPTIONS.find(s => s.value === status) || STATUS_OPTIONS[0];

const formatPrice = (price: number) => {
    if (!price) return '';
    return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(price);
};

export default function VehiclesClientPage() {
    const router = useRouter();
    const [vehicles, setVehicles] = useState<Vehicle[]>([]);
    const [loading, setLoading] = useState(true);
    const [filter, setFilter] = useState('');
    const [statusFilter, setStatusFilter] = useState<string>('');
    const [showForm, setShowForm] = useState(false);
    const [editing, setEditing] = useState<Vehicle | null>(null);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState<string | null>(null);
    const [expandedId, setExpandedId] = useState<string | null>(null);

    const [formTitle, setFormTitle] = useState('');
    const [formDescription, setFormDescription] = useState('');
    const [formPrice, setFormPrice] = useState('');
    const [formStatus, setFormStatus] = useState('disponivel');

    const API = process.env.NEXT_PUBLIC_API_URL || '';

    const loadVehicles = useCallback(async () => {
        try {
            const res = await fetch(`${API}/vehicles${statusFilter ? `?status=${statusFilter}` : ''}`, {
                headers: getAuthHeaders(),
            });
            if (res.status === 401) return router.push(getLoginUrl());
            if (res.ok) setVehicles(await res.json());
        } catch (err) {
            console.error('Failed to load vehicles', err);
        }
        setLoading(false);
    }, [API, router, statusFilter]);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push(getLoginUrl());
            return;
        }
        loadVehicles();
    }, [loadVehicles, router]);

    const resetForm = () => {
        setFormTitle('');
        setFormDescription('');
        setFormPrice('');
        setFormStatus('disponivel');
        setEditing(null);
        setShowForm(false);
    };

    const openEdit = (v: Vehicle) => {
        setFormTitle(v.title);
        setFormDescription(v.description);
        setFormPrice(v.price ? String(v.price) : '');
        setFormStatus(v.status);
        setEditing(v);
        setShowForm(true);
    };

    const openNew = () => {
        resetForm();
        setShowForm(true);
    };

    const handleSave = async () => {
        if (!formTitle.trim()) return;
        setSaving(true);
        try {
            const body = {
                title: formTitle.trim(),
                description: formDescription.trim(),
                price: parseFloat(formPrice) || 0,
                status: formStatus,
            };
            const url = editing ? `${API}/vehicles/${editing.id}` : `${API}/vehicles`;
            const method = editing ? 'PATCH' : 'POST';
            const res = await fetch(url, {
                method,
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(body),
            });
            if (res.ok) {
                resetForm();
                await loadVehicles();
            }
        } catch (err) {
            console.error('Failed to save vehicle', err);
        }
        setSaving(false);
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Tem certeza que deseja excluir este veículo?')) return;
        setDeleting(id);
        try {
            await fetch(`${API}/vehicles/${id}`, {
                method: 'DELETE',
                headers: getAuthHeaders(),
            });
            await loadVehicles();
        } catch (err) {
            console.error('Failed to delete vehicle', err);
        }
        setDeleting(null);
    };

    const filtered = vehicles.filter(v => {
        if (!filter) return true;
        const q = filter.toLowerCase();
        return v.title.toLowerCase().includes(q) || v.description.toLowerCase().includes(q);
    });

    const counts = {
        total: vehicles.length,
        disponivel: vehicles.filter(v => v.status === 'disponivel').length,
        reservado: vehicles.filter(v => v.status === 'reservado').length,
        vendido: vehicles.filter(v => v.status === 'vendido').length,
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <Loader2 className="w-8 h-8 animate-spin text-foreground/30" />
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto p-4 sm:p-6 space-y-6">
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-foreground/5 flex items-center justify-center">
                        <Car className="w-5 h-5 text-foreground/70" />
                    </div>
                    <div>
                        <h1 data-testid="page-title" className="text-xl font-bold text-foreground">Veículos</h1>
                        <p className="text-xs text-foreground/50">Catálogo de veículos da loja</p>
                    </div>
                </div>
                <button
                    data-testid="button-add-vehicle"
                    onClick={openNew}
                    className="flex items-center gap-1.5 px-4 py-2 bg-foreground text-background rounded-lg text-sm font-medium hover:opacity-90 transition-opacity"
                >
                    <Plus className="w-4 h-4" />
                    Novo Veículo
                </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <button data-testid="filter-all" onClick={() => setStatusFilter('')} className={cn("text-center p-3 rounded-xl border transition-colors", !statusFilter ? 'border-foreground/20 bg-foreground/5' : 'border-foreground/8 hover:border-foreground/15')}>
                    <p className="text-lg font-bold text-foreground">{counts.total}</p>
                    <p className="text-xs text-foreground/50">Total</p>
                </button>
                <button data-testid="filter-disponivel" onClick={() => setStatusFilter(statusFilter === 'disponivel' ? '' : 'disponivel')} className={cn("text-center p-3 rounded-xl border transition-colors", statusFilter === 'disponivel' ? 'border-emerald-500/30 bg-emerald-500/5' : 'border-foreground/8 hover:border-foreground/15')}>
                    <p className="text-lg font-bold text-emerald-600 dark:text-emerald-400">{counts.disponivel}</p>
                    <p className="text-xs text-foreground/50">Disponíveis</p>
                </button>
                <button data-testid="filter-reservado" onClick={() => setStatusFilter(statusFilter === 'reservado' ? '' : 'reservado')} className={cn("text-center p-3 rounded-xl border transition-colors", statusFilter === 'reservado' ? 'border-amber-500/30 bg-amber-500/5' : 'border-foreground/8 hover:border-foreground/15')}>
                    <p className="text-lg font-bold text-amber-600 dark:text-amber-400">{counts.reservado}</p>
                    <p className="text-xs text-foreground/50">Reservados</p>
                </button>
                <button data-testid="filter-vendido" onClick={() => setStatusFilter(statusFilter === 'vendido' ? '' : 'vendido')} className={cn("text-center p-3 rounded-xl border transition-colors", statusFilter === 'vendido' ? 'border-blue-500/30 bg-blue-500/5' : 'border-foreground/8 hover:border-foreground/15')}>
                    <p className="text-lg font-bold text-blue-600 dark:text-blue-400">{counts.vendido}</p>
                    <p className="text-xs text-foreground/50">Vendidos</p>
                </button>
            </div>

            {showForm && (
                <div className="border border-foreground/15 rounded-2xl p-5 space-y-4 bg-foreground/[0.02]">
                    <div className="flex items-center justify-between">
                        <h3 className="font-semibold text-foreground">{editing ? 'Editar Veículo' : 'Novo Veículo'}</h3>
                        <button data-testid="button-cancel-form" onClick={resetForm} className="p-1.5 rounded-lg hover:bg-foreground/5"><X className="w-4 h-4" /></button>
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-foreground/60 mb-1">Título do veículo</label>
                        <input
                            data-testid="input-vehicle-title"
                            value={formTitle}
                            onChange={e => setFormTitle(e.target.value)}
                            placeholder="Ex: BMW 320i M Sport 2025 Azul - 12.000km"
                            className="w-full px-3 py-2.5 rounded-xl border border-foreground/15 bg-background text-foreground text-sm focus:outline-none focus:border-foreground/30"
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-foreground/60 mb-1">Descrição completa (descreva como se estivesse falando pro cliente)</label>
                        <textarea
                            data-testid="input-vehicle-description"
                            value={formDescription}
                            onChange={e => setFormDescription(e.target.value)}
                            rows={8}
                            placeholder={"Descreva o veículo naturalmente, como se estivesse apresentando pro cliente.\n\nExemplo:\nBMW 320i M Sport GP, modelo 2025, cor azul, 12 mil km rodados. Carro impecável, único dono, todas as revisões na concessionária. Motor 2.0 turbo flex, câmbio automático 8 marchas. Pacote M Sport completo com rodas aro 19, volante esportivo, bancos em couro. Sem reparo, laudo Dekra limpo. FIPE referência 345 mil. Nosso preço: 329 mil. Aceita troca + financiamento."}
                            className="w-full px-3 py-2.5 rounded-xl border border-foreground/15 bg-background text-foreground text-sm focus:outline-none focus:border-foreground/30 resize-y min-h-[160px]"
                        />
                        <p className="text-[11px] text-foreground/40 mt-1">O bot vai usar essa descrição pra falar sobre o veículo com os clientes</p>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div>
                            <label className="block text-xs font-medium text-foreground/60 mb-1">Preço (R$)</label>
                            <div className="relative">
                                <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30" />
                                <input
                                    data-testid="input-vehicle-price"
                                    type="number"
                                    value={formPrice}
                                    onChange={e => setFormPrice(e.target.value)}
                                    placeholder="329000"
                                    className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-foreground/15 bg-background text-foreground text-sm focus:outline-none focus:border-foreground/30"
                                />
                            </div>
                        </div>
                        <div>
                            <label className="block text-xs font-medium text-foreground/60 mb-1">Status</label>
                            <select
                                data-testid="select-vehicle-status"
                                value={formStatus}
                                onChange={e => setFormStatus(e.target.value)}
                                className="w-full px-3 py-2.5 rounded-xl border border-foreground/15 bg-background text-foreground text-sm focus:outline-none focus:border-foreground/30"
                            >
                                {STATUS_OPTIONS.map(opt => (
                                    <option key={opt.value} value={opt.value}>{opt.label}</option>
                                ))}
                            </select>
                        </div>
                    </div>

                    <div className="flex justify-end gap-2 pt-2">
                        <button data-testid="button-cancel" onClick={resetForm} className="px-4 py-2 text-sm text-foreground/60 hover:text-foreground transition-colors">
                            Cancelar
                        </button>
                        <button
                            data-testid="button-save-vehicle"
                            onClick={handleSave}
                            disabled={!formTitle.trim() || saving}
                            className="flex items-center gap-1.5 px-5 py-2 bg-foreground text-background rounded-lg text-sm font-medium hover:opacity-90 disabled:opacity-40 transition-opacity"
                        >
                            {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                            {editing ? 'Salvar Alterações' : 'Cadastrar Veículo'}
                        </button>
                    </div>
                </div>
            )}

            {vehicles.length > 0 && (
                <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30" />
                    <input
                        data-testid="input-search-vehicles"
                        value={filter}
                        onChange={e => setFilter(e.target.value)}
                        placeholder="Buscar veículo..."
                        className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-foreground/10 bg-foreground/[0.02] text-foreground text-sm focus:outline-none focus:border-foreground/20"
                    />
                </div>
            )}

            {filtered.length === 0 ? (
                <div className="text-center py-16 text-foreground/40">
                    <Car className="w-12 h-12 mx-auto mb-3 opacity-30" />
                    <p className="font-medium">{vehicles.length === 0 ? 'Nenhum veículo cadastrado' : 'Nenhum resultado encontrado'}</p>
                    {vehicles.length === 0 && <p className="text-sm mt-1">Clique em "Novo Veículo" para começar</p>}
                </div>
            ) : (
                <div className="space-y-3">
                    {filtered.map(v => {
                        const statusStyle = getStatusStyle(v.status);
                        const isExpanded = expandedId === v.id;
                        return (
                            <div key={v.id} data-testid={`vehicle-card-${v.id}`} className="border border-foreground/10 rounded-xl overflow-hidden hover:border-foreground/15 transition-colors">
                                <button
                                    data-testid={`vehicle-toggle-${v.id}`}
                                    onClick={() => setExpandedId(isExpanded ? null : v.id)}
                                    className="w-full flex items-center justify-between px-4 py-3 text-left"
                                >
                                    <div className="flex items-center gap-3 min-w-0 flex-1">
                                        <CircleDot className={cn("w-3.5 h-3.5 shrink-0", statusStyle.color.split(' ')[0])} />
                                        <div className="min-w-0">
                                            <p data-testid={`vehicle-title-${v.id}`} className="font-medium text-foreground text-sm truncate">{v.title}</p>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                {v.price > 0 && <span className="text-xs font-semibold text-foreground/70">{formatPrice(v.price)}</span>}
                                                <span className={cn("text-[10px] font-semibold px-1.5 py-0.5 rounded-full", statusStyle.color)}>{statusStyle.label}</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-1.5 shrink-0 ml-3">
                                        <button
                                            data-testid={`button-edit-${v.id}`}
                                            onClick={(e) => { e.stopPropagation(); openEdit(v); }}
                                            className="p-1.5 rounded-lg hover:bg-foreground/5 text-foreground/40 hover:text-foreground/70"
                                        >
                                            <Pencil className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            data-testid={`button-delete-${v.id}`}
                                            onClick={(e) => { e.stopPropagation(); handleDelete(v.id); }}
                                            disabled={deleting === v.id}
                                            className="p-1.5 rounded-lg hover:bg-red-500/10 text-foreground/40 hover:text-red-500"
                                        >
                                            {deleting === v.id ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Trash2 className="w-3.5 h-3.5" />}
                                        </button>
                                        {isExpanded ? <ChevronUp className="w-4 h-4 text-foreground/30" /> : <ChevronDown className="w-4 h-4 text-foreground/30" />}
                                    </div>
                                </button>
                                {isExpanded && v.description && (
                                    <div data-testid={`vehicle-description-${v.id}`} className="px-4 pb-4 pt-1 border-t border-foreground/5">
                                        <pre className="text-sm text-foreground/70 whitespace-pre-wrap font-sans leading-relaxed">{v.description}</pre>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            )}
        </div>
    );
}
