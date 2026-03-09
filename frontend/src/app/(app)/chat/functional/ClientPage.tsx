"use client";
import React, { useState, useEffect, useCallback } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
import { ChatSidebar as ChatSidebarPanel } from '@/components/layout/ChatSidebar';
import { useChat } from '@/hooks/useChat';
import { cn } from '@/lib/utils';
import { MessageSquare, Smartphone, X, Phone, Users, Bot, HeadphonesIcon, Building2, Tag, Shield, Check, Calendar, MessageCircle, Hash, Briefcase, Globe, DollarSign, FileText, Loader2, Send } from 'lucide-react';
import { getUserId, getUserRole, getAuthHeaders, getLoginUrl } from '@/lib/auth';

const ChatArea = dynamic(() => import('@/components/layout/ChatArea').then(m => m.ChatArea), { ssr: false });
const TransferModal = dynamic(() => import('@/components/modals/TransferModal').then(m => m.TransferModal), { ssr: false });

interface ContactDetails {
    id: string;
    name: string | null;
    pushName: string | null;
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
    employmentStatus: string | null;
    blocked: boolean;
    optIn: boolean;
    lgpdConsent: boolean;
    lgpdConsentAt: string | null;
    conversationState: string;
    conversationContext: any;
    detectedIntent: string | null;
    createdAt: string;
    lastMessageAt: string | null;
    unreadCount: number;
    assignedUser: { id: string; name: string; role: string } | null;
    department: { id: string; name: string; color: string } | null;
    _count: { messages: number };
}

const stateLabels: Record<string, string> = {
    IDLE: 'Inativo', GREETING: 'Saudação', AWAITING_INTENT: 'Aguardando',
    INTENT_DETECTED: 'Intenção Detectada', HUMAN_HANDOFF: 'Suporte Humano',
    QUEUED: 'Na Fila', TRANSFERRING: 'Transferindo', RESOLVED: 'Resolvido',
    CLOSED: 'Encerrado', BOT_ACTIVE: 'Bot Ativo', COMMERCIAL_FLOW: 'Fluxo Comercial',
    ROUTED: 'Direcionado',
};

const stateColors: Record<string, string> = {
    IDLE: 'bg-foreground/10 text-foreground/50', GREETING: 'bg-blue-500/10 text-blue-500',
    AWAITING_INTENT: 'bg-blue-500/10 text-blue-500', INTENT_DETECTED: 'bg-emerald-500/10 text-emerald-500',
    HUMAN_HANDOFF: 'bg-red-500/10 text-red-500', QUEUED: 'bg-amber-500/10 text-amber-500',
    TRANSFERRING: 'bg-purple-500/10 text-purple-500', RESOLVED: 'bg-green-500/10 text-green-500',
    CLOSED: 'bg-foreground/10 text-foreground/40', BOT_ACTIVE: 'bg-cyan-500/10 text-cyan-500',
    COMMERCIAL_FLOW: 'bg-orange-500/10 text-orange-500', ROUTED: 'bg-indigo-500/10 text-indigo-500',
};

const contactTypeLabels: Record<string, string> = {
    lead: 'Lead', cliente: 'Cliente', candidato: 'Candidato', fornecedor: 'Fornecedor', parceiro: 'Parceiro',
};

function formatPhone(phone: string) {
    if (!phone) return '—';
    const c = phone.replace(/\D/g, '');
    if (c.length === 13) return `+${c.slice(0,2)} (${c.slice(2,4)}) ${c.slice(4,9)}-${c.slice(9)}`;
    if (c.length === 12) return `+${c.slice(0,2)} (${c.slice(2,4)}) ${c.slice(4,8)}-${c.slice(8)}`;
    if (c.length === 11) return `(${c.slice(0,2)}) ${c.slice(2,7)}-${c.slice(7)}`;
    return phone;
}

function formatDate(d: string | null) {
    if (!d) return '—';
    return new Date(d).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

export default function FunctionalChatPage() {
    const router = useRouter();
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
    const [showContactDetails, setShowContactDetails] = useState(false);
    const [contactDetails, setContactDetails] = useState<ContactDetails | null>(null);
    const [loadingDetails, setLoadingDetails] = useState(false);
    const [showReturnModal, setShowReturnModal] = useState(false);
    const [closingMessage, setClosingMessage] = useState('');
    const [returning, setReturning] = useState(false);
    const { contacts, messages, sendMessage, sendTemplateMessage, toggleBot, status, resetInstance, qrCode, loading, windowStatus, templates, isMetaProvider } = useChat(selectedId);

    const [userRole, setUserRole] = useState('');

    useEffect(() => {
        const id = getUserId();
        if (!id) {
            router.push(getLoginUrl());
            return;
        }
        setUserRole(getUserRole() || '');
    }, [router]);

    const selectedContact = contacts.find(c => c.id === selectedId);

    const handleSendMessage = async (text: string) => {
        if (!selectedId) return;
        await sendMessage(selectedId, text);
    };

    const handleSendTemplate = (templateName: string, language?: string, components?: any[]) => {
        if (!selectedId) return;
        sendTemplateMessage(selectedId, templateName, language, components);
    };

    const handleSendMedia = async (file: File, caption?: string) => {
        if (!selectedId) return;
        const contact = contacts.find(c => c.id === selectedId);
        const sendJid = (contact as any)?.remoteJid || selectedId;

        const formData = new FormData();
        formData.append('file', file);
        formData.append('remoteJid', sendJid);
        if (caption) formData.append('caption', caption);

        const res = await fetch('/api/whatsapp/send-media', {
            method: 'POST',
            headers: getAuthHeaders(),
            body: formData,
        });
        if (!res.ok) {
            const data = await res.json();
            throw new Error(data.error || 'Erro ao enviar mídia');
        }
    };

    const handleReset = async () => {
        if (confirm('Deseja realmente resetar a conexão?')) {
            resetInstance();
            window.location.reload();
        }
    };

    const handleReturnToBot = async (contactId: string, closingMsg?: string) => {
        try {
            const res = await fetch(`/api/contacts/${contactId}/return-to-bot`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...getAuthHeaders() },
                body: JSON.stringify({ closingMessage: closingMsg }),
            });
            if (!res.ok) throw new Error('Failed to return to bot');
            setShowReturnModal(false);
            setClosingMessage('');
            setShowContactDetails(false);
        } catch (err) {
            console.error('Return to bot error:', err);
        }
    };

    const fetchContactDetails = useCallback(async (contactId: string) => {
        setLoadingDetails(true);
        setContactDetails(null);
        try {
            const res = await fetch(`/api/contacts/${contactId}/details`, { headers: getAuthHeaders() });
            if (res.ok) setContactDetails(await res.json());
        } catch (err) {
            console.error('Failed to fetch contact details:', err);
        } finally {
            setLoadingDetails(false);
        }
    }, []);

    const handleViewProfile = () => {
        if (!selectedId) return;
        if (showContactDetails) {
            setShowContactDetails(false);
            return;
        }
        setShowContactDetails(true);
        fetchContactDetails(selectedId);
    };

    const handleReturnToBotConfirm = async () => {
        if (!selectedId) return;
        setReturning(true);
        await handleReturnToBot(selectedId, closingMessage || undefined);
        setReturning(false);
    };

    const renderContent = () => {
        if (selectedId && selectedContact) {
            return (
                <div className="flex-1 h-full relative overflow-hidden flex">
                    <div className="flex-1 h-full relative overflow-hidden">
                        <ChatArea
                            contact={selectedContact}
                            messages={messages}
                            onSendMessage={handleSendMessage}
                            onSendMedia={handleSendMedia}
                            onSendTemplate={handleSendTemplate}
                            onToggleBot={() => toggleBot(selectedContact.id)}
                            onBack={() => setSelectedId(null)}
                            onViewProfile={handleViewProfile}
                            onTransfer={() => setIsTransferModalOpen(true)}
                            windowStatus={windowStatus}
                            templates={templates}
                            isMetaProvider={isMetaProvider}
                        />
                    </div>
                </div>
            );
        }

        if (status?.instance?.state === 'open') {
            const sync = status?.sync;
            if (contacts.length > 0 || !loading) {
                return (
                    <div className="hidden md:flex flex-1 items-center justify-center h-full bg-background">
                        <div className="text-center p-12 max-w-md">
                            <div className="w-20 h-20 mx-auto mb-6 rounded-2xl bg-brand-gold/10 flex items-center justify-center">
                                <MessageSquare className="w-10 h-10 text-brand-gold" />
                            </div>
                            <h2 className="text-2xl font-bold mb-3">Pronto para conversar</h2>
                            <p className="text-foreground/50 mb-8">
                                Selecione uma conversa na lista ao lado para iniciar o atendimento.
                            </p>
                            <div className="flex items-center justify-center gap-6 text-sm text-foreground/40">
                                <div className="flex items-center gap-2">
                                    <span className="w-2 h-2 bg-emerald-500 rounded-full animate-pulse" />
                                    Conectado
                                </div>
                                <div>{contacts.length} conversas</div>
                            </div>
                            {sync && !sync.done && (
                                <div className="mt-8 p-4 rounded-xl bg-brand-gold/5 border border-brand-gold/10">
                                    <p className="text-sm text-brand-gold font-medium">
                                        Sincronizando mensagens… ({sync.progress}%)
                                    </p>
                                </div>
                            )}
                        </div>
                    </div>
                );
            }
        }

        return (
            <div className="hidden md:flex flex-1 items-center justify-center h-full bg-background">
                <div className="text-center p-12 max-w-md">
                    <div className="w-24 h-24 mx-auto mb-8 rounded-full bg-foreground/5 flex items-center justify-center">
                        <Smartphone className="w-12 h-12 text-foreground/20" />
                    </div>
                    <h2 className="text-xl font-bold mb-3 text-foreground/60">Conectando ao WhatsApp…</h2>
                    <p className="text-foreground/40 text-sm">Aguardando sincronização do canal de atendimento.</p>
                </div>
            </div>
        );
    };

    const d = contactDetails;

    return (
        <div className="flex-1 flex h-full overflow-hidden bg-background">
            <div className={cn(
                "h-full border-r border-foreground/5 flex-shrink-0 w-full md:w-[380px]",
                selectedId ? "hidden md:block" : "block"
            )}>
                <ChatSidebarPanel
                    contacts={contacts}
                    selectedId={selectedId}
                    onSelect={(id) => { setSelectedId(id); setShowContactDetails(false); }}
                    loading={loading}
                    qrCode={qrCode}
                    status={status}
                    onReset={handleReset}
                    userRole={userRole}
                />
            </div>
            {renderContent()}

            <TransferModal
                isOpen={isTransferModalOpen}
                onClose={() => setIsTransferModalOpen(false)}
                contactId={selectedId || undefined}
                onTransfer={() => { setIsTransferModalOpen(false); }}
            />

            {showContactDetails && selectedId && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4" onClick={() => setShowContactDetails(false)}>
                    <div className="bg-background w-full max-w-lg rounded-2xl border border-foreground/10 shadow-2xl overflow-hidden max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
                        <div className="bg-gradient-to-br from-emerald-500/10 to-emerald-500/5 px-6 py-5 border-b border-foreground/10">
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-4">
                                    <div className="w-14 h-14 rounded-full bg-gradient-to-br from-emerald-500/30 to-emerald-500/10 flex items-center justify-center border-2 border-emerald-500/20">
                                        {d?.profilePictureUrl || d?.avatar ? (
                                            <img src={d.profilePictureUrl || d.avatar!} alt="" className="w-14 h-14 rounded-full object-cover" />
                                        ) : (
                                            <span className="text-lg font-bold text-emerald-500" data-testid="text-contact-initials">
                                                {selectedContact?.name?.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase() || '?'}
                                            </span>
                                        )}
                                    </div>
                                    <div>
                                        <p className="font-bold text-base" data-testid="text-contact-name">{selectedContact?.name || d?.name || '—'}</p>
                                        <div className="flex items-center gap-2 mt-1">
                                            {d && (
                                                <>
                                                    <span className={cn("inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold", stateColors[d.conversationState] || 'bg-foreground/10 text-foreground/50')} data-testid="text-state">
                                                        {stateLabels[d.conversationState] || d.conversationState}
                                                    </span>
                                                    <span className="inline-flex px-2 py-0.5 rounded-full text-[10px] font-bold bg-foreground/10 text-foreground/60" data-testid="text-type">
                                                        {contactTypeLabels[d.contactType] || d.contactType}
                                                    </span>
                                                </>
                                            )}
                                        </div>
                                    </div>
                                </div>
                                <button onClick={() => setShowContactDetails(false)} className="p-2 rounded-lg hover:bg-foreground/5 text-foreground/40 hover:text-foreground transition-colors" data-testid="button-close-details">
                                    <X className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-5">
                            {loadingDetails ? (
                                <div className="flex items-center justify-center py-12">
                                    <Loader2 className="w-6 h-6 text-emerald-500 animate-spin" />
                                    <span className="ml-3 text-sm text-foreground/50">Carregando...</span>
                                </div>
                            ) : d ? (
                                <div className="space-y-5">
                                    <div className="space-y-3">
                                        <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Contato</h4>
                                        <div className="grid grid-cols-1 gap-2">
                                            <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5" data-testid="field-phone">
                                                <div className="p-2 rounded-lg bg-emerald-500/10"><Phone className="w-4 h-4 text-emerald-500" /></div>
                                                <div>
                                                    <p className="text-[10px] text-foreground/40 font-medium">Telefone</p>
                                                    <p className="text-sm font-medium">{formatPhone(d.phone)}</p>
                                                </div>
                                            </div>
                                            {d.pushName && d.pushName !== d.name && (
                                                <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                    <div className="p-2 rounded-lg bg-blue-500/10"><Users className="w-4 h-4 text-blue-500" /></div>
                                                    <div>
                                                        <p className="text-[10px] text-foreground/40 font-medium">Nome no WhatsApp</p>
                                                        <p className="text-sm font-medium">{d.pushName}</p>
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    </div>

                                    {(d.cpf || d.empresa) && (
                                        <div className="space-y-3">
                                            <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Dados Pessoais</h4>
                                            <div className="grid grid-cols-1 gap-2">
                                                {d.cpf && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                        <div className="p-2 rounded-lg bg-amber-500/10"><Hash className="w-4 h-4 text-amber-500" /></div>
                                                        <div><p className="text-[10px] text-foreground/40 font-medium">CPF</p><p className="text-sm font-medium">{d.cpf}</p></div>
                                                    </div>
                                                )}
                                                {d.empresa && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                        <div className="p-2 rounded-lg bg-blue-500/10"><Building2 className="w-4 h-4 text-blue-500" /></div>
                                                        <div><p className="text-[10px] text-foreground/40 font-medium">Empresa</p><p className="text-sm font-medium">{d.empresa}</p></div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    {(d.linkedinUrl || d.skills || d.expectedSalary || d.employmentStatus) && (
                                        <div className="space-y-3">
                                            <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Profissional</h4>
                                            <div className="grid grid-cols-1 gap-2">
                                                {d.linkedinUrl && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                        <div className="p-2 rounded-lg bg-blue-600/10"><Globe className="w-4 h-4 text-blue-600" /></div>
                                                        <div className="min-w-0 flex-1"><p className="text-[10px] text-foreground/40 font-medium">LinkedIn</p><a href={d.linkedinUrl} target="_blank" rel="noopener noreferrer" className="text-sm font-medium text-blue-500 hover:underline truncate block">{d.linkedinUrl}</a></div>
                                                    </div>
                                                )}
                                                {d.skills && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                        <div className="p-2 rounded-lg bg-violet-500/10"><FileText className="w-4 h-4 text-violet-500" /></div>
                                                        <div><p className="text-[10px] text-foreground/40 font-medium">Habilidades</p><p className="text-sm font-medium">{d.skills}</p></div>
                                                    </div>
                                                )}
                                                {d.expectedSalary && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                        <div className="p-2 rounded-lg bg-green-500/10"><DollarSign className="w-4 h-4 text-green-500" /></div>
                                                        <div><p className="text-[10px] text-foreground/40 font-medium">Pretensão Salarial</p><p className="text-sm font-medium">R$ {d.expectedSalary.toLocaleString('pt-BR')}</p></div>
                                                    </div>
                                                )}
                                                {d.employmentStatus && (
                                                    <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                        <div className="p-2 rounded-lg bg-orange-500/10"><Briefcase className="w-4 h-4 text-orange-500" /></div>
                                                        <div><p className="text-[10px] text-foreground/40 font-medium">Situação</p><p className="text-sm font-medium">{d.employmentStatus}</p></div>
                                                    </div>
                                                )}
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-3">
                                        <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Atendimento</h4>
                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <Bot className={cn("w-3.5 h-3.5", d.isBotActive ? "text-emerald-500" : "text-foreground/30")} />
                                                    <p className="text-[10px] text-foreground/40 font-medium">Bot</p>
                                                </div>
                                                <p className="text-sm font-medium">{d.isBotActive ? 'Ativo' : 'Inativo'}</p>
                                            </div>
                                            <div className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                <div className="flex items-center gap-2 mb-1">
                                                    <MessageCircle className="w-3.5 h-3.5 text-foreground/30" />
                                                    <p className="text-[10px] text-foreground/40 font-medium">Mensagens</p>
                                                </div>
                                                <p className="text-sm font-medium">{d._count?.messages || 0}</p>
                                            </div>
                                        </div>
                                        {d.assignedUser && (
                                            <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                <div className="p-2 rounded-lg bg-blue-500/10"><HeadphonesIcon className="w-4 h-4 text-blue-500" /></div>
                                                <div><p className="text-[10px] text-foreground/40 font-medium">Atendente</p><p className="text-sm font-medium">{d.assignedUser.name}</p></div>
                                            </div>
                                        )}
                                        {d.department && (
                                            <div className="flex items-center gap-3 p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                <div className="p-2 rounded-lg bg-indigo-500/10"><Building2 className="w-4 h-4 text-indigo-500" /></div>
                                                <div><p className="text-[10px] text-foreground/40 font-medium">Departamento</p><p className="text-sm font-medium">{d.department.name}</p></div>
                                            </div>
                                        )}
                                        {d.detectedIntent && (
                                            <div className="p-3 rounded-xl bg-emerald-500/5 border border-emerald-500/10">
                                                <p className="text-[10px] text-emerald-500 font-bold uppercase tracking-wider mb-1">Intenção Detectada</p>
                                                <p className="text-sm text-foreground/70">{d.detectedIntent}</p>
                                            </div>
                                        )}
                                        {d.conversationContext?.handoffReason && (
                                            <div className="p-3 rounded-xl bg-red-500/5 border border-red-500/10">
                                                <p className="text-[10px] text-red-500 font-bold uppercase tracking-wider mb-1">Motivo do Suporte</p>
                                                <p className="text-sm text-foreground/70">{d.conversationContext.handoffReason}</p>
                                            </div>
                                        )}
                                    </div>

                                    {d.tags && d.tags.length > 0 && (
                                        <div className="space-y-3">
                                            <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Tags</h4>
                                            <div className="flex flex-wrap gap-1.5">
                                                {d.tags.map((tag, i) => (
                                                    <span key={i} className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-foreground/5 border border-foreground/10 text-xs font-medium text-foreground/70">
                                                        <Tag className="w-3 h-3" />{tag}
                                                    </span>
                                                ))}
                                            </div>
                                        </div>
                                    )}

                                    <div className="space-y-3">
                                        <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Datas</h4>
                                        <div className="grid grid-cols-1 gap-2">
                                            <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                <div className="flex items-center gap-2"><Calendar className="w-3.5 h-3.5 text-foreground/30" /><span className="text-xs text-foreground/50">Criado em</span></div>
                                                <span className="text-xs font-medium">{formatDate(d.createdAt)}</span>
                                            </div>
                                            <div className="flex items-center justify-between p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                <div className="flex items-center gap-2"><MessageCircle className="w-3.5 h-3.5 text-foreground/30" /><span className="text-xs text-foreground/50">Última mensagem</span></div>
                                                <span className="text-xs font-medium">{formatDate(d.lastMessageAt)}</span>
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <h4 className="text-[10px] font-bold text-foreground/40 uppercase tracking-widest">Compliance</h4>
                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                <div className="flex items-center gap-2 mb-1"><Shield className="w-3.5 h-3.5 text-foreground/30" /><p className="text-[10px] text-foreground/40 font-medium">LGPD</p></div>
                                                <p className={cn("text-sm font-medium", d.lgpdConsent ? 'text-emerald-500' : 'text-foreground/40')}>{d.lgpdConsent ? 'Consentido' : 'Pendente'}</p>
                                            </div>
                                            <div className="p-3 rounded-xl bg-foreground/[0.03] border border-foreground/5">
                                                <div className="flex items-center gap-2 mb-1"><Check className="w-3.5 h-3.5 text-foreground/30" /><p className="text-[10px] text-foreground/40 font-medium">Opt-in</p></div>
                                                <p className={cn("text-sm font-medium", d.optIn ? 'text-emerald-500' : 'text-foreground/40')}>{d.optIn ? 'Sim' : 'Não'}</p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ) : (
                                <div className="flex items-center justify-center py-12 text-foreground/40 text-sm">Não foi possível carregar os dados.</div>
                            )}
                        </div>

                        {d && d.conversationState === 'HUMAN_HANDOFF' && !d.isBotActive && (
                            <div className="border-t border-foreground/10 p-4">
                                {!showReturnModal ? (
                                    <button
                                        onClick={() => setShowReturnModal(true)}
                                        className="w-full flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-500 text-white text-sm font-medium hover:bg-emerald-600 transition-colors"
                                        data-testid="button-return-bot"
                                    >
                                        <Bot className="w-4 h-4" />
                                        Encerrar e Retornar ao Bot
                                    </button>
                                ) : (
                                    <div className="space-y-2">
                                        <p className="text-xs text-foreground/60">Mensagem de encerramento (opcional):</p>
                                        <textarea
                                            value={closingMessage}
                                            onChange={(e) => setClosingMessage(e.target.value)}
                                            placeholder="Ex: Obrigado pelo contato!"
                                            className="w-full px-3 py-2 rounded-xl bg-foreground/5 border border-foreground/10 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50 resize-none"
                                            rows={2}
                                        />
                                        <div className="flex gap-2">
                                            <button onClick={handleReturnToBotConfirm} disabled={returning} className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500 text-white text-xs font-medium hover:bg-emerald-600 transition-colors disabled:opacity-50">
                                                {returning ? <Loader2 className="w-3 h-3 animate-spin" /> : <Send className="w-3 h-3" />}
                                                Confirmar
                                            </button>
                                            <button onClick={() => { setShowReturnModal(false); setClosingMessage(''); }} className="px-3 py-2 rounded-xl bg-foreground/5 text-foreground/60 text-xs font-medium hover:bg-foreground/10 transition-colors">
                                                Cancelar
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
}
