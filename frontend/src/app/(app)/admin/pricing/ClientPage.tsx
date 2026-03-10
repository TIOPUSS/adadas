'use client';
import { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { getAuthHeaders, getUserRole } from '@/lib/auth';
import {
    Calculator, Save, Loader2, Plus, Trash2, RefreshCw, Search,
    TrendingUp, DollarSign, Package, Beaker, Check,
    AlertTriangle, CheckCircle2, ChevronRight, Layers,
    FlaskConical, Percent, Wrench, ArrowRight, Info,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface PricingTier {
    id?: string;
    costFrom: number;
    costTo: number;
    factor: number;
    sortOrder: number;
}

interface CapsuleSize {
    size: string;
    capacityMg: number;
    pricePerUnit: number;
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
    capsuleSizes: CapsuleSize[];
    excipientCostPerGram: number;
    packagingCost: number;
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
    custoIngredientes: number;
    capsuleSize: string;
    capsuleCapacityMg: number;
    capsulePriceUnit: number;
    custoCapsulas: number;
    activeWeightMg: number;
    excipientWeightMg: number;
    excipientCostPerGram: number;
    custoExcipiente: number;
    custoEmbalagem: number;
    custoMateriaPrima: number;
    factorApplied: number;
    factorType: string;
    custoComFator: number;
    laborCost: number;
    custoManipulacao: number;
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

const DEFAULT_CAPSULES: CapsuleSize[] = [
    { size: '5', capacityMg: 100, pricePerUnit: 0.05 },
    { size: '4', capacityMg: 145, pricePerUnit: 0.06 },
    { size: '3', capacityMg: 200, pricePerUnit: 0.06 },
    { size: '2', capacityMg: 260, pricePerUnit: 0.07 },
    { size: '1', capacityMg: 365, pricePerUnit: 0.07 },
    { size: '0', capacityMg: 500, pricePerUnit: 0.08 },
    { size: '00', capacityMg: 680, pricePerUnit: 0.10 },
    { size: '000', capacityMg: 1000, pricePerUnit: 0.15 },
];

const DEFAULT_RULE: PricingRule = {
    name: 'Padrão GFarma',
    type: 'blend',
    fixedFactor: 2.5,
    laborCost: 29,
    minimumPrice: 80,
    cmvPercent: 30,
    adjustmentPercent: 0,
    adjustmentFixed: 0,
    capsuleSizes: [...DEFAULT_CAPSULES],
    excipientCostPerGram: 0.02,
    packagingCost: 5,
    isActive: true,
    tiers: [
        { costFrom: 0, costTo: 5, factor: 4.0, sortOrder: 0 },
        { costFrom: 5.01, costTo: 15, factor: 3.5, sortOrder: 1 },
        { costFrom: 15.01, costTo: 40, factor: 3.0, sortOrder: 2 },
        { costFrom: 40.01, costTo: 80, factor: 2.5, sortOrder: 3 },
        { costFrom: 80.01, costTo: 150, factor: 2.2, sortOrder: 4 },
        { costFrom: 150.01, costTo: 300, factor: 1.8, sortOrder: 5 },
        { costFrom: 300.01, costTo: 600, factor: 1.5, sortOrder: 6 },
        { costFrom: 600.01, costTo: 0, factor: 1.3, sortOrder: 7 },
    ],
};

function parseCapsuleSizes(raw: any): CapsuleSize[] {
    if (Array.isArray(raw)) return raw;
    try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed;
    } catch {}
    return [...DEFAULT_CAPSULES];
}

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
                setRules(data.map((r: any) => ({ ...r, capsuleSizes: parseCapsuleSizes(r.capsuleSizes) })));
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
                let msg = `Sincronizado! ${data.totalNew} novos, ${data.totalUpdated} atualizados (${data.totalSynced} total)`;
                if (data.ruleCreated) msg += ' — Regra de precificação padrão criada automaticamente!';
                if (data.errors > 0) msg += ` (${data.errors} letras com erro)`;
                showMsg('success', msg);
                loadProducts();
                if (data.ruleCreated) loadRules();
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
                <Loader2 className="w-8 h-8 animate-spin text-brand-gold" />
            </div>
        );
    }

    return (
        <div className="flex-1 overflow-y-auto pb-20 md:pb-0 bg-background" data-testid="pricing-page">
            <div className="max-w-5xl mx-auto px-4 sm:px-6 py-6">
                <div className="flex items-center justify-between mb-6">
                    <div className="flex items-center gap-3">
                        <div className="p-2.5 rounded-xl bg-brand-gold/10">
                            <Calculator className="w-6 h-6 text-brand-gold" />
                        </div>
                        <div>
                            <h1 className="text-xl font-bold text-foreground">Precificação</h1>
                            <p className="text-sm text-foreground/50">Regras de preço, insumos e simulador de orçamento</p>
                        </div>
                    </div>
                </div>

                {message && (
                    <div className={cn(
                        'mb-4 p-3 rounded-xl text-sm flex items-center gap-2',
                        message.type === 'success'
                            ? 'bg-green-500/10 border border-green-500/20 text-green-600 dark:text-green-400'
                            : 'bg-red-500/10 border border-red-500/20 text-red-600 dark:text-red-400'
                    )} data-testid="status-message">
                        {message.type === 'success' ? <CheckCircle2 className="w-4 h-4 shrink-0" /> : <AlertTriangle className="w-4 h-4 shrink-0" />}
                        {message.text}
                    </div>
                )}

                <div className="flex gap-1 mb-6 p-1 rounded-xl bg-foreground/5">
                    {[
                        { key: 'rules', label: 'Regras de Preço', icon: TrendingUp },
                        { key: 'products', label: 'Insumos / Produtos', icon: Package },
                        { key: 'simulator', label: 'Simulador', icon: Beaker },
                    ].map(({ key, label, icon: Icon }) => (
                        <button
                            key={key}
                            onClick={() => setActiveTab(key as any)}
                            className={cn(
                                'flex-1 flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg text-sm font-medium transition-all',
                                activeTab === key
                                    ? 'bg-background shadow-sm text-foreground'
                                    : 'text-foreground/50 hover:text-foreground/70'
                            )}
                            data-testid={`tab-${key}`}
                        >
                            <Icon className="w-4 h-4" />
                            <span className="hidden sm:inline">{label}</span>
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
        </div>
    );
}

function SectionCard({ title, icon: Icon, subtitle, children, action }: {
    title: string; icon: any; subtitle?: string; children: React.ReactNode; action?: React.ReactNode;
}) {
    return (
        <div className="glass-card rounded-2xl p-6">
            <div className="flex items-center justify-between mb-5">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-brand-gold/15 flex items-center justify-center">
                        <Icon className="w-5 h-5 text-brand-gold" />
                    </div>
                    <div>
                        <h2 className="text-lg font-bold text-foreground">{title}</h2>
                        {subtitle && <p className="text-sm text-foreground/50">{subtitle}</p>}
                    </div>
                </div>
                {action}
            </div>
            {children}
        </div>
    );
}

function FieldGroup({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
    return (
        <div>
            <label className="block text-sm font-medium text-foreground/70 mb-1.5">{label}</label>
            {children}
            {hint && <p className="text-xs text-foreground/40 mt-1">{hint}</p>}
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
        <div className="space-y-4">
            {editingRule && (
                <RuleEditor rule={editingRule} setRule={setEditingRule} onSave={saveRule} saving={saving} onCancel={() => setEditingRule(null)} />
            )}

            <SectionCard
                title="Regras de Precificação"
                icon={TrendingUp}
                subtitle={`${rules.length} regra${rules.length !== 1 ? 's' : ''} cadastrada${rules.length !== 1 ? 's' : ''}`}
                action={
                    !editingRule ? (
                        <button
                            onClick={() => setEditingRule({ ...DEFAULT_RULE })}
                            className="flex items-center gap-2 px-4 py-2 bg-brand-gold text-white rounded-xl hover:bg-brand-gold/90 transition-all text-sm font-medium"
                            data-testid="button-new-rule"
                        >
                            <Plus className="w-4 h-4" />
                            Nova Regra
                        </button>
                    ) : undefined
                }
            >
                {rules.length === 0 && !editingRule && (
                    <div className="text-center py-12">
                        <div className="w-16 h-16 rounded-2xl bg-foreground/5 flex items-center justify-center mx-auto mb-4">
                            <Layers className="w-8 h-8 text-foreground/20" />
                        </div>
                        <p className="text-foreground/50 font-medium">Nenhuma regra cadastrada</p>
                        <p className="text-sm text-foreground/30 mt-1">Clique em "Nova Regra" para começar</p>
                    </div>
                )}

                <div className="space-y-3">
                    {rules.map((rule) => (
                        <div
                            key={rule.id}
                            className="group rounded-xl border border-border hover:border-brand-gold/30 bg-background/50 p-4 transition-all hover:shadow-sm"
                            data-testid={`rule-card-${rule.id}`}
                        >
                            <div className="flex justify-between items-start">
                                <div className="flex-1 min-w-0">
                                    <div className="flex items-center gap-2 mb-2">
                                        <h3 className="text-foreground font-semibold">{rule.name}</h3>
                                        {rule.isActive && (
                                            <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-green-500/15 text-green-600 dark:text-green-400">
                                                Ativa
                                            </span>
                                        )}
                                        <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-foreground/5 text-foreground/50">
                                            {rule.type === 'blend' ? 'Blend' : 'Fator Fixo'}
                                        </span>
                                    </div>
                                    <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-foreground/50">
                                        <span className="flex items-center gap-1.5">
                                            <TrendingUp className="w-3.5 h-3.5" />
                                            {rule.type === 'blend' ? `${rule.tiers?.length || 0} faixas` : `${rule.fixedFactor}x`}
                                        </span>
                                        <span className="flex items-center gap-1.5">
                                            <Wrench className="w-3.5 h-3.5" />
                                            MO R$ {rule.laborCost.toFixed(2)}
                                        </span>
                                        <span className="flex items-center gap-1">
                                            💊 {(rule.capsuleSizes?.length || 0)} tamanhos
                                        </span>
                                        <span className="flex items-center gap-1">
                                            🧂 Exc R$ {(rule.excipientCostPerGram ?? 0.02).toFixed(2)}/g
                                        </span>
                                        <span className="flex items-center gap-1">
                                            📦 R$ {(rule.packagingCost ?? 0).toFixed(2)}
                                        </span>
                                        <span className="flex items-center gap-1.5">
                                            <Percent className="w-3.5 h-3.5" />
                                            CMV {rule.cmvPercent}%
                                        </span>
                                        {rule.minimumPrice > 0 && (
                                            <span className="flex items-center gap-1.5">
                                                <DollarSign className="w-3.5 h-3.5" />
                                                Mín R$ {rule.minimumPrice.toFixed(2)}
                                            </span>
                                        )}
                                    </div>
                                    {rule.type === 'blend' && rule.tiers && rule.tiers.length > 0 && (
                                        <div className="mt-2 flex flex-wrap gap-1.5">
                                            {rule.tiers.map((t, i) => (
                                                <span key={i} className="inline-flex items-center gap-1 text-xs px-2 py-1 rounded-lg bg-foreground/5 text-foreground/40">
                                                    R${t.costFrom}–{t.costTo || '∞'}
                                                    <ArrowRight className="w-3 h-3" />
                                                    <span className="font-semibold text-foreground/60">{t.factor}x</span>
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                                <div className="flex items-center gap-1 ml-3 shrink-0">
                                    <button
                                        onClick={() => setEditingRule({ ...rule })}
                                        className="px-3 py-1.5 text-sm font-medium text-brand-gold hover:bg-brand-gold/10 rounded-lg transition-colors"
                                        data-testid={`button-edit-rule-${rule.id}`}
                                    >
                                        Editar
                                    </button>
                                    <button
                                        onClick={() => rule.id && deleteRule(rule.id)}
                                        className="p-1.5 text-foreground/30 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                                        data-testid={`button-delete-rule-${rule.id}`}
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </SectionCard>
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

    const inputClass = "w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold/50 transition-all outline-none";
    const selectClass = "w-full rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold/50 transition-all outline-none";

    return (
        <div className="glass-card rounded-2xl p-6 border-brand-gold/20" data-testid="rule-editor">
            <div className="flex items-center gap-3 mb-6">
                <div className="w-10 h-10 rounded-xl bg-brand-gold/15 flex items-center justify-center">
                    <TrendingUp className="w-5 h-5 text-brand-gold" />
                </div>
                <div>
                    <h2 className="text-lg font-bold text-foreground">{rule.id ? 'Editar Regra' : 'Nova Regra de Precificação'}</h2>
                    <p className="text-sm text-foreground/50">Configure os parâmetros de cálculo de preço</p>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-5">
                <FieldGroup label="Nome da Regra">
                    <input
                        value={local.name}
                        onChange={e => updateField('name', e.target.value)}
                        className={inputClass}
                        placeholder="Ex: Padrão, Premium..."
                        data-testid="input-rule-name"
                    />
                </FieldGroup>
                <FieldGroup label="Tipo de Fator" hint={local.type === 'blend' ? 'Fator varia conforme faixa de custo' : 'Mesmo fator para todos os custos'}>
                    <select
                        value={local.type}
                        onChange={e => updateField('type', e.target.value)}
                        className={selectClass}
                        data-testid="select-rule-type"
                    >
                        <option value="blend">Blend (faixas de custo)</option>
                        <option value="fixed">Fixo (fator único)</option>
                    </select>
                </FieldGroup>
            </div>

            <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-5">
                {local.type === 'fixed' && (
                    <FieldGroup label="Fator Fixo" hint="Multiplicador sobre o custo">
                        <input
                            type="number"
                            step="0.1"
                            value={local.fixedFactor}
                            onChange={e => updateField('fixedFactor', parseFloat(e.target.value) || 0)}
                            className={inputClass}
                            data-testid="input-fixed-factor"
                        />
                    </FieldGroup>
                )}
                <FieldGroup label="Mão de Obra (R$)" hint="Custo por fórmula">
                    <input
                        type="number"
                        step="0.01"
                        value={local.laborCost}
                        onChange={e => updateField('laborCost', parseFloat(e.target.value) || 0)}
                        className={inputClass}
                        data-testid="input-labor-cost"
                    />
                </FieldGroup>
                <FieldGroup label="CMV %" hint="Custo da Mercadoria Vendida">
                    <input
                        type="number"
                        step="1"
                        value={local.cmvPercent}
                        onChange={e => updateField('cmvPercent', parseFloat(e.target.value) || 0)}
                        className={inputClass}
                        data-testid="input-cmv-percent"
                    />
                </FieldGroup>
                <FieldGroup label="Preço Mínimo (R$)" hint="Piso do orçamento">
                    <input
                        type="number"
                        step="0.01"
                        value={local.minimumPrice}
                        onChange={e => updateField('minimumPrice', parseFloat(e.target.value) || 0)}
                        className={inputClass}
                        data-testid="input-minimum-price"
                    />
                </FieldGroup>
            </div>

            <div className="p-4 rounded-xl bg-blue-500/5 border border-blue-500/10 mb-5">
                <div className="flex items-center gap-2 mb-3">
                    <FlaskConical className="w-4 h-4 text-blue-500" />
                    <h3 className="text-sm font-semibold text-foreground">Custos de Produção (Fórmula Certa)</h3>
                </div>

                <div className="mb-4">
                    <div className="flex justify-between items-center mb-2">
                        <label className="text-sm font-medium text-foreground/70">💊 Tabela de Cápsulas</label>
                        <button
                            onClick={() => updateField('capsuleSizes', [...(local.capsuleSizes || []), { size: '', capacityMg: 0, pricePerUnit: 0 }])}
                            className="flex items-center gap-1 px-2 py-1 text-xs font-medium text-blue-500 hover:bg-blue-500/10 rounded-lg transition-colors"
                            data-testid="button-add-capsule"
                        >
                            <Plus className="w-3 h-3" /> Tamanho
                        </button>
                    </div>
                    <div className="space-y-1.5">
                        <div className="grid grid-cols-[60px_1fr_1fr_32px] gap-2 text-xs text-foreground/40 font-medium px-1">
                            <span>Tam.</span><span>Capacidade (mg)</span><span>Preço/un (R$)</span><span></span>
                        </div>
                        {(local.capsuleSizes || []).map((cap, idx) => (
                            <div key={idx} className="grid grid-cols-[60px_1fr_1fr_32px] gap-2 items-center" data-testid={`capsule-row-${idx}`}>
                                <input
                                    value={cap.size}
                                    onChange={e => {
                                        const updated = [...local.capsuleSizes];
                                        updated[idx] = { ...updated[idx], size: e.target.value };
                                        updateField('capsuleSizes', updated);
                                    }}
                                    className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground text-center outline-none focus:ring-1 focus:ring-blue-500/30"
                                    placeholder="0"
                                    data-testid={`input-capsule-size-${idx}`}
                                />
                                <input
                                    type="number"
                                    value={cap.capacityMg || ''}
                                    onChange={e => {
                                        const updated = [...local.capsuleSizes];
                                        updated[idx] = { ...updated[idx], capacityMg: parseFloat(e.target.value) || 0 };
                                        updateField('capsuleSizes', updated);
                                    }}
                                    className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-blue-500/30"
                                    placeholder="500"
                                    data-testid={`input-capsule-capacity-${idx}`}
                                />
                                <input
                                    type="number"
                                    step="0.01"
                                    value={cap.pricePerUnit || ''}
                                    onChange={e => {
                                        const updated = [...local.capsuleSizes];
                                        updated[idx] = { ...updated[idx], pricePerUnit: parseFloat(e.target.value) || 0 };
                                        updateField('capsuleSizes', updated);
                                    }}
                                    className="rounded-lg border border-border bg-background px-2 py-1.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-blue-500/30"
                                    placeholder="0.08"
                                    data-testid={`input-capsule-price-${idx}`}
                                />
                                <button
                                    onClick={() => updateField('capsuleSizes', local.capsuleSizes.filter((_, i) => i !== idx))}
                                    className="p-1 text-foreground/20 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                                    data-testid={`button-remove-capsule-${idx}`}
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                    <p className="text-xs text-foreground/40 mt-1.5">O sistema seleciona automaticamente a menor cápsula que comporta o peso total dos ativos (igual FC)</p>
                </div>

                <div className="grid grid-cols-2 gap-4">
                    <FieldGroup label="🧂 Excipiente QSP (R$/g)" hint="Custo por grama do excipiente (celulose, amido, etc.)">
                        <input
                            type="number"
                            step="0.01"
                            value={local.excipientCostPerGram}
                            onChange={e => updateField('excipientCostPerGram', parseFloat(e.target.value) || 0)}
                            className={inputClass}
                            data-testid="input-excipient-cost"
                        />
                    </FieldGroup>
                    <FieldGroup label="📦 Embalagem (R$)" hint="Custo fixo: pote + rótulo + lacre">
                        <input
                            type="number"
                            step="0.01"
                            value={local.packagingCost}
                            onChange={e => updateField('packagingCost', parseFloat(e.target.value) || 0)}
                            className={inputClass}
                            data-testid="input-packaging-cost"
                        />
                    </FieldGroup>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-4 mb-5">
                <FieldGroup label="Ajuste Percentual" hint="Positivo = encarece, negativo = desconto">
                    <div className="relative">
                        <input
                            type="number"
                            step="0.1"
                            value={local.adjustmentPercent}
                            onChange={e => updateField('adjustmentPercent', parseFloat(e.target.value) || 0)}
                            className={inputClass}
                            data-testid="input-adjustment-percent"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/30 text-sm">%</span>
                    </div>
                </FieldGroup>
                <FieldGroup label="Ajuste Fixo (R$)" hint="Valor adicionado/subtraído do total">
                    <div className="relative">
                        <input
                            type="number"
                            step="0.01"
                            value={local.adjustmentFixed}
                            onChange={e => updateField('adjustmentFixed', parseFloat(e.target.value) || 0)}
                            className={inputClass}
                            data-testid="input-adjustment-fixed"
                        />
                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-foreground/30 text-sm">R$</span>
                    </div>
                </FieldGroup>
            </div>

            <div className="flex items-center gap-3 mb-5">
                <button
                    type="button"
                    role="switch"
                    aria-checked={local.isActive}
                    onClick={() => updateField('isActive', !local.isActive)}
                    className={cn(
                        'relative inline-flex h-6 w-10 shrink-0 cursor-pointer rounded-full transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-gold/50',
                        local.isActive ? 'bg-brand-gold' : 'bg-foreground/15'
                    )}
                    data-testid="checkbox-rule-active"
                >
                    <span className={cn(
                        'pointer-events-none block h-5 w-5 rounded-full bg-white shadow-sm transition-transform mt-0.5',
                        local.isActive ? 'translate-x-[18px]' : 'translate-x-0.5'
                    )} />
                </button>
                <span className="text-sm text-foreground/70 select-none">Regra ativa</span>
            </div>

            {local.type === 'blend' && (
                <div className="mb-5">
                    <div className="flex justify-between items-center mb-3">
                        <div>
                            <h3 className="text-sm font-semibold text-foreground">Faixas de Fator (Blend)</h3>
                            <p className="text-xs text-foreground/40 mt-0.5">Quanto maior o custo da matéria-prima, menor o fator aplicado</p>
                        </div>
                        <button
                            onClick={addTier}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-gold hover:bg-brand-gold/10 rounded-lg transition-colors"
                            data-testid="button-add-tier"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Adicionar Faixa
                        </button>
                    </div>

                    <div className="space-y-2">
                        {local.tiers.map((tier, idx) => (
                            <div key={idx} className="flex items-center gap-2 p-3 rounded-xl bg-foreground/[0.03] border border-border" data-testid={`tier-row-${idx}`}>
                                <span className="text-xs font-bold text-foreground/25 w-6 text-center">{idx + 1}</span>
                                <span className="text-xs text-foreground/40">De</span>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-foreground/30 text-xs">R$</span>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={tier.costFrom}
                                        onChange={e => updateTier(idx, 'costFrom', parseFloat(e.target.value) || 0)}
                                        className="w-24 rounded-lg border border-border bg-background pl-7 pr-2 py-1.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-brand-gold/30"
                                        data-testid={`input-tier-from-${idx}`}
                                    />
                                </div>
                                <span className="text-xs text-foreground/40">até</span>
                                <div className="relative">
                                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-foreground/30 text-xs">R$</span>
                                    <input
                                        type="number"
                                        step="0.01"
                                        value={tier.costTo}
                                        onChange={e => updateTier(idx, 'costTo', parseFloat(e.target.value) || 0)}
                                        className="w-24 rounded-lg border border-border bg-background pl-7 pr-2 py-1.5 text-sm text-foreground outline-none focus:ring-1 focus:ring-brand-gold/30"
                                        placeholder="∞"
                                        data-testid={`input-tier-to-${idx}`}
                                    />
                                </div>
                                <ChevronRight className="w-4 h-4 text-foreground/20" />
                                <div className="relative">
                                    <input
                                        type="number"
                                        step="0.1"
                                        value={tier.factor}
                                        onChange={e => updateTier(idx, 'factor', parseFloat(e.target.value) || 0)}
                                        className="w-20 rounded-lg border border-border bg-background px-2.5 py-1.5 text-sm text-foreground font-semibold outline-none focus:ring-1 focus:ring-brand-gold/30"
                                        data-testid={`input-tier-factor-${idx}`}
                                    />
                                    <span className="absolute right-2.5 top-1/2 -translate-y-1/2 text-foreground/30 text-xs">x</span>
                                </div>
                                <button
                                    onClick={() => removeTier(idx)}
                                    className="ml-auto p-1.5 text-foreground/20 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                                    data-testid={`button-remove-tier-${idx}`}
                                >
                                    <Trash2 className="w-3.5 h-3.5" />
                                </button>
                            </div>
                        ))}
                    </div>
                    {local.tiers.length === 0 && (
                        <div className="text-center py-6 text-foreground/30 text-sm">
                            Nenhuma faixa configurada. Adicione faixas de custo → fator.
                        </div>
                    )}
                </div>
            )}

            <div className="flex gap-2 pt-2 border-t border-border">
                <button
                    onClick={() => onSave(local)}
                    disabled={saving}
                    className="flex items-center gap-2 px-5 py-2.5 bg-brand-gold text-white rounded-xl hover:bg-brand-gold/90 disabled:opacity-50 text-sm font-medium transition-all"
                    data-testid="button-save-rule"
                >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {saving ? 'Salvando...' : 'Salvar Regra'}
                </button>
                <button
                    onClick={onCancel}
                    className="px-4 py-2.5 text-foreground/50 hover:text-foreground hover:bg-foreground/5 rounded-xl text-sm transition-colors"
                    data-testid="button-cancel-rule"
                >
                    Cancelar
                </button>
            </div>
        </div>
    );
}

function ProductsTab({ products, total, search, setSearch, page, setPage, syncing, syncFromFC }: {
    products: PricingProduct[];
    total: number;
    search: string;
    setSearch: (s: string) => void;
    page: number;
    setPage: (p: number) => void;
    syncing: boolean;
    syncFromFC: () => void;
}) {
    return (
        <SectionCard
            title="Insumos / Produtos"
            icon={FlaskConical}
            subtitle={`${total} produto${total !== 1 ? 's' : ''} cadastrado${total !== 1 ? 's' : ''}`}
            action={
                <button
                    onClick={syncFromFC}
                    disabled={syncing}
                    className={cn(
                        'flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-medium transition-all',
                        syncing
                            ? 'bg-foreground/5 text-foreground/50'
                            : 'bg-brand-gold text-white hover:bg-brand-gold/90'
                    )}
                    data-testid="button-sync-fc"
                >
                    {syncing ? <Loader2 className="w-4 h-4 animate-spin" /> : <RefreshCw className="w-4 h-4" />}
                    {syncing ? 'Sincronizando...' : 'Sincronizar do FC'}
                </button>
            }
        >
            <div className="mb-4">
                <div className="relative">
                    <Search className="w-4 h-4 absolute left-3.5 top-1/2 -translate-y-1/2 text-foreground/30" />
                    <input
                        value={search}
                        onChange={e => { setSearch(e.target.value); setPage(1); }}
                        placeholder="Buscar por nome do insumo..."
                        className="w-full rounded-xl border border-border bg-background pl-10 pr-4 py-2.5 text-sm text-foreground focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold/50 transition-all outline-none"
                        data-testid="input-product-search"
                    />
                </div>
            </div>

            {products.length === 0 ? (
                <div className="text-center py-12">
                    <div className="w-16 h-16 rounded-2xl bg-foreground/5 flex items-center justify-center mx-auto mb-4">
                        <Package className="w-8 h-8 text-foreground/20" />
                    </div>
                    <p className="text-foreground/50 font-medium">Nenhum produto cadastrado</p>
                    <p className="text-sm text-foreground/30 mt-1">Clique em "Sincronizar do FC" para importar do Fórmula Certa</p>
                </div>
            ) : (
                <div className="overflow-x-auto -mx-6">
                    <table className="w-full text-sm min-w-[600px]" data-testid="products-table">
                        <thead>
                            <tr className="border-b border-border text-left">
                                <th className="py-3 px-6 text-xs font-semibold text-foreground/40 uppercase tracking-wider">Código</th>
                                <th className="py-3 px-3 text-xs font-semibold text-foreground/40 uppercase tracking-wider">Nome</th>
                                <th className="py-3 px-3 text-xs font-semibold text-foreground/40 uppercase tracking-wider text-right">Custo/g</th>
                                <th className="py-3 px-3 text-xs font-semibold text-foreground/40 uppercase tracking-wider">Unidade</th>
                                <th className="py-3 px-3 text-xs font-semibold text-foreground/40 uppercase tracking-wider">Categoria</th>
                                <th className="py-3 px-6 text-xs font-semibold text-foreground/40 uppercase tracking-wider">Sincronizado</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-border">
                            {products.map(p => (
                                <tr key={p.id} className="hover:bg-foreground/[0.02] transition-colors" data-testid={`product-row-${p.id}`}>
                                    <td className="py-3 px-6 text-foreground/40 font-mono text-xs">{p.fcCode || '—'}</td>
                                    <td className="py-3 px-3 text-foreground font-medium">{p.name}</td>
                                    <td className="py-3 px-3 text-right">
                                        <span className="font-semibold text-brand-gold">R$ {p.costPerGram.toFixed(4)}</span>
                                    </td>
                                    <td className="py-3 px-3 text-foreground/50">{p.unit}</td>
                                    <td className="py-3 px-3">
                                        {p.category ? (
                                            <span className="px-2 py-0.5 rounded-full text-xs bg-foreground/5 text-foreground/50">{p.category}</span>
                                        ) : '—'}
                                    </td>
                                    <td className="py-3 px-6 text-foreground/30 text-xs">
                                        {p.lastSyncedAt ? new Date(p.lastSyncedAt).toLocaleDateString('pt-BR') : '—'}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}

            {total > 50 && (
                <div className="flex items-center justify-center gap-3 mt-5 pt-4 border-t border-border">
                    <button
                        onClick={() => setPage(Math.max(1, page - 1))}
                        disabled={page === 1}
                        className="px-4 py-2 text-sm text-foreground/50 hover:text-foreground hover:bg-foreground/5 rounded-xl disabled:opacity-30 transition-colors"
                        data-testid="button-prev-page"
                    >
                        ← Anterior
                    </button>
                    <span className="px-3 py-1.5 text-sm text-foreground/40 bg-foreground/5 rounded-lg">
                        {page} / {Math.ceil(total / 50)}
                    </span>
                    <button
                        onClick={() => setPage(page + 1)}
                        disabled={page >= Math.ceil(total / 50)}
                        className="px-4 py-2 text-sm text-foreground/50 hover:text-foreground hover:bg-foreground/5 rounded-xl disabled:opacity-30 transition-colors"
                        data-testid="button-next-page"
                    >
                        Próxima →
                    </button>
                </div>
            )}
        </SectionCard>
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

    const inputClass = "rounded-xl border border-border bg-background px-3 py-2.5 text-sm text-foreground focus:ring-2 focus:ring-brand-gold/30 focus:border-brand-gold/50 transition-all outline-none";

    return (
        <div className="space-y-4">
            <SectionCard
                title="Simulador de Orçamento"
                icon={Beaker}
                subtitle="Monte uma fórmula e calcule o preço estimado"
            >
                <div className="mb-4">
                    <div className="flex justify-between items-center mb-3">
                        <h3 className="text-sm font-semibold text-foreground">Ingredientes da Fórmula</h3>
                        <button
                            onClick={addIngredient}
                            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-brand-gold hover:bg-brand-gold/10 rounded-lg transition-colors"
                            data-testid="button-add-ingredient"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            Adicionar
                        </button>
                    </div>

                    <div className="space-y-2">
                        {ingredients.map((ing, idx) => (
                            <div key={idx} className="flex items-center gap-2" data-testid={`sim-ingredient-${idx}`}>
                                <input
                                    value={ing.name}
                                    onChange={e => updateIngredient(idx, 'name', e.target.value)}
                                    placeholder="Nome do ingrediente"
                                    className={cn(inputClass, 'flex-1')}
                                    data-testid={`input-sim-name-${idx}`}
                                />
                                <input
                                    type="number"
                                    value={ing.quantity || ''}
                                    onChange={e => updateIngredient(idx, 'quantity', parseFloat(e.target.value) || 0)}
                                    placeholder="Qtd"
                                    className={cn(inputClass, 'w-24')}
                                    data-testid={`input-sim-qty-${idx}`}
                                />
                                <select
                                    value={ing.unit}
                                    onChange={e => updateIngredient(idx, 'unit', e.target.value)}
                                    className={cn(inputClass, 'w-20')}
                                    data-testid={`select-sim-unit-${idx}`}
                                >
                                    <option value="mg">mg</option>
                                    <option value="g">g</option>
                                    <option value="mcg">mcg</option>
                                    <option value="ml">ml</option>
                                    <option value="kg">kg</option>
                                </select>
                                <button
                                    onClick={() => removeIngredient(idx)}
                                    className="p-2 text-foreground/20 hover:text-red-500 hover:bg-red-500/10 rounded-lg transition-colors"
                                    data-testid={`button-remove-ingredient-${idx}`}
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </div>
                        ))}
                    </div>
                </div>

                <div className="flex items-center gap-4 p-4 rounded-xl bg-foreground/[0.03] border border-border mb-4">
                    <label className="text-sm text-foreground/60 font-medium">Quantidade de unidades:</label>
                    <input
                        type="number"
                        value={units}
                        onChange={e => setUnits(parseInt(e.target.value) || 1)}
                        className={cn(inputClass, 'w-24')}
                        data-testid="input-sim-units"
                    />
                    <span className="text-xs text-foreground/30">cápsulas, sachês, etc.</span>
                </div>

                <button
                    onClick={runSimulation}
                    disabled={simulating}
                    className="flex items-center gap-2 px-6 py-3 bg-brand-gold text-white rounded-xl hover:bg-brand-gold/90 disabled:opacity-50 text-sm font-semibold transition-all shadow-sm"
                    data-testid="button-simulate"
                >
                    {simulating ? <Loader2 className="w-4 h-4 animate-spin" /> : <Calculator className="w-4 h-4" />}
                    {simulating ? 'Calculando...' : 'Calcular Orçamento'}
                </button>
            </SectionCard>

            {result && (
                <div className={cn(
                    'glass-card rounded-2xl p-6',
                    result.success ? 'border-brand-gold/20' : 'border-red-500/20'
                )} data-testid="sim-result">
                    {result.success ? (
                        <>
                            <div className="flex items-center gap-3 mb-5">
                                <div className="w-10 h-10 rounded-xl bg-green-500/15 flex items-center justify-center">
                                    <CheckCircle2 className="w-5 h-5 text-green-500" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-foreground">Resultado do Orçamento</h3>
                                    <p className="text-sm text-foreground/50">Regra aplicada: {result.ruleName}</p>
                                </div>
                            </div>

                            <div className="space-y-2 mb-5">
                                {result.ingredients.map((ing: any, idx: number) => (
                                    <div key={idx} className="flex items-center justify-between py-2 px-3 rounded-lg bg-foreground/[0.03]" data-testid={`sim-result-ingredient-${idx}`}>
                                        <div className="flex items-center gap-2">
                                            {ing.found ? (
                                                <CheckCircle2 className="w-4 h-4 text-green-500" />
                                            ) : (
                                                <AlertTriangle className="w-4 h-4 text-yellow-500" />
                                            )}
                                            <span className="text-sm text-foreground">
                                                {ing.name}
                                                <span className="text-foreground/40 ml-1">({ing.quantity}{ing.unit})</span>
                                            </span>
                                        </div>
                                        <span className="text-sm text-foreground/50">
                                            {ing.found ? (
                                                <>
                                                    <span className="text-foreground/30">R$ {ing.costPerGram.toFixed(4)}/g</span>
                                                    <span className="mx-2 text-foreground/20">→</span>
                                                    <span className="font-semibold text-foreground">R$ {ing.totalCost.toFixed(2)}</span>
                                                </>
                                            ) : (
                                                <span className="text-yellow-500 text-xs">Preço não encontrado</span>
                                            )}
                                        </span>
                                    </div>
                                ))}
                            </div>

                            <div className="border-t border-border pt-4 space-y-2">
                                <div className="text-xs font-semibold text-foreground/40 uppercase mb-1">Matéria-Prima</div>
                                <ResultLine label="Custo ingredientes" value={result.custoIngredientes} />
                                <ResultLine
                                    label={`💊 Cápsulas tam. ${result.capsuleSize} (${result.numberOfUnits}un × R$ ${result.capsulePriceUnit.toFixed(2)})`}
                                    value={result.custoCapsulas}
                                />
                                <ResultLine
                                    label={`🧂 Excipiente QSP (${result.excipientWeightMg.toFixed(0)}mg × R$ ${result.excipientCostPerGram.toFixed(2)}/g × ${result.numberOfUnits}un)`}
                                    value={result.custoExcipiente}
                                />
                                <ResultLine label="📦 Embalagem" value={result.custoEmbalagem} />
                                <div className="flex justify-between items-center text-sm font-semibold border-t border-border/50 pt-2 mt-1">
                                    <span className="text-foreground/60">Matéria-prima total</span>
                                    <span className="text-foreground">R$ {result.custoMateriaPrima.toFixed(2)}</span>
                                </div>

                                <div className="text-xs font-semibold text-foreground/40 uppercase mt-4 mb-1">Precificação</div>
                                <ResultLine
                                    label={`Fator (${result.factorType}) ${result.factorApplied.toFixed(2)}x`}
                                    value={result.custoComFator}
                                />
                                <ResultLine
                                    label={`Manipulação (${result.numberOfUnits}un × R$ ${result.laborCost.toFixed(2)})`}
                                    value={result.custoManipulacao}
                                />
                                <ResultLine
                                    label={`CMV (${result.cmvPercent}%)`}
                                    value={result.cmvValue}
                                />
                                {result.adjustmentTotal !== 0 && (
                                    <ResultLine
                                        label="Ajuste"
                                        value={result.adjustmentTotal}
                                        highlight={result.adjustmentTotal > 0 ? 'warn' : 'success'}
                                        showSign
                                    />
                                )}

                                <div className="flex items-center gap-2 text-xs text-foreground/30 mt-2">
                                    <Info className="w-3.5 h-3.5" />
                                    <span>Peso ativo: {result.activeWeightMg.toFixed(1)}mg/un | Cápsula: {result.capsuleSize} ({result.capsuleCapacityMg}mg) | QSP: {result.excipientWeightMg.toFixed(0)}mg</span>
                                </div>

                                <div className="flex justify-between items-center text-lg font-bold border-t border-border pt-3 mt-3">
                                    <span className="text-foreground">PREÇO FINAL</span>
                                    <span className="text-brand-gold text-xl">R$ {result.finalPrice.toFixed(2)}</span>
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center gap-3 text-red-500">
                            <div className="w-10 h-10 rounded-xl bg-red-500/15 flex items-center justify-center shrink-0">
                                <AlertTriangle className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="font-medium">Erro no cálculo</p>
                                <p className="text-sm text-red-400">{result.error}</p>
                            </div>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

function ResultLine({ label, value, highlight, showSign }: {
    label: string; value: number; highlight?: 'warn' | 'success'; showSign?: boolean;
}) {
    return (
        <div className="flex justify-between items-center text-sm py-1">
            <span className="text-foreground/50">{label}</span>
            <span className={cn(
                'font-medium',
                highlight === 'warn' ? 'text-yellow-500' : highlight === 'success' ? 'text-green-500' : 'text-foreground'
            )}>
                {showSign && value > 0 ? '+' : ''}R$ {value.toFixed(2)}
            </span>
        </div>
    );
}
