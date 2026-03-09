'use client';
import React, { useState, useEffect, useCallback } from 'react';
import { FileText, Send, Search, ExternalLink, Loader2, X, Check, AlertCircle, RefreshCw } from 'lucide-react';
import { PageHeader } from '@/components/layout/PageHeader';
import { getToken } from '@/lib/auth';

interface TemplateComponent {
    type: string;
    text?: string;
    format?: string;
    buttons?: { type: string; text: string; url?: string; phone_number?: string }[];
}

interface Template {
    id: string;
    name: string;
    status: string;
    category: string;
    language: string;
    components: TemplateComponent[];
}

interface Contact {
    id: string;
    name: string;
    remoteJid: string;
}

async function apiFetch(path: string, opts?: RequestInit) {
    const token = getToken();
    const res = await fetch(path, {
        ...opts,
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}`, ...(opts?.headers || {}) },
    });
    if (!res.ok) throw new Error((await res.json().catch(() => ({ error: 'Erro' }))).error || 'Erro na requisição');
    return res.json();
}

const CATEGORY_LABELS: Record<string, string> = {
    MARKETING: 'Marketing',
    UTILITY: 'Utilidade',
    AUTHENTICATION: 'Autenticação',
};

const CATEGORY_COLORS: Record<string, string> = {
    MARKETING: 'bg-pink-500/15 text-pink-500',
    UTILITY: 'bg-blue-500/15 text-blue-500',
    AUTHENTICATION: 'bg-amber-500/15 text-amber-500',
};

function getTemplateBody(template: Template): string {
    const bodyComp = template.components.find(c => c.type === 'BODY');
    return bodyComp?.text || '(sem texto)';
}

function getTemplateHeader(template: Template): string | null {
    const hComp = template.components.find(c => c.type === 'HEADER');
    return hComp?.text || null;
}

function extractVariables(text: string): string[] {
    const matches = text.match(/\{\{(\d+)\}\}/g);
    if (!matches) return [];
    return [...new Set(matches)].sort();
}

function SendTemplateModal({ template, onClose }: { template: Template; onClose: () => void }) {
    const [contacts, setContacts] = useState<Contact[]>([]);
    const [contactSearch, setContactSearch] = useState('');
    const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
    const [variables, setVariables] = useState<Record<string, string>>({});
    const [sending, setSending] = useState(false);
    const [sent, setSent] = useState(false);
    const [error, setError] = useState('');
    const [loadingContacts, setLoadingContacts] = useState(true);

    const body = getTemplateBody(template);
    const bodyVars = extractVariables(body);
    const header = getTemplateHeader(template);
    const headerVars = header ? extractVariables(header) : [];
    const allVars = [...new Set([...headerVars, ...bodyVars])];

    useEffect(() => {
        apiFetch('/api/contacts?limit=200')
            .then((data: any) => setContacts(data.contacts || data || []))
            .catch(() => {})
            .finally(() => setLoadingContacts(false));
    }, []);

    const filteredContacts = contacts.filter(c =>
        !contactSearch || c.name?.toLowerCase().includes(contactSearch.toLowerCase()) || c.remoteJid.includes(contactSearch)
    );

    const handleSend = async () => {
        if (!selectedContact) { setError('Selecione um contato'); return; }
        setSending(true);
        setError('');
        try {
            await apiFetch('/api/whatsapp/templates/send', {
                method: 'POST',
                body: JSON.stringify({
                    templateName: template.name,
                    language: template.language,
                    contactId: selectedContact.id,
                    variables: allVars.map(v => ({ key: v, value: variables[v] || '' })),
                }),
            });
            setSent(true);
            setTimeout(onClose, 1500);
        } catch (err: any) { setError(err.message); }
        finally { setSending(false); }
    };

    const preview = body.replace(/\{\{(\d+)\}\}/g, (_, n) => variables[`{{${n}}}`] || `[variável ${n}]`);

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-background rounded-2xl shadow-2xl w-full max-w-lg border border-foreground/10 flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between p-6 border-b border-foreground/10 shrink-0">
                    <div>
                        <h2 className="text-lg font-bold">Enviar Template</h2>
                        <p className="text-sm text-foreground/50 mt-0.5">{template.name}</p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-lg hover:bg-foreground/5"><X className="w-5 h-5" /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    {sent ? (
                        <div className="flex flex-col items-center justify-center py-8 gap-3">
                            <div className="w-16 h-16 rounded-full bg-emerald-500/15 flex items-center justify-center">
                                <Check className="w-8 h-8 text-emerald-500" />
                            </div>
                            <p className="font-medium text-emerald-500">Template enviado com sucesso!</p>
                        </div>
                    ) : (
                        <>
                            <div>
                                <label className="text-sm font-semibold text-foreground/70 mb-2 block">Selecionar Contato</label>
                                <div className="relative mb-2">
                                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
                                    <input value={contactSearch} onChange={e => setContactSearch(e.target.value)} placeholder="Buscar contato..." className="w-full pl-9 pr-4 py-2 rounded-xl border border-foreground/15 bg-foreground/5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                                </div>
                                <div className="max-h-40 overflow-y-auto space-y-1 rounded-xl border border-foreground/10 bg-foreground/3">
                                    {loadingContacts ? (
                                        <div className="flex items-center justify-center py-4"><Loader2 className="w-5 h-5 animate-spin text-blue-500" /></div>
                                    ) : filteredContacts.slice(0, 30).map(c => (
                                        <button key={c.id} onClick={() => setSelectedContact(c)} className={`w-full flex items-center gap-3 px-3 py-2 text-left text-sm hover:bg-foreground/5 transition-colors ${selectedContact?.id === c.id ? 'bg-blue-500/10 text-blue-500' : ''}`}>
                                            <div className="w-6 h-6 rounded-full bg-blue-500/15 text-blue-500 flex items-center justify-center text-xs font-bold shrink-0">
                                                {(c.name || '?').charAt(0).toUpperCase()}
                                            </div>
                                            <span className="truncate">{c.name || c.remoteJid}</span>
                                            {selectedContact?.id === c.id && <Check className="w-4 h-4 ml-auto shrink-0" />}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {allVars.length > 0 && (
                                <div>
                                    <label className="text-sm font-semibold text-foreground/70 mb-2 block">Variáveis do Template</label>
                                    <div className="space-y-2">
                                        {allVars.map(v => (
                                            <div key={v} className="flex items-center gap-3">
                                                <span className="text-xs font-mono bg-foreground/8 px-2 py-1 rounded-lg text-foreground/60 shrink-0 w-12 text-center">{v}</span>
                                                <input value={variables[v] || ''} onChange={e => setVariables(prev => ({ ...prev, [v]: e.target.value }))} placeholder={`Valor para ${v}`} className="flex-1 px-3 py-2 rounded-xl border border-foreground/15 bg-foreground/5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            <div>
                                <label className="text-sm font-semibold text-foreground/70 mb-2 block">Prévia da Mensagem</label>
                                <div className="bg-[#dcf8c6] dark:bg-emerald-900/30 rounded-2xl rounded-br-sm p-4 max-w-[85%] ml-auto">
                                    {header && <p className="font-bold text-sm text-gray-800 dark:text-emerald-100 mb-1">{header.replace(/\{\{(\d+)\}\}/g, (_, n) => variables[`{{${n}}}`] || `[var ${n}]`)}</p>}
                                    <p className="text-sm text-gray-800 dark:text-emerald-100 whitespace-pre-wrap">{preview}</p>
                                </div>
                            </div>

                            {error && (
                                <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 text-red-500 text-sm">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    {error}
                                </div>
                            )}
                        </>
                    )}
                </div>

                {!sent && (
                    <div className="p-6 border-t border-foreground/10 shrink-0 flex gap-3">
                        <button onClick={onClose} className="flex-1 rounded-xl border border-foreground/15 px-4 py-2.5 text-sm font-medium hover:bg-foreground/5 transition-colors">Cancelar</button>
                        <button onClick={handleSend} disabled={sending || !selectedContact} className="flex-1 rounded-xl bg-blue-500 text-white px-4 py-2.5 text-sm font-medium hover:bg-blue-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                            {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                            Enviar Template
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}

export default function TemplatesPage() {
    const [templates, setTemplates] = useState<Template[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [search, setSearch] = useState('');
    const [categoryFilter, setCategoryFilter] = useState('');
    const [sendingTemplate, setSendingTemplate] = useState<Template | null>(null);

    const load = useCallback(async () => {
        setLoading(true);
        setError('');
        try {
            const data = await apiFetch('/api/whatsapp/templates');
            setTemplates(data.templates || data || []);
        } catch (err: any) {
            setError(err.message || 'Não foi possível carregar os templates. Verifique se o WhatsApp está configurado com a API da Meta.');
        } finally { setLoading(false); }
    }, []);

    useEffect(() => { load(); }, [load]);

    const filtered = templates.filter(t => {
        const matchSearch = !search || t.name.toLowerCase().includes(search.toLowerCase()) || getTemplateBody(t).toLowerCase().includes(search.toLowerCase());
        const matchCat = !categoryFilter || t.category === categoryFilter;
        return matchSearch && matchCat;
    });

    const categories = [...new Set(templates.map(t => t.category))];

    return (
        <div className="flex-1 overflow-y-auto bg-background text-foreground min-h-0">
            <PageHeader
                title="Templates WhatsApp"
                subtitle="Templates aprovados para disparo ativo"
                icon={FileText}
                badge="Bot"
                actions={
                    <div className="flex items-center gap-2">
                        <button onClick={load} disabled={loading} className="flex items-center gap-2 px-3 py-2 rounded-xl border border-foreground/15 text-sm hover:bg-foreground/5 transition-colors disabled:opacity-50">
                            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                            Atualizar
                        </button>
                        <a href="https://business.facebook.com/wa/manage/message-templates/" target="_blank" rel="noopener noreferrer" className="flex items-center gap-2 px-4 py-2 rounded-xl bg-blue-500 text-white text-sm font-medium hover:bg-blue-600 transition-colors">
                            <ExternalLink className="w-4 h-4" />
                            Criar Template
                        </a>
                    </div>
                }
            />

            <div className="p-4 md:p-8 space-y-6 pb-20 md:pb-8 max-w-[1400px] mx-auto">
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/40" />
                        <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Buscar templates..." className="w-full pl-9 pr-4 py-2.5 rounded-xl border border-foreground/15 bg-foreground/5 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30" />
                    </div>
                    <div className="flex gap-2 flex-wrap">
                        <button onClick={() => setCategoryFilter('')} className={`px-3 py-2 rounded-xl text-sm font-medium transition-colors ${!categoryFilter ? 'bg-blue-500 text-white' : 'bg-foreground/5 text-foreground/60 hover:bg-foreground/10'}`}>
                            Todos
                        </button>
                        {categories.map(cat => (
                            <button key={cat} onClick={() => setCategoryFilter(cat)} className={`px-3 py-2 rounded-xl text-sm font-medium transition-colors ${categoryFilter === cat ? 'bg-blue-500 text-white' : 'bg-foreground/5 text-foreground/60 hover:bg-foreground/10'}`}>
                                {CATEGORY_LABELS[cat] || cat}
                            </button>
                        ))}
                    </div>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-20">
                        <Loader2 className="w-8 h-8 animate-spin text-blue-500" />
                    </div>
                ) : error ? (
                    <div className="flex flex-col items-center justify-center py-20 gap-4">
                        <div className="w-16 h-16 rounded-full bg-amber-500/10 flex items-center justify-center">
                            <AlertCircle className="w-8 h-8 text-amber-500" />
                        </div>
                        <div className="text-center max-w-md">
                            <p className="font-medium text-foreground/70 mb-1">Templates indisponíveis</p>
                            <p className="text-sm text-foreground/40">{error}</p>
                        </div>
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="flex flex-col items-center justify-center py-20 text-foreground/40">
                        <FileText className="w-16 h-16 mb-4 opacity-20" />
                        <p className="text-lg font-medium mb-1">Nenhum template encontrado</p>
                        <p className="text-sm">Crie templates aprovados no WhatsApp Business Manager</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filtered.map(t => {
                            const catStyle = CATEGORY_COLORS[t.category] || 'bg-foreground/10 text-foreground/60';
                            const body = getTemplateBody(t);
                            const header = getTemplateHeader(t);
                            const hasVars = extractVariables(body).length > 0 || (header ? extractVariables(header).length > 0 : false);

                            return (
                                <div key={t.id} className="glass-card rounded-2xl p-5 flex flex-col gap-3 group">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className={`px-2.5 py-1 rounded-lg text-xs font-medium ${catStyle}`}>{CATEGORY_LABELS[t.category] || t.category}</span>
                                            <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-foreground/8 text-foreground/50">{t.language}</span>
                                        </div>
                                        <span className="px-2.5 py-1 rounded-lg text-xs font-medium bg-emerald-500/15 text-emerald-500 shrink-0">Aprovado</span>
                                    </div>

                                    <div>
                                        <h3 className="font-bold text-sm font-mono text-foreground/80 mb-2">{t.name}</h3>
                                        {header && <p className="text-xs font-semibold text-foreground/60 mb-1">{header.length > 60 ? header.slice(0, 60) + '…' : header}</p>}
                                        <p className="text-sm text-foreground/70 line-clamp-3 whitespace-pre-wrap">{body.length > 120 ? body.slice(0, 120) + '…' : body}</p>
                                    </div>

                                    {hasVars && (
                                        <div className="flex items-center gap-1.5 text-xs text-amber-500">
                                            <AlertCircle className="w-3.5 h-3.5" />
                                            Requer variáveis
                                        </div>
                                    )}

                                    <button onClick={() => setSendingTemplate(t)} className="mt-auto w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-blue-500/30 text-blue-500 text-sm font-medium hover:bg-blue-500 hover:text-white transition-all">
                                        <Send className="w-4 h-4" />
                                        Enviar Template
                                    </button>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {sendingTemplate && <SendTemplateModal template={sendingTemplate} onClose={() => setSendingTemplate(null)} />}
        </div>
    );
}
