'use client';
import React, { useState, useEffect, useCallback } from 'react';
import {
    Briefcase, Plus, Search, ChevronRight, Users, MapPin, DollarSign,
    Circle, X, Check, Loader2, ArrowRight,
} from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { getToken } from '@/lib/auth';

interface Department { id: string; name: string; }
interface Contact { id: string; name: string; remoteJid: string; avatar?: string; }
interface Application {
    id: string;
    stage: string;
    notes?: string;
    score?: number;
    contact: Contact;
    createdAt: string;
}
interface Vacancy {
    id: string;
    title: string;
    description?: string;
    status: string;
    salary?: number;
    location?: string;
    department?: Department;
    _count?: { applications: number };
    applications?: Application[];
    createdAt: string;
}

const STAGES = [
    { key: 'novo', label: 'Novos', color: 'bg-blue-500' },
    { key: 'triagem', label: 'Triagem', color: 'bg-amber-500' },
    { key: 'entrevista', label: 'Entrevista', color: 'bg-violet-500' },
    { key: 'aprovado', label: 'Aprovados', color: 'bg-emerald-500' },
    { key: 'reprovado', label: 'Reprovados', color: 'bg-red-500' },
];

const STATUS_LABELS: Record<string, { label: string; color: string }> = {
    open: { label: 'Aberta', color: 'bg-emerald-500/15 text-emerald-500' },
    paused: { label: 'Pausada', color: 'bg-amber-500/15 text-amber-500' },
    closed: { label: 'Encerrada', color: 'bg-red-500/15 text-red-500' },
    filled: { label: 'Preenchida', color: 'bg-blue-500/15 text-blue-500' },
};

async function apiFetch(path: string, opts?: RequestInit) {
    const token = getToken();
    const res = await fetch(path, {
        ...opts,
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...(opts?.headers || {}) },
    });
    if (!res.ok) throw new Error((await res.json()).error || 'Erro na requisição');
    return res.json();
}

function NewVacancyModal({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
    const [form, setForm] = useState({ title: '', description: '', location: '', salary: '' });
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');
        try {
            await apiFetch('/api/vacancies', {
                method: 'POST',
                body: JSON.stringify({ ...form, salary: form.salary ? parseFloat(form.salary) : undefined }),
            });
            onCreated();
            onClose();
        } catch (err: any) { setError(err.message); }
        finally { setLoading(false); }
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-background rounded-2xl shadow-2xl w-full max-w-md border border-foreground/10">
                <div className="flex items-center justify-between p-6 border-b border-foreground/10">
                    <h2 className="text-lg font-bold">Nova Vaga</h2>
                    <button onClick={onClose} className="p-2 rounded-lg hover:bg-foreground/5"><X className="w-5 h-5" /></button>
                </div>
                <form onSubmit={handleSubmit} className="p-6 space-y-4">
                    {error && <div className="p-3 rounded-lg bg-red-500/10 text-red-500 text-sm">{error}</div>}
                    <div>
                        <label className="text-sm font-medium text-foreground/70 mb-1 block">Título da Vaga *</label>
                        <input value={form.title} onChange={e => setForm(f => ({ ...f, title: e.target.value }))} required placeholder="Ex: Analista de RH Sênior" className="w-full rounded-xl border border-foreground/15 bg-foreground/5 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                    </div>
                    <div>
                        <label className="text-sm font-medium text-foreground/70 mb-1 block">Localização</label>
                        <input value={form.location} onChange={e => setForm(f => ({ ...f, location: e.target.value }))} placeholder="Ex: São Paulo, SP / Remoto" className="w-full rounded-xl border border-foreground/15 bg-foreground/5 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                    </div>
                    <div>
                        <label className="text-sm font-medium text-foreground/70 mb-1 block">Salário (R$)</label>
                        <input type="number" value={form.salary} onChange={e => setForm(f => ({ ...f, salary: e.target.value }))} placeholder="Ex: 5000" className="w-full rounded-xl border border-foreground/15 bg-foreground/5 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                    </div>
                    <div>
                        <label className="text-sm font-medium text-foreground/70 mb-1 block">Descrição</label>
                        <textarea value={form.description} onChange={e => setForm(f => ({ ...f, description: e.target.value }))} rows={3} placeholder="Descreva os requisitos e responsabilidades..." className="w-full rounded-xl border border-foreground/15 bg-foreground/5 px-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 resize-none" />
                    </div>
                    <div className="flex gap-3 pt-2">
                        <button type="button" onClick={onClose} className="flex-1 rounded-xl border border-foreground/15 px-4 py-2.5 text-sm font-medium hover:bg-foreground/5 transition-colors">Cancelar</button>
                        <button type="submit" disabled={loading} className="flex-1 rounded-xl bg-blue-500 text-white px-4 py-2.5 text-sm font-medium hover:bg-blue-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                            Criar Vaga
                        </button>
                    </div>
                </form>
            </div>
        </div>
    );
}

function VacancyDetail({ vacancy: v, onClose, onRefresh }: { vacancy: Vacancy; onClose: () => void; onRefresh: () => void }) {
    const [detail, setDetail] = useState<Vacancy | null>(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        apiFetch(`/api/vacancies/${v.id}`)
            .then(setDetail)
            .catch(() => {})
            .finally(() => setLoading(false));
    }, [v.id]);

    const moveStage = async (appId: string, stage: string) => {
        try {
            await apiFetch(`/api/vacancies/${v.id}/applications/${appId}`, { method: 'PATCH', body: JSON.stringify({ stage }) });
            const updated = await apiFetch(`/api/vacancies/${v.id}`);
            setDetail(updated);
            onRefresh();
        } catch { }
    };

    if (loading) return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
        </div>
    );
    if (!detail) return null;

    const appsByStage: Record<string, Application[]> = {};
    STAGES.forEach(s => { appsByStage[s.key] = []; });
    (detail.applications || []).forEach(app => {
        if (appsByStage[app.stage]) appsByStage[app.stage].push(app);
        else appsByStage['novo'].push(app);
    });

    return (
        <div className="fixed inset-0 z-50 flex bg-black/50 backdrop-blur-sm" onClick={onClose}>
            <div className="ml-auto w-full max-w-4xl h-full bg-background border-l border-foreground/10 flex flex-col overflow-hidden" onClick={e => e.stopPropagation()}>
                <div className="flex items-center justify-between p-6 border-b border-foreground/10 shrink-0">
                    <div>
                        <h2 className="text-lg font-bold">{detail.title}</h2>
                        <div className="flex items-center gap-3 mt-1">
                            {detail.location && <span className="flex items-center gap-1 text-sm text-foreground/50"><MapPin className="w-3.5 h-3.5" />{detail.location}</span>}
                            {detail.salary && <span className="flex items-center gap-1 text-sm text-foreground/50"><DollarSign className="w-3.5 h-3.5" />R$ {detail.salary.toLocaleString('pt-BR')}</span>}
                        </div>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-lg hover:bg-foreground/5"><X className="w-5 h-5" /></button>
                </div>

                <div className="flex-1 overflow-x-auto p-6">
                    <div className="flex gap-4 h-full" style={{ minWidth: `${STAGES.length * 220}px` }}>
                        {STAGES.map(stage => (
                            <div key={stage.key} className="flex-1 min-w-[200px] flex flex-col gap-3">
                                <div className="flex items-center gap-2 mb-2">
                                    <div className={`w-2 h-2 rounded-full ${stage.color}`} />
                                    <span className="text-sm font-semibold">{stage.label}</span>
                                    <span className="text-xs text-foreground/40 ml-auto">{appsByStage[stage.key].length}</span>
                                </div>
                                <div className="flex flex-col gap-2 flex-1">
                                    {appsByStage[stage.key].map(app => (
                                        <div key={app.id} className="glass-card rounded-xl p-3 flex flex-col gap-2">
                                            <div className="flex items-center gap-2">
                                                <div className="w-7 h-7 rounded-full bg-blue-500/15 text-blue-500 flex items-center justify-center text-xs font-bold shrink-0">
                                                    {(app.contact.name || '?').charAt(0).toUpperCase()}
                                                </div>
                                                <div className="min-w-0">
                                                    <p className="text-sm font-medium truncate">{app.contact.name || app.contact.remoteJid}</p>
                                                </div>
                                            </div>
                                            <div className="flex flex-wrap gap-1">
                                                {STAGES.filter(s => s.key !== stage.key).map(s => (
                                                    <button key={s.key} onClick={() => moveStage(app.id, s.key)} className="text-[10px] px-2 py-0.5 rounded-full bg-foreground/8 hover:bg-foreground/15 transition-colors flex items-center gap-1">
                                                        <ArrowRight className="w-2.5 h-2.5" />
                                                        {s.label}
                                                    </button>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                    {appsByStage[stage.key].length === 0 && (
                                        <div className="flex-1 rounded-xl border-2 border-dashed border-foreground/10 flex items-center justify-center py-8">
                                            <p className="text-xs text-foreground/30">Nenhum candidato</p>
                                        </div>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function VacanciesPage() {
    const [vacancies, setVacancies] = useState<Vacancy[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState('open');
    const [showNew, setShowNew] = useState(false);
    const [selected, setSelected] = useState<Vacancy | null>(null);

    const [page, setPage] = useState(1);
    const [totalPages, setTotalPages] = useState(1);
    const [total, setTotal] = useState(0);
    const LIMIT = 20;

    const load = useCallback(async () => {
        try {
            const data = await apiFetch(`/api/vacancies?status=${statusFilter}&page=${page}&limit=${LIMIT}`);
            if (data && Array.isArray(data.data)) {
                setVacancies(data.data);
                setTotal(data.total || 0);
                setTotalPages(data.totalPages || 1);
            } else {
                setVacancies(Array.isArray(data) ? data : []);
            }
        } catch { }
        finally { setLoading(false); }
    }, [statusFilter, page]);

    useEffect(() => { setPage(1); }, [statusFilter]);
    useEffect(() => { load(); }, [load]);

    const filtered = vacancies.filter(v => !search || v.title.toLowerCase().includes(search.toLowerCase()));

    return (
        <div className="flex-1 overflow-y-auto bg-background text-foreground min-h-0">
            <PageHeader
                title="Vagas"
                subtitle="Gerencie o pipeline de recrutamento"
                icon={Briefcase}
                badge="Recrutamento"
                actions={
                    <button onClick={() => setShowNew(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 transition-colors">
                        <Plus className="w-4 h-4" />
                        Nova Vaga
                    </button>
                }
            />

            <div className="p-4 md:p-8 space-y-6 pb-20 md:pb-8 max-w-[1400px] mx-auto">
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
                        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar vagas..." className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-foreground/15 bg-foreground/5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                    </div>
                    <div className="flex gap-2">
                        {Object.entries(STATUS_LABELS).map(([key, { label }]) => (
                            <button key={key} onClick={() => setStatusFilter(key)} className={`px-3 py-2 rounded-xl text-sm font-medium transition-colors ${statusFilter === key ? 'bg-blue-500 text-white' : 'bg-foreground/5 text-foreground/60 hover:bg-foreground/10'}`}>
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-foreground/40">
                        <Briefcase className="w-16 h-16 mb-4 opacity-20" />
                        <p className="text-lg font-medium mb-1">Nenhuma vaga encontrada</p>
                        <p className="text-sm">Crie uma nova vaga para começar o recrutamento</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filtered.map(v => {
                            const st = STATUS_LABELS[v.status] || STATUS_LABELS.open;
                            return (
                                <button key={v.id} onClick={() => setSelected(v)} className="glass-card rounded-2xl p-5 text-left hover:shadow-lg transition-all group flex flex-col gap-3">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="w-10 h-10 rounded-xl bg-blue-500/10 flex items-center justify-center shrink-0">
                                            <Briefcase className="w-5 h-5 text-blue-500" />
                                        </div>
                                        <span className={`px-2.5 py-1 rounded-lg text-xs font-medium ${st.color}`}>{st.label}</span>
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-sm group-hover:text-blue-500 transition-colors">{v.title}</h3>
                                        {v.department && <p className="text-xs text-foreground/50 mt-0.5">{v.department.name}</p>}
                                    </div>
                                    <div className="flex items-center gap-3 text-xs text-foreground/50">
                                        {v.location && <span className="flex items-center gap-1"><MapPin className="w-3 h-3" />{v.location}</span>}
                                        {v.salary && <span className="flex items-center gap-1"><DollarSign className="w-3 h-3" />R$ {v.salary.toLocaleString('pt-BR')}</span>}
                                    </div>
                                    <div className="flex items-center justify-between pt-2 border-t border-foreground/8">
                                        <div className="flex items-center gap-1.5 text-xs text-foreground/50">
                                            <Users className="w-3.5 h-3.5" />
                                            <span>{v._count?.applications || 0} candidato{(v._count?.applications || 0) !== 1 ? 's' : ''}</span>
                                        </div>
                                        <div className="flex items-center gap-1 text-xs text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity">
                                            Ver Pipeline <ChevronRight className="w-3 h-3" />
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}

                {totalPages > 1 && (
                    <div className="flex items-center justify-between py-4 border-t border-foreground/8">
                        <p className="text-sm text-foreground/50">
                            Mostrando {((page - 1) * LIMIT) + 1}–{Math.min(page * LIMIT, total)} de {total} vagas
                        </p>
                        <div className="flex items-center gap-2">
                            <button
                                onClick={() => setPage(p => Math.max(1, p - 1))}
                                disabled={page <= 1}
                                className="px-3 py-1.5 rounded-lg border border-foreground/15 text-sm font-medium disabled:opacity-40 hover:bg-foreground/5 transition-colors"
                            >
                                ← Anterior
                            </button>
                            <span className="text-sm text-foreground/60">Página {page} de {totalPages}</span>
                            <button
                                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                                disabled={page >= totalPages}
                                className="px-3 py-1.5 rounded-lg border border-foreground/15 text-sm font-medium disabled:opacity-40 hover:bg-foreground/5 transition-colors"
                            >
                                Próxima →
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {showNew && <NewVacancyModal onClose={() => setShowNew(false)} onCreated={load} />}
            {selected && <VacancyDetail vacancy={selected} onClose={() => setSelected(null)} onRefresh={load} />}
        </div>
    );
}
