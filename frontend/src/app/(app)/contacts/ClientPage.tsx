'use client';
import { useState, useRef, useEffect } from 'react';
import { PageHeader } from '@/components/layout/PageHeader';
import { BookUser, Search, User, Building2, MessageCircle, Clock, Filter, ChevronDown, X, Upload, Download, Check, AlertCircle, Loader2, FileDown, Phone, Mail, Tag, Bot, HeadphonesIcon, Calendar, Shield, Hash, Briefcase, Globe, DollarSign, FileText, ChevronRight } from 'lucide-react';
import { getAuthHeaders, getToken } from '@/lib/auth';
import { useAuth } from '@/hooks/useAuth';
import { useCachedFetch } from '@/hooks/useCachedFetch';
import { cn } from '@/lib/utils';

interface ContactDepartment {
    id: string;
    name: string;
    color: string;
}

interface AssignedUser {
    id: string;
    name: string;
    role: string;
}

interface Contact {
    id: string;
    name: string;
    status: string;
    lifecycleStatus: string;
    lastMessageAt: string | null;
    assignedUser: AssignedUser | null;
    department: ContactDepartment | null;
    _count: { messages: number };
}

interface ContactDetails {
    id: string;
    name: string | null;
    pushName: string | null;
    remoteJid: string;
    phone: string;
    avatar: string | null;
    profilePictureUrl: string | null;
    isBotActive: boolean;
    status: string;
    lifecycleStatus: string;
    tags: string[];
    contactType: string;
    cpf: string | null;
    empresa: string | null;
    linkedinUrl: string | null;
    expectedSalary: number | null;
    skills: string | null;
    resumeUrl: string | null;
    employmentStatus: string | null;
    blocked: boolean;
    optIn: boolean;
    lgpdConsent: boolean;
    lgpdConsentAt: string | null;
    conversationState: string;
    conversationContext: any;
    detectedIntent: string | null;
    createdAt: string;
    updatedAt: string;
    lastMessageAt: string | null;
    unreadCount: number;
    assignedUser: AssignedUser | null;
    department: ContactDepartment | null;
    _count: { messages: number };
}

const stateLabels: Record<string, string> = {
    IDLE: 'Inativo',
    GREETING: 'Saudação',
    AWAITING_INTENT: 'Aguardando Intenção',
    INTENT_DETECTED: 'Intenção Detectada',
    HUMAN_HANDOFF: 'Suporte Humano',
    QUEUED: 'Na Fila',
    TRANSFERRING: 'Transferindo',
    RESOLVED: 'Resolvido',
    CLOSED: 'Encerrado',
    BOT_ACTIVE: 'Bot Ativo',
    COMMERCIAL_FLOW: 'Fluxo Comercial',
};

const stateColors: Record<string, string> = {
    IDLE: 'bg-foreground/10 text-foreground/50',
    GREETING: 'bg-blue-500/10 text-blue-500',
    AWAITING_INTENT: 'bg-blue-500/10 text-blue-500',
    INTENT_DETECTED: 'bg-emerald-500/10 text-emerald-500',
    HUMAN_HANDOFF: 'bg-red-500/10 text-red-500',
    QUEUED: 'bg-amber-500/10 text-amber-500',
    TRANSFERRING: 'bg-purple-500/10 text-purple-500',
    RESOLVED: 'bg-green-500/10 text-green-500',
    CLOSED: 'bg-foreground/10 text-foreground/40',
    BOT_ACTIVE: 'bg-cyan-500/10 text-cyan-500',
    COMMERCIAL_FLOW: 'bg-orange-500/10 text-orange-500',
};

const contactTypeLabels: Record<string, string> = {
    lead: 'Lead',
    cliente: 'Cliente',
    candidato: 'Candidato',
    fornecedor: 'Fornecedor',
    parceiro: 'Parceiro',
};

const lifecycleLabels: Record<string, string> = {
    New: 'Novo',
    Active: 'Ativo',
    Resolved: 'Resolvido',
};

function formatPhone(phone: string) {
    if (!phone) return '—';
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.length === 13) return `+${cleaned.slice(0,2)} (${cleaned.slice(2,4)}) ${cleaned.slice(4,9)}-${cleaned.slice(9)}`;
    if (cleaned.length === 12) return `+${cleaned.slice(0,2)} (${cleaned.slice(2,4)}) ${cleaned.slice(4,8)}-${cleaned.slice(8)}`;
    if (cleaned.length === 11) return `(${cleaned.slice(0,2)}) ${cleaned.slice(2,7)}-${cleaned.slice(7)}`;
    return phone;
}

function formatDate(dateStr: string | null) {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

interface TeamMember {
    id: string;
    name: string;
    role: string;
    department?: { id: string; name: string } | null;
}

interface Department {
    id: string;
    name: string;
    color: string;
}

const lifecycleColors: Record<string, string> = {
    New: 'bg-blue-500/20 text-blue-400 border-blue-500/30',
    Active: 'bg-emerald-500/20 text-emerald-400 border-emerald-500/30',
    Resolved: 'bg-gray-500/20 text-gray-400 border-gray-500/30',
};

function formatTime(dateStr: string | null) {
    if (!dateStr) return '—';
    const date = new Date(dateStr);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'Agora';
    if (mins < 60) return `${mins}min`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h`;
    const days = Math.floor(hours / 24);
    return `${days}d`;
}

const CSV_TEMPLATE = `name,phone,tag,contactType
João Silva,5511999990001,cliente,lead
Maria Souza,5521999990002,lead,candidato
`;

function CsvImportModal({ onClose, onImported }: { onClose: () => void; onImported: () => void }) {
    const fileRef = useRef<HTMLInputElement>(null);
    const [preview, setPreview] = useState<string[][]>([]);
    const [csvContent, setCsvContent] = useState('');
    const [importing, setImporting] = useState(false);
    const [result, setResult] = useState<{ imported: number; skipped: number; errors: { linha: number; motivo: string }[] } | null>(null);
    const [error, setError] = useState('');

    const handleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const text = ev.target?.result as string;
            setCsvContent(text);
            const lines = text.split('\n').filter(Boolean);
            setPreview(lines.slice(0, 6).map(l => l.split(',').map(c => c.trim().replace(/^["']|["']$/g, ''))));
        };
        reader.readAsText(file, 'UTF-8');
    };

    const handleImport = async () => {
        if (!csvContent) return;
        setImporting(true);
        setError('');
        try {
            const token = getToken();
            const res = await fetch('/api/contacts/import', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
                body: JSON.stringify({ csvContent }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.error || 'Erro ao importar');
            setResult(data);
            onImported();
        } catch (err: any) { setError(err.message); }
        finally { setImporting(false); }
    };

    const downloadTemplate = () => {
        const blob = new Blob([CSV_TEMPLATE], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url; a.download = 'modelo_contatos.csv'; a.click();
        URL.revokeObjectURL(url);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4">
            <div className="bg-background rounded-2xl shadow-2xl w-full max-w-lg border border-foreground/10 flex flex-col max-h-[90vh]">
                <div className="flex items-center justify-between p-6 border-b border-foreground/10 shrink-0">
                    <div>
                        <h2 className="text-lg font-bold">Importar Contatos via CSV</h2>
                        <p className="text-sm text-foreground/50 mt-0.5">Campos: name, phone, tag, contactType</p>
                    </div>
                    <button onClick={onClose} className="p-2 rounded-lg hover:bg-foreground/5"><X className="w-5 h-5" /></button>
                </div>

                <div className="flex-1 overflow-y-auto p-6 space-y-5">
                    {result ? (
                        <div className="space-y-4">
                            <div className="flex items-center gap-3 p-4 rounded-xl bg-emerald-500/10 text-emerald-500">
                                <Check className="w-5 h-5 shrink-0" />
                                <div>
                                    <p className="font-semibold">{result.imported} contato{result.imported !== 1 ? 's' : ''} importado{result.imported !== 1 ? 's' : ''}</p>
                                    {result.skipped > 0 && <p className="text-sm opacity-80">{result.skipped} ignorado{result.skipped !== 1 ? 's' : ''} (duplicatas)</p>}
                                </div>
                            </div>
                            {result.errors.length > 0 && (
                                <div className="space-y-1">
                                    <p className="text-xs font-medium text-red-500 mb-2">Erros:</p>
                                    {result.errors.slice(0, 5).map((e, i) => (
                                        <div key={i} className="text-xs text-foreground/60 p-2 rounded-lg bg-foreground/5">
                                            Linha {e.linha}: {e.motivo}
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    ) : (
                        <>
                            <div className="flex gap-3">
                                <button onClick={() => fileRef.current?.click()} className="flex-1 flex flex-col items-center justify-center gap-2 p-6 rounded-xl border-2 border-dashed border-foreground/20 hover:border-emerald-500/50 hover:bg-emerald-500/5 transition-all cursor-pointer text-center">
                                    <Upload className="w-6 h-6 text-foreground/40" />
                                    <span className="text-sm text-foreground/60">{csvContent ? 'Arquivo carregado ✓' : 'Clique para selecionar CSV'}</span>
                                </button>
                                <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={handleFile} />
                                <button onClick={downloadTemplate} className="flex flex-col items-center justify-center gap-2 p-4 rounded-xl border border-foreground/15 hover:bg-foreground/5 transition-colors text-center min-w-[100px]">
                                    <Download className="w-5 h-5 text-foreground/40" />
                                    <span className="text-xs text-foreground/60">Modelo</span>
                                </button>
                            </div>

                            {preview.length > 0 && (
                                <div>
                                    <p className="text-xs font-medium text-foreground/50 mb-2">Prévia (primeiros registros)</p>
                                    <div className="overflow-x-auto rounded-xl border border-foreground/10">
                                        <table className="w-full text-xs">
                                            <thead>
                                                <tr className="bg-foreground/5">
                                                    {preview[0].map((h, i) => <th key={i} className="px-3 py-2 text-left font-semibold text-foreground/60">{h}</th>)}
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {preview.slice(1, 5).map((row, i) => (
                                                    <tr key={i} className="border-t border-foreground/5">
                                                        {row.map((cell, j) => <td key={j} className="px-3 py-2 text-foreground/70 truncate max-w-[100px]">{cell}</td>)}
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>
                                </div>
                            )}

                            {error && (
                                <div className="flex items-center gap-2 p-3 rounded-xl bg-red-500/10 text-red-500 text-sm">
                                    <AlertCircle className="w-4 h-4 shrink-0" />
                                    {error}
                                </div>
                            )}
                        </>
                    )}
                </div>

                <div className="p-6 border-t border-foreground/10 shrink-0 flex gap-3">
                    <button onClick={onClose} className="flex-1 rounded-xl border border-foreground/15 px-4 py-2.5 text-sm font-medium hover:bg-foreground/5 transition-colors">
                        {result ? 'Fechar' : 'Cancelar'}
                    </button>
                    {!result && (
                        <button onClick={handleImport} disabled={!csvContent || importing} className="flex-1 rounded-xl bg-emerald-500 text-white px-4 py-2.5 text-sm font-medium hover:bg-emerald-600 transition-colors disabled:opacity-50 flex items-center justify-center gap-2">
                            {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                            Importar
                        </button>
                    )}
                </div>
            </div>
        </div>
    );
}

export default function ContactsPage() {
    const auth = useAuth();
    const [search, setSearch] = useState('');
    const [filterDept, setFilterDept] = useState('');
    const [filterStatus, setFilterStatus] = useState('');
    const [filterLifecycle, setFilterLifecycle] = useState('');
    const [filterAssigned, setFilterAssigned] = useState('');
    const [showFilters, setShowFilters] = useState(false);
    const [showImport, setShowImport] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [selectedContact, setSelectedContact] = useState<Contact | null>(null);
    const [contactDetails, setContactDetails] = useState<ContactDetails | null>(null);
    const [loadingDetails, setLoadingDetails] = useState(false);
    const [assignUserId, setAssignUserId] = useState('');
    const [assignDeptId, setAssignDeptId] = useState('');
    const [saving, setSaving] = useState(false);
    const [detailsTab, setDetailsTab] = useState<'info' | 'assignment'>('info');

    const { data: contactsRaw, loading: loadingContacts, refetch: refetchContacts } = useCachedFetch<Contact[]>('/api/contacts/visible');
    const { data: teamRaw } = useCachedFetch<TeamMember[]>('/api/team/members');
    const { data: deptsRaw } = useCachedFetch<Department[]>('/api/departments/visible');

    const contacts = contactsRaw || [];
    const teamMembers = teamRaw || [];
    const departments = deptsRaw || [];
    const loading = loadingContacts && !contactsRaw;

    const isAdminOrManager = auth?.role === 'ADMIN' || auth?.role === 'MANAGER';

    const filteredContacts = contacts.filter(c => {
        if (search) {
            const q = search.toLowerCase();
            if (!c.name.toLowerCase().includes(q)) return false;
        }
        if (filterDept && c.department?.id !== filterDept) return false;
        if (filterStatus && c.status !== filterStatus) return false;
        if (filterLifecycle && c.lifecycleStatus !== filterLifecycle) return false;
        if (filterAssigned === 'assigned' && !c.assignedUser) return false;
        if (filterAssigned === 'unassigned' && c.assignedUser) return false;
        return true;
    });

    const stats = {
        total: contacts.length,
        active: contacts.filter(c => c.lifecycleStatus === 'Active').length,
        unassigned: contacts.filter(c => !c.assignedUser).length,
        new: contacts.filter(c => c.lifecycleStatus === 'New').length,
    };

    const subtitle = auth?.role === 'ADMIN'
        ? 'Todos os contatos da organização'
        : auth?.role === 'MANAGER'
            ? 'Contatos do seu departamento e equipe'
            : 'Seus contatos atribuídos';

    const activeFilterCount = [filterDept, filterStatus, filterLifecycle, filterAssigned].filter(Boolean).length;

    const handleContactClick = async (contact: Contact) => {
        setSelectedContact(contact);
        setAssignUserId(contact.assignedUser?.id || '');
        setAssignDeptId(contact.department?.id || '');
        setDetailsTab('info');
        setContactDetails(null);
        setLoadingDetails(true);
        try {
            const res = await fetch(`/api/contacts/${contact.id}/details`, {
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                const data = await res.json();
                setContactDetails(data);
            }
        } catch (err) {
            console.error('Failed to fetch contact details:', err);
        } finally {
            setLoadingDetails(false);
        }
    };

    const handleSaveAssignment = async () => {
        if (!selectedContact) return;
        setSaving(true);
        try {
            const res = await fetch('/api/contacts/visible', {
                method: 'PATCH',
                headers: {
                    'Content-Type': 'application/json',
                    ...getAuthHeaders(),
                },
                body: JSON.stringify({
                    contactId: selectedContact.id,
                    assignedUserId: assignUserId || null,
                    departmentId: assignDeptId || null,
                }),
            });
            if (res.ok) {
                refetchContacts();
                setSelectedContact(null);
            }
        } catch (err) {
            console.error('Failed to save assignment:', err);
        } finally {
            setSaving(false);
        }
    };

    const handleExport = async () => {
        setExporting(true);
        try {
            const token = getToken();
            const res = await fetch('/api/contacts/export', {
                headers: { 'Authorization': `Bearer ${token}` },
            });
            if (!res.ok) throw new Error('Erro ao exportar');
            const blob = await res.blob();
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            const date = new Date().toISOString().split('T')[0];
            a.href = url;
            a.download = `contatos_${date}.csv`;
            a.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            console.error('Export error:', err);
        } finally {
            setExporting(false);
        }
    };

    const clearFilters = () => {
        setFilterDept('');
        setFilterStatus('');
        setFilterLifecycle('');
        setFilterAssigned('');
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background flex items-center justify-center">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-emerald-500/30 border-t-emerald-500 rounded-full animate-spin" />
                    <p className="text-sm text-foreground/60 font-medium">Carregando contatos...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="flex-1 flex flex-col overflow-hidden bg-background text-foreground">
                <PageHeader
                    title="Contatos"
                    subtitle={subtitle}
                    icon={BookUser}
                    iconColor="text-emerald-500"
                    iconBg="bg-emerald-500/10"
                    actions={
                        <div className="flex items-center gap-2">
                            {isAdminOrManager && (
                                <button onClick={handleExport} disabled={exporting} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-foreground/15 text-foreground/70 text-sm font-medium hover:bg-foreground/5 transition-colors disabled:opacity-50">
                                    {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                                    Exportar CSV
                                </button>
                            )}
                            <button onClick={() => setShowImport(true)} className="flex items-center gap-2 px-4 py-2 rounded-xl border border-emerald-500/30 text-emerald-500 text-sm font-medium hover:bg-emerald-500/10 transition-colors">
                                <Upload className="w-4 h-4" />
                                Importar CSV
                            </button>
                        </div>
                    }
                />

                <div className="px-4 md:px-8 py-3 md:py-4 flex items-center gap-4 text-xs overflow-x-auto flex-nowrap">
                    <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-foreground/5 border border-foreground/10">
                        <BookUser className="w-3.5 h-3.5 text-foreground/40" />
                        <span className="text-foreground/40">Total:</span>
                        <span className="font-bold">{stats.total}</span>
                    </span>
                    <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/5 border border-emerald-500/10">
                        <div className="w-2 h-2 rounded-full bg-emerald-500" />
                        <span className="text-emerald-500/60">Ativos:</span>
                        <span className="font-bold text-emerald-500">{stats.active}</span>
                    </span>
                    <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/5 border border-blue-500/10">
                        <User className="w-3.5 h-3.5 text-blue-500/60" />
                        <span className="text-blue-500/60">Sem atribuição:</span>
                        <span className="font-bold text-blue-500">{stats.unassigned}</span>
                    </span>
                    <span className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-blue-500/5 border border-blue-500/10">
                        <Clock className="w-3.5 h-3.5 text-blue-500/60" />
                        <span className="text-blue-500/60">Novos:</span>
                        <span className="font-bold text-blue-500">{stats.new}</span>
                    </span>
                </div>

                <div className="px-4 md:px-8 pb-3 flex items-center gap-3">
                    <div className="relative flex-1 max-w-sm">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30" />
                        <input
                            type="text"
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            placeholder="Buscar contato por nome..."
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 text-sm"
                        />
                    </div>
                    <button
                        onClick={() => setShowFilters(!showFilters)}
                        className={`flex items-center gap-2 px-4 py-2.5 rounded-xl border text-sm font-medium transition-colors ${showFilters || activeFilterCount > 0 ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500' : 'bg-foreground/5 border-foreground/10 text-foreground/60 hover:text-foreground'}`}
                    >
                        <Filter className="w-4 h-4" />
                        Filtros
                        {activeFilterCount > 0 && (
                            <span className="w-5 h-5 rounded-full bg-emerald-500 text-white text-[10px] font-bold flex items-center justify-center">
                                {activeFilterCount}
                            </span>
                        )}
                    </button>
                    {activeFilterCount > 0 && (
                        <button
                            onClick={clearFilters}
                            className="flex items-center gap-1 px-3 py-2.5 rounded-xl text-sm text-foreground/40 hover:text-foreground transition-colors"
                        >
                            <X className="w-4 h-4" />
                            Limpar
                        </button>
                    )}
                </div>

                {showFilters && (
                    <div className="px-4 md:px-8 pb-4 flex items-center gap-3 flex-wrap">
                        <div className="relative">
                            <select
                                value={filterDept}
                                onChange={(e) => setFilterDept(e.target.value)}
                                className="appearance-none pl-3 pr-8 py-2 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                            >
                                <option value="">Todos os departamentos</option>
                                {departments.map(d => (
                                    <option key={d.id} value={d.id}>{d.name}</option>
                                ))}
                            </select>
                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30 pointer-events-none" />
                        </div>
                        <div className="relative">
                            <select
                                value={filterStatus}
                                onChange={(e) => setFilterStatus(e.target.value)}
                                className="appearance-none pl-3 pr-8 py-2 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                            >
                                <option value="">Todos os status</option>
                                <option value="human">Humano</option>
                                <option value="bot">Bot</option>
                            </select>
                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30 pointer-events-none" />
                        </div>
                        <div className="relative">
                            <select
                                value={filterLifecycle}
                                onChange={(e) => setFilterLifecycle(e.target.value)}
                                className="appearance-none pl-3 pr-8 py-2 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                            >
                                <option value="">Todos os ciclos</option>
                                <option value="New">Novo</option>
                                <option value="Active">Ativo</option>
                                <option value="Resolved">Resolvido</option>
                            </select>
                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30 pointer-events-none" />
                        </div>
                        <div className="relative">
                            <select
                                value={filterAssigned}
                                onChange={(e) => setFilterAssigned(e.target.value)}
                                className="appearance-none pl-3 pr-8 py-2 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                            >
                                <option value="">Todos</option>
                                <option value="assigned">Atribuídos</option>
                                <option value="unassigned">Sem atribuição</option>
                            </select>
                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30 pointer-events-none" />
                        </div>
                    </div>
                )}

                <div className="flex-1 overflow-y-auto px-4 md:px-8 pb-20 md:pb-8">
                    {filteredContacts.length === 0 ? (
                        <div className="flex flex-col items-center justify-center py-20 text-foreground/30">
                            <BookUser className="w-16 h-16 mb-4 opacity-30" />
                            <p className="text-lg font-medium">Nenhum contato encontrado</p>
                            <p className="text-sm mt-1">Tente ajustar os filtros de busca</p>
                        </div>
                    ) : (
                        <div className="grid gap-3">
                            {filteredContacts.map(contact => (
                                <div
                                    key={contact.id}
                                    onClick={() => handleContactClick(contact)}
                                    className={`glass-card p-4 rounded-xl border border-foreground/5 transition-all cursor-pointer hover:border-emerald-500/30 hover:shadow-lg hover:shadow-emerald-500/5 ${selectedContact?.id === contact.id ? 'border-emerald-500/50 bg-emerald-500/5' : ''}`}
                                >
                                    <div className="flex items-center gap-4">
                                        <div className="relative">
                                            <div className="w-11 h-11 rounded-full bg-gradient-to-br from-emerald-500/20 to-emerald-500/5 flex items-center justify-center border border-emerald-500/20">
                                                <span className="text-sm font-bold text-emerald-500">
                                                    {contact.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                                </span>
                                            </div>
                                            <div className={`absolute -bottom-0.5 -right-0.5 w-3 h-3 rounded-full border-2 border-background ${contact.status === 'human' ? 'bg-emerald-500' : 'bg-violet-500'}`} />
                                        </div>

                                        <div className="flex-1 min-w-0">
                                            <div className="flex items-center gap-2 mb-1">
                                                <p className="font-semibold text-sm truncate">{contact.name}</p>
                                                <span className={`px-1.5 py-0.5 rounded text-[9px] font-bold uppercase tracking-wider border ${lifecycleColors[contact.lifecycleStatus] || lifecycleColors.New}`}>
                                                    {contact.lifecycleStatus}
                                                </span>
                                                <span className={`hidden sm:inline px-1.5 py-0.5 rounded text-[9px] font-medium ${contact.status === 'human' ? 'bg-emerald-500/10 text-emerald-400' : 'bg-violet-500/10 text-violet-400'}`}>
                                                    {contact.status === 'human' ? 'Humano' : 'Bot'}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-3 text-[11px] text-foreground/40">
                                                {contact.department && (
                                                    <span className="flex items-center gap-1">
                                                        <Building2 className="w-3 h-3" />
                                                        {contact.department.name}
                                                    </span>
                                                )}
                                                {contact.assignedUser ? (
                                                    <span className="flex items-center gap-1">
                                                        <User className="w-3 h-3" />
                                                        {contact.assignedUser.name}
                                                    </span>
                                                ) : (
                                                    <span className="flex items-center gap-1 text-blue-500/60">
                                                        <User className="w-3 h-3" />
                                                        Sem atribuição
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="hidden sm:flex items-center gap-4 text-foreground/30">
                                            <span className="flex items-center gap-1 text-[11px] bg-foreground/5 px-2 py-1 rounded-lg">
                                                <MessageCircle className="w-3 h-3" />
                                                {contact._count?.messages || 0}
                                            </span>
                                            <span className="flex items-center gap-1 text-[11px] bg-foreground/5 px-2 py-1 rounded-lg">
                                                <Clock className="w-3 h-3" />
                                                {formatTime(contact.lastMessageAt)}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

            {selectedContact && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setSelectedContact(null)}>
                    <div className="bg-background w-full max-w-lg rounded-2xl border border-foreground/10 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
                        <div className="bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 px-6 py-5 border-b border-foreground/10">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500/30 to-emerald-500/10 flex items-center justify-center border-2 border-emerald-500/20">
                                        {contactDetails?.profilePictureUrl || contactDetails?.avatar ? (
                                            <img src={contactDetails.profilePictureUrl || contactDetails.avatar!} alt="" className="w-14 h-14 rounded-full object-cover" />
                                        ) : (
                                            <span className="text-lg font-bold text-emerald-500" data-testid="text-contact-initials">
                                                {selectedContact.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}
                                            </span>
                                        )}
                                    </div>
                                    <div>
                                        <p className="font-bold text-base" data-testid="text-contact-name">{selectedContact.name}</p>
                                        <div className="flex items-center gap-2 mt-1">
                                            {contactDetails && (
                                                <>
                                                    <span className={cn("inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold", stateColors[contactDetails.conversationState] || 'bg-foreground/10 text-foreground/50')} data-testid="text-contact-state">
                                                        {stateLabels[contactDetails.conversationState] || contactDetails.conversationState}
                                                    </span>
                                                    <span className={cn("inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold border", lifecycleColors[contactDetails.lifecycleStatus] || 'bg-foreground/10 text-foreground/50')} data-testid="text-contact-lifecycle">
                                                        {lifecycleLabels[contactDetails.lifecycleStatus] || contactDetails.lifecycleStatus}
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <button onClick={() => setSelectedContact(null)} className="p-2 rounded-lg hover:bg-foreground/5 text-foreground/40 hover:text-foreground transition-colors" data-testid="button-close-details">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        <div className="flex border-b border-foreground/10">
                            <button
                                onClick={() => setDetailsTab('info')}
                                className={cn("flex-1 py-3 text-xs font-semibold uppercase tracking-wider transition-colors relative", detailsTab === 'info' ? 'text-emerald-500' : 'text-foreground/40 hover:text-foreground/60')}
                                data-testid="tab-info"
                            >
                                Informações
                                {detailsTab === 'info' && <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-emerald-500 rounded-full" />}
                            </button>
                            {isAdminOrManager && (
                                <button
                                    onClick={() => setDetailsTab('assignment')}
                                    className={cn("flex-1 py-3 text-xs font-semibold uppercase tracking-wider transition-colors relative", detailsTab === 'assignment' ? 'text-emerald-500' : 'text-foreground/40 hover:text-foreground/60')}
                                    data-testid="tab-assignment"
                                >
                                    Atribuição
                                    {detailsTab === 'assignment' && <div className="absolute bottom-0 left-4 right-4 h-0.5 bg-emerald-500 rounded-full" />}
                                </button>
                            )}
                        </div>

                        <div className="flex-1 overflow-y-auto p-5">
                            {loadingDetails ? (
                                <div className="flex items-center justify-center py-12">
                                    <Loader2 className="w-6 h-6 text-emerald-500 animate-spin" />
                                    <span className="ml-3 text-sm text-foreground/50">Carregando detalhes...</span>
                                </div>
                            ) : detailsTab === 'info' ? (
                                <div className="space-y-5">
                                    <div className="space-y-3">
                                        <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Contato</h4>
                                        <div className="grid grid-cols-1 gap-2">
                                            <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-phone">
                                                <div className="p-2 rounded-lg bg-emerald-500/10">
                                                    <Phone className="w-4 h-4 text-emerald-500" />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] text-foreground/40 font-medium">Telefone</p>
                                                    <p className="text-sm font-medium">{contactDetails ? formatPhone(contactDetails.phone) : '—'}</p>
                                                </div>
                                            </div>
                                            {contactDetails?.pushName && contactDetails.pushName !== contactDetails.name && (
                                                <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-pushname">
                                                    <div className="p-2 rounded-lg bg-blue-500/10">
                                                        <User className="w-4 h-4 text-blue-500" />
                                                    </div>
                                                    <div>
                                                        <p className="text-[10px] text-foreground/40 font-medium">Nome no WhatsApp</p>
                                                        <p className="text-sm font-medium">{contactDetails.pushName}</p>
                                                    </div>
                                                </div>
                                            )}
                                            <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-type">
                                                <div className="p-2 rounded-lg bg-purple-500/10">
                                                    <Briefcase className="w-4 h-4 text-purple-500" />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] text-foreground/40 font-medium">Tipo</p>
                                                    <p className="text-sm font-medium">{contactDetails ? (contactTypeLabels[contactDetails.contactType] || contactDetails.contactType) : '—'}</p>
                                                </div>
                                            </div>
                                        </div>
                                    </div>

                                    {contactDetails && (contactDetails.cpf || contactDetails.empresa) && (
                                        <div className="space-y-3">
                                            <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Dados Pessoais</h4>
                                            <div className="grid grid-cols-1 gap-2">
                                                {contactDetails.cpf && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-cpf">
                                                        <div className="p-2 rounded-lg bg-amber-500/10">
                                                            <Hash className="w-4 h-4 text-amber-500" />
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] text-foreground/40 font-medium">CPF</p>
                                                            <p className="text-sm font-medium">{contactDetails.cpf}</p>
                                                        </div>
                                                    </div>
                                                )}
                                                {contactDetails.empresa && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-empresa">
                                                        <div className="p-2 rounded-lg bg-blue-500/10">
                                                            <Building2 className="w-4 h-4 text-blue-500" />
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] text-foreground/40 font-medium">Empresa</p>
                                                            <p className="text-sm font-medium">{contactDetails.empresa}</p>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {contactDetails && (contactDetails.linkedinUrl || contactDetails.skills || contactDetails.expectedSalary) && (
                                        <div className="space-y-3">
                                            <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Profissional</h4>
                                            <div className="grid grid-cols-1 gap-2">
                                                {contactDetails.linkedinUrl && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-linkedin">
                                                        <div className="p-2 rounded-lg bg-blue-600/10">
                                                            <Globe className="w-4 h-4 text-blue-600" />
                                                        </div>
                                                        <div className="min-w-0 flex-1">
                                                            <p className="text-[10px] text-foreground/40 font-medium">LinkedIn</p>
                                                            <a href={contactDetails.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-blue-500 hover:underline truncate block">{contactDetails.linkedinUrl}</a>
                                                        </div>
                                                    </div>
                                                )}
                                                {contactDetails.skills && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-skills">
                                                        <div className="p-2 rounded-lg bg-violet-500/10">
                                                            <FileText className="w-4 h-4 text-violet-500" />
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] text-foreground/40 font-medium">Habilidades</p>
                                                            <p className="text-sm font-medium">{contactDetails.skills}</p>
                                                        </div>
                                                    </div>
                                                )}
                                                {contactDetails.expectedSalary && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-salary">
                                                        <div className="p-2 rounded-lg bg-green-500/10">
                                                            <DollarSign className="w-4 h-4 text-green-500" />
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] text-foreground/40 font-medium">Pretensão Salarial</p>
                                                            <p className="text-sm font-medium">R$ {contactDetails.expectedSalary.toLocaleString('pt-BR')}</p>
                                                        </div>
                                                    </div>
                                                )}
                                                {contactDetails.employmentStatus && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-employment">
                                                        <div className="p-2 rounded-lg bg-orange-500/10">
                                                            <Briefcase className="w-4 h-4 text-orange-500" />
                                                        </div>
                                                        <div>
                                                            <p className="text-[10px] text-foreground/40 font-medium">Situação Profissional</p>
                                                            <p className="text-sm font-medium">{contactDetails.employmentStatus}</p>
                                                        </div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-3">
                                        <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Atendimento</h4>
                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-bot-status">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <Bot className={cn("w-3.5 h-3.5", contactDetails?.isBotActive ? "text-emerald-500" : "text-foreground/30")} />
                                                    <p className="text-[10px] text-foreground/40 font-medium">Bot</p>
                                                </div>
                                                <p className="text-sm font-medium">{contactDetails?.isBotActive ? 'Ativo' : 'Inativo'}</p>
                                            </div>
                                            <div className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-messages-count">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <MessageCircle className="w-3.5 h-3.5 text-foreground/30" />
                                                    <p className="text-[10px] text-foreground/40 font-medium">Mensagens</p>
                                                </div>
                                                <p className="text-sm font-medium">{contactDetails?._count?.messages || selectedContact._count?.messages || 0}</p>
                                            </div>
                                        </div>
                                        {contactDetails?.assignedUser && (
                                            <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-assigned-user">
                                                <div className="p-2 rounded-lg bg-blue-500/10">
                                                    <HeadphonesIcon className="w-4 h-4 text-blue-500" />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] text-foreground/40 font-medium">Analista Responsável</p>
                                                    <p className="text-sm font-medium">{contactDetails.assignedUser.name}</p>
                                                </div>
                                            </div>
                                        )}
                                        {contactDetails?.department && (
                                            <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-department">
                                                <div className="p-2 rounded-lg bg-indigo-500/10">
                                                    <Building2 className="w-4 h-4 text-indigo-500" />
                                                </div>
                                                <div>
                                                    <p className="text-[10px] text-foreground/40 font-medium">Departamento</p>
                                                    <p className="text-sm font-medium">{contactDetails.department.name}</p>
                                                </div>
                                            </div>
                                        )}
                                        {contactDetails?.detectedIntent && (
                                            <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/10" data-testid="field-intent">
                                                <p className="text-[10px] text-emerald-500 font-bold uppercase tracking-wider mb-1">Intenção Detectada</p>
                                                <p className="text-sm text-foreground/70">{contactDetails.detectedIntent}</p>
                                            </div>
                                        )}
                                        {contactDetails?.conversationContext?.handoffReason && (
                                            <div className="p-3 rounded-xl bg-red-500/5 border border-red-500/10" data-testid="field-handoff-reason">
                                                <p className="text-[10px] text-red-500 font-bold uppercase tracking-wider mb-1">Motivo do Suporte</p>
                                                <p className="text-sm text-foreground/70">{contactDetails.conversationContext.handoffReason}</p>
                                            </div>
                                        )}
                                    </div>

                                    {contactDetails?.tags && contactDetails.tags.length > 0 && (
                                        <div className="space-y-3">
                                            <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Tags</h4>
                                            <div className="flex flex-wrap gap-1.5" data-testid="field-tags">
                                                {contactDetails.tags.map((tag, i) => (
                                                    <span key={i} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-foreground/5 border border-foreground/10 text-xs font-medium text-foreground/70">
                                                        <Tag className="w-3 h-3" />
                                                        {tag}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-3">
                                        <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Privacidade & Compliance</h4>
                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-lgpd">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <Shield className="w-3.5 h-3.5 text-foreground/30" />
                                                    <p className="text-[10px] text-foreground/40 font-medium">LGPD</p>
                                                </div>
                                                <p className={cn("text-sm font-medium", contactDetails?.lgpdConsent ? 'text-emerald-500' : 'text-foreground/40')}>
                                                    {contactDetails?.lgpdConsent ? 'Consentido' : 'Pendente'}
                                                </p>
                                            </div>
                                            <div className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-optin">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <Check className="w-3.5 h-3.5 text-foreground/30" />
                                                    <p className="text-[10px] text-foreground/40 font-medium">Opt-in</p>
                                                </div>
                                                <p className={cn("text-sm font-medium", contactDetails?.optIn ? 'text-emerald-500' : 'text-foreground/40')}>
                                                    {contactDetails?.optIn ? 'Sim' : 'Não'}
                                                </p>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Datas</h4>
                                        <div className="grid grid-cols-1 gap-2">
                                            <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-created">
                                                <div className="flex items-center gap-2">
                                                    <Calendar className="w-3.5 h-3.5 text-foreground/30" />
                                                    <span className="text-xs text-foreground/50">Criado em</span>
                                                </div>
                                                <span className="text-xs font-medium">{contactDetails ? formatDate(contactDetails.createdAt) : '—'}</span>
                                            </div>
                                            <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-last-message">
                                                <div className="flex items-center gap-2">
                                                    <MessageCircle className="w-3.5 h-3.5 text-foreground/30" />
                                                    <span className="text-xs text-foreground/50">Última mensagem</span>
                                                </div>
                                                <span className="text-xs font-medium">{contactDetails ? formatDate(contactDetails.lastMessageAt) : '—'}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-xs font-medium text-foreground/60 mb-1.5">Atribuir a</label>
                                        <div className="relative">
                                            <select
                                                value={assignUserId}
                                                onChange={(e) => setAssignUserId(e.target.value)}
                                                className="w-full appearance-none pl-3 pr-8 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                                                data-testid="select-assign-user"
                                            >
                                                <option value="">Sem atribuição</option>
                                                {teamMembers.map(m => (
                                                    <option key={m.id} value={m.id}>{m.name} ({m.role})</option>
                                                ))}
                                            </select>
                                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30 pointer-events-none" />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-medium text-foreground/60 mb-1.5">Departamento</label>
                                        <div className="relative">
                                            <select
                                                value={assignDeptId}
                                                onChange={(e) => setAssignDeptId(e.target.value)}
                                                className="w-full appearance-none pl-3 pr-8 py-2.5 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
                                                data-testid="select-assign-dept"
                                            >
                                                <option value="">Sem departamento</option>
                                                {departments.map(d => (
                                                    <option key={d.id} value={d.id}>{d.name}</option>
                                                ))}
                                            </select>
                                            <ChevronDown className="absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-foreground/30 pointer-events-none" />
                                        </div>
                                    </div>

                                    <div className="flex items-center gap-3 pt-2">
                                        <button
                                            onClick={() => setSelectedContact(null)}
                                            className="flex-1 py-2.5 rounded-xl border border-foreground/10 text-sm font-medium text-foreground/60 hover:text-foreground hover:bg-foreground/5 transition-colors"
                                            data-testid="button-cancel-assignment"
                                        >
                                            Cancelar
                                        </button>
                                        <button
                                            onClick={handleSaveAssignment}
                                            disabled={saving}
                                            className="flex-1 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-600 transition-colors disabled:opacity-50"
                                            data-testid="button-save-assignment"
                                        >
                                            {saving ? 'Salvando...' : 'Salvar'}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {showImport && (
                <CsvImportModal
                    onClose={() => setShowImport(false)}
                    onImported={() => { refetchContacts(); }}
                />
            )}
        </div>
    );
}
