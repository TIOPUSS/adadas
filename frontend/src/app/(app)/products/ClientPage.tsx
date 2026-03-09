'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthHeaders, getUserRole, getLoginUrl } from '@/lib/auth';
import {
    Package, Plus, Pencil, Trash2, Save, X, Loader2,
    Search, DollarSign, ToggleLeft, ToggleRight, AlertTriangle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface Product {
    id: string;
    name: string;
    category: string;
    description: string;
    concentration: string;
    unit: string;
    defaultQuantity: string;
    unitPrice: number;
    available: boolean;
    notes: string;
    createdAt: string;
    updatedAt: string;
}

const EMPTY_PRODUCT: Omit<Product, 'id' | 'createdAt' | 'updatedAt'> = {
    name: '',
    category: '',
    description: '',
    concentration: '',
    unit: 'cápsulas',
    defaultQuantity: '60',
    unitPrice: 0,
    available: true,
    notes: '',
};

const CATEGORIES = [
    'Vitaminas',
    'Minerais',
    'Aminoácidos',
    'Fitoterápicos',
    'Dermatológicos',
    'Hormônios',
    'Suplementos',
    'Outros',
];

const UNITS = ['cápsulas', 'comprimidos', 'ml', 'g', 'sachês', 'gotas', 'unidades'];

export default function ProductsPage() {
    const router = useRouter();
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [search, setSearch] = useState('');
    const [showForm, setShowForm] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [form, setForm] = useState(EMPTY_PRODUCT);
    const [error, setError] = useState('');
    const [successMsg, setSuccessMsg] = useState('');
    const [deleteConfirm, setDeleteConfirm] = useState<string | null>(null);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push(getLoginUrl());
        }
    }, [router]);

    const loadProducts = useCallback(async () => {
        try {
            setLoading(true);
            const res = await fetch('/api/products', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setProducts(data);
            }
        } catch {
            setError('Erro ao carregar produtos');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadProducts();
    }, [loadProducts]);

    const showSuccess = (msg: string) => {
        setSuccessMsg(msg);
        setTimeout(() => setSuccessMsg(''), 3000);
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!form.name.trim()) {
            setError('Nome do produto é obrigatório');
            return;
        }

        setSaving(true);
        setError('');

        try {
            const url = editingId ? `/api/products/${editingId}` : '/api/products';
            const method = editingId ? 'PUT' : 'POST';

            const res = await fetch(url, {
                method,
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(form),
            });

            if (res.ok) {
                showSuccess(editingId ? 'Produto atualizado!' : 'Produto cadastrado!');
                setShowForm(false);
                setEditingId(null);
                setForm(EMPTY_PRODUCT);
                loadProducts();
            } else {
                const data = await res.json();
                setError(data.error || 'Erro ao salvar produto');
            }
        } catch {
            setError('Erro ao salvar produto');
        } finally {
            setSaving(false);
        }
    };

    const handleEdit = (product: Product) => {
        setForm({
            name: product.name,
            category: product.category,
            description: product.description,
            concentration: product.concentration,
            unit: product.unit,
            defaultQuantity: product.defaultQuantity,
            unitPrice: product.unitPrice,
            available: product.available,
            notes: product.notes,
        });
        setEditingId(product.id);
        setShowForm(true);
        setError('');
    };

    const handleDelete = async (id: string) => {
        try {
            const res = await fetch(`/api/products/${id}`, {
                method: 'DELETE',
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                showSuccess('Produto removido!');
                setDeleteConfirm(null);
                loadProducts();
            }
        } catch {
            setError('Erro ao remover produto');
        }
    };

    const handleToggleAvailable = async (product: Product) => {
        try {
            const res = await fetch(`/api/products/${product.id}`, {
                method: 'PUT',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ available: !product.available }),
            });
            if (res.ok) {
                loadProducts();
            }
        } catch {
            setError('Erro ao atualizar disponibilidade');
        }
    };

    const filteredProducts = products.filter(p => {
        if (!search) return true;
        const s = search.toLowerCase();
        return p.name.toLowerCase().includes(s)
            || p.category.toLowerCase().includes(s)
            || p.concentration.toLowerCase().includes(s);
    });

    const formatCurrency = (value: number) => {
        return new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(value);
    };

    return (
        <div className="flex-1 overflow-y-auto pb-20 md:pb-0 bg-background">
                <div className="max-w-6xl mx-auto p-4 md:p-6">
                    <div className="flex items-center justify-between mb-6">
                        <div className="flex items-center gap-3">
                            <div className="p-2 rounded-xl bg-brand-gold/10">
                                <Package className="w-6 h-6 text-brand-gold" />
                            </div>
                            <div>
                                <h1 className="text-2xl font-bold text-foreground">Catálogo de Produtos</h1>
                                <p className="text-sm text-foreground/60">Gerencie os produtos disponíveis para orçamento</p>
                            </div>
                        </div>
                        <button
                            onClick={() => {
                                setForm(EMPTY_PRODUCT);
                                setEditingId(null);
                                setShowForm(true);
                                setError('');
                            }}
                            className="flex items-center gap-2 px-4 py-2 bg-brand-gold text-white rounded-xl hover:bg-brand-gold/90 transition-colors font-medium"
                        >
                            <Plus className="w-4 h-4" />
                            <span className="hidden sm:inline">Novo Produto</span>
                        </button>
                    </div>

                    {successMsg && (
                        <div className="mb-4 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/20 text-emerald-600 dark:text-emerald-400 text-sm font-medium">
                            {successMsg}
                        </div>
                    )}

                    {error && (
                        <div className="mb-4 p-3 rounded-xl bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400 text-sm font-medium flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4" />
                            {error}
                        </div>
                    )}

                    {showForm && (
                        <div className="mb-6 p-5 rounded-2xl border border-border bg-card shadow-sm">
                            <h2 className="text-lg font-semibold mb-4 text-foreground">
                                {editingId ? 'Editar Produto' : 'Novo Produto'}
                            </h2>
                            <form onSubmit={handleSubmit} className="space-y-4">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1">Nome *</label>
                                        <input
                                            type="text"
                                            value={form.name}
                                            onChange={e => setForm({ ...form, name: e.target.value })}
                                            placeholder="Ex: Magnésio Quelato"
                                            className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1">Categoria</label>
                                        <select
                                            value={form.category}
                                            onChange={e => setForm({ ...form, category: e.target.value })}
                                            className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold outline-none"
                                        >
                                            <option value="">Selecione...</option>
                                            {CATEGORIES.map(c => (
                                                <option key={c} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1">Concentração</label>
                                        <input
                                            type="text"
                                            value={form.concentration}
                                            onChange={e => setForm({ ...form, concentration: e.target.value })}
                                            placeholder="Ex: 300mg, 5%, 2000UI"
                                            className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1">Unidade</label>
                                        <select
                                            value={form.unit}
                                            onChange={e => setForm({ ...form, unit: e.target.value })}
                                            className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold outline-none"
                                        >
                                            {UNITS.map(u => (
                                                <option key={u} value={u}>{u}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1">Qtd. Padrão</label>
                                        <input
                                            type="text"
                                            value={form.defaultQuantity}
                                            onChange={e => setForm({ ...form, defaultQuantity: e.target.value })}
                                            placeholder="Ex: 60, 100"
                                            className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold outline-none"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1">Preço Unitário (R$)</label>
                                        <div className="relative">
                                            <DollarSign className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
                                            <input
                                                type="number"
                                                step="0.01"
                                                min="0"
                                                value={form.unitPrice}
                                                onChange={e => setForm({ ...form, unitPrice: parseFloat(e.target.value) || 0 })}
                                                className="w-full pl-9 pr-3 py-2 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold outline-none"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-medium text-foreground/70 mb-1">Descrição</label>
                                        <input
                                            type="text"
                                            value={form.description}
                                            onChange={e => setForm({ ...form, description: e.target.value })}
                                            placeholder="Descrição breve do produto"
                                            className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold outline-none"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <label className="block text-sm font-medium text-foreground/70 mb-1">Observações</label>
                                    <input
                                        type="text"
                                        value={form.notes}
                                        onChange={e => setForm({ ...form, notes: e.target.value })}
                                        placeholder="Notas internas sobre o produto"
                                        className="w-full px-3 py-2 rounded-xl border border-border bg-background text-foreground focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold outline-none"
                                    />
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setForm({ ...form, available: !form.available })}
                                        className={cn('p-1 rounded-lg transition-colors', form.available ? 'text-emerald-500' : 'text-foreground/30')}
                                    >
                                        {form.available ? <ToggleRight className="w-6 h-6" /> : <ToggleLeft className="w-6 h-6" />}
                                    </button>
                                    <span className="text-sm text-foreground/70">
                                        {form.available ? 'Disponível para venda' : 'Indisponível'}
                                    </span>
                                </div>

                                <div className="flex gap-3 pt-2">
                                    <button
                                        type="submit"
                                        disabled={saving}
                                        className="flex items-center gap-2 px-5 py-2 bg-brand-gold text-white rounded-xl hover:bg-brand-gold/90 transition-colors font-medium disabled:opacity-50"
                                    >
                                        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                                        {editingId ? 'Atualizar' : 'Cadastrar'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setShowForm(false);
                                            setEditingId(null);
                                            setForm(EMPTY_PRODUCT);
                                            setError('');
                                        }}
                                        className="flex items-center gap-2 px-5 py-2 border border-border rounded-xl hover:bg-foreground/5 transition-colors text-foreground/70"
                                    >
                                        <X className="w-4 h-4" />
                                        Cancelar
                                    </button>
                                </div>
                            </form>
                        </div>
                    )}

                    <div className="mb-4">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
                            <input
                                type="text"
                                value={search}
                                onChange={e => setSearch(e.target.value)}
                                placeholder="Buscar por nome, categoria ou concentração..."
                                className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-border bg-card text-foreground focus:ring-2 focus:ring-brand-gold/50 focus:border-brand-gold outline-none"
                            />
                        </div>
                    </div>

                    {loading ? (
                        <div className="flex items-center justify-center py-20">
                            <Loader2 className="w-8 h-8 animate-spin text-brand-gold" />
                        </div>
                    ) : filteredProducts.length === 0 ? (
                        <div className="text-center py-20 text-foreground/40">
                            <Package className="w-12 h-12 mx-auto mb-3 opacity-30" />
                            <p className="text-lg font-medium">
                                {search ? 'Nenhum produto encontrado' : 'Nenhum produto cadastrado'}
                            </p>
                            <p className="text-sm mt-1">
                                {search ? 'Tente outro termo de busca' : 'Clique em "Novo Produto" para começar'}
                            </p>
                        </div>
                    ) : (
                        <div className="grid gap-3">
                            {filteredProducts.map(product => (
                                <div
                                    key={product.id}
                                    className={cn(
                                        'p-4 rounded-2xl border border-border bg-card hover:shadow-sm transition-all',
                                        !product.available && 'opacity-60'
                                    )}
                                >
                                    <div className="flex items-start justify-between gap-4">
                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 flex-wrap">
                                                <h3 className="font-semibold text-foreground">{product.name}</h3>
                                                {product.concentration && (
                                                    <span className="text-xs px-2 py-0.5 rounded-full bg-brand-gold/10 text-brand-gold font-medium">
                                                        {product.concentration}
                                                    </span>
                                                )}
                                                {product.category && (
                                                    <span className="text-xs px-2 py-0.5 rounded-full bg-foreground/5 text-foreground/50 font-medium">
                                                        {product.category}
                                                    </span>
                                                )}
                                                {!product.available && (
                                                    <span className="text-xs px-2 py-0.5 rounded-full bg-red-500/10 text-red-500 font-medium">
                                                        Indisponível
                                                    </span>
                                                )}
                                            </div>
                                            <div className="flex items-center gap-4 mt-1.5 text-sm text-foreground/50">
                                                <span>{product.defaultQuantity} {product.unit}</span>
                                                <span className="font-semibold text-foreground">
                                                    {product.unitPrice > 0 ? formatCurrency(product.unitPrice) : 'Sem preço'}
                                                </span>
                                                {product.description && (
                                                    <span className="hidden md:inline truncate">{product.description}</span>
                                                )}
                                            </div>
                                            {product.notes && (
                                                <p className="text-xs text-foreground/40 mt-1 truncate">{product.notes}</p>
                                            )}
                                        </div>

                                        <div className="flex items-center gap-1 shrink-0">
                                            <button
                                                onClick={() => handleToggleAvailable(product)}
                                                className={cn(
                                                    'p-2 rounded-lg transition-colors',
                                                    product.available ? 'text-emerald-500 hover:bg-emerald-500/10' : 'text-foreground/30 hover:bg-foreground/5'
                                                )}
                                                title={product.available ? 'Desativar' : 'Ativar'}
                                            >
                                                {product.available ? <ToggleRight className="w-5 h-5" /> : <ToggleLeft className="w-5 h-5" />}
                                            </button>
                                            <button
                                                onClick={() => handleEdit(product)}
                                                className="p-2 rounded-lg text-foreground/40 hover:text-brand-gold hover:bg-brand-gold/10 transition-colors"
                                                title="Editar"
                                            >
                                                <Pencil className="w-4 h-4" />
                                            </button>
                                            {deleteConfirm === product.id ? (
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        onClick={() => handleDelete(product.id)}
                                                        className="px-2 py-1 rounded-lg text-xs bg-red-500 text-white hover:bg-red-600 transition-colors"
                                                    >
                                                        Confirmar
                                                    </button>
                                                    <button
                                                        onClick={() => setDeleteConfirm(null)}
                                                        className="px-2 py-1 rounded-lg text-xs border border-border hover:bg-foreground/5 transition-colors"
                                                    >
                                                        Não
                                                    </button>
                                                </div>
                                            ) : (
                                                <button
                                                    onClick={() => setDeleteConfirm(product.id)}
                                                    className="p-2 rounded-lg text-foreground/40 hover:text-red-500 hover:bg-red-500/10 transition-colors"
                                                    title="Excluir"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    <div className="mt-4 text-sm text-foreground/40 text-center">
                        {filteredProducts.length} produto{filteredProducts.length !== 1 ? 's' : ''}
                        {search && ` encontrado${filteredProducts.length !== 1 ? 's' : ''}`}
                    </div>
                </div>
        </div>
    );
}
