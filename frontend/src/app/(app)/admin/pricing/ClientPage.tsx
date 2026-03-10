'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthHeaders, getUserRole } from '@/lib/auth';
import {
    Calculator, Save, Loader2, Plus, Trash2, RefreshCw, Search,
    FlaskConical, TrendingUp, DollarSign, Package, Layers, Beaker,
    ChevronDown, ChevronUp, AlertTriangle, CheckCircle2,
} from 'lucide-react';

interface PricingTier {
    id?: string;
    costFrom: number;
    costTo: number;
    factor: number;
    sortOrder: number;
}

interface PricingRule {
    id?: string;
    name: string;
    type: string;
    fixedFactor: number;
    laborCost: number;
    minimumPrice: number;
    cmvPercent: number;
    adjustmentPercent: number;
    adjustmentFixed: number;
    isActive: boolean;
    tiers: PricingTier[];
}

interface PricingProduct {
    id: string;
    fcCode: string | null;
    name: string;
    costPerGram: number;
    unit: string;
    category: string | null;
    isActive: boolean;
    lastSyncedAt: string | null;
}

interface SimIngredient {
    name: string;
    quantity: number;
    unit: string;
}

interface SimResult {
    success: boolean;
    ingredients: any[];
    rawMaterialCost: number;
    factorApplied: number;
    factorType: string;
    costAfterFactor: number;
    laborCost: number;
    cmvPercent: number;
    cmvValue: number;
    adjustmentTotal: number;
    subtotal: number;
    minimumPrice: number;
    finalPrice: number;
    numberOfUnits: number;
    ruleName: string;
    breakdown: string;
    error?: string;
}

const DEFAULT_RULE: PricingRule = {
    name: 'Padrão',
    type: 'blend',
    fixedFactor: 2.5,
    laborCost: 45,
    minimumPrice: 0,
    cmvPercent: 20,
    adjustmentPercent: 0,
    adjustmentFixed: 0,
    isActive: true,
    tiers: [
        { costFrom: 0, costTo: 10, factor: 3.5, sortOrder: 0 },
        { costFrom: 10.01, costTo: 50, factor: 2.8, sortOrder: 1 },
        { costFrom: 50.01, costTo: 150, factor: 2.2, sortOrder: 2 },
        { costFrom: 150.01, costTo: 500, factor: 1.8, sortOrder: 3 },
        { costFrom: 500.01, costTo: 0, factor: 1.5, sortOrder: 4 },
    ],
};

export default function PricingClientPage() {
    const router = useRouter();
    const [activeTab, setActiveTab] = useState<'rules' | 'products' | 'simulator'>('rules');
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [syncing, setSyncing] = useState(false);
    const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

    const [rules, setRules] = useState<PricingRule[]>([]);
    const [editingRule, setEditingRule] = useState<PricingRule | null>(null);

    const [products, setProducts] = useState<PricingProduct[]>([]);
    const [productsTotal, setProductsTotal] = useState(0);
    const [productSearch, setProductSearch] = useState('');
    const [productPage, setProductPage] = useState(1);

    const [simIngredients, setSimIngredients] = useState<SimIngredient[]>([
        { name: '', quantity: 0, unit: 'mg' },
    ]);
    const [simUnits, setSimUnits] = useState(60);
    const [simResult, setSimResult] = useState<SimResult | null>(null);
    const [simulating, setSimulating] = useState(false);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN' && role !== 'SUPER') {
            router.push('/');
            return;
        }
        loadRules();
    }, []);

    useEffect(() => {
        if (activeTab === 'products') loadProducts();
    }, [activeTab, productSearch, productPage]);

    const showMsg = (type: 'success' | 'error', text: string) => {
        setMessage({ type, text });
        setTimeout(() => setMessage(null), 4000);
    };

    const loadRules = useCallback(async () => {
        setLoading(true);
        try {
            const res = await fetch('/api/pricing/rules', { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setRules(data);
            }
        } catch { }
        setLoading(false);
    }, []);

    const loadProducts = useCallback(async () => {
        try {
            const params = new URLSearchParams({ page: String(productPage), limit: '50' });
            if (productSearch) params.set('search', productSearch);
            const res = await fetch(`/api/pricing/products?${params}`, { headers: getAuthHeaders() });
            if (res.ok) {
                const data = await res.json();
                setProducts(data.products);
                setProductsTotal(data.total);
            }
        } catch { }
    }, [productSearch, productPage]);

    const saveRule = async (rule: PricingRule) => {
        setSaving(true);
        try {
            const res = await fetch('/api/pricing/rules', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(rule),
            });
            if (res.ok) {
                showMsg('success', 'Regra salva com sucesso!');
                setEditingRule(null);
                loadRules();
            } else {
                const data = await res.json();
                showMsg('error', data.error || 'Erro ao salvar');
            }
        } catch {
            showMsg('error', 'Erro de conexão');
        }
        setSaving(false);
    };

    const deleteRule = async (id: string) => {
        if (!confirm('Tem certeza que deseja excluir esta regra?')) return;
        try {
            const res = await fetch(`/api/pricing/rules/${id}`, {
                method: 'DELETE',
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                showMsg('success', 'Regra excluída');
                loadRules();
            }
        } catch { }
    };

    const syncFromFC = async () => {
        setSyncing(true);
        try {
            const res = await fetch('/api/pricing/sync-fc', {
                method: 'POST',
                headers: getAuthHeaders(),
            });
            const data = await res.json();
            if (res.ok) {
                showMsg('success', `Sincronizado! ${data.totalNew} novos, ${data.totalUpdated} atualizados (${data.totalSynced} total)`);
                loadProducts();
            } else {
                showMsg('error', data.error || 'Erro na sincronização');
            }
        } catch {
            showMsg('error', 'Erro de conexão');
        }
        setSyncing(false);
    };

    const runSimulation = async () => {
        const validIngredients = simIngredients.filter(i => i.name.trim() && i.quantity > 0);
        if (validIngredients.length === 0) {
            showMsg('error', 'Adicione pelo menos um ingrediente');
            return;
        }
        setSimulating(true);
        try {
            const res = await fetch('/api/pricing/calculate', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ ingredients: validIngredients, numberOfUnits: simUnits }),
            });
            const data = await res.json();
            setSimResult(data);
            if (!data.success) showMsg('error', data.error || 'Erro no cálculo');
        } catch {
            showMsg('error', 'Erro de conexão');
        }
        setSimulating(false);
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <Loader2 className="w-8 h-8 animate-spin text-cyan-400" />
            </div>
        );
    }

    return (
        <div className="max-w-6xl mx-auto p-4 md:p-6" data-testid="pricing-page">
            <div className="flex items-center gap-3 mb-6">
                <Calculator className="w-7 h-7 text-cyan-400" />
                <h1 className="text-2xl font-bold text-white">Precificação</h1>
            </div>

            {message && (
                <div className={`mb-4 p-3 rounded-lg flex items-center gap-2 ${message.type === 'success' ? 'bg-green-900/50 text-green-300 border border-green-700' : 'bg-red-900/50 text-red-300 border border-red-700'}`} data-testid="status-message">
                    {message.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                    {message.text}
                </div>
            )}

            <div className="flex gap-1 mb-6 bg-zinc-900 rounded-lg p-1 border border-zinc-800">
                {[
                    { key: 'rules', label: 'Regras de Preço', icon: TrendingUp },
                    { key: 'products', label: 'Insumos / Produtos', icon: Package },
                    { key: 'simulator', label: 'Simulador', icon: Beaker },
                ].map(({ key, label, icon: Icon }) => (
                    <button
                        key={key}
                        onClick={() => setActiveTab(key as any)}
                        className={`flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-md text-sm font-medium transition-colors ${activeTab === key ? 'bg-cyan-600 text-white' : 'text-zinc-400 hover:text-white hover:bg-zinc-800'}`}
                        data-testid={`tab-${key}`}
                    >
                        <Icon className="w-4 h-4" />
                        {label}
                    </button>
                ))}
            </div>

            {activeTab === 'rules' && (
                <RulesTab
                    rules={rules}
                    editingRule={editingRule}
                    setEditingRule={setEditingRule}
                    saveRule={saveRule}
                    deleteRule={deleteRule}
                    saving={saving}
                />
            )}

            {activeTab === 'products' && (
                <ProductsTab
                    products={products}
                    total={productsTotal}
                    search={productSearch}
                    setSearch={setProductSearch}
                    page={productPage}
                    setPage={setProductPage}
                    syncing={syncing}
                    syncFromFC={syncFromFC}
                    loadProducts={loadProducts}
                />
            )}

            {activeTab === 'simulator' && (
                <SimulatorTab
                    ingredients={simIngredients}
                    setIngredients={setSimIngredients}
                    units={simUnits}
                    setUnits={setSimUnits}
                    result={simResult}
                    simulating={simulating}
                    runSimulation={runSimulation}
                />
            )}
        </div>
    );
}

function RulesTab({ rules, editingRule, setEditingRule, saveRule, deleteRule, saving }: {
    rules: PricingRule[];
    editingRule: PricingRule | null;
    setEditingRule: (r: PricingRule | null) => void;
    saveRule: (r: PricingRule) => void;
    deleteRule: (id: string) => void;
    saving: boolean;
}) {
    return (
        <div>
            <div className="flex justify-between items-center mb-4">
                <h2 className="text-lg font-semibold text-white">Regras de Precificação</h2>
                <button
                    onClick={() => setEditingRule({ ...DEFAULT_RULE })}
                    className="flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 transition-colors text-sm"
                    data-testid="button-new-rule"
                >
                    <Plus className="w-4 h-4" />
                    Nova Regra
                </button>
            </div>

            {editingRule && (
                <RuleEditor rule={editingRule} setRule={setEditingRule} onSave={saveRule} saving={saving} onCancel={() => setEditingRule(null)} />
            )}

            {rules.length === 0 && !editingRule && (
                <div className="text-center py-12 text-zinc-500">
                    <Layers className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>Nenhuma regra cadastrada</p>
                    <p className="text-sm mt-1">Clique em "Nova Regra" para começar</p>
                </div>
            )}

            <div className="space-y-3">
                {rules.map((rule) => (
                    <div key={rule.id} className="bg-zinc-900 border border-zinc-800 rounded-lg p-4" data-testid={`rule-card-${rule.id}`}>
                        <div className="flex justify-between items-start">
                            <div>
                                <div className="flex items-center gap-2">
                                    <h3 className="text-white font-medium">{rule.name}</h3>
                                    {rule.isActive && <span className="text-xs bg-green-900 text-green-300 px-2 py-0.5 rounded">Ativa</span>}
                                    <span className="text-xs bg-zinc-800 text-zinc-400 px-2 py-0.5 rounded">{rule.type === 'blend' ? 'Blend' : 'Fixo'}</span>
                                </div>
                                <div className="mt-2 flex flex-wrap gap-4 text-sm text-zinc-400">
                                    <span>💰 Fator: {rule.type === 'blend' ? `${rule.tiers?.length || 0} faixas` : `${rule.fixedFactor}x`}</span>
                                    <span>👨‍🔬 Mão de obra: R$ {rule.laborCost.toFixed(2)}</span>
                                    <span>📊 CMV: {rule.cmvPercent}%</span>
                                    {rule.minimumPrice > 0 && <span>⬇️ Mín: R$ {rule.minimumPrice.toFixed(2)}</span>}
                                    {rule.adjustmentPercent !== 0 && <span>🔧 Ajuste: {rule.adjustmentPercent}%</span>}
                                    {rule.adjustmentFixed !== 0 && <span>🔧 Ajuste: R$ {rule.adjustmentFixed.toFixed(2)}</span>}
                                </div>
                                {rule.tiers && rule.tiers.length > 0 && (
                                    <div className="mt-2 text-xs text-zinc-500">
                                        Faixas: {rule.tiers.map(t => `R$${t.costFrom}–${t.costTo || '∞'} → ${t.factor}x`).join(' | ')}
                                    </div>
                                )}
                            </div>
                            <div className="flex gap-2">
                                <button
                                    onClick={() => setEditingRule({ ...rule })}
                                    className="text-cyan-400 hover:text-cyan-300 text-sm"
                                    data-testid={`button-edit-rule-${rule.id}`}
                                >
                                    Editar
                                </button>
                                <button
                                    onClick={() => rule.id && deleteRule(rule.id)}
                                    className="text-red-400 hover:text-red-300"
                                    data-testid={`button-delete-rule-${rule.id}`}
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        </div>
                    </div>
                ))}
            </div>
        </div>
    );
}

function RuleEditor({ rule, setRule, onSave, saving, onCancel }: {
    rule: PricingRule;
    setRule: (r: PricingRule | null) => void;
    onSave: (r: PricingRule) => void;
    saving: boolean;
    onCancel: () => void;
}) {
    const [local, setLocal] = useState<PricingRule>({ ...rule, tiers: [...(rule.tiers || []).map(t => ({ ...t }))] });

    const updateField = (field: keyof PricingRule, value: any) => {
        setLocal(prev => ({ ...prev, [field]: value }));
    };

    const addTier = () => {
        const lastTo = local.tiers.length > 0 ? local.tiers[local.tiers.length - 1].costTo : 0;
        setLocal(prev => ({
            ...prev,
            tiers: [...prev.tiers, { costFrom: lastTo > 0 ? lastTo + 0.01 : 0, costTo: 0, factor: 2.0, sortOrder: prev.tiers.length }],
        }));
    };

    const updateTier = (index: number, field: keyof PricingTier, value: number) => {
        setLocal(prev => ({
            ...prev,
            tiers: prev.tiers.map((t, i) => i === index ? { ...t, [field]: value } : t),
        }));
    };

    const removeTier = (index: number) => {
        setLocal(prev => ({
            ...prev,
            tiers: prev.tiers.filter((_, i) => i !== index).map((t, i) => ({ ...t, sortOrder: i })),
        }));
    };

    return (
        <div className="bg-zinc-900 border border-cyan-800/50 rounded-lg p-5 mb-4" data-testid="rule-editor">
            <h3 className="text-white font-medium mb-4">{rule.id ? 'Editar Regra' : 'Nova Regra'}</h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-4">
                <div>
                    <label className="block text-sm text-zinc-400 mb-1">Nome</label>
                    <input
                        value={local.name}
                        onChange={e => updateField('name', e.target.value)}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                        data-testid="input-rule-name"
                    />
                </div>
                <div>
                    <label className="block text-sm text-zinc-400 mb-1">Tipo de Fator</label>
                    <select
                        value={local.type}
                        onChange={e => updateField('type', e.target.value)}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                        data-testid="select-rule-type"
                    >
                        <option value="blend">Blend (faixas de custo)</option>
                        <option value="fixed">Fixo (mesmo fator para tudo)</option>
                    </select>
                </div>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-4">
                {local.type === 'fixed' && (
                    <div>
                        <label className="block text-sm text-zinc-400 mb-1">Fator Fixo</label>
                        <input
                            type="number"
                            step="0.1"
                            value={local.fixedFactor}
                            onChange={e => updateField('fixedFactor', parseFloat(e.target.value) || 0)}
                            className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                            data-testid="input-fixed-factor"
                        />
                    </div>
                )}
                <div>
                    <label className="block text-sm text-zinc-400 mb-1">Mão de Obra (R$)</label>
                    <input
                        type="number"
                        step="0.01"
                        value={local.laborCost}
                        onChange={e => updateField('laborCost', parseFloat(e.target.value) || 0)}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                        data-testid="input-labor-cost"
                    />
                </div>
                <div>
                    <label className="block text-sm text-zinc-400 mb-1">CMV %</label>
                    <input
                        type="number"
                        step="1"
                        value={local.cmvPercent}
                        onChange={e => updateField('cmvPercent', parseFloat(e.target.value) || 0)}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                        data-testid="input-cmv-percent"
                    />
                </div>
                <div>
                    <label className="block text-sm text-zinc-400 mb-1">Preço Mínimo (R$)</label>
                    <input
                        type="number"
                        step="0.01"
                        value={local.minimumPrice}
                        onChange={e => updateField('minimumPrice', parseFloat(e.target.value) || 0)}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                        data-testid="input-minimum-price"
                    />
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-4">
                <div>
                    <label className="block text-sm text-zinc-400 mb-1">Ajuste % (+ ou -)</label>
                    <input
                        type="number"
                        step="0.1"
                        value={local.adjustmentPercent}
                        onChange={e => updateField('adjustmentPercent', parseFloat(e.target.value) || 0)}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                        data-testid="input-adjustment-percent"
                    />
                </div>
                <div>
                    <label className="block text-sm text-zinc-400 mb-1">Ajuste Fixo R$ (+ ou -)</label>
                    <input
                        type="number"
                        step="0.01"
                        value={local.adjustmentFixed}
                        onChange={e => updateField('adjustmentFixed', parseFloat(e.target.value) || 0)}
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-white text-sm"
                        data-testid="input-adjustment-fixed"
                    />
                </div>
            </div>

            <div className="flex items-center gap-2 mb-4">
                <input
                    type="checkbox"
                    checked={local.isActive}
                    onChange={e => updateField('isActive', e.target.checked)}
                    className="accent-cyan-500"
                    data-testid="checkbox-rule-active"
                />
                <label className="text-sm text-zinc-400">Regra ativa</label>
            </div>

            {local.type === 'blend' && (
                <div className="mb-4">
                    <div className="flex justify-between items-center mb-2">
                        <label className="text-sm font-medium text-zinc-300">Faixas de Fator (Blend)</label>
                        <button onClick={addTier} className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1" data-testid="button-add-tier">
                            <Plus className="w-3 h-3" /> Adicionar Faixa
                        </button>
                    </div>
                    <div className="text-xs text-zinc-500 mb-2">Quanto maior o custo da matéria-prima, menor o fator aplicado</div>

                    <div className="space-y-2">
                        {local.tiers.map((tier, idx) => (
                            <div key={idx} className="flex items-center gap-2 bg-zinc-800 rounded-lg p-2" data-testid={`tier-row-${idx}`}>
                                <span className="text-xs text-zinc-500 w-6">{idx + 1}.</span>
                                <span className="text-xs text-zinc-400">De R$</span>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={tier.costFrom}
                                    onChange={e => updateTier(idx, 'costFrom', parseFloat(e.target.value) || 0)}
                                    className="w-24 bg-zinc-700 border border-zinc-600 rounded px-2 py-1 text-white text-sm"
                                    data-testid={`input-tier-from-${idx}`}
                                />
                                <span className="text-xs text-zinc-400">até R$</span>
                                <input
                                    type="number"
                                    step="0.01"
                                    value={tier.costTo}
                                    onChange={e => updateTier(idx, 'costTo', parseFloat(e.target.value) || 0)}
                                    className="w-24 bg-zinc-700 border border-zinc-600 rounded px-2 py-1 text-white text-sm"
                                    placeholder="∞"
                                    data-testid={`input-tier-to-${idx}`}
                                />
                                <span className="text-xs text-zinc-400">→ Fator</span>
                                <input
                                    type="number"
                                    step="0.1"
                                    value={tier.factor}
                                    onChange={e => updateTier(idx, 'factor', parseFloat(e.target.value) || 0)}
                                    className="w-20 bg-zinc-700 border border-zinc-600 rounded px-2 py-1 text-white text-sm font-medium"
                                    data-testid={`input-tier-factor-${idx}`}
                                />
                                <span className="text-xs text-zinc-500">x</span>
                                <button onClick={() => removeTier(idx)} className="text-red-400 hover:text-red-300 ml-auto" data-testid={`button-remove-tier-${idx}`}>
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                    {local.tiers.length === 0 && (
                        <p className="text-xs text-zinc-500 text-center py-3">Nenhuma faixa. Adicione faixas de custo → fator.</p>
                    )}
                </div>
            )}

            <div className="flex gap-2">
                <button
                    onClick={() => onSave(local)}
                    disabled={saving}
                    className="flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 disabled:opacity-50 text-sm"
                    data-testid="button-save-rule"
                >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    Salvar
                </button>
                <button onClick={onCancel} className="px-4 py-2 text-zinc-400 hover:text-white text-sm" data-testid="button-cancel-rule">
                    Cancelar
                </button>
            </div>
        </div>
    );
}

function ProductsTab({ products, total, search, setSearch, page, setPage, syncing, syncFromFC, loadProducts }: {
    products: PricingProduct[];
    total: number;
    search: string;
    setSearch: (s: string) => void;
    page: number;
    setPage: (p: number) => void;
    syncing: boolean;
    syncFromFC: () => void;
    loadProducts: () => void;
}) {
    return (
        <div>
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 mb-4">
                <h2 className="text-lg font-semibold text-white">Insumos / Produtos ({total})</h2>
                <div className="flex gap-2">
                    <button
                        onClick={syncFromFC}
                        disabled={syncing}
                        className="flex items-center gap-2 px-4 py-2 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 disabled:opacity-50 text-sm"
                        data-testid="button-sync-fc"
                    >
                        {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                        {syncing ? 'Sincronizando...' : 'Sincronizar do FC'}
                    </button>
                </div>
            </div>

            <div className="mb-4">
                <div className="relative">
                    <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
                    <input
                        value={search}
                        onChange={e => { setSearch(e.target.value); setPage(1); }}
                        placeholder="Buscar insumo..."
                        className="w-full bg-zinc-800 border border-zinc-700 rounded-lg pl-10 pr-4 py-2 text-white text-sm"
                        data-testid="input-product-search"
                    />
                </div>
            </div>

            {products.length === 0 ? (
                <div className="text-center py-12 text-zinc-500">
                    <Package className="w-12 h-12 mx-auto mb-3 opacity-50" />
                    <p>Nenhum produto cadastrado</p>
                    <p className="text-sm mt-1">Clique em "Sincronizar do FC" para importar</p>
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full text-sm" data-testid="products-table">
                        <thead>
                            <tr className="border-b border-zinc-800 text-left text-zinc-400">
                                <th className="py-2 px-3">Código</th>
                                <th className="py-2 px-3">Nome</th>
                                <th className="py-2 px-3 text-right">Custo/g</th>
                                <th className="py-2 px-3">Unidade</th>
                                <th className="py-2 px-3">Categoria</th>
                                <th className="py-2 px-3">Sincronizado</th>
                            </tr>
                        </thead>
                        <tbody>
                            {products.map(p => (
                                <tr key={p.id} className="border-b border-zinc-800/50 hover:bg-zinc-800/50" data-testid={`product-row-${p.id}`}>
                                    <td className="py-2 px-3 text-zinc-500 font-mono text-xs">{p.fcCode || '—'}</td>
                                    <td className="py-2 px-3 text-white">{p.name}</td>
                                    <td className="py-2 px-3 text-right text-cyan-400 font-medium">R$ {p.costPerGram.toFixed(4)}</td>
                                    <td className="py-2 px-3 text-zinc-400">{p.unit}</td>
                                    <td className="py-2 px-3 text-zinc-500">{p.category || '—'}</td>
                                    <td className="py-2 px-3 text-zinc-500 text-xs">
                                        {p.lastSyncedAt ? new Date(p.lastSyncedAt).toLocaleDateString('pt-BR') : '—'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {total > 50 && (
                <div className="flex justify-center gap-2 mt-4">
                    <button
                        onClick={() => setPage(Math.max(1, page - 1))}
                        disabled={page === 1}
                        className="px-3 py-1 text-sm text-zinc-400 hover:text-white disabled:opacity-30"
                        data-testid="button-prev-page"
                    >
                        ← Anterior
                    </button>
                    <span className="px-3 py-1 text-sm text-zinc-500">Página {page} de {Math.ceil(total / 50)}</span>
                    <button
                        onClick={() => setPage(page + 1)}
                        disabled={page >= Math.ceil(total / 50)}
                        className="px-3 py-1 text-sm text-zinc-400 hover:text-white disabled:opacity-30"
                        data-testid="button-next-page"
                    >
                        Próxima →
                    </button>
                </div>
            )}
        </div>
    );
}

function SimulatorTab({ ingredients, setIngredients, units, setUnits, result, simulating, runSimulation }: {
    ingredients: SimIngredient[];
    setIngredients: (i: SimIngredient[]) => void;
    units: number;
    setUnits: (n: number) => void;
    result: SimResult | null;
    simulating: boolean;
    runSimulation: () => void;
}) {
    const addIngredient = () => {
        setIngredients([...ingredients, { name: '', quantity: 0, unit: 'mg' }]);
    };

    const updateIngredient = (index: number, field: keyof SimIngredient, value: any) => {
        setIngredients(ingredients.map((ing, i) => i === index ? { ...ing, [field]: value } : ing));
    };

    const removeIngredient = (index: number) => {
        setIngredients(ingredients.filter((_, i) => i !== index));
    };

    return (
        <div>
            <h2 className="text-lg font-semibold text-white mb-4">Simulador de Orçamento</h2>

            <div className="bg-zinc-900 border border-zinc-800 rounded-lg p-4 mb-4">
                <div className="flex justify-between items-center mb-3">
                    <label className="text-sm font-medium text-zinc-300">Ingredientes da Fórmula</label>
                    <button onClick={addIngredient} className="text-xs text-cyan-400 hover:text-cyan-300 flex items-center gap-1" data-testid="button-add-ingredient">
                        <Plus className="w-3 h-3" /> Adicionar
                    </button>
                </div>

                <div className="space-y-2">
                    {ingredients.map((ing, idx) => (
                        <div key={idx} className="flex items-center gap-2" data-testid={`sim-ingredient-${idx}`}>
                            <input
                                value={ing.name}
                                onChange={e => updateIngredient(idx, 'name', e.target.value)}
                                placeholder="Nome do ingrediente"
                                className="flex-1 bg-zinc-800 border border-zinc-700 rounded px-3 py-2 text-white text-sm"
                                data-testid={`input-sim-name-${idx}`}
                            />
                            <input
                                type="number"
                                value={ing.quantity || ''}
                                onChange={e => updateIngredient(idx, 'quantity', parseFloat(e.target.value) || 0)}
                                placeholder="Qtd"
                                className="w-24 bg-zinc-800 border border-zinc-700 rounded px-3 py-2 text-white text-sm"
                                data-testid={`input-sim-qty-${idx}`}
                            />
                            <select
                                value={ing.unit}
                                onChange={e => updateIngredient(idx, 'unit', e.target.value)}
                                className="w-20 bg-zinc-800 border border-zinc-700 rounded px-2 py-2 text-white text-sm"
                                data-testid={`select-sim-unit-${idx}`}
                            >
                                <option value="mg">mg</option>
                                <option value="g">g</option>
                                <option value="mcg">mcg</option>
                                <option value="ml">ml</option>
                                <option value="kg">kg</option>
                            </select>
                            <button onClick={() => removeIngredient(idx)} className="text-red-400 hover:text-red-300" data-testid={`button-remove-ingredient-${idx}`}>
                                <Trash2 className="w-4 h-4" />
                            </button>
                        </div>
                    ))}
                </div>

                <div className="mt-3 flex items-center gap-3">
                    <label className="text-sm text-zinc-400">Quantidade de unidades:</label>
                    <input
                        type="number"
                        value={units}
                        onChange={e => setUnits(parseInt(e.target.value) || 1)}
                        className="w-24 bg-zinc-800 border border-zinc-700 rounded px-3 py-2 text-white text-sm"
                        data-testid="input-sim-units"
                    />
                </div>

                <button
                    onClick={runSimulation}
                    disabled={simulating}
                    className="mt-4 flex items-center gap-2 px-6 py-2.5 bg-cyan-600 text-white rounded-lg hover:bg-cyan-700 disabled:opacity-50 text-sm font-medium"
                    data-testid="button-simulate"
                >
                    {simulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
                    Calcular Orçamento
                </button>
            </div>

            {result && (
                <div className={`bg-zinc-900 border rounded-lg p-4 ${result.success ? 'border-cyan-800/50' : 'border-red-800/50'}`} data-testid="sim-result">
                    {result.success ? (
                        <>
                            <h3 className="text-white font-medium mb-3">Resultado — {result.ruleName}</h3>

                            <div className="space-y-2 mb-4">
                                {result.ingredients.map((ing: any, idx: number) => (
                                    <div key={idx} className="flex justify-between text-sm" data-testid={`sim-result-ingredient-${idx}`}>
                                        <span className="text-zinc-300">
                                            {ing.found ? '✅' : '⚠️'} {ing.name} ({ing.quantity}{ing.unit})
                                        </span>
                                        <span className="text-zinc-400">
                                            {ing.found ? `R$ ${ing.costPerGram.toFixed(4)}/g → R$ ${ing.totalCost.toFixed(2)}` : 'Preço não encontrado'}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            <div className="border-t border-zinc-800 pt-3 space-y-1.5">
                                <div className="flex justify-between text-sm">
                                    <span className="text-zinc-400">Custo matéria-prima</span>
                                    <span className="text-white">R$ {result.rawMaterialCost.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-zinc-400">Fator ({result.factorType}) {result.factorApplied.toFixed(2)}x</span>
                                    <span className="text-white">R$ {result.costAfterFactor.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-zinc-400">Mão de obra ({result.numberOfUnits} un)</span>
                                    <span className="text-white">R$ {result.laborCost.toFixed(2)}</span>
                                </div>
                                <div className="flex justify-between text-sm">
                                    <span className="text-zinc-400">CMV ({result.cmvPercent}%)</span>
                                    <span className="text-white">R$ {result.cmvValue.toFixed(2)}</span>
                                </div>
                                {result.adjustmentTotal !== 0 && (
                                    <div className="flex justify-between text-sm">
                                        <span className="text-zinc-400">Ajuste</span>
                                        <span className={result.adjustmentTotal > 0 ? 'text-yellow-400' : 'text-green-400'}>
                                            {result.adjustmentTotal > 0 ? '+' : ''}R$ {result.adjustmentTotal.toFixed(2)}
                                        </span>
                                    </div>
                                )}
                                <div className="flex justify-between text-lg font-bold border-t border-zinc-700 pt-2 mt-2">
                                    <span className="text-white">TOTAL</span>
                                    <span className="text-cyan-400">R$ {result.finalPrice.toFixed(2)}</span>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="text-red-300 flex items-center gap-2">
                            <AlertTriangle className="w-5 h-5" />
                            {result.error}
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}
