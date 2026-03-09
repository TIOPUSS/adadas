'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { PageHeader } from '@/components/layout/PageHeader';
import { BookOpen, Plus, Trash2, Search, FileText, AlertTriangle, Eye, X, Upload } from 'lucide-react';
import { getAuthHeaders, getUserRole } from '@/lib/auth';

interface KnowledgeDocument {
    id: string;
    title: string;
    description: string | null;
    fileType: string;
    totalChunks: number;
    status: string;
    createdAt: string;
}

interface DocumentDetail extends KnowledgeDocument {
    content: string;
    chunks: { id: string; content: string; chunkIndex: number }[];
}

interface SearchResult {
    id: string;
    content: string;
    chunkIndex: number;
    documentId: string;
    rank: number;
}

export default function KnowledgeBasePage() {
    const router = useRouter();
    const [documents, setDocuments] = useState<KnowledgeDocument[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState('');
    const [showAddModal, setShowAddModal] = useState(false);
    const [showViewModal, setShowViewModal] = useState(false);
    const [showSearchModal, setShowSearchModal] = useState(false);
    const [selectedDoc, setSelectedDoc] = useState<DocumentDetail | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [searchResults, setSearchResults] = useState<SearchResult[]>([]);
    const [searching, setSearching] = useState(false);
    const [stats, setStats] = useState<{ documents: number; chunks: number } | null>(null);
    const [newDoc, setNewDoc] = useState({ title: '', description: '', content: '' });
    const [adding, setAdding] = useState(false);
    const [deleting, setDeleting] = useState<string | null>(null);

    useEffect(() => {
        const role = getUserRole();
        if (role !== 'ADMIN') {
            router.push('/dashboard');
            return;
        }
        loadDocuments();
        loadStats();
    }, [router]);

    const loadDocuments = async () => {
        try {
            const res = await fetch('/api/knowledge-base', { headers: getAuthHeaders() });
            if (res.ok) {
                setDocuments(await res.json());
            }
        } catch {
            setError('Erro ao carregar documentos');
        } finally {
            setLoading(false);
        }
    };

    const loadStats = async () => {
        try {
            const res = await fetch('/api/knowledge-base/stats', { headers: getAuthHeaders() });
            if (res.ok) {
                setStats(await res.json());
            }
        } catch { }
    };

    const handleAdd = async () => {
        if (!newDoc.title.trim() || !newDoc.content.trim()) {
            setError('Título e conteúdo são obrigatórios');
            return;
        }
        setAdding(true);
        setError('');
        try {
            const res = await fetch('/api/knowledge-base', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify(newDoc),
            });
            if (res.ok) {
                setSuccess('Documento adicionado com sucesso!');
                setShowAddModal(false);
                setNewDoc({ title: '', description: '', content: '' });
                loadDocuments();
                loadStats();
                setTimeout(() => setSuccess(''), 3000);
            } else {
                const err = await res.json();
                setError(err.error || 'Erro ao adicionar documento');
            }
        } catch {
            setError('Erro ao adicionar documento');
        } finally {
            setAdding(false);
        }
    };

    const handleDelete = async (id: string) => {
        if (!confirm('Tem certeza que deseja excluir este documento? Todos os trechos associados serão removidos.')) return;
        setDeleting(id);
        try {
            const res = await fetch(`/api/knowledge-base/${id}`, {
                method: 'DELETE',
                headers: getAuthHeaders(),
            });
            if (res.ok) {
                setSuccess('Documento excluído com sucesso');
                loadDocuments();
                loadStats();
                setTimeout(() => setSuccess(''), 3000);
            }
        } catch {
            setError('Erro ao excluir documento');
        } finally {
            setDeleting(null);
        }
    };

    const handleView = async (id: string) => {
        try {
            const res = await fetch(`/api/knowledge-base/${id}`, { headers: getAuthHeaders() });
            if (res.ok) {
                setSelectedDoc(await res.json());
                setShowViewModal(true);
            }
        } catch {
            setError('Erro ao carregar documento');
        }
    };

    const handleSearch = async () => {
        if (!searchQuery.trim()) return;
        setSearching(true);
        try {
            const res = await fetch('/api/knowledge-base/search', {
                method: 'POST',
                headers: { ...getAuthHeaders(), 'Content-Type': 'application/json' },
                body: JSON.stringify({ query: searchQuery, topK: 10 }),
            });
            if (res.ok) {
                setSearchResults(await res.json());
            }
        } catch {
            setError('Erro na busca');
        } finally {
            setSearching(false);
        }
    };

    const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = (ev) => {
            const text = ev.target?.result as string;
            setNewDoc(prev => ({
                ...prev,
                content: text,
                title: prev.title || file.name.replace(/\.[^.]+$/, ''),
            }));
        };
        reader.readAsText(file);
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'ready': return 'text-emerald-400 bg-emerald-500/10';
            case 'processing': return 'text-blue-400 bg-blue-500/10';
            case 'error': return 'text-red-400 bg-red-500/10';
            default: return 'text-foreground/50 bg-foreground/5';
        }
    };

    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'ready': return 'Pronto';
            case 'processing': return 'Processando';
            case 'error': return 'Erro';
            default: return status;
        }
    };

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
                    title="Base de Conhecimento"
                    subtitle="Gerencie os documentos que o bot usa para responder perguntas"
                    icon={BookOpen}
                />
                <div className="max-w-5xl mx-auto p-6 space-y-6">
                    {error && (
                        <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 text-red-400 text-sm flex items-center gap-2">
                            <AlertTriangle className="w-4 h-4 shrink-0" />
                            {error}
                            <button onClick={() => setError('')} className="ml-auto"><X className="w-4 h-4" /></button>
                        </div>
                    )}

                    {success && (
                        <div className="bg-emerald-500/10 border border-emerald-500/30 rounded-xl p-4 text-emerald-400 text-sm">
                            {success}
                        </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <div className="glass-card rounded-2xl p-5">
                            <div className="flex items-center gap-3 mb-2">
                                <div className="w-10 h-10 rounded-xl bg-brand-gold/15 flex items-center justify-center">
                                    <FileText className="w-5 h-5 text-brand-gold" />
                                </div>
                                <div>
                                    <p className="text-2xl font-bold">{stats?.documents || 0}</p>
                                    <p className="text-xs text-foreground/50">Documentos</p>
                                </div>
                            </div>
                        </div>
                        <div className="glass-card rounded-2xl p-5">
                            <div className="flex items-center gap-3 mb-2">
                                <div className="w-10 h-10 rounded-xl bg-violet-500/15 flex items-center justify-center">
                                    <BookOpen className="w-5 h-5 text-violet-400" />
                                </div>
                                <div>
                                    <p className="text-2xl font-bold">{stats?.chunks || 0}</p>
                                    <p className="text-xs text-foreground/50">Trechos indexados</p>
                                </div>
                            </div>
                        </div>
                        <div className="glass-card rounded-2xl p-5 flex items-center gap-3">
                            <button
                                onClick={() => setShowSearchModal(true)}
                                className="flex-1 px-4 py-3 rounded-xl border border-foreground/10 text-sm text-foreground/70 hover:bg-foreground/5 transition-colors flex items-center gap-2 justify-center"
                            >
                                <Search className="w-4 h-4" />
                                Testar Busca
                            </button>
                        </div>
                    </div>

                    <div className="glass-card rounded-2xl p-6">
                        <div className="flex items-center justify-between mb-6">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 rounded-xl bg-brand-gold/15 flex items-center justify-center">
                                    <FileText className="w-5 h-5 text-brand-gold" />
                                </div>
                                <div>
                                    <h2 className="text-lg font-bold">Documentos</h2>
                                    <p className="text-sm text-foreground/50">Documentos carregados na base de conhecimento</p>
                                </div>
                            </div>
                            <button
                                onClick={() => setShowAddModal(true)}
                                className="px-4 py-2 rounded-xl bg-brand-gold text-white hover:bg-brand-gold/90 transition-colors text-sm font-medium flex items-center gap-2"
                            >
                                <Plus className="w-4 h-4" />
                                Adicionar
                            </button>
                        </div>

                        {documents.length === 0 ? (
                            <div className="text-center py-12 text-foreground/40">
                                <BookOpen className="w-12 h-12 mx-auto mb-3 opacity-30" />
                                <p className="text-sm">Nenhum documento na base de conhecimento</p>
                                <p className="text-xs mt-1">Adicione documentos como FAQs, manuais e políticas para o bot consultar</p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {documents.map(doc => (
                                    <div key={doc.id} className="flex items-center gap-4 p-4 rounded-xl bg-foreground/3 hover:bg-foreground/5 transition-colors">
                                        <div className="w-10 h-10 rounded-lg bg-foreground/5 flex items-center justify-center shrink-0">
                                            <FileText className="w-5 h-5 text-foreground/40" />
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <h3 className="font-semibold text-sm truncate">{doc.title}</h3>
                                            {doc.description && (
                                                <p className="text-xs text-foreground/50 truncate">{doc.description}</p>
                                            )}
                                            <div className="flex items-center gap-3 mt-1">
                                                <span className={`text-[10px] px-2 py-0.5 rounded-full font-medium ${getStatusColor(doc.status)}`}>
                                                    {getStatusLabel(doc.status)}
                                                </span>
                                                <span className="text-[10px] text-foreground/40">
                                                    {doc.totalChunks} trechos
                                                </span>
                                                <span className="text-[10px] text-foreground/40">
                                                    {new Date(doc.createdAt).toLocaleDateString('pt-BR')}
                                                </span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                onClick={() => handleView(doc.id)}
                                                className="p-2 rounded-lg hover:bg-foreground/10 text-foreground/50 hover:text-foreground transition-colors"
                                                title="Visualizar"
                                            >
                                                <Eye className="w-4 h-4" />
                                            </button>
                                            <button
                                                onClick={() => handleDelete(doc.id)}
                                                disabled={deleting === doc.id}
                                                className="p-2 rounded-lg hover:bg-red-500/10 text-foreground/50 hover:text-red-400 transition-colors disabled:opacity-50"
                                                title="Excluir"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowAddModal(false)} />
                    <div className="relative w-full max-w-2xl bg-background border border-foreground/10 rounded-2xl shadow-2xl max-h-[90vh] flex flex-col">
                        <div className="flex items-center justify-between p-6 border-b border-foreground/10">
                            <h2 className="text-lg font-bold flex items-center gap-2">
                                <Plus className="w-5 h-5 text-brand-gold" />
                                Adicionar Documento
                            </h2>
                            <button onClick={() => setShowAddModal(false)} className="p-2 rounded-lg hover:bg-foreground/5">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6 space-y-4 overflow-y-auto flex-1">
                            <div>
                                <label className="block text-sm font-medium mb-2">Título *</label>
                                <input
                                    type="text"
                                    value={newDoc.title}
                                    onChange={e => setNewDoc(prev => ({ ...prev, title: e.target.value }))}
                                    className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm"
                                    placeholder="Ex: FAQ - Perguntas Frequentes"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-2">Descrição</label>
                                <input
                                    type="text"
                                    value={newDoc.description}
                                    onChange={e => setNewDoc(prev => ({ ...prev, description: e.target.value }))}
                                    className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm"
                                    placeholder="Descrição breve do documento"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-2">Conteúdo *</label>
                                <div className="mb-2">
                                    <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg border border-foreground/10 hover:bg-foreground/5 cursor-pointer text-sm text-foreground/70 transition-colors">
                                        <Upload className="w-4 h-4" />
                                        Importar arquivo .txt / .md
                                        <input type="file" accept=".txt,.md,.text,.markdown" onChange={handleFileUpload} className="hidden" />
                                    </label>
                                </div>
                                <textarea
                                    value={newDoc.content}
                                    onChange={e => setNewDoc(prev => ({ ...prev, content: e.target.value }))}
                                    className="w-full px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm resize-none font-mono"
                                    rows={12}
                                    placeholder="Cole ou digite o conteúdo do documento aqui. Pode ser FAQ, manual, política interna, etc."
                                />
                                <p className="text-xs text-foreground/40 mt-1">
                                    {newDoc.content.length.toLocaleString()} caracteres (máx. 500.000)
                                </p>
                            </div>
                        </div>
                        <div className="flex gap-3 justify-end p-6 border-t border-foreground/10">
                            <button
                                onClick={() => setShowAddModal(false)}
                                className="px-5 py-2.5 rounded-xl border border-foreground/10 text-sm text-foreground/70 hover:bg-foreground/5 transition-colors"
                            >
                                Cancelar
                            </button>
                            <button
                                onClick={handleAdd}
                                disabled={adding}
                                className="px-5 py-2.5 rounded-xl bg-brand-gold text-white hover:bg-brand-gold/90 transition-colors text-sm font-medium disabled:opacity-50 flex items-center gap-2"
                            >
                                {adding ? 'Processando...' : 'Adicionar Documento'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showViewModal && selectedDoc && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowViewModal(false)} />
                    <div className="relative w-full max-w-3xl bg-background border border-foreground/10 rounded-2xl shadow-2xl max-h-[90vh] flex flex-col">
                        <div className="flex items-center justify-between p-6 border-b border-foreground/10">
                            <div>
                                <h2 className="text-lg font-bold">{selectedDoc.title}</h2>
                                {selectedDoc.description && (
                                    <p className="text-sm text-foreground/50">{selectedDoc.description}</p>
                                )}
                            </div>
                            <button onClick={() => setShowViewModal(false)} className="p-2 rounded-lg hover:bg-foreground/5">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto flex-1 space-y-4">
                            <div className="flex items-center gap-3 text-sm text-foreground/50">
                                <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${getStatusColor(selectedDoc.status)}`}>
                                    {getStatusLabel(selectedDoc.status)}
                                </span>
                                <span>{selectedDoc.totalChunks} trechos</span>
                                <span>{new Date(selectedDoc.createdAt).toLocaleString('pt-BR')}</span>
                            </div>
                            <div>
                                <h3 className="text-sm font-semibold mb-3">Trechos Indexados ({selectedDoc.chunks.length})</h3>
                                <div className="space-y-3">
                                    {selectedDoc.chunks.map(chunk => (
                                        <div key={chunk.id} className="p-3 rounded-lg bg-foreground/3 border border-foreground/5">
                                            <div className="text-[10px] text-foreground/40 mb-1 font-medium">Trecho #{chunk.chunkIndex + 1}</div>
                                            <p className="text-sm whitespace-pre-wrap leading-relaxed">{chunk.content}</p>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {showSearchModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
                    <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => setShowSearchModal(false)} />
                    <div className="relative w-full max-w-2xl bg-background border border-foreground/10 rounded-2xl shadow-2xl max-h-[90vh] flex flex-col">
                        <div className="flex items-center justify-between p-6 border-b border-foreground/10">
                            <h2 className="text-lg font-bold flex items-center gap-2">
                                <Search className="w-5 h-5 text-brand-gold" />
                                Testar Busca na Base
                            </h2>
                            <button onClick={() => setShowSearchModal(false)} className="p-2 rounded-lg hover:bg-foreground/5">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6 space-y-4 overflow-y-auto flex-1">
                            <div className="flex gap-2">
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={e => setSearchQuery(e.target.value)}
                                    onKeyDown={e => e.key === 'Enter' && handleSearch()}
                                    className="flex-1 px-4 py-3 rounded-xl bg-foreground/5 border border-foreground/10 focus:border-brand-gold focus:ring-1 focus:ring-brand-gold outline-none transition-colors text-sm"
                                    placeholder="Digite uma pergunta como um cliente faria..."
                                />
                                <button
                                    onClick={handleSearch}
                                    disabled={searching}
                                    className="px-4 py-3 rounded-xl bg-brand-gold text-white hover:bg-brand-gold/90 transition-colors text-sm font-medium disabled:opacity-50"
                                >
                                    {searching ? '...' : 'Buscar'}
                                </button>
                            </div>

                            {searchResults.length > 0 ? (
                                <div className="space-y-3">
                                    <p className="text-xs text-foreground/50">{searchResults.length} resultado(s) encontrado(s)</p>
                                    {searchResults.map((result, i) => (
                                        <div key={result.id} className="p-3 rounded-lg bg-foreground/3 border border-foreground/5">
                                            <div className="flex items-center gap-2 mb-1">
                                                <span className="text-[10px] font-medium text-brand-gold">#{i + 1}</span>
                                                <span className="text-[10px] text-foreground/40">Relevância: {result.rank.toFixed(3)}</span>
                                            </div>
                                            <p className="text-sm whitespace-pre-wrap leading-relaxed">{result.content}</p>
                                        </div>
                                    ))}
                                </div>
                            ) : searchQuery && !searching ? (
                                <div className="text-center py-8 text-foreground/40 text-sm">
                                    Nenhum resultado encontrado para essa consulta
                                </div>
                            ) : null}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
